      // ===== Langkah-langkah tambah paket =====
      let mgStep = 1;
      function paintMgSteps() {
        document.querySelectorAll("#mgSteps li[data-s]").forEach((li) => {
          const n = +li.dataset.s, d = li.querySelector(".mg-dot");
          d.className = "mg-dot w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center " +
            (n < mgStep ? "bg-emerald-500 text-white" : n === mgStep ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-400");
          d.innerText = n < mgStep ? "✓" : n;
          li.classList.toggle("text-slate-400", n > mgStep);
        });
        $("mgStepLbl").innerText = "Langkah " + mgStep + " dari 3";
        [1, 2, 3].forEach((n) => $("mgStep" + n).classList.toggle("hidden", n !== mgStep));
        $("mgBackBtn").classList.toggle("hidden", mgStep === 1);
        $("mgNextBtn").classList.toggle("hidden", mgStep === 3);
        $("mgSaveBtn").classList.toggle("hidden", mgStep !== 3);
        if (mgStep === 3) renderMgSummary();
      }
      function setMgStep(n) {
        mgStep = n;
        paintMgSteps();
      }
      function mgStepGo(d) {
        if (d > 0 && mgStep === 2) {
          if (!normalizeImportedText($("soalTextInput").value)) { showToast("Pilih file soal terlebih dahulu (File 2).", true); return; }
          if (stimMode === "file" && !pendingStimFiles.length) { showToast("Pilih file stimulus (PDF atau gambar) terlebih dahulu.", true); return; }
        }
        setMgStep(Math.max(1, Math.min(3, mgStep + d)));
        $("mgSteps").scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
      function renderMgSummary() {
        const box = $("mgSummary");
        if (!box || mgStep !== 3) return;
        const soalFile = $("soalFileInput").files[0], typed = $("packageNameInput").value.trim();
        const name = typed || (soalFile ? soalFile.name.replace(/\.[^.]+$/, "") : "otomatis");
        const nSoal = splitQuestionBlocks(normalizeImportedText($("soalTextInput").value)).length;
        const stim = stimMode === "file"
          ? "File · " + pendingStimFiles.length + " berkas (" + pendingStimFiles.reduce((a, x) => a + x.pages, 0) + " halaman)"
          : $("stimulusTextInput").value.trim()
            ? (() => {
                const se = splitStimuliEx($("stimulusTextInput").value);
                return "Teks · " + se.length + " stimulus terdeteksi" + (se.length && se.every((x) => x.from != null) ? " · dipasangkan lewat nomor soal" : "");
              })()
            : "Teks · kosong (tanpa stimulus)";
        const row = (k, v) => `<div class="flex justify-between gap-3"><span class="text-slate-400">${k}</span><span class="font-medium text-right">${esc(v)}</span></div>`;
        box.innerHTML =
          row("Mata pelajaran", SUBJECT_NAME[$("targetSubject").value] || "") + row("Nama paket", name) + row("Stimulus", stim) +
          row("Soal terdeteksi", nSoal ? nSoal + " soal" : "belum ada");
      }
      function toggleRawEdit(force) {
        const box = $("rawEditBox");
        const on = force === undefined ? box.classList.contains("hidden") : force;
        box.classList.toggle("hidden", !on);
        $("rawEditBtn").innerText = on ? "Tutup Ubah Soal" : "Ubah Soal";
        if (on) $("rawStimWrap").classList.toggle("hidden", stimMode === "file");
      }
      function setStimMode(m) {
        stimMode = m;
        if (m === "file") srcMode = "split"; // file gabungan hanya untuk stimulus berbentuk teks
        paintStimMode();
        paintSrcMode();
      }
      const STIM_HINT = {
        "indo-teks": "File stimulus (PDF/TXT) dibaca menjadi teks. Cocok untuk wacana bacaan. PDF scan/foto tidak bisa dibaca.",
        "indo-file": "File (PDF atau gambar) disimpan apa adanya dan terbuka otomatis saat ujian. 1 stimulus = 1 halaman PDF (atau 1 gambar). PDF scan pun bisa. Jumlah halaman harus sama dengan jumlah stimulus.",
        "mtk-teks": "Matematika · Teks: cocok untuk cerita pendek dengan rumus sederhana. Tulis rumus dengan LaTeX ($...$) sebagai teks biasa. Gambar, grafik, dan tabel tidak ikut terbaca.",
        "mtk-file": "Matematika · File: cocok bila stimulus memuat grafik, tabel, bangun datar, atau rumus bersusun. 1 halaman = 1 stimulus, tiap 3 soal memakai 1 halaman. Soal (File 2) tetap berupa teks dengan rumus LaTeX ($...$). Beri label “Gambar 1” / “Tabel 1” di halaman agar soal bisa merujuknya.",
      };
      function paintStimMode() {
        if (!$("stimModeTeks")) return;
        const on = "border-indigo-600 bg-indigo-50 text-indigo-900", off = "border-slate-300 bg-white hover:bg-slate-50";
        [["teks", "stimModeTeks"], ["file", "stimModeFile"]].forEach(([m, id]) => {
          const b = $(id);
          b.className = "text-left p-3 border rounded-lg transition " + (stimMode === m ? on : off);
          b.setAttribute("aria-checked", String(stimMode === m));
        });
        $("stimTextBox").classList.toggle("hidden", stimMode !== "teks" || srcMode === "combined");
        $("srcModeBox").classList.toggle("hidden", stimMode === "file");
        $("rawStimWrap").classList.toggle("hidden", stimMode === "file");
        $("stimFileBox").classList.toggle("hidden", stimMode !== "file");
        $("stimModeHint").innerText = STIM_HINT[($("targetSubject").value === "mtk" ? "mtk" : "indo") + "-" + stimMode];
      }
      async function countPdfPages(f) {
        if (isImg(f)) return 1;
        if (!window.pdfjsLib) throw new Error("pembaca PDF belum termuat, periksa koneksi internet");
        const pdf = await openPdf(await f.arrayBuffer());
        const n = pdf.numPages;
        try { pdf.destroy(); } catch (e) {}
        return n;
      }
      async function handleStimFiles(e) {
        const st = $("stimFileStatus"), bad = [];
        st.className = "text-slate-500";
        st.innerText = "Membaca file...";
        for (const f of Array.from(e.target.files)) {
          if (!isImg(f) && !isPdf(f)) { bad.push(f.name + " (hanya PDF atau gambar)"); continue; }
          if (pendingStimFiles.some((x) => x.name === f.name && x.size === f.size)) { bad.push(f.name + " (sudah ada di daftar)"); continue; }
          try {
            pendingStimFiles.push({ file: f, name: f.name, type: isPdf(f) ? "application/pdf" : f.type, size: f.size, pages: await countPdfPages(f) });
          } catch (err) {
            bad.push(f.name + " (" + (err && err.message ? err.message : "gagal dibaca") + ")");
          }
        }
        e.target.value = "";
        renderStimFileList();
        if (bad.length) {
          st.className = "text-rose-600";
          st.innerText = "✕ Tidak bisa dipakai: " + bad.join("; ");
        }
      }
      function renderStimFileList() {
        const list = $("stimFileList"), st = $("stimFileStatus");
        list.innerHTML = pendingStimFiles
          .map(
            (x, i) => `<div class="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
      <span class="text-[10px] font-semibold text-slate-400 uppercase tracking-wide w-8 shrink-0">${isImg(x) ? "Img" : "PDF"}</span><span class="flex-grow min-w-0 truncate">${esc(x.name)}</span>
      <span class="text-slate-400 whitespace-nowrap">${x.pages} hal.</span>
      <button onclick="moveStimFile(${i},-1)" class="px-1.5 text-slate-500 hover:text-slate-800" aria-label="Naikkan">↑</button>
      <button onclick="moveStimFile(${i},1)" class="px-1.5 text-slate-500 hover:text-slate-800" aria-label="Turunkan">↓</button>
      <button onclick="removeStimFile(${i})" class="px-1.5 text-rose-600" aria-label="Hapus">✕</button></div>`,
          )
          .join("");
        const total = pendingStimFiles.reduce((a, x) => a + x.pages, 0);
        if (total) {
          st.className = "text-emerald-600";
          st.innerText = "✓ " + total + " stimulus (halaman) siap dipakai. Stimulus 1 = halaman 1, dan seterusnya, sesuai urutan di atas.";
        } else st.innerText = "";
      }
      function moveStimFile(i, d) {
        const j = i + d;
        if (j < 0 || j >= pendingStimFiles.length) return;
        [pendingStimFiles[i], pendingStimFiles[j]] = [pendingStimFiles[j], pendingStimFiles[i]];
        renderStimFileList();
      }
      function removeStimFile(i) {
        pendingStimFiles.splice(i, 1);
        renderStimFileList();
      }

      // --- Penampil stimulus file saat ujian ---
      let stimZoom = 1, stimTok = 0, paintTok = 0, stimCache = {}, stimUrls = [], lastStimKey = null, stimPaintTimer = null, stimTapTimer = null;
      const ZMIN = 0.5, ZMAX = 4;
      function destroyStimPdfs() {
        Object.keys(stimCache).forEach((k) => {
          if (k.startsWith("pdf:")) Promise.resolve(stimCache[k]).then((p) => { try { p.destroy(); } catch (e) {} }).catch(() => {});
        });
      }
      function resetStimViewer() {
        destroyStimPdfs();
        stimUrls.forEach((u) => URL.revokeObjectURL(u));
        stimUrls = [];
        stimCache = {};
        stimTok++;
        paintTok++;
        hideStimFile();
      }
      function hideStimFile() {
        clearTimeout(stimTapTimer);
        lastStimKey = null;
        $("stimulusContainer").classList.remove("stim-file", "stim-full");
        $("stimulusTitle").innerText = "Stimulus / Teks Bacaan";
      }
      function stimBlob(f) {
        if (!stimCache[f.id]) {
          stimCache[f.id] = idbGet(f.id).then((b) => {
            if (!b) throw new Error("File stimulus tidak ditemukan di penyimpanan browser (data situs mungkin terhapus).");
            return b;
          });
          stimCache[f.id].catch(() => { delete stimCache[f.id]; });
        }
        return stimCache[f.id];
      }
      function stimPdf(f) {
        const k = "pdf:" + f.id;
        if (!stimCache[k]) {
          if (!window.pdfjsLib) return Promise.reject(new Error("Pembaca PDF belum termuat. Periksa koneksi internet."));
          stimCache[k] = stimBlob(f).then((b) => b.arrayBuffer()).then(openPdf);
          stimCache[k].catch(() => { delete stimCache[k]; });
          // simpan paling banyak 2 dokumen PDF terbuka; yang paling lama dilepas dari memori
          const open = Object.keys(stimCache).filter((x) => x.startsWith("pdf:"));
          if (open.length > 2) {
            const old = open[0];
            Promise.resolve(stimCache[old]).then((p) => { try { p.destroy(); } catch (e) {} }).catch(() => {});
            delete stimCache[old];
          }
        }
        return stimCache[k];
      }
      function showStimFile(q) {
        const box = $("stimulusContainer"), key = q.packageId + "#" + q.stimPage;
        if (lastStimKey === key && $("stimViewport")) return; // stimulus sama: jangan dimuat ulang (zoom tetap)
        lastStimKey = key;
        clearTimeout(stimTapTimer);
        stimZoom = 1;
        const tok = ++stimTok;
        paintTok++;
        box.classList.add("stim-file");
        box.classList.remove("stim-full");
        box.dataset.has = "1";
        $("stimulusTitle").innerText = "Stimulus " + q.stimPage + " · File";
        const bt = "h-8 rounded-lg bg-slate-100 hover:bg-slate-200 font-medium";
        box.innerHTML = `<div class="flex items-center gap-1.5 mb-2 flex-wrap text-xs shrink-0">
      <button data-z="out" class="w-8 ${bt} text-base font-bold" aria-label="Perkecil">−</button>
      <span id="stimZoomLbl" class="w-12 text-center font-mono">100%</span>
      <button data-z="in" class="w-8 ${bt} text-base font-bold" aria-label="Perbesar">+</button>
      <button data-z="fit" class="px-2.5 ${bt}">Pas</button>
      <span class="flex-grow"></span>
      <button data-z="full" id="stimFullBtn" class="px-2.5 ${bt}">⤢ Layar penuh</button></div>
      <div id="stimViewport" class="stim-viewport overflow-auto border border-slate-200 rounded-lg bg-slate-100 custom-scroll"><div id="stimStage" style="width:100%;margin:0 auto"></div></div>`;
        bindStimViewport($("stimViewport"));
        drawStim(stimPageInfo(q.packageId, q.stimPage), tok);
      }
      async function drawStim(info, tok) {
        const stage = $("stimStage");
        if (!stage) return;
        stage.innerHTML = '<div class="p-8 text-center text-slate-400 text-xs">Membuka file...</div>';
        try {
          if (!info) throw new Error("File stimulus untuk nomor ini tidak ditemukan.");
          const f = info.file;
          if (isImg(f)) {
            const blob = await stimBlob(f);
            let url = stimCache["url:" + f.id];
            if (!url) { url = stimCache["url:" + f.id] = URL.createObjectURL(blob); stimUrls.push(url); }
            if (tok !== stimTok) return;
            stage.innerHTML = `<img src="${url}" alt="Stimulus" draggable="false" style="width:100%;height:auto;display:block;background:#fff" onerror="this.parentNode.innerHTML='<div class=&quot;p-6 text-center text-rose-500 text-xs&quot;>Gambar tidak bisa ditampilkan (format tidak didukung, mis. HEIC). Ubah ke JPG/PNG lalu unggah ulang.</div>'">`;
          } else {
            const pdf = await stimPdf(f), page = await pdf.getPage(info.page);
            if (tok !== stimTok) return;
            const base = page.getViewport({ scale: 1 }), c = document.createElement("canvas");
            c.width = Math.round(base.width);
            c.height = Math.round(base.height);
            c.style.cssText = "width:100%;height:auto;display:block;background:#fff";
            stage.innerHTML = "";
            stage._page = page;
            stage.appendChild(c);
            await paintStimCanvas();
          }
        } catch (err) {
          if (tok !== stimTok) return;
          stage.innerHTML = '<div class="p-6 text-center text-rose-500 text-xs">' + esc(err && err.message ? err.message : "File stimulus gagal dibuka.") + "</div>";
        }
      }
      // Gambar ulang halaman PDF sesuai zoom supaya tetap tajam.
      async function paintStimCanvas() {
        const stage = $("stimStage"), vp = $("stimViewport");
        const page = stage && stage._page, c = stage && stage.querySelector("canvas");
        if (!page || !c || !vp) return;
        const my = ++paintTok;
        if (stage._task) { try { stage._task.cancel(); } catch (e) {} }
        const base = page.getViewport({ scale: 1 }), dpr = Math.min(window.devicePixelRatio || 1, 2);
        let scale = Math.min((vp.clientWidth * stimZoom * dpr) / base.width, 5);
        const maxPx = 16e6;
        if (base.width * base.height * scale * scale > maxPx) scale = Math.sqrt(maxPx / (base.width * base.height));
        const v = page.getViewport({ scale }), off = document.createElement("canvas");
        off.width = Math.round(v.width);
        off.height = Math.round(v.height);
        try {
          const task = page.render({ canvasContext: off.getContext("2d"), viewport: v });
          stage._task = task;
          await task.promise;
        } catch (e) { return; }
        if (my !== paintTok || !c.isConnected) return;
        c.width = off.width;
        c.height = off.height;
        c.getContext("2d").drawImage(off, 0, 0);
      }
      function setStimZoom(z) {
        const vp = $("stimViewport"), stage = $("stimStage");
        if (!vp || !stage) return;
        z = Math.min(ZMAX, Math.max(ZMIN, Math.round(z * 100) / 100));
        if (z === stimZoom) return;
        const cx = (vp.scrollLeft + vp.clientWidth / 2) / (vp.scrollWidth || 1), cy = (vp.scrollTop + vp.clientHeight / 2) / (vp.scrollHeight || 1);
        stimZoom = z;
        stage.style.width = z * 100 + "%";
        vp.scrollLeft = cx * vp.scrollWidth - vp.clientWidth / 2;
        vp.scrollTop = cy * vp.scrollHeight - vp.clientHeight / 2;
        $("stimZoomLbl").innerText = Math.round(z * 100) + "%";
        clearTimeout(stimPaintTimer);
        stimPaintTimer = setTimeout(paintStimCanvas, 160);
      }
      function toggleStimFull(force) {
        const box = $("stimulusContainer");
        const on = force === undefined ? !box.classList.contains("stim-full") : force;
        box.classList.toggle("stim-full", on);
        if (!box.classList.contains("stim-file")) {
          const old = $("stimTextClose");
          if (old) old.remove();
          if (on) {
            box.insertAdjacentHTML("afterbegin", '<button type="button" id="stimTextClose" data-z="full" class="sticky top-0 ml-auto mb-3 px-3 h-8 flex items-center rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-medium shadow-sm">✕ Tutup</button>');
            box.scrollTop = 0;
          }
        }
        const b = $("stimFullBtn");
        if (b) b.innerText = on ? "✕ Tutup layar penuh" : "⤢ Layar penuh";
        setTimeout(paintStimCanvas, 60);
      }
      function bindStimViewport(vp) {
        // Ctrl + roda mouse / cubit di trackpad
        vp.addEventListener("wheel", (e) => {
          if (!e.ctrlKey) return;
          e.preventDefault();
          setStimZoom(stimZoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1));
        }, { passive: false });
        // cubit dua jari di layar sentuh
        let d0 = 0, z0 = 1;
        const dist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
        vp.addEventListener("touchstart", (e) => { if (e.touches.length === 2) { d0 = dist(e.touches); z0 = stimZoom; } }, { passive: true });
        vp.addEventListener("touchmove", (e) => {
          if (e.touches.length === 2 && d0) { e.preventDefault(); setStimZoom((z0 * dist(e.touches)) / d0); }
        }, { passive: false });
        vp.addEventListener("touchend", (e) => { if (e.touches.length < 2) d0 = 0; });
        // geser dengan mouse
        let drag = null;
        vp.addEventListener("pointerdown", (e) => {
          if (e.pointerType !== "mouse" || e.button !== 0) return;
          drag = { x: e.clientX, y: e.clientY, l: vp.scrollLeft, t: vp.scrollTop };
          vp.setPointerCapture(e.pointerId);
          vp.style.cursor = "grabbing";
        });
        vp.addEventListener("pointermove", (e) => {
          if (!drag) return;
          vp.scrollLeft = drag.l - (e.clientX - drag.x);
          vp.scrollTop = drag.t - (e.clientY - drag.y);
        });
        const end = () => { drag = null; vp.style.cursor = ""; };
        vp.addEventListener("pointerup", end);
        vp.addEventListener("pointercancel", end);
        vp.addEventListener("dblclick", () => { clearTimeout(stimTapTimer); setStimZoom(stimZoom > 1.01 ? 1 : 2); });
        // ketuk sekali (bukan geser / cubit / ketuk dua kali) -> buka satu halaman penuh
        let sx = 0, sy = 0, moved = false;
        vp.addEventListener("pointerdown", (e) => { sx = e.clientX; sy = e.clientY; moved = false; });
        vp.addEventListener("pointermove", (e) => { if (Math.hypot(e.clientX - sx, e.clientY - sy) > 6) moved = true; });
        vp.addEventListener("click", () => {
          if (moved || $("stimulusContainer").classList.contains("stim-full")) return;
          clearTimeout(stimTapTimer);
          stimTapTimer = setTimeout(() => toggleStimFull(true), 280);
        });
      }
      $("stimulusContainer").addEventListener("click", (e) => {
        const b = e.target.closest("[data-z]");
        if (!b) {
          const box = $("stimulusContainer");
          // stimulus teks/gambar: ketuk untuk layar penuh (kecuali sedang memilih teks atau menekan tautan)
          if (box.dataset.has === "1" && !box.classList.contains("stim-file") && !box.classList.contains("stim-full") && !e.target.closest("a, button") && !String(window.getSelection && window.getSelection()).trim()) toggleStimFull(true);
          return;
        }
        const a = b.dataset.z;
        if (a === "in") setStimZoom(stimZoom * 1.25);
        else if (a === "out") setStimZoom(stimZoom / 1.25);
        else if (a === "fit") setStimZoom(1);
        else if (a === "full") toggleStimFull();
      });
      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && $("stimulusContainer").classList.contains("stim-full")) toggleStimFull(false);
      });
      window.addEventListener("resize", () => {
        clearTimeout(stimPaintTimer);
        stimPaintTimer = setTimeout(paintStimCanvas, 200);
      });

      function onTargetChange() {
        paintStimMode();
        const ind = $("targetSubject").value !== "mtk";
        document.querySelectorAll(".indo-only").forEach((el) => el.classList.toggle("hidden", !ind));
        document.querySelectorAll(".mtk-only").forEach((el) => el.classList.toggle("hidden", ind));
        const cs = $("customSearch");
        if (cs) cs.value = "";
        renderCustomList();
      }
      // Kelola Soal = halaman penuh (bukan popup)
      // ===== 7. Kelola Soal =====
      function openManage() {
        nav("kelola");
        hideToast();
        hideViews("manageView");
        $("manageView").classList.remove("hidden");
        $("mgEdit").classList.add("hidden");
        $("mgMain").classList.remove("hidden");
        onTargetChange();
      }
      function openManageHelp() {
        onTargetChange();
        $("manageHelpModal").classList.remove("hidden");
      }
      function closeManageHelp() {
        $("manageHelpModal").classList.add("hidden");
      }

      // ===== Prompt AI (per mata pelajaran) =====
      // >>> BISA DIGANTI: DESC_TYPE = deskripsi jenis soal yang dipakai di prompt Bahasa Indonesia. Teks prompt ada di buildAiPrompt: blok if (subject === 'mtk') = prompt MATEMATIKA, blok sesudahnya = prompt BAHASA INDONESIA
      const DESC_TYPE = {
        pg: "Pilihan Ganda, opsi A sampai D, hanya satu jawaban benar",
        pgk: "Pilihan Ganda Kompleks, opsi A sampai E, dua atau lebih jawaban benar",
        bs: "Benar/Salah, berupa satu pernyataan tanpa opsi A-E",
        kat: "Pilihan Ganda Kompleks Kategori, 3-4 pernyataan (A sampai D), tiap pernyataan dikelompokkan ke satu kategori, misalnya Benar/Salah atau Setuju/Tidak Setuju",
      };
      // mode: "teks" = stimulus dikonversi dari file menjadi teks; "file" = stimulus tampil sebagai file (1 halaman = 1 stimulus)
      function buildAiPrompt(subject, mode) {
        const isMtk = subject === "mtk", file = mode === "file";
        const pat = kompPattern(subject), per = pat ? pat.length : isMtk ? MTK_PER_STIMULUS : PER_STIMULUS;
        const polaKu = pat && pat.map((t, i) => "  Soal ke-" + (i + 1) + " dalam tiap stimulus: " + KOMP_DESC[t]).join("\n");
        const noSoal =
          "Nomor soal berurutan dan tidak diulang dari 1: stimulus 1 = nomor 1-" + per + ", stimulus 2 = nomor " + (per + 1) + "-" + 2 * per + ", dan seterusnya.";
        const L = [];

        // >>> BISA DIGANTI: kalimat pembuka prompt
        L.push(
          isMtk
            ? "Buatkan soal latihan Matematika untuk [JENJANG, mis. SMP] dengan topik: [ISI TOPIK]. Jumlah stimulus: [JUMLAH]."
            : "Buatkan soal latihan " + SUBJECT_NAME[subject] + " untuk [JENJANG, mis. SMP] dengan topik: [ISI TOPIK]. Jumlah stimulus: [JUMLAH].",
        );
        L.push(
          file
            ? "Untuk BAGIAN 2 (soal), tulis dalam teks biasa: jangan pakai tabel, huruf tebal/miring, atau markdown lain. Jangan beri kalimat pembuka atau penutup."
            : "Tulis dalam teks biasa: jangan pakai tabel, huruf tebal/miring, atau markdown lain selain tanda ### yang diminta di bawah. Jangan beri kalimat pembuka atau penutup.",
        );
        L.push("", "Hasilkan DUA File pdf pada BAGIAN terpisah:", "");

        // ---------- BAGIAN 1: STIMULUS ----------
        if (file) {
          L.push(
            "=== BAGIAN 1: FILE STIMULUS (DITAMPILKAN SEBAGAI FILE, BUKAN DIBACA SEBAGAI TEKS) ===",
            "- Satu stimulus = tepat SATU halaman PDF. Jumlah halaman sama dengan jumlah stimulus: halaman 1 = Stimulus 1, halaman 2 = Stimulus 2, dan seterusnya. Jangan buat halaman sampul, daftar isi, atau halaman kosong.",
          );
          if (isMtk)
            L.push(
              "- Setiap stimulus adalah konteks berbeda berupa cerita, situasi sehari-hari, atau data. Boleh memuat grafik, tabel, diagram, bangun datar/ruang, atau rumus bersusun, tetapi semuanya harus muat utuh dalam satu halaman.",
              '- Beri label pada setiap objek visual, misalnya "Gambar 1", "Tabel 1", "Grafik 1", supaya soal bisa merujuknya.',
              "- Semua angka, satuan, dan keterangan yang dibutuhkan soal harus terbaca jelas di halaman (panjang sisi, besar sudut, skala dan nama sumbu, nilai pada tabel).",
              "- Rumus di halaman stimulus boleh ditampilkan dengan tampilan rumus biasa (bukan kode LaTeX).",
            );
          else
            L.push(
              "- Setiap stimulus adalah teks wacana yang berbeda (1-3 paragraf) dan harus muat utuh dalam satu halaman. Tabel, infografik, atau gambar pendukung boleh disertakan selama tetap satu halaman.",
            );
          L.push(
            "- Kertas A4 tegak, margin cukup, tulisan tidak terpotong, dan font mudah dibaca di layar HP (minimal 12 pt).",
            '- Tulis judul kecil di bagian atas halaman: "Stimulus 1", "Stimulus 2", dan seterusnya. Jangan beri nomor halaman, header, atau footer.',
            "- File ini ditampilkan apa adanya, jadi tidak perlu penanda ###.",
            "- Jika kamu tidak bisa membuat file PDF, tulis isi tiap halaman stimulus dan pisahkan dengan baris === HALAMAN 1 ===, === HALAMAN 2 ===, dst., supaya saya bisa menempelkannya ke dokumen dan mengekspornya menjadi PDF (satu stimulus per halaman).",
          );
        } else if (isMtk) {
          L.push(
            "=== BAGIAN 1: STIMULUS (DIKONVERSI MENJADI TEKS) ===",
            "- Setiap stimulus adalah konteks berbeda berupa cerita, situasi sehari-hari, atau data (1-2 paragraf).",
            "- Awali tiap stimulus dengan satu baris penanda: ### Stimulus 1, ### Stimulus 2, dan seterusnya.",
            '- Stimulus hanya berupa teks, tanpa gambar. Jika soal membutuhkan gambar, grafik, atau tabel, uraikan dengan kata dan angka yang lengkap, misalnya "Segitiga ABC siku-siku di B dengan AB = $6$ cm dan BC = $8$ cm". Tabel ditulis sebagai baris teks biasa dengan pemisah " | ".',
            "- File harus berisi teks yang bisa disorot (bukan gambar atau hasil scan), karena akan dikonversi menjadi teks.",
          );
        } else {
          L.push(
            "=== BAGIAN 1: STIMULUS (DIKONVERSI MENJADI TEKS) ===",
            "- Setiap stimulus adalah teks wacana yang berbeda (1-3 paragraf).",
            "- Awali tiap stimulus dengan satu baris penanda: ### Stimulus 1, ### Stimulus 2, dan seterusnya.",
            "- File harus berisi teks yang bisa disorot (bukan gambar atau hasil scan), karena akan dikonversi menjadi teks.",
          );
        }
        L.push("");

        // ---------- BAGIAN 2: SOAL ----------
        if (isMtk) {
          L.push(
            "=== BAGIAN 2: SOAL ===",
            "- Tiap stimulus memiliki tepat " + per + " soal. " + noSoal,
            ...(pat ? ["- Jenis soal di setiap stimulus, urutannya wajib seperti ini:", polaKu] : [
            "- Ketiga soal di tiap stimulus harus berjenis berbeda:",
            "  a. Pilihan Ganda: opsi A sampai D, hanya satu jawaban benar.",
            "  b. Pilihan Ganda Kompleks: opsi A sampai E, dua atau lebih jawaban benar.",
            "  c. Pilihan Ganda Kompleks Kategori: 3-4 pernyataan (A, B, C, D), tiap pernyataan dikelompokkan ke satu kategori, misalnya Benar/Salah atau Setuju/Tidak Setuju.",
            "- Acak urutan ketiga jenis itu antar stimulus. Jangan selalu menaruh Pilihan Ganda di nomor pertama.",
            ]),
            file
              ? '- Semua soal harus bisa dijawab dari halaman stimulusnya dan punya jawaban yang pasti. Soal boleh merujuk label di stimulus (misalnya "Berdasarkan Tabel 1 pada stimulus ..."); jangan menulis ulang data stimulus yang panjang di dalam soal.'
              : "- Semua soal harus bisa dijawab dari teks stimulusnya dan punya jawaban yang pasti. Semua angka yang dibutuhkan harus tertulis di stimulus atau di soal.",
            "- Hitung ulang setiap soal sebelum menulis kunci, kunci harus benar. Jika jawaban dibulatkan, tulis aturan pembulatannya di pertanyaan. Tulis satuan dengan jelas (cm, m², Rp, dst.).",
            "- Opsi pengecoh berasal dari kesalahan hitung yang umum (salah rumus, salah tanda, lupa satuan), bukan angka asal.",
            "- Pembahasan berisi langkah hitung singkat, bukan hanya jawaban akhir.",
            "- Clue wajib ada di setiap soal: satu kalimat petunjuk yang mengarahkan cara berpikir (misalnya konsep atau rumus yang perlu diingat) tanpa menyebut huruf kunci atau hasil akhir. Tulis Clue di baris tersendiri setelah Kunci dan sebelum Pembahasan.",
            "",
            file
              ? 'Penulisan rumus di BAGIAN 2 (soal): tulis semua rumus dan bentuk aljabar dengan LaTeX di antara tanda dolar, misalnya $x^2 + 3x$, $\\frac{a}{b}$, $\\sqrt{16}$, $2 \\times 5$. Rumus boleh dipakai di pertanyaan, opsi, dan pembahasan. Untuk mata uang tulis "Rp", jangan pakai tanda dolar.'
              : 'Penulisan rumus (di stimulus dan soal): tulis semua rumus dan bentuk aljabar dengan LaTeX di antara tanda dolar, misalnya $x^2 + 3x$, $\\frac{a}{b}$, $\\sqrt{16}$, $2 \\times 5$. Tulis LaTeX apa adanya sebagai teks biasa, jangan diubah menjadi rumus visual atau objek persamaan, agar tetap terbaca saat PDF dikonversi menjadi teks. Rumus boleh dipakai di stimulus, pertanyaan, opsi, dan pembahasan. Untuk mata uang tulis "Rp", jangan pakai tanda dolar.',
            "",
            'Format Pilihan Ganda dan Pilihan Ganda Kompleks (nomor di awal baris, ditulis "angka titik spasi"):',
            "1. Teks pertanyaan",
            "A. opsi",
            "B. opsi",
            "C. opsi",
            "D. opsi",
            "Kunci: B",
            "Clue: petunjuk 1 kalimat (tanpa menyebut jawaban)",
            "Pembahasan: penjelasan singkat 1-2 kalimat",
            "(Pilihan Ganda Kompleks: tambahkan opsi E bila perlu dan tulis kunci dengan koma, misalnya Kunci: A, C)",
            "",
            "Format Pilihan Ganda Kompleks Kategori:",
            "3. Teks pertanyaan",
            "Kategori: Benar | Salah",
            "A. pernyataan pertama",
            "B. pernyataan kedua",
            "C. pernyataan ketiga",
            "Kunci: Benar, Salah, Benar",
            "Clue: petunjuk 1 kalimat (tanpa menyebut jawaban)",
            "Pembahasan: penjelasan singkat 1-2 kalimat",
            "(Urutan kunci sama dengan urutan pernyataan. Kategori boleh diganti, misalnya Kategori: Setuju | Tidak Setuju, dan kunci memakai kata yang sama persis.)",
            "",
            'Penting: jangan memakai pola "angka titik" (misalnya "2.") di dalam isi soal atau opsi. Setiap soal wajib punya baris Kunci, Clue, dan Pembahasan.',
          );
        } else {
          const pola = polaKu || INDO_PATTERN.map((t, i) => "  Soal ke-" + (i + 1) + " dalam tiap stimulus: " + DESC_TYPE[t]).join("\n");
          L.push(
            "=== BAGIAN 2: SOAL ===",
            "- Tiap stimulus memiliki tepat " + per + " soal. " + noSoal,
            "- Jenis soal di setiap stimulus:",
            pola,
            file ? "- Semua soal harus bisa dijawab dari wacana pada halaman stimulusnya." : "- Semua soal harus bisa dijawab dari wacana stimulusnya.",
            "- Clue wajib ada di setiap soal: satu kalimat petunjuk yang mengarahkan pembaca ke bagian wacana atau cara menjawab (misalnya perhatikan kalimat tertentu atau kata kunci) tanpa menyebut huruf kunci atau jawabannya. Tulis Clue di baris tersendiri setelah Kunci dan sebelum Pembahasan.",
            "",
            'Format tiap soal (nomor di awal baris, ditulis "angka titik spasi"):',
            "1. Teks pertanyaan",
            "A. opsi",
            "B. opsi",
            "C. opsi",
            "D. opsi",
            "Kunci: B",
            "Clue: petunjuk 1 kalimat (tanpa menyebut jawaban)",
            "Pembahasan: penjelasan singkat 1-2 kalimat",
            "",
            "Aturan kunci:",
            "- Pilihan Ganda: Kunci: B",
            "- Pilihan Ganda Kompleks: Kunci: A, C (huruf dipisah koma)",
            "- Pilihan Ganda Kompleks Kategori: lihat format di bawah",
            "",
            "Format Pilihan Ganda Kompleks Kategori:",
            "5. Teks pertanyaan",
            "Kategori: Benar | Salah",
            "A. pernyataan pertama",
            "B. pernyataan kedua",
            "C. pernyataan ketiga",
            "Kunci: Benar, Salah, Benar",
            "Clue: petunjuk 1 kalimat (tanpa menyebut jawaban)",
            "Pembahasan: penjelasan singkat 1-2 kalimat",
            "(Urutan kunci sama dengan urutan pernyataan. Kategori boleh diganti, misalnya Kategori: Setuju | Tidak Setuju, dan kunci memakai kata yang sama persis.)",
            "",
            'Penting: jangan memakai pola "angka titik" (misalnya "2.") di dalam isi soal atau opsi; untuk daftar pernyataan pakai (1), (2), (3) atau huruf. Setiap soal wajib punya baris Kunci, Clue, dan Pembahasan.',
          );
        }
        if (pat && pat.includes("bs")) L.push("", "Format Benar/Salah (tanpa opsi):", "1. Pernyataan yang dinilai", "Kunci: Benar", "Clue: petunjuk 1 kalimat", "Pembahasan: penjelasan singkat");
        L.push("", "Gunakan ukuran dan jenis font yang sama");
        return L.join("\n");
      }
      const AI_HINT = {
        "indo-teks": "Bahasa Indonesia · Teks: PDF stimulus harus berisi teks yang bisa disorot, tiap stimulus diawali ###.",
        "indo-file": "Bahasa Indonesia · File: 1 halaman PDF = 1 stimulus (wacana). Jumlah halaman harus sama dengan jumlah stimulus.",
        "mtk-teks": "Matematika · Teks: stimulus hanya teks. Gambar, grafik, dan tabel harus diuraikan dengan kata dan angka; rumus ditulis LaTeX sebagai teks biasa.",
        "mtk-file": "Matematika · File: halaman stimulus boleh berisi grafik, tabel, atau bangun, 1 halaman = 1 stimulus. File soal tetap teks dengan rumus LaTeX.",
      };
      function openAi() {
        $("aiSubject").value = currentSubject;
        $("aiMode").value = stimMode;
        refreshAiPrompt();
        $("aiModal").classList.remove("hidden");
      }
      function closeAi() {
        $("aiModal").classList.add("hidden");
      }
      function refreshAiPrompt() {
        const sub = $("aiSubject").value, mode = $("aiMode").value;
        $("aiPromptText").value = buildAiPrompt(sub, mode);
        $("aiHint").innerText = AI_HINT[sub + "-" + mode];
      }
      async function copyAiPrompt() {
        const ta = $("aiPromptText"), btn = $("aiCopyBtn");
        let ok = false;
        try {
          await navigator.clipboard.writeText(ta.value);
          ok = true;
        } catch (e) {
          ta.select();
          try { ok = document.execCommand("copy"); } catch (e2) {}
        }
        btn.innerText = ok ? "Tersalin ✓" : "Teks terpilih: salin manual (Ctrl+C)";
        setTimeout(() => { btn.innerText = "Salin Prompt"; }, 2200);
      }

      const normSearch = (t) => String(t == null ? "" : t).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ");
      function renderCustomList() {
        const list = $("customQuestionsList"), all = getUnits($("targetSubject").value);
        const sb = $("customSearch");
        if (sb) sb.classList.toggle("hidden", all.length < 2);
        const terms = sb && all.length >= 2 ? normSearch(sb.value).trim().split(" ").filter(Boolean) : [];
        const hit = (text) => terms.every((t) => text.includes(t));
        let shown = all;
        const snip = new Map();
        if (terms.length) {
          shown = [];
          all.forEach((u) => {
            const nm = normSearch(u.name);
            if (hit(nm)) { shown.push(u); return; }
            // cocok lewat isi: stimulus, pertanyaan, atau opsi di dalam paket
            const hay = normSearch(u.name + " " + u.questions.map((q) => (q.stimulus || "") + " " + (q.question || "") + " " + (q.options || []).join(" ")).join(" "));
            if (!hit(hay)) return;
            shown.push(u);
            const k = u.questions.findIndex((q) => hit(normSearch((q.stimulus || "") + " " + (q.question || "") + " " + (q.options || []).join(" "))));
            if (k >= 0) snip.set(u.key, "Cocok di soal " + (k + 1) + ": " + String(u.questions[k].question || "").slice(0, 70));
          });
        }
        if (!all.length) {
          list.innerHTML = '<p class="text-slate-400 italic bg-white border border-slate-200 rounded-xl p-6 text-center">Belum ada paket di folder ini.</p>';
          return;
        }
        if (!shown.length) {
          list.innerHTML = '<p class="text-slate-400 italic bg-white border border-slate-200 rounded-xl p-6 text-center">Tidak ada paket atau soal yang cocok dengan pencarian.</p>';
          return;
        }
        const count = terms.length ? '<p class="text-[11px] text-slate-400 px-1">' + shown.length + " dari " + all.length + " paket cocok</p>" : "";
        list.innerHTML = count + shown
          .map(
            (u) => `<button class="mg-pkg w-full text-left bg-white border border-slate-200 rounded-xl px-4 py-3 hover:shadow-md transition flex items-center gap-2" data-k="${esc(u.key)}">
        <span class="flex-grow min-w-0"><span class="block font-semibold text-sm truncate">${u.questions.some((q) => q.needsReview) ? "! " : ""}${esc(u.name)}</span><span class="text-slate-400">${u.questions.length} soal</span>${snip.has(u.key) ? `<span class="block text-[11px] text-slate-500 truncate mt-0.5">${esc(snip.get(u.key))}</span>` : ""}</span><span class="text-slate-400">›</span></button>`,
          )
          .join("");
        list.querySelectorAll(".mg-pkg").forEach((b) => { b.onclick = () => openMgEdit(b.dataset.k); });
      }

      // ===== Editor paket: perubahan tersimpan otomatis =====
      let mg = { pkg: null, subject: "indo", groups: [] }, mgTimer = null;
      const MG_TYPES = [["pg", "Pilihan Ganda"], ["pgk", "PG Kompleks"], ["bs", "Benar/Salah"], ["kat", "PG Kategori"], ["short", "Isian Singkat"]];
      const MG_HINT = {
        pg: "Satu huruf, mis. B.",
        pgk: "Huruf dipisah koma, mis. A, C.",
        bs: "Tulis Benar atau Salah.",
        kat: "Kategori tiap pernyataan berurutan, mis. Benar, Salah, Benar.",
        short: "Jawaban benar (1–3 kata). Beberapa jawaban yang diterima dipisah tanda |, mis. limbah | limbah industri.",
      };
      const MG_F = "w-full p-2 border border-slate-300 rounded-lg text-sm";
      const mgLbl = (t) => `<label class="block text-[11px] font-semibold text-slate-500 mb-1">${t}</label>`;
      const mgUnit = () => getUnits(mg.subject).find((u) => u.key === mg.pkg);
      function mgKeyText(q) {
        if (!hasKey(q)) return "";
        if (q.type === "kat") return q.answer.map((i) => (q.cats || [])[i]).join(", ");
        if (q.type === "short") return BELAJAR.qtypes.keyList(q).join(" | ");
        if ((q.type || "pg") === "bs") return q.options[q.answer];
        return (Array.isArray(q.answer) ? q.answer : [q.answer]).map((i) => String.fromCharCode(65 + i)).join(", ");
      }
      function mgSaved() {
        const st = $("mgStatus");
        if (st) st.innerText = "Menyimpan...";
        clearTimeout(mgTimer);
        mgTimer = setTimeout(() => {
          mgTimer = null;
          saveToLocalStorage();
          const s2 = $("mgStatus");
          if (s2) s2.innerText = lastSaveOk ? "✓ Tersimpan otomatis" : "! Gagal menyimpan (penyimpanan penuh)";
        }, 350);
      }
      function mgFlush() {
        if (mgTimer) { clearTimeout(mgTimer); mgTimer = null; saveToLocalStorage(); }
      }
      window.addEventListener("pagehide", mgFlush);
      function openMgEdit(key) {
        mg = { pkg: key, subject: $("targetSubject").value, groups: [] };
        renderMgEdit();
      }
      function closeMgEdit() {
        mgFlush();
        mg.pkg = null;
        $("mgEdit").classList.add("hidden");
        $("mgMain").classList.remove("hidden");
        renderCustomList();
        window.scrollTo(0, 0);
      }
      function mgQCard(q, i) {
        const t = q.type || "pg";
        return `<details data-q="${esc(q.id)}" class="border border-slate-200 rounded-lg">
  <summary class="cursor-pointer px-3 py-2.5 flex items-center gap-2"><span class="font-semibold">${i + 1}.</span><span data-r="type" class="text-[10px] uppercase tracking-wide text-slate-400 whitespace-nowrap">${esc(TYPE_SHORT[t])}</span><span data-r="title" class="truncate min-w-0 flex-grow">${esc(q.question)}</span><span data-r="warn" class="text-amber-600">${q.needsReview ? "!" : ""}</span></summary>
  <div class="p-3 space-y-3 border-t border-slate-100">
    <div>${mgLbl("Jenis soal")}<select data-f="type" class="${MG_F}">${MG_TYPES.map(([v, l]) => `<option value="${v}"${v === t ? " selected" : ""}>${l}</option>`).join("")}</select></div>
    <div>${mgLbl("Pertanyaan")}<textarea data-f="question" rows="3" class="${MG_F}">${esc(q.question)}</textarea></div>
    <div data-b="cats">${mgLbl("Kategori (pisahkan dengan |)")}<input data-f="cats" value="${esc((q.cats || ["Benar", "Salah"]).join(" | "))}" class="${MG_F}"/></div>
    <div data-b="opts">${mgLbl("Pilihan / pernyataan (satu per baris)")}<textarea data-f="options" rows="5" class="${MG_F}">${esc(q.options.join("\n"))}</textarea></div>
    <div>${mgLbl("Kunci jawaban")}<input data-f="key" value="${esc(mgKeyText(q))}" class="${MG_F}"/><p data-r="hint" class="text-slate-400 mt-1"></p></div>
    <div>${mgLbl("Clue (petunjuk untuk Mode Pembelajaran)")}<textarea data-f="clue" rows="2" class="${MG_F}">${esc(q.clue || "")}</textarea></div>
    <div>${mgLbl("Pembahasan")}<textarea data-f="disc" rows="2" class="${MG_F}">${esc(q.discussion)}</textarea></div>
    ${BELAJAR.edx.extraFields(q)}
    <button data-id="${esc(q.id)}" onclick="mgDelQ(this.dataset.id)" class="text-rose-600 hover:underline">Hapus soal ini</button>
  </div></details>`;
      }
      function mgSync(d) {
        const t = d.querySelector('[data-f="type"]').value;
        d.querySelector('[data-b="opts"]').classList.toggle("hidden", t === "bs" || t === "short");
        d.querySelector('[data-b="cats"]').classList.toggle("hidden", t !== "kat");
        d.querySelector('[data-r="hint"]').innerText = MG_HINT[t];
      }
      function renderMgEdit() {
        const u = mgUnit();
        if (!u) { closeMgEdit(); return; }
        const groups = [];
        u.questions.forEach((q, i) => {
          const st = q.stimulus || "", pg = q.stimPage || 0, g = groups[groups.length - 1];
          if (g && g.stim === st && g.pg === pg) g.items.push({ q, i });
          else groups.push({ stim: st, pg, items: [{ q, i }] });
        });
        mg.groups = groups.map((g) => g.items.map((x) => x.q.id));
        $("mgMain").classList.add("hidden");
        const box = $("mgEdit");
        box.classList.remove("hidden");
        box.innerHTML =
          `<div class="flex items-center justify-between"><button onclick="closeMgEdit()" class="text-sm text-slate-500 hover:text-slate-800">← Kembali</button><span class="flex items-center gap-1"><button type="button" onclick="mgExport()" class="px-2 py-1 text-xs font-semibold text-indigo-600">Ekspor</button><button type="button" onclick="BELAJAR.io.exportCsv()" class="px-2 py-1 text-xs font-semibold text-indigo-600" title="Ekspor sebagai CSV (bisa dibuka di Excel)">CSV</button><span id="mgStatus" class="text-[11px] text-slate-400">✓ Tersimpan otomatis</span><button onclick="kebab(event, mgDelPkg)" class="kebab-btn" aria-label="Opsi paket" title="Opsi">⋮</button></span></div>
    <input data-f="name" maxlength="80" value="${esc(u.name)}" aria-label="Nama paket" class="${MG_F} !text-lg font-bold"/>
    <div><input id="mgFind" type="search" autocomplete="off" placeholder="Cari soal di paket ini..." aria-label="Cari soal di paket ini" oninput="BELAJAR.edx.filter(this.value)" class="${MG_F}"/><p id="mgFindCount" class="text-[11px] text-slate-400 mt-1"></p></div>` +
          groups
            .map(
              (g, gi) => `<section class="bg-white border border-slate-200 rounded-xl p-4 space-y-3 shadow-sm">
      ${
        g.pg
          ? (() => {
              const inf = stimPageInfo(mg.pkg, g.pg);
              return `<div>${mgLbl("Stimulus " + g.pg + " · " + g.items.length + " soal")}<div class="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-600">File stimulus · halaman ${g.pg}<br><span class="text-[11px] text-slate-400">${esc(inf ? inf.file.name + (inf.file.pages > 1 ? " (hal. " + inf.page + ")" : "") : "file tidak ditemukan")}</span></div></div>`;
            })()
          : `<div>${mgLbl("Stimulus " + (gi + 1) + " · " + g.items.length + " soal")}<textarea data-f="stim" data-g="${gi}" rows="4" class="${MG_F}">${esc(g.stim)}</textarea></div>`
      }
      <div class="space-y-2">${g.items.map((x) => mgQCard(x.q, x.i)).join("")}</div><button type="button" onclick="BELAJAR.edx.addQuestion(${gi})" class="text-xs font-semibold text-indigo-600 hover:underline">＋ Tambah soal di bagian ini</button></section>`,
            )
            .join("") +
          `<button type="button" onclick="BELAJAR.edx.addQuestion(-1)" class="w-full py-2.5 border-2 border-dashed border-slate-300 rounded-xl text-sm font-semibold text-indigo-600 hover:bg-slate-50">＋ Tambah soal baru</button>`;
        box.querySelectorAll("details").forEach(mgSync);
        window.scrollTo(0, 0);
      }
      function mgInput(e) {
        const t = e.target, f = t.dataset && t.dataset.f;
        if (!f) return;
        const u = mgUnit();
        if (!u) return;
        if (f === "name") {
          const n = t.value.trim();
          if (n) {
            const first = questionsData[mg.subject].find((q) => (q.packageId || q.id) === mg.pkg);
            renameInHistory(mg.pkg, first && first.packageName, n);
            questionsData[mg.subject].forEach((q) => { if ((q.packageId || q.id) === mg.pkg) q.packageName = n; });
          }
          return mgSaved();
        }
        if (f === "stim") {
          const ids = mg.groups[+t.dataset.g] || [];
          u.questions.forEach((q) => { if (ids.includes(q.id)) q.stimulus = t.value; });
          return mgSaved();
        }
        const d = t.closest("details"), q = d && u.questions.find((x) => x.id === d.dataset.q);
        if (!q) return;
        const v = (k) => d.querySelector(`[data-f="${k}"]`).value;
        const type = v("type");
        let opts, cats;
        if (type === "bs") opts = ["Benar", "Salah"];
        else if (type === "short") opts = [];
        else
          opts = v("options").split("\n").map((x) => x.trim().replace(/^[A-Ea-e][.):]\s*/, "")).filter(Boolean)
            .map((x, i) => String.fromCharCode(65 + i) + ". " + x);
        if (type === "kat") {
          cats = v("cats").split(/[|,]/).map((x) => x.trim()).filter(Boolean);
          if (cats.length < 2) cats = ["Benar", "Salah"];
        }
        const up = v("key").toUpperCase();
        let answer = null;
        if (type === "short") {
          const al = v("key").split("|").map((x) => x.trim()).filter(Boolean);
          answer = al.length ? al : null;
        } else if (type === "bs") {
          if (/^\s*(BENAR|B)\b/.test(up)) answer = 0;
          else if (/^\s*(SALAH|S)\b/.test(up)) answer = 1;
        } else if (type === "kat") {
          const idx = v("key").split(/[,;|]/).map((x) => x.trim()).filter(Boolean)
            .map((x) => cats.findIndex((c) => c.toLowerCase() === x.toLowerCase()));
          answer = idx.length === opts.length && idx.every((i) => i >= 0) ? idx : null;
        } else if (type === "pgk") {
          const idx = [...new Set(up.match(/\b[A-E]\b/g) || [])].map((l) => l.charCodeAt(0) - 65).filter((i) => i < opts.length).sort((a, b) => a - b);
          answer = idx.length ? idx : null;
        } else {
          const l = (up.match(/\b[A-E]\b/) || [])[0], i = l ? l.charCodeAt(0) - 65 : -1;
          answer = i >= 0 && i < opts.length ? i : null;
        }
        Object.assign(q, {
          type,
          question: v("question").replace(/\s+/g, " ").trim(),
          options: opts,
          cats: type === "kat" ? cats : undefined,
          answer,
          discussion: v("disc").trim(),
          clue: v("clue").trim(),
          needsReview: answer === null,
        });
        const ex = BELAJAR.edx.readExtra(d);
        if (ex.difficulty) q.difficulty = ex.difficulty; else delete q.difficulty;
        if (ex.materialRef) q.materialRef = ex.materialRef; else delete q.materialRef;
        d.querySelector('[data-r="type"]').innerText = TYPE_SHORT[type];
        d.querySelector('[data-r="title"]').innerText = q.question;
        d.querySelector('[data-r="warn"]').innerText = q.needsReview ? "!" : "";
        mgSync(d);
        mgSaved();
      }
      $("mgEdit").addEventListener("input", mgInput);
      $("mgEdit").addEventListener("change", mgInput);
      async function mgDelQ(id) {
        if (!(await askConfirm("Hapus soal ini?", "Hapus", true))) return;
        questionsData[mg.subject] = questionsData[mg.subject].filter((x) => x.id !== id);
        saveToLocalStorage();
        renderMgEdit();
      }
      async function mgDelPkg() {
        const u = mgUnit();
        if (!u) return;
        if (!(await askConfirm("Hapus seluruh paket “" + u.name + "” (" + u.questions.length + " soal)?", "Hapus", true))) return;
        questionsData[mg.subject] = questionsData[mg.subject].filter((q) => (q.packageId || q.id) !== mg.pkg);
        delete packageImages[mg.pkg];
        saveImages();
        await dropStimFiles(mg.pkg);
        saveToLocalStorage();
        closeMgEdit();
      }

