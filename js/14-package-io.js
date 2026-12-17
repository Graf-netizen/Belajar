      // ===== Satu file berisi semuanya: stimulus + soal + kunci + clue (+ pembahasan) =====
      // Memecah teks gabungan menjadi dua teks yang sudah dikenal aplikasi: teks stimulus (dengan penanda ### dan rentang nomor soal)
      // dan teks soal (lengkap dengan baris Kunci, Clue, dan Pembahasan). Kunci/clue/pembahasan boleh menempel di tiap soal,
      // atau berupa daftar bernomor di bagian akhir file ("KUNCI JAWABAN", "CLUE", "PEMBAHASAN").
      const CMB_OPT = /^\(?[A-Ea-e][.)]\s*\S/;
      const CMB_LABEL = /^(?:kunci|jawaban|clue|petunjuk|hint|pembahasan|penjelasan|kategori)\b[^:\-\n]{0,24}[:\-]/i;
      const CMB_CUE = /^\s*(?:bacalah|cermatilah|cermati|simaklah|simak|perhatikan(?:lah)?)\s+(?:teks|bacaan|wacana|kutipan|cerita|puisi|gambar|tabel|data|grafik|diagram|paragraf)\b/i;
      const CMB_ANS = "(?:[A-E]|Benar|Salah|Setuju|Tidak\\s+Setuju|Ya|Tidak)(?![A-Za-z])";
      const CMB_PAIR = new RegExp("(\\d{1,3})\\s*[.\\-:)–]\\s*(" + CMB_ANS + "(?:\\s*[,&]\\s*" + CMB_ANS + ")*)", "gi");
      const CMB_ENTRY = /^(\d{1,3})\s*[.)\-:–]\s*(.*)$/;
      const cmbNormAns = (a) =>
        a.split(/\s*[,&]\s*/).map((x) => (/^[a-e]$/i.test(x) ? x.toUpperCase() : x.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()))).join(", ");
      function cmbPairs(txt) {
        const out = [];
        CMB_PAIR.lastIndex = 0;
        let m;
        while ((m = CMB_PAIR.exec(txt))) out.push([parseInt(m[1], 10), cmbNormAns(m[2])]);
        return out;
      }
      function analyzeCombined(raw) {
        const src = normalizeImportedText(raw).split("\n").map((x) => x.trim());
        const lines = [];
        src.forEach((x) => { if (x === "" && (!lines.length || lines[lines.length - 1] === "")) return; lines.push(x); });
        const HEAD = {
          key: /^(?:kunci(?:\s+jawaban)?|jawaban|answer\s*key)\b(?:\s+(?:dan|&)\s+pembahasan)?\s*[:\-]?\s*(.*)$/i,
          clue: /^(?:clue|petunjuk(?:\s+jawaban)?|hint)s?\s*[:\-]?\s*(.*)$/i,
          disc: /^(?:pembahasan|penjelasan)(?:\s+soal)?\s*[:\-]?\s*(.*)$/i,
        };
        const look = (i, rest) => {
          let t = rest, c = 0;
          for (let j = i + 1; j < lines.length && c < 6; j++) { if (lines[j] === "") continue; t += "\n" + lines[j]; c++; }
          return t;
        };
        // 1. kandidat soal: baris bernomor yang diikuti pilihan jawaban
        const docHasOpt = lines.some((x) => CMB_OPT.test(x));
        const hasOptsAhead = (i, n) => {
          if (/\b[Aa][.)]\s.+\b[Bb][.)]\s/.test(lines[i])) return true;
          for (let j = i + 1; j < Math.min(lines.length, i + 15); j++) {
            const t = lines[j];
            if (NUM_PREFIX.test(t) && parseInt(t.match(/\d{1,3}/)[0], 10) === n + 1) break;
            if (CMB_OPT.test(t) || /^kategori\s*:/i.test(t)) return true;
          }
          return false;
        };
        let cand = [];
        lines.forEach((t, i) => {
          if (!t || !NUM_PREFIX.test(t) || !t.replace(NUM_PREFIX, "").trim()) return;
          const n = parseInt(t.match(/\d{1,3}/)[0], 10);
          if (docHasOpt && !hasOptsAhead(i, n)) return;
          cand.push({ i, n });
        });
        const firstCand = cand.length ? cand[0].i : -1;
        // 2. bagian akhir: daftar kunci / clue / pembahasan bernomor (hanya yang berada setelah soal pertama;
        //    "PETUNJUK" berisi langkah bernomor di awal dokumen tidak dianggap clue)
        const secs = [];
        for (let i = Math.max(0, firstCand + 1); i < lines.length; i++) {
          const t = lines[i];
          if (!t) continue;
          for (const type of ["key", "clue", "disc"]) {
            const m = t.match(HEAD[type]);
            if (!m) continue;
            const rest = (m[1] || "").trim(), lk = look(i, rest);
            const ok = type === "key"
              ? cmbPairs(rest).length >= 2 || (!rest && cmbPairs(lk).length >= 2)
              : !rest && lk.split("\n").filter((x) => /^\d{1,3}\s*[.)\-:–]\s*\S/.test(x)).length >= 2;
            if (ok) { secs.push({ type, at: i, rest }); break; }
          }
        }
        const bodyEnd = secs.length ? secs[0].at : lines.length;
        const keyMap = {}, clueMap = {}, discMap = {};
        secs.forEach((s, k) => {
          const end = k + 1 < secs.length ? secs[k + 1].at : lines.length;
          const sec = [s.rest, ...lines.slice(s.at + 1, end)].filter((x) => x !== "");
          if (s.type === "key") cmbPairs(sec.join("\n")).forEach(([n, a]) => { if (!(n in keyMap)) keyMap[n] = a; });
          else {
            const map = s.type === "clue" ? clueMap : discMap;
            let cur = null;
            sec.forEach((x) => {
              const e = x.match(CMB_ENTRY);
              if (e && (cur === null || parseInt(e[1], 10) === cur + 1 || parseInt(e[1], 10) === cur)) { cur = parseInt(e[1], 10); map[cur] = (map[cur] ? map[cur] + " " : "") + e[2].trim(); }
              else if (cur !== null) map[cur] = (map[cur] + " " + x).trim();
            });
          }
        });
        // 3. pilih rangkaian nomor soal berurutan yang paling panjang (daftar bernomor di dalam wacana ikut jadi kandidat bila ada pilihan di bawahnya)
        const body = lines.slice(0, bodyEnd);
        cand = cand.filter((c) => c.i < bodyEnd);
        const len = [], prev = [];
        cand.forEach((c, x) => {
          len[x] = 1; prev[x] = -1;
          for (let p = 0; p < x; p++) if ((c.n === cand[p].n + 1 || c.n === cand[p].n + 2) && len[p] + 1 > len[x]) { len[x] = len[p] + 1; prev[x] = p; }
        });
        const firstOf = (x) => { while (prev[x] >= 0) x = prev[x]; return x; };
        let bestX = -1;
        cand.forEach((c, x) => {
          if (bestX < 0 || len[x] > len[bestX] || (len[x] === len[bestX] && cand[firstOf(x)].n < cand[firstOf(bestX)].n)) bestX = x;
        });
        const qs = [];
        for (let x = bestX; x >= 0; x = prev[x]) qs.unshift(cand[x]);
        if (!qs.length) return { stimulusText: "", soalText: "", stats: { questions: 0, stimuli: 0, keys: 0, clues: 0, discs: 0, missingKey: [] } };
        // 4. potong tiap soal; cari stimulus yang menempel di akhir soal sebelumnya
        const cueOf = (t) => STIM_HEAD.test(t) || STIM_INSTR.test(t) || CMB_CUE.test(t);
        const stims = []; // { lines, cue, firstQ }
        const blocks = [];
        // teks sebelum soal pertama = stimulus pertama (judul/petunjuk umum dibuang)
        let pre = body.slice(0, qs[0].i);
        const JUNK = /^(?:soal|latihan|ujian|ulangan|tes|try\s*out|nama|kelas|mata\s+pelajaran|waktu|hari|tanggal|petunjuk|pilihlah|berilah|kerjakan)\b/i;
        const HDR = /soal|latihan|ujian|ulangan|penilaian|semester|tahun\s+(?:ajaran|pelajaran)|kelas|mata\s+pelajaran|try\s*out|paket/i;
        for (let guard = 0; guard < 4 && pre.length && /^(?:petunjuk|pilihlah|berilah|kerjakan|bacalah\s+(?:doa|basmalah))/i.test(pre[0]) && !cueOf(pre[0]); guard++) {
          const cutAt = pre.indexOf("");
          pre = cutAt < 0 ? [] : pre.slice(cutAt + 1);
        }
        while (pre.length && (pre[0] === "" || (JUNK.test(pre[0]) && pre[0].length <= 70) || (pre[0].length <= 80 && pre[0] === pre[0].toUpperCase() && HDR.test(pre[0]) && !cueOf(pre[0])))) pre.shift();
        while (pre.length && pre[pre.length - 1] === "") pre.pop();
        if (pre.join(" ").length >= 40) stims.push({ lines: pre, firstQ: qs[0].n });
        qs.forEach((q, k) => {
          const end = k + 1 < qs.length ? qs[k + 1].i : body.length;
          let cut = -1, seenOpt = false, lastLabel = false, blank = false, inDisc = false;
          for (let j = q.i + 1; j < end; j++) {
            const t = body[j];
            if (!t) { blank = true; continue; }
            if ((seenOpt || lastLabel) && cueOf(t)) { cut = j; break; }
            if (CMB_OPT.test(t)) { seenOpt = true; lastLabel = false; inDisc = false; blank = false; continue; }
            if (CMB_LABEL.test(t)) { lastLabel = true; inDisc = /^(?:pembahasan|penjelasan)/i.test(t); blank = false; continue; }
            if ((seenOpt || lastLabel) && blank && !/^[a-z]/.test(t)) {
              // paragraf yang terpisah baris kosong: panjang, atau sisa teks pendek tepat sebelum soal berikutnya = stimulus tanpa penanda
              const rest = body.slice(j, end).filter((x) => x !== "");
              if (t.length >= (inDisc ? 120 : 160) || (!inDisc && rest.length <= 4 && rest.join(" ").length >= 80 && !CMB_LABEL.test(t))) { cut = j; break; }
            }
            blank = false;
          }
          const qLines = body.slice(q.i, cut < 0 ? end : cut);
          while (qLines.length && qLines[qLines.length - 1] === "") qLines.pop();
          blocks.push({ n: q.n, lines: qLines });
          if (cut >= 0 && k + 1 < qs.length) {
            const sl = body.slice(cut, end);
            while (sl.length && sl[sl.length - 1] === "") sl.pop();
            stims.push({ lines: sl, firstQ: qs[k + 1].n });
          }
        });
        // 5. susun stimulus: judul + rentang nomor soal
        const lastN = qs[qs.length - 1].n;
        const stimOut = stims.map((s, idx) => {
          let lns = s.lines.slice(), from = s.firstQ, to = idx + 1 < stims.length ? stims[idx + 1].firstQ - 1 : lastN;
          const first = lns[0] || "";
          if (cueOf(first)) {
            const h = first.match(STIM_HEAD), r = first.match(STIM_RANGE);
            let rem = h ? h[1] : "";
            if (r) {
              const ns = r[1].match(/\d{1,3}/g).map(Number);
              from = Math.min(...ns); to = Math.max(...ns);
              if (rem && !rem.replace(new RegExp(STIM_RANGE.source, "gi"), "").replace(/[()\[\]:.,;!\-–—]|\buntuk\b|\bguna\b|\bsoal\b|\bnomor\b|\bno\b/gi, "").trim()) rem = "";
            }
            lns.shift();
            if (rem) lns.unshift(rem);
          }
          while (lns.length && lns[0] === "") lns.shift();
          const rng = from === to ? " untuk soal nomor " + from : " untuk soal nomor " + from + "-" + to;
          return "### Stimulus " + (idx + 1) + rng + "\n" + lns.filter((x, i, a) => !(x === "" && a[i - 1] === "")).join("\n").trim();
        });
        // 6. susun soal + sisipkan kunci / clue / pembahasan yang terpisah di akhir file
        let keys = 0, clues = 0, discs = 0;
        const missingKey = [];
        const soalOut = blocks.map((b) => {
          const txt = b.lines.filter((x) => x !== "").join("\n");
          const hasKey = /(?:^|\n)\s*(?:kunci|jawaban)\b[^\n:\-]{0,24}[:\-]/i.test(txt);
          const hasClue = /\n\s*(?:clue|petunjuk|hint)\s*[:\-]/i.test(txt);
          const hasDisc = /\n\s*(?:pembahasan|penjelasan)\s*[:\-]/i.test(txt);
          let add = "";
          if (!hasKey && keyMap[b.n]) add += "\nKunci: " + keyMap[b.n];
          if (!hasClue && clueMap[b.n]) add += "\nClue: " + clueMap[b.n];
          if (!hasDisc && discMap[b.n]) add += "\nPembahasan: " + discMap[b.n];
          if (hasKey || keyMap[b.n]) keys++; else missingKey.push(b.n);
          if (hasClue || clueMap[b.n]) clues++;
          if (hasDisc || discMap[b.n]) discs++;
          // kunci/clue dari daftar akhir ditaruh sebelum Pembahasan bawaan soal bila ada
          return txt + add;
        });
        return {
          stimulusText: stimOut.join("\n\n"),
          soalText: soalOut.join("\n\n"),
          stats: { questions: blocks.length, stimuli: stimOut.length, keys, clues, discs, missingKey },
        };
      }

      let srcMode = "split"; // split = stimulus (File 1) + soal (File 2); combined = 1 file berisi semuanya
      const SRC_HINT = {
        split: "Stimulus di File 1, soal di File 2 (kunci dan clue ditulis di bawah tiap soal).",
        combined: "Satu file berisi stimulus, soal, kunci jawaban, dan clue. Aplikasi mendeteksinya sendiri. Kunci, clue, dan pembahasan boleh di bawah tiap soal atau berupa daftar bernomor di akhir file (KUNCI JAWABAN, CLUE, PEMBAHASAN).",
      };
      function paintSrcMode() {
        if (!$("srcSplit")) return;
        const on = "bg-white shadow-sm text-indigo-600", off = "text-slate-500 hover:text-slate-700";
        [["split", "srcSplit"], ["combined", "srcCombined"]].forEach(([m, id]) => {
          $(id).className = "flex-1 py-2 rounded-lg text-xs font-semibold transition " + (srcMode === m ? on : off);
          $(id).setAttribute("aria-checked", String(srcMode === m));
        });
        $("srcHint").innerText = SRC_HINT[srcMode];
        $("soalLabel").innerText = srcMode === "combined" ? "File Gabungan: Stimulus + Soal + Kunci + Clue" : "File 2: Daftar Pertanyaan";
        $("stimTextBox").classList.toggle("hidden", stimMode !== "teks" || srcMode === "combined");
      }
      function setSrcMode(m) {
        if (m === "combined" && stimMode === "file") { showToast("File gabungan hanya untuk stimulus berbentuk Teks.", true); return; }
        srcMode = m === "combined" ? "combined" : "split";
        paintSrcMode();
      }
      async function loadCombinedFile(file) {
        const st = $("soalFileStatus");
        st.className = "text-slate-500";
        st.innerText = "Membaca " + file.name + "...";
        try {
          const text = await readTextOrPdf(file, true);
          if (!text.trim()) throw new Error("Tidak ada teks yang terbaca. PDF hasil scan atau foto tidak bisa dibaca; gunakan PDF yang teksnya bisa disorot.");
          const r = analyzeCombined(text);
          if (!r.stats.questions) throw new Error("Tidak ada soal yang terdeteksi. Pastikan soal diberi nomor (1. 2. 3. ...) dan punya pilihan A. B. C. D.");
          $("stimulusTextInput").value = r.stimulusText;
          $("soalTextInput").value = r.soalText;
          const x = r.stats;
          st.className = "text-emerald-600";
          st.innerText = "✓ " + file.name + ": " + x.questions + " soal · " + x.stimuli + " stimulus · kunci " + x.keys + "/" + x.questions + " · clue " + x.clues + "/" + x.questions +
            (x.discs ? " · pembahasan " + x.discs + "/" + x.questions : "") +
            (x.missingKey.length ? ". Kunci belum ketemu untuk soal " + x.missingKey.slice(0, 8).join(", ") + (x.missingKey.length > 8 ? "…" : "") + ". " : ". ") +
            "Hasilnya bisa dicek dan diperbaiki lewat tombol Ubah Soal.";
          return true;
        } catch (err) {
          st.className = "text-rose-600";
          st.innerText = "✕ " + (err && err.message ? err.message : "Gagal membaca file.");
          return false;
        }
      }
      document.addEventListener("DOMContentLoaded", paintSrcMode);


      // ----- Periksa jawaban langsung (hanya mode pembelajaran) -----
      function paintCheck() {
        const btn = $("checkBtn"), box = $("checkBox"), q = currentQuestions[currentIndex];
        const on = examMode === "belajar" && !!q, open = on && checkOpen[currentIndex];
        btn.classList.toggle("hidden", !on);
        box.classList.toggle("hidden", !open);
        if (!open) return;
        const ua = userAnswers[currentIndex];
        const [head, cls] = !answered(ua) ? ["Belum dijawab. Pilih jawaban dulu, lalu tekan Periksa lagi.", "bg-amber-50 text-amber-700"]
          : !hasKey(q) ? ["Soal ini belum punya kunci jawaban.", "bg-slate-100 text-slate-500"]
          : isCorrect(q, ua) ? ["Benar", "bg-emerald-50 text-emerald-700"] : ["Salah", "bg-rose-100 text-rose-700"];
        box.className = "mt-3 rounded-xl border border-slate-200 px-3 py-2.5 text-sm space-y-1 " + cls;
        box.innerHTML = "<b>" + head + "</b>" + (hasKey(q) ? "<div>Kunci: " + esc(fmtAns(q, q.answer)) + "</div>" : "") + (q.discussion ? '<div class="pt-1">' + esc(q.discussion) + "</div>" : "");
      }
      function toggleCheck() {
        if (examMode !== "belajar") return;
        if (checkOpen[currentIndex]) delete checkOpen[currentIndex];
        else checkOpen[currentIndex] = 1;
        paintCheck();
        typeset($("checkBox"));
      }

      // ===== Ekspor / impor satu paket soal (JSON) =====
      function mgExport() {
        const u = mgUnit();
        if (!u) return;
        if (u.questions.some((q) => q.stimPage)) { showToast("Paket dengan stimulus berbentuk file belum bisa diekspor. Pakai Cadangan Data di Pengaturan.", true); return; }
        const data = {
          app: "BELAJAR", kind: "paket", version: 1, subject: mg.subject, subjectName: SUBJECT_NAME[mg.subject], name: u.name,
          questions: u.questions.map(({ id, packageId, packageName, ...rest }) => rest),
          images: (packageImages[u.key] || []).filter((x) => typeof x === "string"),
        };
        const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: "application/json" }));
        const a = document.createElement("a");
        a.href = url;
        a.download = (u.name || "paket").replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-").slice(0, 50) + ".paket.json";
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        showToast("Paket diekspor. Kirim file ini ke perangkat lain lalu pakai Impor Paket.");
      }
      const impStr = (v, max = 5000) => (typeof v === "string" ? v.slice(0, max) : "");
      const impAns = (a) => (Number.isInteger(a) && a >= -1 && a < 20 ? a : null);
      function importQuestion(x, i, pid, name, stamp) {
        const type = x && x.type ? x.type : "pg";
        if (!isObj(x) || !impStr(x.question).trim() || !TYPE_SHORT[type]) throw new Error("Soal ke-" + (i + 1) + " tidak valid.");
        let answer = Array.isArray(x.answer) ? x.answer.map(impAns) : impAns(x.answer);
        if (Array.isArray(answer) && answer.some((v) => v === null)) answer = null;
        let materialRef;
        if (x.materialRef && typeof x.materialRef === "object" && typeof x.materialRef.title === "string" && x.materialRef.title.trim()) {
          const pg = Number.isInteger(x.materialRef.page) && x.materialRef.page > 0 && x.materialRef.page < 10000 ? x.materialRef.page : 1, qy = typeof x.materialRef.query === "string" ? impStr(x.materialRef.query, 60).trim() : "";
          materialRef = qy ? { title: impStr(x.materialRef.title, 120).trim(), page: pg, query: qy } : { title: impStr(x.materialRef.title, 120).trim(), page: pg };
        }
        if (type === "short") { // isian singkat: jawaban = teks (boleh beberapa alias)
          const al = (Array.isArray(x.answer) ? x.answer : [x.answer]).map((s) => impStr(s, 200).trim()).filter(Boolean).slice(0, 10);
          answer = al.length ? al : null;
        }
        return {
          id: "cust_" + stamp + "_" + i, packageId: pid, packageName: name,
          stimulus: impStr(x.stimulus, 20000), type, question: impStr(x.question),
          materialRef,
          difficulty: [1, 2, 3].includes(x.difficulty) ? x.difficulty : undefined,
          options: type === "bs" ? ["Benar", "Salah"] : type === "short" ? [] : (Array.isArray(x.options) ? x.options.slice(0, 10).map((o) => impStr(o, 500)) : []),
          cats: type === "kat" && Array.isArray(x.cats) ? x.cats.slice(0, 6).map((o) => impStr(o, 100)) : undefined,
          answer, discussion: impStr(x.discussion), clue: impStr(x.clue, 1000), needsReview: !!x.needsReview || answer === null,
        };
      }
      async function importPackage(e) {
        const f = e.target.files[0];
        e.target.value = "";
        if (!f) return;
        try {
          if (f.size > 8 * 1048576) throw new Error("File terlalu besar (maksimal 8 MB).");
          let d;
          try { d = JSON.parse(await f.text()); } catch (err) { throw new Error("File bukan JSON yang valid."); }
          if (!isObj(d) || d.app !== "BELAJAR" || d.kind !== "paket" || !Array.isArray(d.questions) || !d.questions.length || d.questions.length > 500) throw new Error("Bukan file paket BELAJAR yang valid.");
          const subject = subjectResolve(d.subject, d.subjectName), stamp = Date.now(), pid = "pkg_" + stamp;
          let name = impStr(d.name, 80).trim() || "Paket impor";
          if (getUnits(subject).some((u) => u.name === name)) name = (name + " (impor)").slice(0, 80); // beda nama dari paket yang sudah ada
          const qs = d.questions.map((x, i) => importQuestion(x, i, pid, name, stamp));
          questionsData[subject].push(...qs);
          const imgs = Array.isArray(d.images) ? d.images.filter((u) => typeof u === "string" && SAFE_IMG.test(u)) : [];
          if (imgs.length) { packageImages[pid] = imgs; saveImages(); }
          saveToLocalStorage();
          $("targetSubject").value = subject;
          $("targetSubject").dispatchEvent(new Event("change"));
          showToast("Paket “" + name + "” diimpor: " + qs.length + " soal.");
        } catch (err) {
          showToast(err.message || "Gagal mengimpor paket.", true);
        }
      }


