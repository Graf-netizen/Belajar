      // ===== File materi (IndexedDB, disimpan sebagai file asli) =====
      const idb = () =>
        _db ||
        (_db = new Promise((res, rej) => {
          const r = indexedDB.open("belajar_files", 1);
          r.onupgradeneeded = () => r.result.createObjectStore("f");
          r.onsuccess = () => res(r.result);
          r.onerror = () => rej(r.error);
        }));
      async function idbOp(mode, fn) {
        const db = await idb();
        return new Promise((res, rej) => {
          const tx = db.transaction("f", mode), rq = fn(tx.objectStore("f"));
          tx.oncomplete = () => res(rq && rq.result);
          tx.onerror = tx.onabort = () => rej(tx.error);
        });
      }
      const idbPut = (k, v) => idbOp("readwrite", (s) => s.put(v, k));
      const idbGet = (k) => idbOp("readonly", (s) => s.get(k));
      const idbDel = (k) => idbOp("readwrite", (s) => s.delete(k));
      const isImg = (f) => (f.type || "").startsWith("image/");
      const isPdf = (f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name);
      const fmtSize = (n) => (n > 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB");

      let materiData = { folders: [] }, materiEditId = null, mDraft = null, readUrls = [], readToken = 0, pdfIOs = [], readPages = [];

      // ===== 9. Materi (folder) =====
      let materiFolderId = null;
      // >>> BISA DIGANTI: folder dan materi contoh yang muncul pertama kali (nama folder, judul, isi)
      function materiDefault() {
        const t = Date.now();
        return {
          folders: [
            {
              id: "f_indo",
              name: "Bahasa Indonesia",
              items: [
                {
                  id: "m_demo1", title: "Menentukan Ide Pokok Paragraf", updated: t, mode: "text", files: [],
                  content:
                    "# Pengertian\nIde pokok adalah gagasan utama yang menjadi inti sebuah paragraf.\n\n# Letak ide pokok\n- Awal paragraf (deduktif)\n- Akhir paragraf (induktif)\n- Awal dan akhir paragraf (campuran)\n\n# Tips\nCari kalimat yang bisa berdiri sendiri dan dijelaskan oleh kalimat lainnya.",
                },
              ],
            },
            {
              id: "f_mtk",
              name: "Matematika",
              items: [
                {
                  id: "m_demo2", title: "Keliling dan Luas Persegi Panjang", updated: t, mode: "text", files: [],
                  content:
                    "# Rumus\n- Keliling = $2 \\times (p + l)$\n- Luas = $p \\times l$\n\n# Contoh\nJika $p = 14$ m dan $l = 7$ m, maka keliling = $2 \\times 21 = 42$ m.",
                },
              ],
            },
          ],
        };
      }
      function loadMateri() {
        try {
          const s = localStorage.getItem(KEYS.materi);
          if (s) {
            const p = JSON.parse(s);
            if (p && Array.isArray(p.folders)) { materiData = p; return; }
          }
          const old = localStorage.getItem(KEYS.materiOld);
          if (old) {
            const o = JSON.parse(old);
            materiData = {
              folders: [
                { id: "f_indo", name: "Bahasa Indonesia", items: o.indo || [] },
                { id: "f_mtk", name: "Matematika", items: o.mtk || [] },
              ],
            };
            return;
          }
        } catch (e) {}
        materiData = materiDefault();
      }
      function saveMateri() {
        if (!store.set(KEYS.materi, materiData))
          showToast("Materi belum tersimpan permanen karena penyimpanan browser diblokir atau penuh.", true);
        syncSoon();
      }
      function fmtMateri(t) {
        return esc(t)
          .split("\n")
          .map((l) =>
            /^# /.test(l)
              ? `<div class="font-bold text-base mt-4 mb-1">${l.slice(2)}</div>`
              : /^- /.test(l) ? `<div class="pl-4">\u2022 ${l.slice(2)}</div>` : l ? `<div>${l}</div>` : '<div class="h-2"></div>',
          )
          .join("");
      }
      async function openMateri(keepFolder = false) {
        if (
          !$("quizView").classList.contains("hidden") && !finished &&
          !(await confirmLeaveExam("Ujian sedang berjalan. Keluar dan buka materi?"))
        )
          return;
        if (!keepFolder) materiFolderId = null;
        clearInterval(timerInterval);
        hideToast();
        hideViews("materiView");
        $("materiView").classList.remove("hidden");
        nav(materiFolderId ? "materi-folder" : "materi");
        renderMateri();
      }
      function materiBack() {
        if (materiFolderId) history.back();
        else goHome();
      }
      function openMateriFolder(id) {
        materiFolderId = id;
        nav("materi-folder");
        renderMateri();
      }
      let materiQuery = "", materiQFolder = null;
      function matchMateri(m, q) {
        if (!q) return true;
        const hay = (m.title + " " + (m.mode === "file" ? (m.files || []).map((x) => x.name).join(" ") : m.content || "") + " " + (m.note || "")).toLowerCase();
        return q.toLowerCase().split(/\s+/).filter(Boolean).every((w) => hay.includes(w));
      }
      function onMateriSearch(v) {
        materiQuery = v;
        renderMateriList();
      }
      function materiRow(m, folderName) {
        const fileMode = m.mode === "file",
          nImg = fileMode ? m.files.filter(isImg).length : 0,
          nDoc = fileMode ? m.files.length - nImg : 0;
        const badge = fileMode
          ? `${nDoc} file${nImg ? " \u00b7 " + nImg + " gambar" : ""}`
          : "Teks";
        const kind = !fileMode ? "TXT" : nDoc ? "PDF" : "IMG";
        return `<div class="bg-white border border-slate-200 rounded-xl px-4 py-3 flex items-center gap-3 cursor-pointer hover:shadow-md transition" data-id="${esc(m.id)}" onclick="openMateriRead(this.dataset.id)">
    <div class="w-10 h-10 shrink-0 rounded-lg bg-indigo-50 text-indigo-600 text-[10px] font-bold flex items-center justify-center">${kind}</div>
    <div class="min-w-0 flex-grow"><div class="font-semibold text-sm truncate">${esc(m.title)}</div><div class="text-[11px] text-slate-400">${folderName ? esc(folderName) + " \u00b7 " : ""}${badge} \u00b7 Diubah ${esc(new Date(m.updated).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" }))}</div></div>
    <button data-id="${esc(m.id)}" onclick="materiMenu(event, this.dataset.id)" class="kebab-btn" aria-label="Opsi materi">\u22ee</button></div>`;
      }
      // Isi menu ⋮ per materi / folder. Item "Hapus" selalu ditambahkan otomatis oleh kebab().
      // Mau tambah aksi baru? Cukup tambah satu baris { label, fn } di sini.
      const materiMenuItems = (id) => {
        const m = findMateri(id);
        return [
          { label: "Tambah Teks", fn: () => openMateriAdd(id) },
          ...(m && m.mode === "file" ? [{ label: "Tambah File", fn: () => openMateriAddFile(id) }] : []),
          { label: "Ubah Nama", fn: () => openRename("materi", id) },
        ];
      };
      const folderMenuItems = (id) => [{ label: "Ubah Nama", fn: () => openRename("folder", id) }];
      const materiMenu = (ev, id, fromReader) => kebab(ev, () => deleteMateri(id, fromReader), materiMenuItems(id));
      const folderMenu = (ev, id) => kebab(ev, () => deleteFolder(id), folderMenuItems(id));
      let materiRecentOpen = false;
      function toggleMateriRecent() {
        materiRecentOpen = !materiRecentOpen;
        renderMateriList();
      }
      function renderMateriList() {
        const box = $("materiList");
        if (!box) return;
        const f = materiData.folders.find((x) => x.id === materiFolderId), q = materiQuery.trim();
        const empty = (msg) => `<p class="text-slate-400 italic bg-white border border-slate-200 rounded-xl p-6 text-center text-xs">${msg}</p>`;
        const noHit = empty("Tidak ada hasil untuk \u201c" + esc(q) + "\u201d.");
        if (!f) {
          const folders = materiData.folders.filter((x) => !q || x.name.toLowerCase().includes(q.toLowerCase()));
          const tiles = folders
            .map((x) => {
              const last = x.items.length ? Math.max(...x.items.map((m) => m.updated || 0)) : 0;
              const initial = esc((x.name.trim()[0] || "?").toUpperCase());
              return `<div class="relative bg-white border border-slate-200 rounded-xl p-4 cursor-pointer hover:shadow-md transition" role="button" tabindex="0" onkeydown="if(event.target===this&&(event.key==='Enter'||event.key===' ')){event.preventDefault();this.click()}" data-id="${esc(x.id)}" onclick="openMateriFolder(this.dataset.id)">
      <button data-id="${esc(x.id)}" onclick="folderMenu(event, this.dataset.id)" class="kebab-btn absolute top-1 right-1" aria-label="Opsi folder">\u22ee</button>
      <div class="w-9 h-9 rounded-lg bg-indigo-50 text-indigo-600 font-bold text-sm flex items-center justify-center mb-3">${initial}</div>
      <div class="text-sm font-semibold line-clamp-2 break-words pr-3">${esc(x.name)}</div>
      <div class="text-[11px] text-slate-400 mt-0.5">${x.items.length} materi${last ? " \u00b7 " + new Date(last).toLocaleDateString("id-ID", { day: "numeric", month: "short" }) : ""}</div></div>`;
            })
            .join("");
          const found = q
            ? materiData.folders.flatMap((x) => x.items.filter((m) => matchMateri(m, q)).map((m) => ({ m, fn: x.name })))
            : [];
          if (!tiles && !found.length) {
            box.innerHTML = q
              ? noHit
              : `<div class="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-3"><div class="w-12 h-12 mx-auto rounded-xl bg-indigo-50 text-indigo-600 text-xl font-bold flex items-center justify-center">\uff0b</div><div class="text-sm font-semibold">Belum ada folder</div><p class="text-xs text-slate-400">Buat folder pertama untuk menyimpan materi, catatan, atau file belajar.</p><button onclick="openFolderModal()" class="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg">Buat Folder</button></div>`;
            return;
          }
          const totalM = materiData.folders.reduce((n, x) => n + x.items.length, 0);
          const recent = q
            ? []
            : materiData.folders
                .flatMap((x) => x.items.map((m) => ({ m, fn: x.name })))
                .sort((a, b) => (b.m.updated || 0) - (a.m.updated || 0))
                .slice(0, 3);
          box.innerHTML =
            (!q ? `<p class="text-[11px] text-slate-400 mb-3">${materiData.folders.length} folder \u00b7 ${totalM} materi</p>` : "") +
            (tiles ? `<div class="grid grid-cols-2 sm:grid-cols-3 gap-3">${tiles}</div>` : "") +
            (recent.length
              ? `<button onclick="toggleMateriRecent()" aria-expanded="${materiRecentOpen}" class="w-full flex items-center justify-between bg-white border border-slate-200 rounded-xl px-4 py-3 text-sm font-medium hover:shadow-md transition mt-6"><span>Terakhir diubah</span><span class="flex items-center gap-2 text-xs text-slate-400">${recent.length} materi<span class="inline-block transition-transform" style="transform:rotate(${materiRecentOpen ? 90 : 0}deg)">\u203a</span></span></button>` +
                (materiRecentOpen ? `<div class="space-y-2 mt-2">${recent.map((r) => materiRow(r.m, r.fn)).join("")}</div>` : "")
              : "") +
            (found.length
              ? `<div class="text-xs font-semibold text-slate-500 mt-4 mb-2">Materi ditemukan (${found.length})</div><div class="space-y-2">${found.map((r) => materiRow(r.m, r.fn)).join("")}</div>`
              : "");
          return;
        }
        const items = f.items.filter((m) => matchMateri(m, q));
        box.innerHTML = `<div class="space-y-2">${items.map((m) => materiRow(m)).join("") || (q ? noHit : empty("Folder ini masih kosong. Tekan \u201c\uff0b Materi\u201d untuk menambah."))}</div>`;
      }
      function renderMateri() {
        const v = $("materiView");
        const f = materiData.folders.find((x) => x.id === materiFolderId);
        if (materiFolderId && !f) materiFolderId = null;
        if (materiQFolder !== materiFolderId) {
          materiQuery = "";
          materiQFolder = materiFolderId;
        }
        const top = (title, label, fn) =>
          `<div class="flex items-center justify-between"><button onclick="materiBack()" class="text-sm text-slate-500 hover:text-slate-800">\u2190 Kembali</button><div class="flex items-center gap-2"><button onclick="${fn}" class="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium rounded-lg">\uff0b ${label}</button></div></div><h2 class="text-xl font-bold truncate">${esc(title)}</h2>`;
        const search = `<input type="search" id="materiSearch" autocomplete="off" value="${esc(materiQuery)}" oninput="onMateriSearch(this.value)" placeholder="Cari materi (judul, isi, atau nama file)..." class="w-full p-3 border border-slate-300 rounded-xl text-sm bg-white shadow-sm"/>`;
        v.innerHTML =
          (f ? top(f.name, "Materi", "openMateriEdit(null)") : top("Materi", "Folder", "openFolderModal()")) +
          search + '<div id="materiList"></div>';
        renderMateriList();
      }
      function openMateriHelp() {
        $("materiHelpModal").classList.remove("hidden");
      }
      function closeMateriHelp() {
        $("materiHelpModal").classList.add("hidden");
      }
      let renameCtx = null;
      function openRename(type, id) {
        const obj = type === "folder" ? materiData.folders.find((x) => x.id === id) : findMateri(id);
        if (!obj) return;
        renameCtx = { type, id };
        $("folderModalTitle").innerText = type === "folder" ? "Ubah Nama Folder" : "Ubah Nama Materi";
        $("folderSaveBtn").innerText = "Simpan";
        $("folderNameInput").maxLength = type === "folder" ? 40 : 120;
        $("folderNameInput").placeholder = type === "folder" ? "Nama folder" : "Nama materi";
        $("folderNameInput").value = type === "folder" ? obj.name : obj.title;
        $("folderModal").classList.remove("hidden");
        setTimeout(() => { const i = $("folderNameInput"); i.focus(); i.select(); }, 50);
      }
      function openFolderModal() {
        renameCtx = null;
        $("folderModalTitle").innerText = "Folder Baru";
        $("folderSaveBtn").innerText = "Buat";
        $("folderNameInput").maxLength = 40;
        $("folderNameInput").placeholder = "Nama folder";
        $("folderNameInput").value = "";
        $("folderModal").classList.remove("hidden");
        setTimeout(() => $("folderNameInput").focus(), 50);
      }
      function closeFolderModal() {
        $("folderModal").classList.add("hidden");
      }
      function saveFolder() {
        const name = $("folderNameInput").value.trim();
        if (renameCtx) {
          if (!name) { showToast("Nama tidak boleh kosong.", true); return; }
          if (renameCtx.type === "folder") {
            const f = materiData.folders.find((x) => x.id === renameCtx.id);
            if (f) f.name = name;
          } else {
            const m = findMateri(renameCtx.id);
            if (m) {
              m.title = name;
              m.updated = Date.now();
              if (!$("materiReadModal").classList.contains("hidden")) $("materiReadTitle").innerText = name;
            }
          }
          renameCtx = null;
          saveMateri();
          closeFolderModal();
          renderMateri();
          return;
        }
        if (!name) { showToast("Nama folder wajib diisi.", true); return; }
        materiData.folders.push({ id: "f_" + Date.now(), name, items: [] });
        saveMateri();
        closeFolderModal();
        renderMateri();
      }
      async function deleteFolder(id) {
        const f = materiData.folders.find((x) => x.id === id);
        if (!f) return;
        const msg = "Hapus folder \u201c" + f.name + "\u201d" + (f.items.length ? " beserta " + f.items.length + " materi di dalamnya?" : "?");
        if (!(await askConfirm(msg, "Hapus", true))) return;
        f.items.forEach((m) => (m.files || []).forEach((x) => idbDel(x.id).catch(() => {})));
        materiData.folders = materiData.folders.filter((x) => x.id !== id);
        saveMateri();
        renderMateri();
      }
      function findMateri(id) {
        for (const f of materiData.folders) {
          const m = f.items.find((x) => x.id === id);
          if (m) return m;
        }
        return null;
      }

      function revokeReadUrls() {
        closePageViewer();
        new Set(readPages.map((p) => p.pdf).filter(Boolean)).forEach((d) => { try { d.destroy(); } catch (e) {} });
        readPages = [];
        readUrls.forEach((u) => URL.revokeObjectURL(u));
        readUrls = [];
        pdfIOs.forEach((o) => o.disconnect());
        pdfIOs = [];
      }
      async function openMateriRead(id, keepManage) {
        const m = findMateri(id);
        if (!m) return;
        materiReadId = id;
        if (!keepManage) materiManage = false;
        paintManageBtn();
        revokeReadUrls();
        const tok = ++readToken;
        $("materiReadTitle").innerText = m.title;
        const body = $("materiReadBody");
        $("materiEditBtn").onclick = () => {
          closeMateriRead();
          openMateriEdit(id);
        };
        $("materiDelBtn").onclick = (ev) => materiMenu(ev, id, true);
        $("materiReadModal").classList.remove("hidden");
        if (m.mode !== "file") {
          renderMateriText(m);
          return;
        }
        body.innerHTML = "";
        const wrap = document.createElement("div");
        wrap.className = "space-y-6";
        body.appendChild(wrap);
        if (m.files && m.files.some(isImg)) wrap.insertAdjacentHTML("beforeend", '<div class="text-[11px] text-slate-400">Ketuk gambar untuk membukanya satu layar penuh.</div>');
        for (const f of m.files) {
          const sec = document.createElement("div");
          sec.innerHTML = `<div class="text-xs font-semibold text-slate-500 mb-2 break-words">${isImg(f) ? "Gambar" : "PDF"} \u00b7 ${esc(f.name)} <span class="font-normal text-slate-400">\u00b7 ${fmtSize(f.size)}</span></div>`;
          const holder = document.createElement("div");
          sec.appendChild(holder);
          wrap.appendChild(sec);
          let blob = null;
          try { blob = await idbGet(f.id); } catch (e) {}
          if (tok !== readToken) return;
          if (!blob) {
            holder.innerHTML = '<i class="text-rose-500 text-xs">File tidak ditemukan di penyimpanan browser.</i>';
            continue;
          }
          if (isImg(f)) {
            const u = URL.createObjectURL(blob);
            readUrls.push(u);
            holder.innerHTML = `<img src="${u}" alt="${esc(f.name)}" class="max-w-full h-auto mx-auto rounded-lg border border-slate-200">`;
            pvRegister({ t: "img", url: u }, holder.querySelector("img"));
          } else if (isPdf(f)) {
            const lp = BELAJAR.viewer.lastPos(m.id + ":" + f.id);
            holder.innerHTML = `<div class="pdf-card"><div class="pdf-card__txt">${lp && lp.p > 1 ? "Terakhir dibaca: halaman " + lp.p : "Belum dibuka"}</div><button type="button" class="ui-btn ui-btn--sm" onclick="BELAJAR.viewer.openMateri('${m.id}','${f.id}')">Buka PDF</button></div>`;
          }
          else holder.innerHTML = `<pre class="whitespace-pre-wrap font-sans text-sm">${esc(await blob.text())}</pre>`;
        }
        // Materi yang isinya satu PDF: langsung dibuka di penampil (bukan saat sekadar menyegarkan daftar setelah mengubah materi)
        if (tok === readToken && !keepManage && m.files.length === 1 && isPdf(m.files[0])) BELAJAR.viewer.openMateri(m.id, m.files[0].id);
        if (tok === readToken) {
          const nb = document.createElement("div");
          nb.id = "materiNoteBox";
          wrap.appendChild(nb);
          renderMateriText(m);
        }
      }
      function closeMateriRead() {
        if (BELAJAR.viewer && BELAJAR.viewer.isOpen()) BELAJAR.viewer.close();
        materiManage = false;
        paintManageBtn();
        readToken++;
        revokeReadUrls();
        $("materiReadModal").classList.add("hidden");
      }
      // ----- Tambah teks ke materi (hanya teks; untuk materi file disimpan sebagai catatan di bawah file) -----
      let materiAddId = null;
      function openMateriAdd(id) {
        const m = findMateri(id);
        if (!m) return;
        materiAddId = id;
        $("materiAddInfo").innerText = m.title;
        $("materiAddInput").value = "";
        $("materiAddFile").value = "";
        $("materiAddModal").classList.remove("hidden");
        setTimeout(() => $("materiAddInput").focus(), 50);
      }
      function closeMateriAdd() {
        $("materiAddModal").classList.add("hidden");
        materiAddId = null;
      }
      function saveMateriAdd() {
        const m = findMateri(materiAddId), t = $("materiAddInput").value.trim();
        if (!m) { closeMateriAdd(); return; }
        if (!t) { showToast("Teks tidak boleh kosong.", true); return; }
        const key = m.mode === "file" ? "note" : "content";
        m[key] = (m[key] ? m[key].replace(/\s+$/, "") + "\n\n" : "") + t;
        m.updated = Date.now();
        saveMateri();
        const reading = !$("materiReadModal").classList.contains("hidden");
        const id = materiAddId;
        closeMateriAdd();
        renderMateri();
        if (reading) openMateriRead(id, true);
        showToast("Teks ditambahkan.");
      }
      async function deleteMateri(id, fromReader) {
        const m = findMateri(id);
        if (!m) return;
        if (!(await askConfirm("Hapus materi \u201c" + m.title + "\u201d?", "Hapus", true))) return;
        (m.files || []).forEach((x) => idbDel(x.id).catch(() => {}));
        materiData.folders.forEach((f) => { f.items = f.items.filter((x) => x.id !== id); });
        saveMateri();
        if (fromReader) closeMateriRead();
        renderMateri();
      }

      // ----- Editor materi -----
      async function openMateriEdit(id) {
        materiEditId = id;
        const m = id ? findMateri(id) : null, mode = m ? m.mode || "text" : "file";
        const d = (mDraft = {
          mode,
          text: m && mode === "text" ? m.content : "",
          files: [],
          origIds: [],
          loading: mode === "file" && !!m,
        });
        $("materiEditHeading").innerText = m ? "Edit Materi" : "Tambah Materi";
        $("materiTitleInput").value = m ? m.title : "";
        $("materiContentInput").value = mDraft.text;
        $("materiFileInput").value = "";
        $("materiFilesInput").value = "";
        $("materiEditModal").classList.remove("hidden");
        renderMEdit();
        if (m && mode === "file") {
          for (const f of m.files || []) {
            d.origIds.push(f.id);
            let blob = null;
            try { blob = await idbGet(f.id); } catch (e) {}
            d.files.push({ ...f, blob });
          }
          d.loading = false;
          if (mDraft === d) renderMEdit();
        }
      }
      function closeMateriEdit() {
        $("materiEditModal").classList.add("hidden");
        mDraft = null;
      }
      function renderMEdit() {
        if (!mDraft) return;
        const file = mDraft.mode === "file", on = "bg-indigo-600 text-white", off = "bg-slate-100 text-slate-600 hover:bg-slate-200";
        $("mmFile").className = "py-2 rounded-lg font-medium " + (file ? on : off);
        $("mmText").className = "py-2 rounded-lg font-medium " + (file ? off : on);
        $("mePanelFile").classList.toggle("hidden", !file);
        $("mePanelText").classList.toggle("hidden", file);
        $("mmHint").innerText = file
          ? "File disimpan utuh seperti aslinya. Gambar hanya bisa disimpan di mode ini."
          : "Teks bisa diedit. Ubah ke File untuk menambah file dan gambar.";
        $("meFileList").innerHTML =
          mDraft.files
            .map(
              (f, i) =>
                `<div class="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"><span class="text-[10px] font-semibold text-slate-400 uppercase tracking-wide w-8 shrink-0">${isImg(f) ? "Img" : "PDF"}</span><span class="flex-grow min-w-0 truncate">${esc(f.name)}${f.blob ? "" : ' <span class="text-rose-500">(hilang)</span>'}</span><span class="text-slate-400 whitespace-nowrap">${fmtSize(f.size)}</span><button onclick="removeMateriFile(${i})" class="text-slate-400 hover:text-rose-600" aria-label="Hapus file">\u2715</button></div>`,
            )
            .join("") || '<p class="text-slate-400 italic">Belum ada file.</p>';
      }
      function removeMateriFile(i) {
        mDraft.files.splice(i, 1);
        renderMEdit();
      }
      function handleMateriFiles(e) {
        Array.from(e.target.files).forEach((f) => {
          const ok = isImg(f) || isPdf(f) || f.type === "text/plain" || /\.txt$/i.test(f.name);
          if (!ok) {
            showToast("Format tidak didukung: " + f.name + ". Gunakan PDF, TXT, atau gambar.", true);
            return;
          }
          if (f.size > 20 * 1048576) {
            showToast(f.name + " lebih dari 20 MB.", true);
            return;
          }
          mDraft.files.push({
            id: "fl_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7),
            name: f.name,
            type: f.type || (/\.pdf$/i.test(f.name) ? "application/pdf" : "text/plain"),
            size: f.size,
            blob: f,
            isNew: true,
          });
        });
        e.target.value = "";
        renderMEdit();
      }
      async function setMateriMode(mode) {
        if (!mDraft || mDraft.loading || mDraft.mode === mode) return;
        if (mode === "text") {
          const imgs = mDraft.files.filter(isImg).length, docs = mDraft.files.filter((f) => !isImg(f) && f.blob);
          if (
            imgs &&
            !(await askConfirm(imgs + " gambar tidak bisa dijadikan teks dan akan dihapus saat materi disimpan. Lanjutkan?", "Lanjutkan", true))
          )
            return;
          showToast("Mengubah file menjadi teks...");
          try {
            const parts = [];
            for (const f of docs) {
              const t = await readTextOrPdf(new File([f.blob], f.name, { type: f.type }));
              if (!t.trim()) throw new Error("Tidak ada teks yang terbaca dari " + f.name + " (mungkin PDF scan).");
              parts.push(t);
            }
            const names = docs.map((f) => f.name);
            mDraft.text = parts.length > 1 ? parts.map((t, i) => "# " + names[i] + "\n" + t).join("\n\n") : parts[0] || "";
          } catch (err) {
            showToast(err.message || "Gagal mengubah ke teks.", true);
            return;
          }
          hideToast();
          mDraft.files = [];
          mDraft.mode = "text";
          $("materiContentInput").value = mDraft.text;
        } else {
          const text = $("materiContentInput").value;
          mDraft.files = [];
          if (text.trim()) {
            const name = ($("materiTitleInput").value.trim() || "materi").replace(/[\\/:*?"<>|]+/g, "_") + ".txt";
            const blob = new Blob([text], { type: "text/plain" });
            mDraft.files.push({
              id: "fl_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7),
              name, type: "text/plain", size: blob.size, blob, isNew: true,
            });
          }
          mDraft.text = "";
          mDraft.mode = "file";
        }
        renderMEdit();
      }
      async function tidyMateri() {
        const ta = $("materiContentInput");
        if (!ta.value.trim()) return;
        if (!(await askConfirm("Baris yang terpotong akan disambung menjadi paragraf. Judul (#) dan poin (-) tetap terpisah. Lanjutkan?", "Sambung"))) return;
        ta.value = reflowText(ta.value).join("\n\n");
      }
      async function handleMateriUpload(e) {
        const f = e.target.files[0];
        if (!f) return;
        try {
          showToast("Membaca file...");
          const t = (await readTextOrPdf(f)).trim(), ta = $("materiContentInput");
          if (!t) throw new Error("Tidak ada teks yang terbaca dari file ini (mungkin PDF scan).");
          const had = ta.value.trim();
          // materi yang sudah berisi: teks dari file ditambahkan di bagian bawah, bukan menimpa
          ta.value = had ? ta.value.replace(/\s+$/, "") + "\n\n" + t : t;
          showToast(had ? "Teks dari file ditambahkan di bagian bawah." : "Teks dari file dimuat.");
        } catch (err) {
          showToast(err.message, true);
        }
        if (!$("materiTitleInput").value.trim()) $("materiTitleInput").value = f.name.replace(/\.[^.]+$/, "");
        e.target.value = "";
      }
      async function saveMateriEdit() {
        if (!mDraft) return;
        if (mDraft.loading) { showToast("File masih dimuat, coba lagi sebentar.", true); return; }
        const title = $("materiTitleInput").value.trim(), fileMode = mDraft.mode === "file";
        const content = fileMode ? "" : $("materiContentInput").value.trim();
        if (!title) { showToast("Judul materi wajib diisi.", true); return; }
        if (fileMode && !mDraft.files.length) { showToast("Tambahkan minimal satu file.", true); return; }
        if (!fileMode && !content) { showToast("Isi materi wajib diisi.", true); return; }
        if (fileMode && mDraft.files.some((f) => !f.blob && f.isNew)) {
          showToast("Ada file yang tidak terbaca. Hapus lalu tambahkan lagi.", true);
          return;
        }
        const f =
          (materiEditId && materiData.folders.find((x) => x.items.some((i) => i.id === materiEditId))) ||
          materiData.folders.find((x) => x.id === materiFolderId);
        if (!f) { showToast("Buka sebuah folder dulu untuk menambah materi.", true); return; }
        try {
          const keep = new Set(fileMode ? mDraft.files.map((x) => x.id) : []);
          if (fileMode) for (const x of mDraft.files) if (x.isNew) await idbPut(x.id, x.blob);
          for (const oid of mDraft.origIds) if (!keep.has(oid)) await idbDel(oid);
        } catch (err) {
          showToast("File gagal disimpan (penyimpanan browser tidak tersedia atau penuh).", true);
          return;
        }
        const files = fileMode ? mDraft.files.map(({ id, name, type, size }) => ({ id, name, type, size })) : [];
        const m = materiEditId ? f.items.find((x) => x.id === materiEditId) : null;
        if (m) Object.assign(m, { title, content, mode: mDraft.mode, files, updated: Date.now() });
        else f.items.unshift({ id: "m_" + Date.now(), title, content, mode: mDraft.mode, files, updated: Date.now() });
        saveMateri();
        closeMateriEdit();
        renderMateri();
      }

