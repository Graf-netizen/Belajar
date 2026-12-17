      // ===== Pasang sebagai aplikasi (PWA) =====
      let deferredInstall = null;
      const isStandalone = () => (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true;
      const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
      function paintInstall() {
        const w = $("installWrap");
        if (w) w.classList.toggle("hidden", isStandalone());
      }
      window.addEventListener("beforeinstallprompt", (e) => {
        e.preventDefault();
        deferredInstall = e;
        paintInstall();
      });
      window.addEventListener("appinstalled", () => {
        deferredInstall = null;
        paintInstall();
        try { showToast("Aplikasi terpasang. Cari ikonnya di layar utama."); } catch (e) {}
      });
      async function installApp() {
        const help = $("installHelp");
        if (deferredInstall) {
          try {
            deferredInstall.prompt();
            await deferredInstall.userChoice;
          } catch (e) {}
          deferredInstall = null;
          help.classList.add("hidden");
          return;
        }
        help.innerText = isIOS()
          ? "Di Safari, ketuk tombol Bagikan (kotak dengan panah ke atas), lalu pilih “Tambah ke Layar Utama”."
          : /^https?:$/.test(location.protocol)
            ? "Buka menu browser (⋮ atau ⋯), lalu pilih “Pasang aplikasi” atau “Tambahkan ke layar utama”. Bila pilihan itu tidak ada, muat ulang halaman lalu coba lagi."
            : "Pemasangan hanya bisa dilakukan saat halaman dibuka lewat alamat web (https), bukan dari file di perangkat.";
        help.classList.toggle("hidden");
      }
      document.addEventListener("DOMContentLoaded", paintInstall);
      if (window.matchMedia) {
        try { matchMedia("(display-mode: standalone)").addEventListener("change", paintInstall); } catch (e) {}
      }


      // ===== Penampil halaman materi (satu halaman memenuhi layar, geser untuk pindah) =====
      let pvIdx = 0, pvZoom = 1, pvTok = 0, pvStart = null, pvLastTap = null;
      const pvOpen = () => !$("pageViewer").classList.contains("hidden");
      function pvRegister(entry, el) {
        entry.i = readPages.length;
        readPages.push(entry);
        el.addEventListener("click", () => openPageViewer(entry.i));
      }
      function openPageViewer(i) {
        pvIdx = Math.max(0, Math.min(i, readPages.length - 1));
        pvZoom = 1;
        $("pageViewer").classList.remove("hidden");
        renderPv(true);
      }
      function closePageViewer() {
        pvTok++;
        const v = $("pageViewer");
        if (!v || v.classList.contains("hidden")) return;
        v.classList.add("hidden");
        const cv = $("pvCanvas");
        try { if (cv._task) cv._task.cancel(); } catch (e) {}
        $("pvImg").removeAttribute("src");
      }
      function pvGo(d) {
        const n = pvIdx + d;
        if (n < 0 || n >= readPages.length) return;
        pvIdx = n;
        pvZoom = 1;
        renderPv(true);
      }
      async function renderPv(animate) {
        const tok = ++pvTok, pg = readPages[pvIdx];
        if (!pg) return;
        $("pvCount").innerText = pvIdx + 1 + " / " + readPages.length;
        $("pvPrev").style.visibility = pvIdx > 0 ? "visible" : "hidden";
        $("pvNext").style.visibility = pvIdx < readPages.length - 1 ? "visible" : "hidden";
        const stage = $("pvStage"), cv = $("pvCanvas"), im = $("pvImg");
        stage.style.overflow = pvZoom > 1 ? "auto" : "hidden";
        stage.style.touchAction = pvZoom > 1 ? "auto" : "none";
        const W = Math.max(50, stage.clientWidth - 8), H = Math.max(50, stage.clientHeight - 8);
        const shown = pg.t === "img" ? im : cv, other = pg.t === "img" ? cv : im;
        other.classList.add("hidden");
        try { if (cv._task) cv._task.cancel(); } catch (e) {}
        if (animate) { shown.classList.remove("q-in"); void shown.offsetWidth; shown.classList.add("q-in"); }
        try {
          if (pg.t === "img") {
            if (im.getAttribute("src") !== pg.url) {
              await new Promise((res) => { im.onload = res; im.onerror = res; im.src = pg.url; });
            }
            if (tok !== pvTok) return;
            const nw = im.naturalWidth || W, nh = im.naturalHeight || H, f = Math.min(W / nw, H / nh);
            im.style.width = nw * f * pvZoom + "px";
            im.style.height = nh * f * pvZoom + "px";
            im.classList.remove("hidden");
          } else {
            const page = await pg.pdf.getPage(pg.n);
            if (tok !== pvTok) return;
            const v1 = page.getViewport({ scale: 1 }), f = Math.min(W / v1.width, H / v1.height);
            let sc = f * pvZoom * Math.min(window.devicePixelRatio || 1, 3);
            sc = Math.min(sc, 4096 / v1.width, 4096 / v1.height);
            const vp = page.getViewport({ scale: sc });
            cv.width = vp.width;
            cv.height = vp.height;
            cv.style.width = v1.width * f * pvZoom + "px";
            cv.style.height = v1.height * f * pvZoom + "px";
            cv.classList.remove("hidden");
            const task = page.render({ canvasContext: cv.getContext("2d"), viewport: vp });
            cv._task = task;
            await task.promise.catch(() => {});
          }
          if (pvZoom > 1 && tok === pvTok) {
            stage.scrollLeft = (stage.scrollWidth - stage.clientWidth) / 2;
            stage.scrollTop = (stage.scrollHeight - stage.clientHeight) / 2;
          }
        } catch (err) {
          if (tok === pvTok) showToast("Halaman tidak bisa ditampilkan.", true);
        }
      }
      (function bindPageViewer() {
        const stage = $("pvStage");
        stage.addEventListener("pointerdown", (e) => { pvStart = pvZoom > 1 ? null : { x: e.clientX, y: e.clientY }; });
        stage.addEventListener("pointercancel", () => { pvStart = null; });
        stage.addEventListener("pointerup", (e) => {
          const st = pvStart;
          pvStart = null;
          const now = Date.now();
          const dx = st ? e.clientX - st.x : 0, dy = st ? e.clientY - st.y : 0;
          if (st && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.4) { pvLastTap = null; pvGo(dx < 0 ? 1 : -1); return; }
          // ketuk dua kali: perbesar / kembali pas layar
          if (Math.abs(dx) < 10 && Math.abs(dy) < 10 && !e.target.closest(".pv-nav")) {
            if (pvLastTap && now - pvLastTap < 320) { pvLastTap = null; pvZoom = pvZoom > 1 ? 1 : 2.5; renderPv(false); }
            else pvLastTap = now;
          }
        });
        document.addEventListener("keydown", (e) => {
          if (!pvOpen()) return;
          if (e.key === "Escape") { e.stopImmediatePropagation(); e.preventDefault(); closePageViewer(); }
          else if (e.key === "ArrowRight" || e.key === "PageDown") { e.stopImmediatePropagation(); e.preventDefault(); pvGo(1); }
          else if (e.key === "ArrowLeft" || e.key === "PageUp") { e.stopImmediatePropagation(); e.preventDefault(); pvGo(-1); }
        }, true);
        let rt = null;
        window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { if (pvOpen()) renderPv(false); }, 150); });
      })();


      // ===== Ubah isi materi: tambah, ubah, atau hapus bagian teks (isi materi teks dan catatan pada materi file) =====
      let materiManage = false, materiReadId = null;
      const mKey = (m) => (m.mode === "file" ? "note" : "content");
      const mBlocks = (t) => String(t || "").split(/\n{2,}/).map((x) => x.trim()).filter(Boolean);
      const ICON = {
        edit: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
        plus: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
        trash: '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg>',
      };
      function paintManageBtn() {
        const b = $("materiManageBtn");
        b.className = "px-4 py-2 text-xs font-semibold rounded-lg flex items-center gap-1.5 " + (materiManage ? "bg-indigo-600 text-white hover:bg-indigo-700" : "bg-slate-100 text-slate-700 hover:bg-slate-200");
        b.innerHTML = materiManage ? "Selesai" : ICON.edit + "Ubah isi";
      }
      function renderMateriText(m) {
        const file = m.mode === "file", box = file ? $("materiNoteBox") : $("materiReadBody");
        if (!box) return;
        const body = $("materiReadBody"), top = body.scrollTop, blocks = mBlocks(m[mKey(m)]);
        if (file) box.className = blocks.length || materiManage ? "border-t border-slate-200 pt-4" : "";
        const btn = "flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium ";
        let html = "";
        if (materiManage)
          html += '<div class="mb-3 rounded-xl bg-indigo-50 text-indigo-700 text-xs px-3 py-2.5 leading-relaxed"><b>Mode ubah isi.</b> Teks dibagi per bagian. Pakai <b>Ubah</b> untuk mengganti, <b>Hapus</b> untuk membuang, atau <b>Sisipkan</b> untuk menambah teks baru di bawah bagian itu. Tekan <b>Selesai</b> bila sudah.</div>';
        if (file && (blocks.length || materiManage)) html += '<div class="text-xs font-semibold text-slate-500 mb-2">Catatan tambahan</div>';
        html += blocks
          .map((b, i) => materiManage
            ? `<div class="mblk mb-3 border border-slate-200 rounded-xl p-3" data-i="${i}"><div class="text-[11px] font-semibold text-slate-400 mb-1.5">Bagian ${i + 1}</div><div class="mblk-view">${fmtMateri(b)}</div><div class="flex gap-2 mt-3"><button type="button" onclick="mBlkEdit(${i})" class="${btn}bg-slate-100 text-slate-700 hover:bg-slate-200">${ICON.edit}Ubah</button><button type="button" onclick="mBlkAdd(${i + 1})" class="${btn}bg-slate-100 text-slate-700 hover:bg-slate-200">${ICON.plus}Sisipkan</button><button type="button" onclick="mBlkDel(${i})" class="${btn}bg-rose-100 text-rose-700 hover:bg-rose-200">${ICON.trash}Hapus</button></div></div>`
            : `<div class="mblk mb-3" data-i="${i}"><div class="mblk-view">${fmtMateri(b)}</div></div>`)
          .join("");
        if (materiManage) {
          if (!blocks.length) html += `<p class="text-xs text-slate-400 italic mb-3">${file ? "Belum ada catatan." : "Materi masih kosong."}</p>`;
          html += `<button type="button" id="mBlkNewBtn" onclick="mBlkAdd(${blocks.length})" class="w-full flex items-center justify-center gap-1.5 py-2.5 border border-indigo-300 rounded-xl text-xs font-semibold text-indigo-600 hover:bg-indigo-50">${ICON.plus}${file ? "Tambah catatan" : "Tambah teks di akhir"}</button>`;
        }
        box.innerHTML = html;
        typeset(box);
        body.scrollTop = top;
      }
      function toggleMateriManage() {
        const m = findMateri(materiReadId);
        if (!m) return;
        materiManage = !materiManage;
        paintManageBtn();
        renderMateriText(m);
      }
      function mBlkSave(m, blocks) {
        const key = mKey(m), v = blocks.join("\n\n");
        if (v) m[key] = v;
        else if (m.mode === "file") delete m.note;
        else m[key] = "";
        m.updated = Date.now();
        saveMateri();
        renderMateri();
        renderMateriText(m);
      }
      const mBlkEditor = (label, initial, onSave) => `<div class="text-xs font-semibold text-slate-600 mb-1.5">${label}</div><textarea id="mBlkTa" rows="6" class="w-full p-2.5 border border-slate-300 rounded-lg text-sm bg-white" placeholder="Tulis teks di sini...">${esc(initial)}</textarea><p class="text-[11px] text-slate-400 mt-1 leading-relaxed">Judul: awali baris dengan #. Poin: awali dengan -. Baris kosong memisahkan bagian.</p><div class="flex gap-2 mt-2.5"><button type="button" onclick="renderMateriText(findMateri(materiReadId))" class="flex-1 py-2 rounded-lg text-xs font-medium bg-slate-100 text-slate-700 hover:bg-slate-200">Batal</button><button type="button" onclick="${onSave}" class="flex-1 py-2 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white">Simpan</button></div>`;
      function mBlkEdit(i) {
        const m = findMateri(materiReadId);
        if (!m) return;
        const el = $("materiReadModal").querySelector('.mblk[data-i="' + i + '"]');
        if (!el) return;
        el.innerHTML = mBlkEditor("Ubah Bagian " + (i + 1), mBlocks(m[mKey(m)])[i] || "", `mBlkCommit(${i}, 1)`);
        $("mBlkTa").focus();
      }
      function mBlkAdd(at) {
        const m = findMateri(materiReadId);
        if (!m) return;
        const box = m.mode === "file" ? $("materiNoteBox") : $("materiReadBody"), old = box.querySelector("#mBlkNew");
        if (old) old.remove();
        const wrap = document.createElement("div");
        wrap.id = "mBlkNew";
        wrap.className = "mb-3 border-2 border-indigo-300 rounded-xl p-3";
        wrap.innerHTML = mBlkEditor("Teks baru (akan jadi Bagian " + (at + 1) + ")", "", `mBlkCommit(${at}, 0)`);
        const ref = box.querySelector('.mblk[data-i="' + at + '"]') || box.querySelector("#mBlkNewBtn");
        box.insertBefore(wrap, ref);
        $("mBlkTa").focus();
        wrap.scrollIntoView({ block: "nearest" });
      }
      function mBlkCommit(i, replaceCount) {
        const m = findMateri(materiReadId);
        if (!m) return;
        const parts = mBlocks($("mBlkTa").value), blocks = mBlocks(m[mKey(m)]);
        if (!parts.length && !replaceCount) { showToast("Teks masih kosong. Tulis sesuatu atau tekan Batal.", true); return; }
        blocks.splice(i, replaceCount, ...parts);
        if (!blocks.length && m.mode !== "file") { showToast("Materi teks tidak boleh kosong. Hapus materinya bila sudah tidak dipakai.", true); return; }
        mBlkSave(m, blocks);
        showToast(replaceCount ? "Bagian diperbarui." : "Teks ditambahkan.");
      }
      async function mBlkDel(i) {
        const m = findMateri(materiReadId);
        if (!m) return;
        const blocks = mBlocks(m[mKey(m)]);
        if (blocks.length <= 1 && m.mode !== "file") { showToast("Ini satu-satunya bagian teks. Hapus materinya bila sudah tidak dipakai.", true); return; }
        const prev = blocks[i].replace(/\s+/g, " ").slice(0, 80);
        if (!(await askConfirm("Hapus Bagian " + (i + 1) + "?\n\n\u201c" + prev + (blocks[i].length > 80 ? "…" : "") + "\u201d", "Hapus", true))) return;
        blocks.splice(i, 1);
        mBlkSave(m, blocks);
        showToast("Bagian dihapus.");
      }


      // ===== Tambah file / teks-dari-file ke materi yang sudah ada =====
      let materiQuickId = null;
      async function handleMateriAddFile(e) {
        const f = e.target.files[0];
        e.target.value = "";
        if (!f) return;
        try {
          showToast("Membaca file...");
          const t = (await readTextOrPdf(f)).trim();
          if (!t) throw new Error("Tidak ada teks yang terbaca dari file ini (mungkin PDF scan).");
          const ta = $("materiAddInput");
          ta.value = ta.value.trim() ? ta.value.replace(/\s+$/, "") + "\n\n" + t : t;
          showToast("Teks dari file dimasukkan ke kotak. Periksa lalu tekan Tambahkan.");
        } catch (err) {
          showToast(err.message || "Gagal membaca file.", true);
        }
      }
      function openMateriAddFile(id) {
        materiQuickId = id;
        $("materiQuickFile").click();
      }
      async function handleMateriQuickFile(e) {
        const m = findMateri(materiQuickId), files = Array.from(e.target.files);
        e.target.value = "";
        if (!m || !files.length) return;
        const added = [];
        let failed = "";
        for (const f of files) {
          if (!(isImg(f) || isPdf(f) || f.type === "text/plain" || /\.txt$/i.test(f.name))) { failed = "Format tidak didukung: " + f.name + ". Gunakan PDF, TXT, atau gambar."; continue; }
          if (f.size > 20 * 1048576) { failed = f.name + " lebih dari 20 MB."; continue; }
          const id = "fl_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7);
          try {
            await idbPut(id, f);
          } catch (err) {
            failed = "File gagal disimpan (penyimpanan browser tidak tersedia atau penuh).";
            break;
          }
          added.push({ id, name: f.name, type: f.type || (/\.pdf$/i.test(f.name) ? "application/pdf" : "text/plain"), size: f.size });
        }
        if (added.length) {
          m.files = (m.files || []).concat(added);
          m.updated = Date.now();
          saveMateri();
          renderMateri();
          if (!$("materiReadModal").classList.contains("hidden") && materiReadId === m.id) openMateriRead(m.id, true);
        }
        if (failed) showToast(failed, true);
        else if (added.length) showToast(added.length + " file ditambahkan ke materi.");
      }


      // ===== Kerjakan ulang soal salah dari Riwayat =====
      function histMissedQuestions(x) {
        const pool = (typeof questionsData !== "undefined" && questionsData[x.subject]) || [];
        const names = new Set((x.packages || []).map((p) => String(p).replace(/ \(Ulangi\)$/, "")));
        const ids = new Set(Array.isArray(x.pkgIds) ? x.pkgIds : []);
        const inPkg = (q) => ids.has(q.packageId || q.id) || names.has(q.packageName || "Soal Demo");
        const txt = (q) => String(q.question || "").slice(0, 240);
        const used = new Set(), found = [];
        let missing = 0;
        (x.detail || []).filter((d) => d.s !== "Benar").forEach((d) => {
          const q =
            (d.id && pool.find((c) => !used.has(c) && c.id === d.id)) ||
            pool.find((c) => !used.has(c) && inPkg(c) && txt(c) === d.q) ||
            pool.find((c) => !used.has(c) && txt(c) === d.q);
          if (q) { used.add(q); found.push(q); } else missing++;
        });
        return { found, missing };
      }
      function retryFromHistory(id) {
        const x = histById(id);
        if (!x || !Array.isArray(x.detail)) return;
        const { found, missing } = histMissedQuestions(x);
        if (!found.length) {
          showToast(missing ? "Soal-soal itu sudah tidak ada (paketnya dihapus atau diubah)." : "Tidak ada soal salah atau kosong pada riwayat ini.", true);
          return;
        }
        currentSubject = x.subject;
        currentQuestions = found.slice();
        let mins = x.minutes > 0 ? Math.max(1, Math.ceil((x.minutes * found.length) / (x.total || found.length))) : 0;
        isRetry = true;
        examMode = x.mode === "ujian" ? "ujian" : "belajar";
        if (examMode === "ujian" && !mins) mins = Math.max(1, found.length);
        setupExam(mins);
        lockExamEnv();
        enterExamUI();
        showToast("Mengulang " + found.length + " soal yang salah atau kosong" + (mins ? " · " + mins + " menit" : "") + (missing ? " (" + missing + " soal tidak ditemukan)" : ""));
      }

