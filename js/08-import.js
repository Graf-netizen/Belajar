      // ===== 6. Impor soal dari file (PDF/TXT) & parsing =====
      async function loadIntoTextarea(file, textareaId, statusId, reflow) {
        const st = $(statusId);
        st.className = "text-slate-500";
        st.innerText = "Membaca " + file.name + "...";
        try {
          let text = await readTextOrPdf(file, true);
          if (!text.trim())
            throw new Error("Tidak ada teks yang terbaca. PDF hasil scan atau foto tidak bisa dibaca; gunakan PDF yang teksnya bisa disorot.");
          if (reflow) text = reflowText(text).join("\n\n");
          $(textareaId).value = text;
          st.className = "text-emerald-600";
          st.innerText =
            "✓ " + file.name + ": " + text.length + " karakter terbaca" +
            (reflow ? ", " + splitStimuli(text).length + " stimulus terdeteksi" : "") +
            ". Isi bisa diperbaiki lewat tombol Ubah Soal sebelum diproses.";
          return true;
        } catch (err) {
          st.className = "text-rose-600";
          st.innerText = "✕ " + (err && err.message ? err.message : "Gagal membaca file.");
          return false;
        }
      }
      async function handleStimulusUpload(e) {
        const f = e.target.files[0];
        if (f && !(await loadIntoTextarea(f, "stimulusTextInput", "stimulusFileStatus", true))) e.target.value = "";
      }
      async function handleSoalUpload(e) {
        const f = e.target.files[0];
        if (!f) return;
        if (srcMode === "combined") { if (!(await loadCombinedFile(f))) e.target.value = ""; return; }
        if (!(await loadIntoTextarea(f, "soalTextInput", "soalFileStatus", false))) e.target.value = "";
      }

      // Menyusun teks dari item PDF. clean = true: buang header/footer berulang dan nomor halaman.
      function buildPdfText(pages, clean) {
        let lines = [];
        pages.forEach((pg, pi) =>
          pg.items.filter((it) => (it.str || "").trim()).forEach((it) => {
            let line = lines.find((r) => r.page === pi && Math.abs(r.y - it.y) <= Math.max(2.5, it.size * 0.35));
            if (!line) {
              line = { y: it.y, page: pi, H: pg.H, parts: [] };
              lines.push(line);
            }
            line.parts.push({
              x: it.x, w: it.w, size: it.size, text: it.str.trim(),
              lead: /^\s/.test(it.str), trail: /\s$/.test(it.str),
            });
          }),
        );
        const joinParts = (ps) => {
          ps = ps.slice().sort((a, b) => a.x - b.x);
          let s = ps[0].text;
          for (let i = 1; i < ps.length; i++) {
            const a = ps[i - 1], b = ps[i], gap = a.w > 0 ? b.x - (a.x + a.w) : Infinity;
            s += (a.trail || b.lead || gap > 0.12 * Math.max(a.size, b.size) ? " " : "") + b.text;
          }
          return s;
        };
        lines.forEach((r) => { r.text = joinParts(r.parts); });
        if (clean) {
          const zone = (r) => (!r.H ? "" : r.y > 0.92 * r.H ? "t" : r.y < 0.08 * r.H ? "b" : "");
          const norm = (s) => s.toLowerCase().replace(/\d+/g, "#").replace(/\s+/g, " ").trim();
          const seen = new Map();
          lines.forEach((r) => {
            r.z = zone(r);
            if (r.z) {
              const k = r.z + "|" + norm(r.text);
              if (!seen.has(k)) seen.set(k, new Set());
              seen.get(k).add(r.page);
            }
          });
          const need = Math.max(2, Math.ceil(pages.length * 0.6));
          const pageNo = /^(?:halaman|hal\.?|page)?\s*[-\u2013]?\s*\d{1,4}\s*[-\u2013]?(?:\s*(?:dari|of|\/)\s*\d{1,4})?$/i;
          lines = lines.filter(
            (r) => !(r.z && (pageNo.test(r.text.trim()) || (pages.length >= 2 && seen.get(r.z + "|" + norm(r.text)).size >= need))),
          );
        }
        lines.sort((a, b) => a.page - b.page || b.y - a.y);
        return lines
          .map((r) => r.text.replace(/^((?:soal\s*)?\d{1,3}|[A-E])\s+([.):])\s*/i, "$1$2 "))
          .join("\n")
          .replace(/\u00ad\n/g, "")
          .replace(/\u00ad/g, "")
          .trim();
      }
      async function readTextOrPdf(file, clean = false) {
        if (!(file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf"))) return await file.text();
        if (!window.pdfjsLib) throw new Error("Pembaca PDF belum termuat. Periksa koneksi internet lalu muat ulang halaman.");
        try {
          const pdf = await openPdf(await file.arrayBuffer());
          const pages = [];
          for (let p = 1; p <= pdf.numPages; p++) {
            const page = await pdf.getPage(p),
              H = page.getViewport({ scale: 1 }).height,
              content = await page.getTextContent();
            pages.push({
              H,
              items: content.items.map((it) => ({
                str: it.str || "",
                x: it.transform[4],
                y: it.transform[5],
                w: it.width || 0,
                size: Math.max(1, Math.hypot(it.transform[0], it.transform[1], it.transform[2], it.transform[3]) / Math.SQRT2),
              })),
            });
          }
          return buildPdfText(pages, clean);
        } catch (err) {
          throw new Error("Gagal membaca PDF: " + (err && err.message ? err.message : err));
        }
      }

      function normalizeImportedText(t) {
        return (t || "")
          .replace(/\r/g, "\n")
          .replace(/\u00a0/g, " ")
          .replace(/\u00ad/g, "")
          .replace(/\ufb00/g, "ff")
          .replace(/\ufb01/g, "fi")
          .replace(/\ufb02/g, "fl")
          .replace(/\ufb03/g, "ffi")
          .replace(/\ufb04/g, "ffl")
          .replace(/[ \t]+/g, " ")
          .replace(/\n{3,}/g, "\n\n")
          .trim();
      }
      const NUM_PREFIX = /^(?:soal\s*)?(?:nomor\s*)?\d{1,3}\s*(?:[.:]\s+|\)\s*)/i;

      function splitQuestionBlocks(text) {
        const lines = normalizeImportedText(text).split("\n").map((x) => x.trim()).filter((x) => x && !/^#{3,}/.test(x));
        const starts = [], nums = [];
        let expected = null;
        lines.forEach((line, i) => {
          if (!NUM_PREFIX.test(line) || !line.replace(NUM_PREFIX, "").trim()) return;
          const n = parseInt(line.match(/\d{1,3}/)[0], 10);
          if (expected === null || (n >= expected && n <= expected + 1)) {
            starts.push(i);
            nums.push(n);
            expected = n + 1;
          }
        });
        if (!starts.length) return lines.length ? [{ n: 1, text: lines.join("\n") }] : [];
        return starts.map((from, i) => ({ n: nums[i], text: lines.slice(from, starts[i + 1] ?? lines.length).join("\n") }));
      }

      // ----- Memecah teks stimulus -----
      // Awal stimulus dikenali dari: ### (boleh diikuti Stimulus/Teks/Bacaan/Wacana), "Teks 1", "Bacaan 2:", garis ---,
      // atau kalimat perintah seperti "Bacalah teks berikut untuk soal nomor 4-6!".
      const STIM_WORD = "(?:stimulus|teks|bacaan|wacana)";
      const STIM_HEAD = new RegExp("^\\s*(?:#{3,}\\s*(?:" + STIM_WORD + "\\s*\\d*\\s*[:.\\-]?)?|" + STIM_WORD + "\\s*\\d+\\s*(?:[:.\\-]\\s*|(?=[(\\[])|$))\\s*(.*)$", "i");
      const STIM_INSTR = /^\s*(?:bacalah|cermatilah|cermati|simaklah|simak|perhatikan(?:lah)?)\s+(?:teks|bacaan|wacana|kutipan|cerita|puisi|gambar|tabel|data|grafik|diagram)\b[^\n]*\b(?:nomor|no\.?|soal)\s*\d{1,3}/i;
      // Nomor soal yang disebut, mis. "soal nomor 4-6", "no. 7 dan 8", "nomor 1, 2, dan 3".
      const STIM_RANGE = /\b(?:nomor|no\.?|soal)\s*(\d{1,3}(?:(?:\s*(?:,|dan|-|–|—|s\.?\s?d\.?|sampai(?:\s+dengan)?|hingga))+\s*(?:nomor\s*|no\.?\s*|soal\s*)?\d{1,3})*)/i;
      // Hasil: [{ text, from, to }]. from/to = rentang nomor soal bila disebut di judul, selain itu null.
      function splitStimuliEx(text) {
        const out = [];
        const all = normalizeImportedText(text).split("\n");
        const hasHead = all.some((l) => STIM_HEAD.test(l) || STIM_INSTR.test(l));
        let cur = null, carry = null;
        const close = () => {
          if (cur === null) return;
          const t = cur.lines.join("\n").trim();
          if (t) { out.push({ text: t, from: cur.from, to: cur.to }); carry = null; }
          else if (cur.from != null) carry = { from: cur.from, to: cur.to }; // perintah tanpa isi: rentangnya diteruskan ke judul berikutnya
        };
        const open = () => ({ lines: [], from: carry ? carry.from : null, to: carry ? carry.to : null });
        all.forEach((line) => {
          const h = line.match(STIM_HEAD), ins = !h && STIM_INSTR.test(line);
          if (h || ins || /^-{3,}$/.test(line.trim())) {
            close();
            cur = open();
            if (!h && !ins) return;
            const r = line.match(STIM_RANGE);
            if (r) {
              const ns = r[1].match(/\d{1,3}/g).map(Number);
              cur.from = Math.min(...ns);
              cur.to = Math.max(...ns);
            }
            let rem = h ? h[1] : "";
            if (rem && r && !rem.replace(new RegExp(STIM_RANGE.source, "gi"), "").replace(/[()\[\]:.,;!\-–—]|\buntuk\b|\bguna\b|\bsoal\b|\bnomor\b|\bno\b/gi, "").trim()) rem = "";
            if (rem) cur.lines.push(rem);
          } else {
            if (cur === null) {
              if (hasHead) return;
              cur = open();
            }
            cur.lines.push(line);
          }
        });
        close();
        return out;
      }
      function splitStimuli(text) {
        return splitStimuliEx(text).map((x) => x.text);
      }
      // Memilih stimulus untuk soal bernomor n. k = urutan stimulus bila dihitung per kelompok soal (cara lama).
      function pickStimulus(stimEx, n, k) {
        const hit = stimEx.find((x) => x.from != null && n >= x.from && n <= x.to);
        if (hit) return hit.text;
        const allRanged = stimEx.length > 0 && stimEx.every((x) => x.from != null);
        return allRanged ? "" : (stimEx[k] && stimEx[k].text) || "";
      }
      // Tombol "Sisipkan pemisah": menaruh penanda ### di posisi kursor pada kolom teks stimulus.
      function insertStimDivider() {
        const ta = $("stimulusTextInput");
        const start = ta.selectionStart ?? ta.value.length, end = ta.selectionEnd ?? start;
        const before = ta.value.slice(0, start), after = ta.value.slice(end);
        const heads = ta.value.split("\n").filter((l) => STIM_HEAD.test(l) || STIM_INSTR.test(l)).length;
        // Belum ada penanda sama sekali dan kursor di tengah teks: bacaan pertama diberi penanda di awal,
        // supaya tidak ikut terbuang (teks sebelum penanda pertama dianggap judul dokumen).
        const first = !heads && before.trim() ? "### Stimulus 1\n" : "";
        const n = heads + (first ? 1 : 0) + 1;
        const ins = (before && !before.endsWith("\n") ? "\n" : "") + "### Stimulus " + n + "\n";
        ta.value = first + before + ins + after.replace(/^[ \t]*\n?/, "");
        ta.focus();
        ta.selectionStart = ta.selectionEnd = (first + before + ins).length;
        renderMgSummary();
      }

      // type: 'pg' | 'pgk' | 'bs' | 'kat' | 'auto' (dikenali dari isi soal, dipakai untuk Matematika)
      function parseQuestionBlock(block, stimulus, packageId, packageName, type = "pg") {
        let content = block.trim().replace(NUM_PREFIX, "");
        // Clue / Petunjuk (opsional): satu baris tersendiri setelah soal; dipakai di Mode Pembelajaran
        let clue = "";
        const clm = content.match(/\n[ \t]*(?:clue|petunjuk|hint)[ \t]*[:\-][ \t]*([\s\S]*?)(?=\n[ \t]*(?:pembahasan|penjelasan|kunci(?:[ \t]+jawaban)?|jawaban(?:[ \t]+benar)?)[ \t]*[:\-]|$)/i);
        if (clm) {
          clue = clm[1].replace(/\s*\n\s*/g, " ").trim();
          content = content.replace(clm[0], "");
        }
        let discussion = "";
        const dm = content.match(/(?:pembahasan|penjelasan)\s*[:\-]\s*([\s\S]*)$/i);
        if (dm) {
          discussion = dm[1].trim();
          content = content.slice(0, dm.index);
        }

        let keyText = "";
        const km = content.match(/(?:kunci(?:\s+jawaban)?|jawaban\s+benar|jawaban)\s*[:\-]\s*([^\n]*)/i);
        if (km) {
          keyText = km[1];
          content = content.replace(km[0], "");
        } else {
          const k2 = discussion.match(/(?:kunci(?:\s+jawaban)?|jawaban\s+benar)\s*[:\-]\s*([^\n]*)/i);
          if (k2) {
            keyText = k2[1];
            discussion = discussion.replace(k2[0], "").trim();
          }
        }

        let cats = null;
        const cm = content.match(/^[ \t]*kategori\s*[:\-]\s*(.*)$/im);
        if (cm) {
          cats = cm[1].split(/[|,\/;]/).map((s) => s.trim()).filter(Boolean);
          content = content.replace(cm[0], "");
        }
        const toks = keyText.split(/[,;|]/).map((s) => s.trim()).filter(Boolean);
        if (type === "auto") {
          const words = toks.length >= 2 && toks.every((t) => t.length > 1);
          const letters = keyText.toUpperCase().match(/\b[A-E]\b/g) || [];
          type = cats || words ? "kat" : letters.length > 1 ? "pgk" : "pg";
        }
        if (type === "kat" && (!cats || cats.length < 2)) cats = ["Benar", "Salah"];

        const lines = content.split("\n").map((x) => x.trim()).filter(Boolean);
        const options = [], questionLines = [];
        const optionLine = /^([A-E])[.)\:]\s*(.+)$/i;
        lines.forEach((line) => {
          const m = line.match(optionLine);
          if (m) options.push({ letter: m[1].toUpperCase(), text: m[2].trim() });
          else if (options.length) options[options.length - 1].text += " " + line;
          else questionLines.push(line);
        });
        if (type !== "bs" && options.length < 2) {
          const flat = content.replace(/\n/g, " ");
          const regex = /(?:^|\s)([A-E])[.)\:]\s+/g;
          const matches = [];
          let m;
          while ((m = regex.exec(flat)) !== null)
            matches.push({ letter: m[1].toUpperCase(), start: m.index, end: regex.lastIndex });
          if (matches.length >= 2) {
            questionLines.length = 0;
            options.length = 0;
            questionLines.push(flat.slice(0, matches[0].start).trim());
            matches.forEach((o, i) => {
              const v = flat.slice(o.end, matches[i + 1] ? matches[i + 1].start : flat.length).trim();
              if (v) options.push({ letter: o.letter, text: v });
            });
          }
        }
        const question = questionLines.join(" ").replace(/\s+/g, " ").trim();
        if (!question) return null;

        const up = keyText.toUpperCase();
        let answer = null;
        if (type === "bs") {
          if (/^\s*(BENAR|B)\b/.test(up)) answer = 0;
          else if (/^\s*(SALAH|S)\b/.test(up)) answer = 1;
        } else if (type === "kat") {
          const idx = toks.map((t) => cats.findIndex((c) => c.toLowerCase() === t.toLowerCase()));
          answer = idx.length && idx.length === options.length && idx.every((i) => i >= 0) ? idx : null;
        } else if (type === "pgk") {
          const letters = [...new Set(up.match(/\b[A-E]\b/g) || [])];
          const idxs = letters.map((l) => options.findIndex((o) => o.letter === l)).filter((i) => i >= 0).sort((a, b) => a - b);
          answer = idxs.length ? idxs : null;
        } else {
          const l = (up.match(/\b[A-E]\b/) || [])[0];
          const i = options.findIndex((o) => o.letter === l);
          answer = i >= 0 ? i : null;
        }
        return {
          id: "cust_" + Date.now() + "_" + Math.random().toString(36).slice(2, 8),
          packageId, packageName, stimulus, type, question,
          options: type === "bs" ? ["Benar", "Salah"] : options.map((o) => o.letter + ". " + o.text),
          cats: type === "kat" ? cats : undefined,
          answer, discussion, clue,
          needsReview: (type !== "bs" && options.length < (type === "kat" ? 1 : 2)) || answer === null,
        };
      }

      let savingPkg = false;
      async function saveDualFileQuestions() {
        if (savingPkg) return; // cegah paket ganda bila tombol ditekan dua kali saat file masih disimpan
        savingPkg = true;
        const btn = $("mgSaveBtn");
        if (btn) btn.disabled = true;
        try {
          await saveDualFileQuestionsImpl();
        } catch (err) {
          showToast("Gagal menyimpan: " + (err && err.message ? err.message : err), true);
        } finally {
          savingPkg = false;
          if (btn) btn.disabled = false;
        }
      }
      async function saveDualFileQuestionsImpl() {
        imgNote = "";
        const fileMode = stimMode === "file";
        const stimulusText = fileMode ? "" : normalizeImportedText($("stimulusTextInput").value);
        const soalText = normalizeImportedText($("soalTextInput").value);
        const target = $("targetSubject").value;
        if (!soalText) { showToast("Pilih file soal atau isi teks soal lewat tombol Ubah Soal terlebih dahulu.", true); return; }
        if (fileMode && !pendingStimFiles.length) { showToast("Pilih file stimulus (PDF atau gambar) terlebih dahulu.", true); return; }

        const packageId = "pack_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7);
        const soalFile = $("soalFileInput").files[0];
        const typedName = $("packageNameInput").value.trim();
        const packageName =
          typedName || (soalFile ? soalFile.name.replace(/\.[^.]+$/, "") : "Paket Impor " + new Date().toLocaleString("id-ID"));

        const isIndo = target !== "mtk", pat = kompPattern(target), per = pat ? pat.length : isIndo ? PER_STIMULUS : MTK_PER_STIMULUS;
        const stimEx = fileMode ? [] : splitStimuliEx(stimulusText);
        const stimuli = stimEx.map((x) => x.text);
        const allRanged = stimEx.length > 0 && stimEx.every((x) => x.from != null); // semua stimulus menyebut nomor soalnya
        const nStim = fileMode ? pendingStimFiles.reduce((a, x) => a + x.pages, 0) : stimuli.length;
        const combined = srcMode === "combined" && !fileMode;
        const single = !combined && !isIndo && nStim <= 1;
        const raw = splitQuestionBlocks(soalText);
        const blocks = raw.map((x) => x.text), nums = raw.map((x) => x.n);
        const base = nums.length ? nums[0] : 1;
        const needed = Math.ceil((nums.length ? nums[nums.length - 1] - base + 1 : 0) / per);
        const warnStim =
          combined ? "" : !single && !allRanged && nStim < needed
            ? fileMode
              ? " File stimulus hanya punya " + nStim + " halaman dari " + needed + " yang dibutuhkan; soal sisanya tanpa stimulus."
              : " Stimulus terdeteksi " + nStim + " dari " + needed + " yang dibutuhkan; sisanya tanpa stimulus (beri pemisah di tiap stimulus dengan tombol Sisipkan pemisah)."
            : fileMode && !single && nStim > needed
              ? " File stimulus punya " + nStim + " halaman, tetapi soal hanya memakai " + needed + " halaman pertama."
              : "";

        const imported = blocks
          .map((b, i) => {
            const k = single ? 0 : Math.floor((nums[i] - base) / per);
            const q = parseQuestionBlock(
              b,
              single ? stimuli[0] || "" : pickStimulus(stimEx, nums[i], k),
              packageId, packageName,
              pat ? pat[(nums[i] - base) % per] : isIndo && !combined ? INDO_PATTERN[(nums[i] - base) % PER_STIMULUS] : "auto",
            );
            if (q && fileMode && k < nStim) q.stimPage = k + 1;
            return q;
          })
          .filter(Boolean);
        if (!imported.length) {
          showToast("Tidak ada soal yang terdeteksi. Pastikan soal diberi nomor (1. 2. 3. ...) dan teksnya tidak kosong.", true);
          return;
        }
        const warnImg =
          !fileMode && pendingImages.length && !MARK.test(stimulusText)
            ? " Gambar dipasang otomatis berurutan (#1 di Stimulus 1, #2 di Stimulus 2, dst.)."
            : "";
        let warnType = "";
        if (!isIndo && !single && !combined) {
          const c = (t) => imported.filter((q) => q.type === t).length;
          if (c("pg") !== c("pgk") || c("pgk") !== c("kat"))
            warnType = " Jenis soal terdeteksi: " + c("pg") + " PG, " + c("pgk") + " PG Kompleks, " + c("kat") + " PG Kategori (idealnya sama banyak).";
        }

        // Pratinjau: bila ada yang janggal, tampilkan ringkasan hasil baca dan minta persetujuan sebelum menyimpan
        const reviewN = imported.filter((q) => q.needsReview).length;
        if (reviewN || warnStim || warnType) {
          const cnt = {};
          imported.forEach((q) => { const t = TYPE_SHORT[q.type || "pg"]; cnt[t] = (cnt[t] || 0) + 1; });
          const stimUsed = new Set(imported.map((q) => (q.stimPage ? "p" + q.stimPage : q.stimulus || "")).filter(Boolean)).size;
          const lines = [
            "Hasil baca: " + imported.length + " soal dari " + stimUsed + " stimulus.",
            Object.entries(cnt).map(([t, n]) => t + ": " + n).join(" · "),
            "",
            "Perlu dicek:",
          ];
          if (reviewN) lines.push("• " + reviewN + " soal belum terbaca opsi atau kuncinya (bisa dilengkapi setelah disimpan).");
          if (warnStim) lines.push("•" + warnStim);
          if (warnType) lines.push("•" + warnType);
          lines.push("", "Simpan paket sekarang, atau batal dan perbaiki teks soalnya dulu?");
          if (!(await askConfirm(lines.join("\n"), "Simpan tetap"))) {
            showToast("Paket belum disimpan. Perbaiki teks soal atau stimulusnya, lalu simpan lagi.");
            return;
          }
        }

        if (fileMode) {
          const metas = [];
          try {
            for (let i = 0; i < pendingStimFiles.length; i++) {
              const pf = pendingStimFiles[i], id = "sf_" + packageId + "_" + i;
              await idbPut(id, pf.file);
              metas.push({ id, name: pf.name, type: pf.type, size: pf.size, pages: pf.pages });
            }
            stimFiles[packageId] = { files: metas };
            if (!saveStimMeta()) throw new Error("meta");
          } catch (err) {
            delete stimFiles[packageId];
            metas.forEach((m) => idbDel(m.id).catch(() => {}));
            showToast("Gagal menyimpan file stimulus (penyimpanan browser penuh atau diblokir). Paket tidak ditambahkan.", true);
            return;
          }
        }
        questionsData[target].push(...imported);
        if (!fileMode && pendingImages.length) {
          packageImages[packageId] = pendingImages.slice();
          if (!saveImages()) {
            delete packageImages[packageId];
            imgNote = " ! Gambar gagal disimpan (penyimpanan penuh); paket tersimpan tanpa gambar.";
          }
        }
        saveToLocalStorage();
        ["packageNameInput", "stimulusTextInput", "soalTextInput", "stimulusFileInput", "soalFileInput"].forEach((id) => ($(id).value = ""));
        ["stimulusFileStatus", "soalFileStatus"].forEach((id) => { $(id).innerText = ""; });
        setSrcMode("split");
        pendingImages = [];
        renderPendingImages();
        pendingStimFiles = [];
        renderStimFileList();
        $("stimFileStatus").innerText = "";
        $("stimFileInput").value = "";
        renderCustomList();
        toggleRawEdit(false);
        setMgStep(1);
        const review = imported.filter((q) => q.needsReview).length;
        if (review) setTimeout(() => openMgReview(packageId, review), 0);
        else $("customQuestionsList").scrollIntoView({ behavior: "smooth", block: "start" });

        showToast(
          (lastSaveOk ? "✓ " : "! Belum tersimpan permanen (penyimpanan browser diblokir/penuh). ") +
            "Paket ditambahkan: " + packageName + " (" + imported.length + " soal)." +
            warnStim + warnType + warnImg + imgNote +
            (review ? " " + review + " soal perlu diperiksa (opsi/kunci belum terbaca); editor dibuka pada soal tersebut." : ""),
        );
      }

      // ===== Dialog konfirmasi =====
      function askConfirm(msg, yes = "Ya", danger = false) {
        return new Promise((resolve) => {
          const m = $("confirmModal"), y = $("confirmYes"), n = $("confirmNo");
          $("confirmMsg").innerText = msg;
          y.innerText = yes;
          y.className = "px-4 py-2 text-white text-xs font-medium rounded-lg " + (danger ? "bg-rose-600 hover:bg-rose-700" : "bg-indigo-600 hover:bg-indigo-700");
          const done = (v) => {
            m.classList.add("hidden");
            y.onclick = null;
            n.onclick = null;
            resolve(v);
          };
          y.onclick = () => done(true);
          n.onclick = () => done(false);
          m.classList.remove("hidden");
        });
      }

      // ===== Gambar stimulus =====
      let packageImages = {}, pendingImages = [], imgNote = "";
      const MARK = /[\[(]\s*(?:gambar|foto|img|image)\s*[:#]?\s*(\d+)\s*[\])]/i;
      function loadImages() {
        packageImages = store.get(KEYS.images, {}) || {};
      }
      function saveImages() {
        return store.set(KEYS.images, packageImages);
      }
      function stimHtml(q) {
        const imgs = packageImages[q.packageId] || [];
        const found = [];
        const text = esc(q.stimulus).replace(new RegExp(MARK.source, "gi"), (m, n) => { found.push(+n); return ""; }).trim();
        if (imgs.length && !found.length) {
          const pkg = [...questionsData.indo, ...questionsData.mtk].filter((x) => x.packageId === q.packageId);
          const stims = [...new Set(pkg.map((x) => x.stimulus).filter(Boolean))];
          const k = stims.indexOf(q.stimulus);
          if (!stims.some((s) => MARK.test(s)) && k >= 0 && imgs[k]) found.push(k + 1);
        }
        const pics = [...new Set(found)]
          .map((n) =>
            imgs[n - 1]
              ? '<img src="' + esc(imgs[n - 1]) + '" alt="Gambar ' + n + '" class="max-w-full h-auto mx-auto rounded-lg border border-slate-200 mb-3 block">'
              : '<div class="text-rose-500 italic mb-2">[gambar ' + n + " tidak ditemukan]</div>",
          )
          .join("");
        return pics + reflowText(text).map((p) => '<p class="mb-3">' + p.replace(/\n/g, "<br>") + "</p>").join("");
      }
      function resizeImage(file, maxW = 900) {
        return new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onerror = () => reject(new Error("Gagal membaca file gambar."));
          reader.onload = () => {
            const img = new Image();
            img.onerror = () => reject(new Error("File bukan gambar yang valid: " + file.name));
            img.onload = () => {
              const s = Math.min(1, maxW / img.width);
              const c = document.createElement("canvas");
              c.width = Math.round(img.width * s);
              c.height = Math.round(img.height * s);
              const ctx = c.getContext("2d");
              ctx.fillStyle = "#fff";
              ctx.fillRect(0, 0, c.width, c.height);
              ctx.drawImage(img, 0, 0, c.width, c.height);
              resolve(c.toDataURL("image/jpeg", 0.8));
            };
            img.src = reader.result;
          };
          reader.readAsDataURL(file);
        });
      }
      async function handleStimulusImages(e) {
        for (const f of Array.from(e.target.files)) {
          try {
            pendingImages.push(await resizeImage(f));
          } catch (err) {
            showToast(err.message, true);
          }
        }
        e.target.value = "";
        renderPendingImages();
      }
      function renderPendingImages() {
        if (!$("stimulusImagePreview")) return;
        $("stimulusImagePreview").innerHTML =
          pendingImages
            .map(
              (src, i) =>
                `<div class="relative"><img src="${esc(src)}" alt="Gambar ${i + 1}" class="h-16 w-16 object-cover rounded border border-slate-300"><span class="absolute bottom-0 left-0 bg-slate-900/70 text-white text-[10px] px-1 rounded-tr">#${i + 1}</span><button onclick="removePendingImage(${i})" class="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-rose-600 text-white text-[10px]" aria-label="Hapus gambar">✕</button></div>`,
            )
            .join("") || '<span class="text-slate-400">Belum ada gambar.</span>';
      }
      function removePendingImage(i) {
        pendingImages.splice(i, 1);
        renderPendingImages();
      }

      // ===== Stimulus berupa FILE (PDF / gambar): terbuka otomatis, 1 stimulus = 1 halaman, bisa zoom =====
      let stimMode = "teks", pendingStimFiles = [], stimFiles = {};
      function loadStimMeta() {
        stimFiles = store.get(KEYS.stimFiles, {}) || {};
      }
      function saveStimMeta() {
        return store.set(KEYS.stimFiles, stimFiles);
      }
      // Halaman ke-n (mulai 1) dari seluruh file stimulus satu paket.
      function stimPageInfo(pkg, n) {
        const m = stimFiles[pkg];
        if (!m) return null;
        let k = n;
        for (const f of m.files) {
          if (k <= f.pages) return { file: f, page: k };
          k -= f.pages;
        }
        return null;
      }
      async function dropStimFiles(pkg) {
        const m = stimFiles[pkg];
        if (!m) return;
        for (const f of m.files) {
          try { await idbDel(f.id); } catch (e) {}
        }
        delete stimFiles[pkg];
        saveStimMeta();
      }
