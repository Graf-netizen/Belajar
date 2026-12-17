      // =====================================================================
      // ALAT BANTU SOAL (Fase 8): impor/ekspor JSON + CSV dengan validasi, pratinjau, dan laporan baris bermasalah;
      // tambah soal baru, kolom Kesulitan dan Materi di editor, dan pencarian soal di dalam paket.
      // Namespace: BELAJAR.io
      //
      // FORMAT CSV (baris pertama = judul kolom; pemisah , ; atau tab dikenali otomatis; UTF-8):
      //   mapel (indo|mtk), paket, jenis (pg|pgk|bs|kat|short), soal, opsi_a ... opsi_j, kategori (hanya kat, pisah |),
      //   kunci, clue, pembahasan, stimulus, kesulitan (1-3), materi_judul, materi_hal, materi_cari
      //   kunci: pg = huruf (B) · pgk = huruf (A, C) · bs = Benar/Salah · kat = kategori tiap pernyataan (Benar | Salah | Benar)
      //          short = jawaban, alias dipisah | (limbah | limbah industri)
      // Soal bermasalah dilewati dan dilaporkan per baris; soal tanpa kunci tetap masuk dengan tanda "perlu ditinjau".
      // =====================================================================
      window.BELAJAR = window.BELAJAR || {};
      BELAJAR.io = (function () {
        const MAX_BYTES = 8 * 1048576, MAX_Q = 500, SHOW_ERR = 40;
        const LET = "ABCDEFGHIJ";
        const COLS = ["mapel", "paket", "jenis", "soal"].concat(LET.split("").map((l) => "opsi_" + l.toLowerCase()), ["kategori", "kunci", "clue", "pembahasan", "stimulus", "kesulitan", "materi_judul", "materi_hal", "materi_cari"]);
        const ALIAS = {
          mapel: "subject", subject: "subject", pelajaran: "subject", paket: "package", package: "package", nama_paket: "package",
          jenis: "type", tipe: "type", type: "type", jenis_soal: "type", soal: "question", pertanyaan: "question", question: "question",
          opsi: "opts", pilihan: "opts", options: "opts", kategori: "cats", cats: "cats", kunci: "key", jawaban: "key", answer: "key", key: "key",
          clue: "clue", petunjuk: "clue", hint: "clue", pembahasan: "disc", penjelasan: "disc", discussion: "disc", stimulus: "stim", teks: "stim", bacaan: "stim",
          kesulitan: "diff", difficulty: "diff", tingkat: "diff", materi_judul: "mtitle", materi_hal: "mpage", materi_halaman: "mpage", materi_cari: "mquery",
        };
        LET.split("").forEach((l) => { ALIAS["opsi_" + l.toLowerCase()] = "o" + l; ALIAS[l.toLowerCase()] = "o" + l; ALIAS["pilihan_" + l.toLowerCase()] = "o" + l; });
        const TYPE_ALIAS = {
          pg: "pg", mcq: "pg", "pilihan ganda": "pg", pgk: "pgk", multi: "pgk", jamak: "pgk", "pg kompleks": "pgk", "pg jamak": "pgk",
          bs: "bs", tf: "bs", "benar salah": "bs", "benar/salah": "bs", kat: "kat", kategori: "kat", "pg kategori": "kat",
          short: "short", isian: "short", "isian singkat": "short",
        };
        const isO = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
        const norm = (s) => String(s == null ? "" : s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
        const stripLet = (s) => String(s).replace(/^\s*[A-Ja-j][.):]\s+/, "").trim();

        // ---------- CSV ----------
        function parseCsv(text) {
          let t = String(text || "").replace(/^\uFEFF/, "");
          const first = t.split(/\r?\n/, 1)[0] || "";
          const cnt = (c) => { let n = 0, q = false; for (const ch of first) { if (ch === '"') q = !q; else if (!q && ch === c) n++; } return n; };
          const delim = [",", ";", "\t"].map((c) => [c, cnt(c)]).sort((a, b) => b[1] - a[1])[0][0];
          const rows = []; let row = [], f = "", q = false, i = 0, any = false;
          const endField = () => { row.push(f); f = ""; };
          const endRow = () => { endField(); if (row.some((x) => x.trim() !== "")) rows.push(row); row = []; any = false; };
          for (; i < t.length; i++) {
            const ch = t[i];
            if (q) {
              if (ch === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += ch;
            } else if (ch === '"' && f === "") { q = true; any = true; }
            else if (ch === delim) endField();
            else if (ch === "\n") endRow();
            else if (ch === "\r") { /* abaikan */ }
            else f += ch;
          }
          if (q) throw new Error("Tanda kutip (\") di file CSV tidak ditutup.");
          if (f !== "" || row.length || any) endRow();
          return rows;
        }
        const csvCell = (v) => { const s = v == null ? "" : String(v); return /[",\n\r;]/.test(s) || /^\s|\s$/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
        const toCsv = (rows) => "\uFEFF" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";

        // ---------- validasi satu soal (bentuk JSON paket) ----------
        // Mengembalikan { errs: [...], warns: [...] }. errs = soal dilewati. warns = soal tetap masuk.
        function check(x) {
          const errs = [], warns = [];
          if (!isO(x)) return { errs: ["bukan objek soal"], warns };
          const type = x.type || "pg";
          if (!TYPE_SHORT[type]) errs.push("jenis soal “" + String(type).slice(0, 20) + "” tidak dikenal");
          if (typeof x.question !== "string" || !x.question.trim()) errs.push("teks soal kosong");
          else if (x.question.length > 5000) errs.push("teks soal lebih dari 5000 huruf");
          const opts = Array.isArray(x.options) ? x.options : [];
          const needOpts = type === "pg" || type === "pgk" || type === "kat";
          if (needOpts) {
            if (opts.length < 2) errs.push("minimal 2 pilihan");
            else if (opts.length > 10) errs.push("maksimal 10 pilihan");
            else if (opts.some((o) => typeof o !== "string" || !o.trim())) errs.push("ada pilihan yang kosong");
          }
          const a = x.answer, inRange = (v, n) => Number.isInteger(v) && v >= 0 && v < n;
          if (!errs.length || type === "bs" || type === "short") {
            if (type === "pg") { if (a == null) warns.push("tanpa kunci jawaban (ditandai perlu ditinjau)"); else if (!inRange(a, opts.length)) errs.push("kunci di luar pilihan"); }
            else if (type === "pgk") {
              if (a == null || (Array.isArray(a) && !a.length)) warns.push("tanpa kunci jawaban (ditandai perlu ditinjau)");
              else if (!Array.isArray(a) || !a.every((v) => inRange(v, opts.length)) || new Set(a).size !== a.length) errs.push("kunci tidak sesuai pilihan");
            } else if (type === "bs") { if (a == null) warns.push("tanpa kunci jawaban (ditandai perlu ditinjau)"); else if (a !== 0 && a !== 1) errs.push("kunci benar/salah harus Benar atau Salah"); }
            else if (type === "kat") {
              const cats = Array.isArray(x.cats) ? x.cats : [];
              if (cats.length < 2 || cats.length > 6 || cats.some((c) => typeof c !== "string" || !c.trim())) errs.push("kategori harus 2–6 nama");
              else if (a == null) warns.push("tanpa kunci jawaban (ditandai perlu ditinjau)");
              else if (!Array.isArray(a) || a.length !== opts.length || !a.every((v) => inRange(v, cats.length))) errs.push("kunci kategori harus satu per pernyataan (" + opts.length + ")");
            } else if (type === "short") {
              const al = (Array.isArray(a) ? a : [a]).filter((s) => typeof s === "string" && s.trim());
              if (!al.length) warns.push("tanpa kunci jawaban (ditandai perlu ditinjau)");
              else if (al.some((s) => s.length > 200)) errs.push("jawaban isian lebih dari 200 huruf");
              else if (BELAJAR.qtypes.words(al[0]) > 3) warns.push("jawaban utama lebih dari 3 kata");
            }
          }
          if (x.difficulty != null && ![1, 2, 3].includes(x.difficulty)) warns.push("kesulitan harus 1, 2, atau 3 (diabaikan)");
          if (x.materialRef != null && (!isO(x.materialRef) || typeof x.materialRef.title !== "string" || !x.materialRef.title.trim())) warns.push("tautan materi tanpa judul (diabaikan)");
          return { errs, warns };
        }

        // ---------- satu baris CSV → bentuk JSON paket ----------
        function rowToQuestion(rec) {
          const errs = [], warns = [], g = (k) => (rec[k] == null ? "" : String(rec[k]).trim());
          const tr = g("type") ? TYPE_ALIAS[norm(g("type"))] : "pg";
          const type = tr || g("type");
          const x = { type, question: g("question"), stimulus: rec.stim ? String(rec.stim).trim() : "", discussion: g("disc"), clue: g("clue") };
          let opts = [];
          if (g("opts")) opts = g("opts").split("|").map((s) => s.trim());
          else {
            const cells = LET.split("").map((l) => g("o" + l));
            let last = -1; cells.forEach((c, i) => { if (c) last = i; });
            opts = cells.slice(0, last + 1);
            if (opts.some((c) => !c)) errs.push("pilihan kosong di tengah deret (opsi_a, opsi_b, …)");
          }
          const key = g("key");
          if (type === "bs") x.options = ["Benar", "Salah"];
          else if (type === "short") x.options = [];
          else x.options = opts.map((o, i) => (o ? LET[i] + ". " + stripLet(o) : ""));
          if (type === "kat") {
            const cs = g("cats") ? g("cats").split("|").map((s) => s.trim()).filter(Boolean) : ["Benar", "Salah"];
            x.cats = cs;
          }
          if (!key) x.answer = null;
          else if (type === "pg") { const m = key.toUpperCase().match(/^[A-J]\b/); x.answer = m ? LET.indexOf(m[0]) : -1; }
          else if (type === "pgk") { const ls = key.toUpperCase().match(/\b[A-J]\b/g); x.answer = ls ? [...new Set(ls)].map((l) => LET.indexOf(l)).sort((a, b) => a - b) : [-1]; }
          else if (type === "bs") { const k = norm(key); x.answer = /^(benar|betul|b|true|ya)$/.test(k) ? 0 : /^(salah|s|false|tidak)$/.test(k) ? 1 : -1; }
          else if (type === "kat") {
            const parts = key.split(/[|;]/).length > 1 ? key.split(/[|;]/) : key.split(",");
            const idx = parts.map((s) => s.trim()).filter(Boolean).map((s) => x.cats.findIndex((c) => norm(c) === norm(s)));
            x.answer = idx.length && idx.every((i) => i >= 0) ? idx : [-1];
          } else if (type === "short") x.answer = key.split("|").map((s) => s.trim()).filter(Boolean);
          const dRaw = g("diff");
          if (dRaw) { const d = parseInt(dRaw, 10); if ([1, 2, 3].includes(d)) x.difficulty = d; else warns.push("kesulitan harus 1, 2, atau 3 (diabaikan)"); }
          if (g("mtitle")) {
            const pg = parseInt(g("mpage"), 10);
            x.materialRef = { title: g("mtitle"), page: pg > 0 ? pg : 1 };
            if (g("mquery")) x.materialRef.query = g("mquery");
          } else if (g("mpage") || g("mquery")) warns.push("materi_hal/materi_cari tanpa materi_judul (diabaikan)");
          // kunci tidak terbaca → pesan yang jelas, bukan sekadar "kunci di luar pilihan"
          if (key && ((x.answer === -1) || (Array.isArray(x.answer) && x.answer.includes(-1)))) { errs.push("kunci “" + key.slice(0, 30) + "” tidak bisa dibaca untuk jenis " + type); x.answer = null; }
          const c = check(x);
          return { x, errs: errs.concat(c.errs), warns: warns.concat(c.warns) };
        }

        // ---------- membaca file → grup paket ----------
        // Hasil: { groups: [{ subject, name, items: [{ n, x, errs, warns, dup }], images }], fileName }
        function dupKey(x) { return norm((x.question || "") + "§" + (Array.isArray(x.options) ? x.options.join("¦") : "")); }
        function finishGroup(g) {
          const seen = new Map();
          g.items.forEach((it) => {
            if (it.errs.length) return;
            const k = dupKey(it.x);
            if (seen.has(k)) { it.errs.push("duplikat soal " + seen.get(k)); it.dup = true; } else seen.set(k, it.n);
          });
          return g;
        }
        function fromJson(d, stem) {
          let list, subject = "indo", name = stem, images;
          if (Array.isArray(d)) list = d;
          else if (isO(d) && d.app === "BELAJAR" && d.kind === "paket" && Array.isArray(d.questions)) {
            list = d.questions; subject = subjectResolve(d.subject, d.subjectName); if (typeof d.name === "string" && d.name.trim()) name = d.name.trim().slice(0, 80);
            if (Array.isArray(d.images)) images = d.images.filter((u) => typeof u === "string" && SAFE_IMG.test(u));
          } else throw new Error("Bukan file paket BELAJAR. Isi JSON harus berupa paket ({\"app\":\"BELAJAR\",\"kind\":\"paket\",…}) atau daftar soal.");
          if (!list.length) throw new Error("File tidak berisi soal.");
          if (list.length > MAX_Q) throw new Error("Maksimal " + MAX_Q + " soal per paket; file ini berisi " + list.length + ". Pecah menjadi beberapa file.");
          return [finishGroup({ subject, name, images, items: list.map((x, i) => Object.assign({ n: i + 1, x, ...check(x) })) })];
        }
        function fromCsv(text, stem) {
          const rows = parseCsv(text);
          if (rows.length < 2) throw new Error("CSV kosong: butuh baris judul kolom dan minimal satu soal.");
          const head = rows[0].map((h) => ALIAS[String(h).trim().toLowerCase().replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, "")] || null);
          if (!head.includes("question")) throw new Error("Kolom “soal” tidak ditemukan di baris judul. Unduh Contoh CSV untuk melihat formatnya.");
          const groups = new Map();
          rows.slice(1).forEach((r, ri) => {
            const rec = {}; head.forEach((k, i) => { if (k && r[i] !== undefined && rec[k] === undefined) rec[k] = r[i]; });
            const subject = subjectResolve(rec.subject || startSubject);
            const name = String(rec.package || "").trim().slice(0, 80) || stem;
            const gk = subject + "|" + name;
            if (!groups.has(gk)) groups.set(gk, { subject, name, items: [] });
            const g = groups.get(gk), res = rowToQuestion(rec);
            g.items.push({ n: ri + 2, x: res.x, errs: res.errs, warns: res.warns }); // n = nomor baris di file (judul = baris 1)
          });
          const out = [...groups.values()];
          out.forEach((g) => { if (g.items.length > MAX_Q) throw new Error("Paket “" + g.name + "” berisi " + g.items.length + " soal (maksimal " + MAX_Q + ")."); finishGroup(g); });
          return out;
        }
        async function readFile(file) {
          if (file.size > MAX_BYTES) throw new Error("File terlalu besar (maksimal 8 MB).");
          const text = await file.text(), stem = (file.name || "Paket impor").replace(/\.[^.]+$/, "").replace(/\.paket$/i, "").replace(/[-_]+/g, " ").trim().slice(0, 80) || "Paket impor";
          const isJson = /\.json$/i.test(file.name || "") || /^\s*[\[{]/.test(text);
          let groups;
          if (isJson) { let d; try { d = JSON.parse(text); } catch (e) { throw new Error("File bukan JSON yang valid."); } groups = fromJson(d, stem); }
          else groups = fromCsv(text, stem);
          return { fileName: file.name || "", groups };
        }

        // ---------- laporan ----------
        const isCsvSrc = () => st && /\.(csv|tsv|txt)$/i.test(st.fileName);
        function report() {
          const lines = ["Laporan impor: " + (st ? st.fileName : "")];
          if (!st) return lines.join("\n");
          st.groups.forEach((g) => {
            lines.push("", "Paket “" + g.name + "” (" + SUBJECT_NAME[g.subject] + ")");
            const label = (it) => (isCsvSrc() ? "baris " : "soal ke-") + it.n;
            g.items.forEach((it) => { it.errs.forEach((e) => lines.push("  DILEWATI  " + label(it) + ": " + e)); it.warns.forEach((e) => lines.push("  peringatan " + label(it) + ": " + e)); });
          });
          return lines.join("\n");
        }

        // ---------- modal pratinjau ----------
        let st = null, box = null;
        const download = (name, text, mime) => {
          const url = URL.createObjectURL(new Blob([text], { type: mime }));
          const a = document.createElement("a"); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 4000);
        };
        const okItems = (g) => g.items.filter((it) => !it.errs.length);
        function ensureBox() {
          if (box) return box;
          box = document.createElement("div");
          box.id = "ioModal";
          box.className = "fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[67] flex items-center justify-center hidden p-4";
          box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-label", "Impor soal");
          document.body.appendChild(box);
          if (typeof MODAL_IDS !== "undefined" && !MODAL_IDS.includes("ioModal")) MODAL_IDS.push("ioModal");
          box.addEventListener("input", (e) => {
            const t = e.target, gi = t.dataset && t.dataset.g;
            if (gi === undefined || !st) return;
            if (t.dataset.f === "name") st.groups[+gi].name = t.value.slice(0, 80);
          });
          box.addEventListener("change", (e) => {
            const t = e.target, gi = t.dataset && t.dataset.g;
            if (gi !== undefined && st && t.dataset.f === "subject") st.groups[+gi].subject = subjectResolve(t.value);
          });
          return box;
        }
        function paint() {
          const total = st.groups.reduce((a, g) => a + okItems(g).length, 0);
          const bad = st.groups.reduce((a, g) => a + g.items.length - okItems(g).length, 0);
          const warn = st.groups.reduce((a, g) => a + okItems(g).filter((it) => it.warns.length).length, 0);
          const lab = (it) => (isCsvSrc() ? "Baris " : "Soal ke-") + it.n;
          const F = "w-full p-2 border border-slate-300 rounded-lg text-sm";
          const gHtml = st.groups.map((g, gi) => {
            const ok = okItems(g), probs = [];
            g.items.forEach((it) => { it.errs.forEach((m) => probs.push('<li class="text-rose-600"><b>' + lab(it) + "</b> dilewati: " + esc(m) + "</li>")); it.warns.forEach((m) => { if (!it.errs.length) probs.push('<li class="text-amber-600"><b>' + lab(it) + "</b>: " + esc(m) + "</li>"); }); });
            const prev = ok.slice(0, 3).map((it) => '<li class="truncate"><span class="text-[10px] uppercase text-slate-400">' + esc(TYPE_SHORT[it.x.type || "pg"] || "") + "</span> " + esc(String(it.x.question).slice(0, 90)) + "</li>").join("");
            return '<section class="border border-slate-200 rounded-xl p-3 space-y-2">' +
              '<div class="flex gap-2"><input data-g="' + gi + '" data-f="name" maxlength="80" value="' + esc(g.name) + '" aria-label="Nama paket" class="' + F + ' font-semibold"/>' +
              '<select data-g="' + gi + '" data-f="subject" aria-label="Pelajaran" class="' + F + ' !w-auto">' + subjectIds().map((id) => '<option value="' + id + '"' + (g.subject === id ? " selected" : "") + ">" + SUBJECT_NAME[id] + "</option>").join("") + "</select></div>" +
              '<p class="text-xs text-slate-600"><b class="text-emerald-600">' + ok.length + " siap</b>" + (g.items.length - ok.length ? ' · <b class="text-rose-600">' + (g.items.length - ok.length) + " dilewati</b>" : "") + "</p>" +
              (prev ? '<ul class="text-xs text-slate-500 space-y-0.5" aria-label="Pratinjau soal">' + prev + "</ul>" : "") +
              (probs.length ? '<ul class="text-[11px] space-y-0.5 max-h-40 overflow-y-auto custom-scroll" aria-label="Masalah">' + probs.slice(0, SHOW_ERR).join("") + (probs.length > SHOW_ERR ? '<li class="text-slate-400">…dan ' + (probs.length - SHOW_ERR) + " lainnya (ada di laporan)</li>" : "") + "</ul>" : "") + "</section>";
          }).join("");
          box.innerHTML = '<div class="bg-white rounded-xl shadow-xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden">' +
            '<div class="p-4 border-b border-slate-200 flex justify-between items-center"><h3 class="font-bold text-base">Impor Soal</h3><button type="button" data-a="close" class="text-slate-400 hover:text-slate-600 text-lg" aria-label="Tutup">✕</button></div>' +
            '<div class="p-4 overflow-y-auto space-y-3 text-xs text-slate-600 custom-scroll"><p class="truncate">File: <b>' + esc(st.fileName) + "</b> · " + total + " soal siap" + (bad ? ", " + bad + " dilewati" : "") + (warn ? ", " + warn + " dengan peringatan" : "") + ".</p>" + gHtml + "</div>" +
            '<div class="p-4 border-t border-slate-200 flex flex-wrap gap-2 justify-end">' + (bad || warn ? '<button type="button" data-a="report" class="px-3 py-2 text-xs font-semibold text-indigo-600">Unduh laporan</button>' : "") +
            '<button type="button" data-a="close" class="px-3 py-2 text-xs font-semibold text-slate-600">Batal</button>' +
            '<button type="button" data-a="go" ' + (total ? "" : "disabled ") + 'class="px-4 py-2 text-xs font-bold bg-indigo-600 text-white rounded-lg disabled:opacity-40">Impor ' + total + " soal</button></div></div>";
          box.onclick = (e) => {
            const b = e.target.closest("[data-a]"); if (!b) { if (e.target === box) close(); return; }
            if (b.dataset.a === "close") close(); else if (b.dataset.a === "go") commit(); else if (b.dataset.a === "report") download("laporan-impor.txt", report(), "text/plain;charset=utf-8");
          };
        }
        function close() { if (box) box.classList.add("hidden"); st = null; }
        async function open(e) {
          const f = e && e.target && e.target.files && e.target.files[0];
          if (e && e.target) e.target.value = "";
          if (!f) return;
          try {
            st = await readFile(f);
            ensureBox(); paint(); box.classList.remove("hidden");
          } catch (err) { st = null; showToast(err.message || "Gagal membaca file.", true); }
        }
        function commit() {
          if (!st) return;
          const stamp = Date.now(), made = [];
          st.groups.forEach((g, gi) => {
            const ok = okItems(g); if (!ok.length) return;
            const pid = "pkg_" + (stamp + gi), subject = g.subject;
            let name = (g.name || "").trim().slice(0, 80) || "Paket impor";
            if (getUnits(subject).some((u) => u.name === name)) name = (name + " (impor)").slice(0, 80);
            const qs = ok.map((it, i) => importQuestion(it.x, i, pid, name, stamp + gi));
            questionsData[subject].push(...qs);
            if (g.images && g.images.length) { packageImages[pid] = g.images; saveImages(); }
            made.push({ name, subject, n: qs.length });
          });
          if (!made.length) { showToast("Tidak ada soal yang bisa diimpor.", true); return; }
          saveToLocalStorage();
          const last = made[made.length - 1];
          close();
          $("targetSubject").value = last.subject;
          $("targetSubject").dispatchEvent(new Event("change"));
          showToast(made.length === 1 ? "Paket “" + last.name + "” diimpor: " + last.n + " soal." : made.length + " paket diimpor (" + made.reduce((a, m) => a + m.n, 0) + " soal).");
        }

        // ---------- ekspor CSV + contoh ----------
        const keyCell = (q) => {
          if (!hasKey(q)) return "";
          const t = q.type || "pg";
          if (t === "kat") return q.answer.map((i) => (q.cats || [])[i]).join(" | ");
          if (t === "short") return BELAJAR.qtypes.keyList(q).join(" | ");
          if (t === "bs") return q.answer === 0 ? "Benar" : "Salah";
          return (Array.isArray(q.answer) ? q.answer : [q.answer]).map((i) => LET[i]).join(", ");
        };
        function questionRow(q, subject, pkg) {
          const t = q.type || "pg", o = (q.options || []).map(stripLet), mr = q.materialRef || {};
          return [subject, pkg, t, q.question || ""].concat(LET.split("").map((_, i) => (t === "bs" || t === "short" ? "" : o[i] || "")),
            [t === "kat" ? (q.cats || []).join(" | ") : "", keyCell(q), q.clue || "", q.discussion || "", q.stimulus || "", [1, 2, 3].includes(q.difficulty) ? q.difficulty : "", mr.title || "", mr.title ? mr.page || 1 : "", mr.query || ""]);
        }
        function exportCsv() {
          const u = mgUnit(); if (!u) return;
          const rows = [COLS].concat(u.questions.map((q) => questionRow(q, mg.subject, u.name)));
          download((u.name || "paket").replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-").slice(0, 50) + ".csv", toCsv(rows), "text/csv;charset=utf-8");
          const skipped = u.questions.filter((q) => q.stimPage).length;
          showToast("CSV diekspor: " + u.questions.length + " soal." + (skipped ? " Stimulus berupa file/gambar tidak ikut." : ""));
        }
        function downloadSample() {
          const mk = (t, q, o, extra) => Object.assign({ type: t, question: q, options: o.map((x, i) => LET[i] + ". " + x) }, extra);
          const rows = [COLS,
            questionRow(mk("pg", "Ibu kota Indonesia adalah …", ["Bandung", "Jakarta", "Surabaya", "Medan"], { answer: 1, clue: "Ingat kota di Pulau Jawa.", discussion: "Jakarta adalah ibu kota saat ini.", difficulty: 1 }), "indo", "Contoh CSV"),
            questionRow(mk("pgk", "Pilih semua bilangan prima.", ["2", "4", "5", "9"], { answer: [0, 2], discussion: "2 dan 5 hanya punya dua faktor.", difficulty: 2 }), "mtk", "Contoh CSV"),
            questionRow({ type: "bs", question: "7 × 8 = 56", options: ["Benar", "Salah"], answer: 0, difficulty: 1 }, "mtk", "Contoh CSV"),
            questionRow(mk("kat", "Tentukan benar atau salah.", ["3 + 4 = 7", "5 × 5 = 20"], { cats: ["Benar", "Salah"], answer: [0, 1] }), "mtk", "Contoh CSV"),
            questionRow({ type: "short", question: "Hasil dari 15 − 22 adalah …", options: [], answer: ["-7"], discussion: "15 − 22 = −7", materialRef: { title: "Bilangan Bulat", page: 3, query: "pengurangan" } }, "mtk", "Contoh CSV"),
          ];
          download("contoh-soal.csv", toCsv(rows), "text/csv;charset=utf-8");
        }
        return { parseCsv, toCsv, check, rowToQuestion, readFile, open, commit, close, exportCsv, downloadSample, report, COLS, _state: () => st };
      })();

      // ===== Editor paket: tambah soal, kesulitan, tautan materi, cari soal =====
      // (kait ke 09-manage.js: mgQCard/mgInput memanggil BELAJAR.edx; di sini hanya fungsi pembantunya)
      BELAJAR.edx = (function () {
        const F = "w-full p-2 border border-slate-300 rounded-lg text-sm";
        const lbl = (t) => '<label class="block text-[11px] font-semibold text-slate-500 mb-1">' + t + "</label>";
        // Kolom tambahan di kartu soal (kesulitan + tautan materi)
        function extraFields(q) {
          const mr = q.materialRef || {}, d = [1, 2, 3].includes(q.difficulty) ? q.difficulty : 0;
          return '<div class="grid grid-cols-3 gap-2"><div>' + lbl("Kesulitan") + '<select data-f="diff" class="' + F + '">' + [["", "—"], [1, "1 Mudah"], [2, "2 Sedang"], [3, "3 Sulit"]].map(([v, l]) => '<option value="' + v + '"' + (+v === d && v !== "" || (v === "" && !d) ? " selected" : "") + ">" + l + "</option>").join("") + "</select></div>" +
            '<div class="col-span-2">' + lbl("Tautan materi (judul materi)") + '<input data-f="mtitle" maxlength="120" value="' + esc(mr.title || "") + '" placeholder="mis. Teks Eksposisi" class="' + F + '"/></div>' +
            '<div>' + lbl("Halaman") + '<input data-f="mpage" type="number" min="1" max="9999" inputmode="numeric" value="' + (mr.title ? mr.page || 1 : "") + '" class="' + F + '"/></div>' +
            '<div class="col-span-2">' + lbl("Kata dicari di halaman (opsional)") + '<input data-f="mquery" maxlength="60" value="' + esc(mr.query || "") + '" class="' + F + '"/></div></div>';
        }
        // Membaca kolom tambahan dari kartu → { difficulty?, materialRef? } (nilai kosong = dihapus)
        function readExtra(d) {
          const v = (k) => { const e = d.querySelector('[data-f="' + k + '"]'); return e ? e.value : ""; };
          const out = {}, df = parseInt(v("diff"), 10), title = v("mtitle").trim();
          out.difficulty = [1, 2, 3].includes(df) ? df : undefined;
          if (title) { const pg = parseInt(v("mpage"), 10), qy = v("mquery").trim().slice(0, 60); out.materialRef = { title: title.slice(0, 120), page: pg > 0 && pg < 10000 ? pg : 1 }; if (qy) out.materialRef.query = qy; }
          else out.materialRef = undefined;
          return out;
        }
        // Tombol tambah soal. gi = indeks bagian (stimulus) di editor, atau -1 = soal baru tanpa stimulus di akhir paket.
        function addQuestion(gi) {
          const u = mgUnit(); if (!u) return;
          const list = questionsData[mg.subject];
          if (u.questions.length >= 500) { showToast("Satu paket maksimal 500 soal.", true); return; }
          const ids = gi >= 0 ? mg.groups[gi] || [] : [];
          const ref = ids.length ? list.find((x) => x.id === ids[ids.length - 1]) : null;
          const nq = {
            id: "cust_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), packageId: mg.pkg, packageName: u.name,
            stimulus: ref ? ref.stimulus || "" : "", type: "pg", question: "", options: [], answer: null, discussion: "", clue: "", needsReview: true,
          };
          if (ref && ref.stimPage) nq.stimPage = ref.stimPage;
          if (ref) list.splice(list.indexOf(ref) + 1, 0, nq);
          else { const last = [...list].reverse().find((x) => (x.packageId || x.id) === mg.pkg); list.splice(last ? list.indexOf(last) + 1 : list.length, 0, nq); }
          saveToLocalStorage();
          renderMgEdit();
          const card = document.querySelector('#mgEdit details[data-q="' + nq.id + '"]');
          if (card) { card.open = true; card.scrollIntoView({ block: "center" }); const t = card.querySelector('[data-f="question"]'); if (t) t.focus({ preventScroll: true }); }
        }
        // Cari soal di dalam paket yang sedang diedit: menyembunyikan kartu yang tidak cocok.
        function filter(text) {
          const u = mgUnit(); if (!u) return;
          const terms = norm(text).split(" ").filter(Boolean);
          const hit = new Map(u.questions.map((q) => [q.id, !terms.length || terms.every((t) => norm((q.question || "") + " " + (q.options || []).join(" ") + " " + (q.stimulus || "") + " " + (q.discussion || "")).includes(t))]));
          let n = 0;
          document.querySelectorAll("#mgEdit details[data-q]").forEach((d) => { const s = hit.get(d.dataset.q) !== false; d.classList.toggle("hidden", !s); if (s) n++; });
          document.querySelectorAll("#mgEdit section").forEach((s) => s.classList.toggle("hidden", !!terms.length && !s.querySelector("details[data-q]:not(.hidden)")));
          const c = document.getElementById("mgFindCount"); if (c) c.textContent = terms.length ? n + " dari " + u.questions.length + " soal cocok" : "";
        }
        const norm = (t) => String(t == null ? "" : t).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
        return { extraFields, readExtra, addQuestion, filter };
      })();
