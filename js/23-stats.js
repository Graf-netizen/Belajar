      // =====================================================================
      // STATISTIK & BELAJAR CERDAS (Fase 5). Namespace: BELAJAR.stats
      //  - Grafik garis SVG murni (tren skor; titik bisa diketuk/difokus untuk tooltip; filter pelajaran + rentang waktu).
      //  - Statistik per soal "belajar_qstats_v1" { schemaVersion:1, items:{ "pelajaran|paket|sidik": { s, pk, fp, c, w, k, t, rem } } }
      //      c = benar, w = salah/kosong, k = benar beruntun, t = terakhir dijawab, rem = 1 bila masuk daftar Remedial.
      //    Salah/kosong -> masuk Remedial (k=0). Benar -> k+1; saat k >= REM_STREAK (3) soal KELUAR dari Remedial.
      //    Bila belum ada data, diisi dari riwayat lama (detail tiap soal tersimpan di riwayat).
      //  - Pengulangan berjarak (SRS 1/3/7 hari, js/07-review.js) disambungkan di sini lewat record(); dipakai Remedial dan Harian.
      //  - Analisis kelemahan per paket dari riwayat. "Bab" = paket.
      // =====================================================================
      window.BELAJAR = window.BELAJAR || {};
      BELAJAR.stats = (function () {
        const QKEY = "belajar_qstats_v1", REM_STREAK = 3, CAP = 3000, REM_MAX = 30, MIN_SAMPLE = 5;
        let db = null;
        const fp = (q) => String(q.question || "").slice(0, 120);
        const keyOf = (s, pk, f) => s + "|" + (pk || "") + "|" + f;
        const blank = (s, pk, f) => ({ s, pk: pk || "", fp: f, c: 0, w: 0, k: 0, t: 0, rem: 0 });
        function apply(it, ok, t) {
          if (ok) { it.c++; it.k++; if (it.rem && it.k >= REM_STREAK) it.rem = 0; }
          else { it.w++; it.k = 0; it.rem = 1; }
          it.t = t;
        }
        function load() {
          try { const o = JSON.parse(localStorage.getItem(QKEY)); if (o && o.items && typeof o.items === "object" && !Array.isArray(o.items)) { db = o; return true; } } catch (e) {}
          db = null; return false;
        }
        function save() {
          if (!db) return;
          const ks = Object.keys(db.items);
          if (ks.length > CAP) ks.filter((k) => !db.items[k].rem).sort((a, b) => db.items[a].t - db.items[b].t).slice(0, ks.length - CAP).forEach((k) => delete db.items[k]);
          try { localStorage.setItem(QKEY, JSON.stringify(db)); } catch (e) {}
          if (typeof syncSoon === "function") syncSoon();
        }
        // Mengisi statistik dari riwayat lama (urut waktu naik). Dilakukan sekali bila belum ada data.
        function backfill() {
          db = { schemaVersion: 1, items: {}, backfilled: true };
          [...examHistory].reverse().forEach((h) => (h.detail || []).forEach((d) => {
            if (!d || !d.q) return;
            const f = String(d.q).slice(0, 120), k = keyOf(h.subject, d.p, f);
            apply(db.items[k] || (db.items[k] = blank(h.subject, d.p, f)), d.s === "Benar", h.time || 0);
          }));
          save();
        }
        const ensure = () => { if (!db && !load()) backfill(); return db; };
        // Dipanggil sekali per soal saat latihan selesai (status "Benar" | "Salah" | "Kosong").
        function record(q, status) {
          ensure();
          const f = fp(q), k = keyOf(currentSubject, q.packageId, f);
          const it = db.items[k] || (db.items[k] = blank(currentSubject, q.packageId, f)), wasRem = it.rem;
          apply(it, status === "Benar", Date.now());
          if (typeof srsRecord === "function") srsRecord(q, status);
          return wasRem && !it.rem ? "exit" : "";  // "exit" = soal baru saja keluar dari Remedial
        }
        const findQ = (it) => (questionsData[it.s] || []).find((q) => (q.packageId || "") === it.pk && fp(q) === it.fp) || null;

        // ---------- Remedial ----------
        // Soal yang pernah salah dan belum "benar beruntun 3x". Urutan: jatuh tempo SRS dulu, lalu benar-beruntun terendah, lalu paling lama.
        function remedialItems(subject) {
          ensure();
          const due = new Map(), today = typeof dayStart === "function" ? dayStart() : Date.now();
          if (typeof srsItems === "function") srsItems(subject).forEach((x) => { if (x.it.due <= today) due.set(x.q, x.it.due); });
          return Object.values(db.items).filter((it) => it.s === subject && it.rem).map((it) => ({ it, q: findQ(it) })).filter((x) => x.q)
            .sort((a, b) => (due.has(b.q) - due.has(a.q)) || (due.get(a.q) || 0) - (due.get(b.q) || 0) || a.it.k - b.it.k || a.it.t - b.it.t);
        }
        const remedialCount = (subject) => remedialItems(subject).length;
        function remedialQuestions(subject, n) { return remedialItems(subject).slice(0, Math.max(1, Math.min(REM_MAX, n || 10))).map((x) => x.q); }
        function startRemedial(subject, n) {
          const qs = remedialQuestions(subject, n);
          if (!qs.length) { showToast("Belum ada soal yang perlu diulang. Bagus!", true); return false; }
          BELAJAR.builder.launch(qs, { subject, remedial: true, partial: true, instant: true });
          return true;
        }

        // ---------- analisis kelemahan per paket ----------
        const inRange = (t, days) => !days || Date.now() - t <= days * 86400000;
        function weakness(subject, days) {
          const by = new Map();
          examHistory.forEach((h) => {
            if ((subject !== "all" && h.subject !== subject) || !inRange(h.time, days)) return;
            (h.detail || []).forEach((d) => {
              if (!d || !d.p) return;
              const k = h.subject + "|" + d.p, o = by.get(k) || { subject: h.subject, pid: d.p, n: 0, c: 0 };
              o.n++; if (d.s === "Benar") o.c++; by.set(k, o);
            });
          });
          return [...by.values()].map((o) => {
            const u = (typeof getUnits === "function" ? getUnits(o.subject) : []).find((x) => x.key === o.pid || (x.questions[0] && x.questions[0].packageId === o.pid));
            return Object.assign(o, { name: u ? u.name : null, key: u ? u.key : null, acc: o.n ? o.c / o.n : 0 });
          }).filter((o) => o.name);
        }
        function renderWeakness(subject, days) {
          const el = document.getElementById("weakCard");
          if (!el) return;
          const all = weakness(subject, days), ok = all.filter((o) => o.n >= MIN_SAMPLE).sort((a, b) => a.acc - b.acc);
          let body;
          if (!all.length) body = '<p class="stat-empty">Belum ada data. Kerjakan beberapa latihan dulu.</p>';
          else if (!ok.length) body = `<p class="stat-empty">Belum cukup data: butuh minimal ${MIN_SAMPLE} soal terjawab per paket.</p>`;
          else body = ok.slice(0, 3).map((o) => {
            const pct = Math.round(o.acc * 100), cls = pct < 50 ? "is-low" : pct < 75 ? "is-mid" : "is-ok";
            return `<div class="weak-row"><div class="weak-top"><span class="weak-name">${esc(o.name)}</span><span class="weak-val">${pct}% · ${o.c}/${o.n}</span></div><div class="weak-bar ${cls}" aria-hidden="true"><span style="width:${pct}%"></span></div><div class="weak-sub">${esc(SUBJECT_NAME[o.subject] || "")}<button type="button" class="ui-btn ui-btn--sm ui-btn--secondary" data-weak="${esc(o.subject)}|${esc(o.key)}">Latih paket ini</button></div></div>`;
          }).join("");
          el.innerHTML = '<div class="stat-h">Paket yang perlu diperkuat</div>' + body;
        }
        function renderRemedialCard(subject) {
          const el = document.getElementById("remedialCard");
          if (!el) return;
          const subs = subject === "all" ? Object.keys(SUBJECT_NAME) : [subject];
          const rows = subs.map((s) => ({ s, n: remedialCount(s) })).filter((r) => r.n);
          el.innerHTML = '<div class="stat-h">Remedial</div>' + (rows.length
            ? rows.map((r) => `<div class="rem-row"><span>${esc(SUBJECT_NAME[r.s])}: <b>${r.n}</b> soal perlu diulang</span><button type="button" class="ui-btn ui-btn--sm" data-rem="${esc(r.s)}">Mulai Remedial</button></div>`).join("") + `<p class="stat-note">Soal keluar dari daftar setelah dijawab benar ${REM_STREAK} kali berturut-turut.</p>`
            : '<p class="stat-empty">Tidak ada soal yang perlu diulang. Soal yang salah atau kosong akan masuk ke sini.</p>');
        }

        // ---------- grafik garis ----------
        let W = 320, H = 170; const L = 30, R = 10, T = 14, B = 26;
        const fmtD = (t) => new Date(t).toLocaleDateString("id-ID", { day: "numeric", month: "short" });
        let pts = [];
        // width = lebar kotak grafik (px); ukuran gambar mengikuti agar huruf dan garis tetap proporsional di layar lebar.
        function lineChartHtml(items, width) {
          W = Math.max(280, Math.min(720, Math.round(width || 320))); H = Math.round(W * (W > 420 ? 0.36 : 0.5));
          const list = items.slice().sort((a, b) => a.time - b.time).slice(-30);
          const n = list.length, pw = W - L - R, ph = H - T - B;
          const x = (i) => L + (n === 1 ? pw / 2 : (i / (n - 1)) * pw), y = (v) => T + ph - (Math.max(0, Math.min(100, v)) / 100) * ph;
          pts = list.map((h, i) => ({ x: x(i), y: y(h.score), h }));
          const avg = Math.round(list.reduce((a, h) => a + h.score, 0) / n);
          const grid = [0, 50, 100].map((v) => `<line class="lc-grid" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text class="lc-ax" x="${L - 5}" y="${y(v) + 3}" text-anchor="end">${v}</text>`).join("");
          const idx = n <= 6 ? list.map((_, i) => i) : [0, Math.floor((n - 1) / 2), n - 1];
          const xl = idx.map((i) => `<text class="lc-ax" x="${x(i)}" y="${H - 8}" text-anchor="${i === 0 && n > 1 ? "start" : i === n - 1 && n > 1 ? "end" : "middle"}">${fmtD(list[i].time)}</text>`).join("");
          const line = pts.map((p) => p.x.toFixed(1) + "," + p.y.toFixed(1)).join(" ");
          const area = n > 1 ? `<polygon class="lc-area" points="${L},${y(0)} ${line} ${x(n - 1)},${y(0)}"/>` : "";
          const px = document.body.classList.contains("theme-pixel"); // tema Pixel: titik berbentuk kotak
          const dots = pts.map((p, i) => `<g class="lc-pt${i === n - 1 ? " is-last" : ""}" tabindex="0" role="button" data-i="${i}" aria-label="Skor ${p.h.score}, ${fmtD(p.h.time)}"><circle class="lc-hit" cx="${p.x}" cy="${p.y}" r="14"/>${px ? `<rect class="lc-dot" x="${p.x - 4}" y="${p.y - 4}" width="8" height="8"/>` : `<circle class="lc-dot" cx="${p.x}" cy="${p.y}" r="4"/>`}</g>`).join("");
          const note = n < 3 ? `<p class="lc-note">${n === 1 ? "Baru satu percobaan." : "Baru dua percobaan."} Garis tren makin jelas setelah beberapa percobaan lagi.</p>` : "";
          return `<div class="lc-wrap"><svg class="lc-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Grafik garis skor, rata-rata ${avg}">${grid}<line class="lc-avg" x1="${L}" x2="${W - R}" y1="${y(avg)}" y2="${y(avg)}"/>${area}${n > 1 ? `<polyline class="lc-line" pathLength="1" points="${line}"/>` : ""}${xl}${dots}</svg><div id="lcTip" class="lc-tip hidden" role="status"></div></div><div class="lc-legend"><span><i class="lc-key"></i>Skor</span><span><i class="lc-key lc-key--avg"></i>Rata-rata ${avg}</span></div>${note}`;
        }
        function showTip(i) {
          const p = pts[i], tip = document.getElementById("lcTip");
          if (!p || !tip) return;
          const h = p.h, mode = h.mode === "ujian" ? "Ujian" : "Belajar";
          tip.innerHTML = `<b>Skor ${h.score}</b><span>${new Date(h.time).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })}</span><span>${esc(SUBJECT_NAME[h.subject] || h.subject)} · ${mode} · ${h.correct}/${h.total} benar</span>`;
          tip.style.left = Math.max(14, Math.min(86, (p.x / W) * 100)) + "%"; tip.style.top = (p.y / H) * 100 + "%";
          tip.classList.remove("hidden");
          document.querySelectorAll(".lc-pt").forEach((g) => g.classList.toggle("on", +g.dataset.i === i));
        }
        function hideTip() { const t = document.getElementById("lcTip"); if (t) t.classList.add("hidden"); document.querySelectorAll(".lc-pt.on").forEach((g) => g.classList.remove("on")); }

        function bind() {
          const chart = document.getElementById("historyChart");
          chart.addEventListener("click", (e) => { const g = e.target.closest(".lc-pt"); if (g) { e.stopPropagation(); showTip(+g.dataset.i); } });
          chart.addEventListener("focusin", (e) => { const g = e.target.closest && e.target.closest(".lc-pt"); if (g) showTip(+g.dataset.i); });
          chart.addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && e.target.closest(".lc-pt")) { e.preventDefault(); showTip(+e.target.closest(".lc-pt").dataset.i); } });
          document.addEventListener("click", (e) => { if (!e.target.closest(".lc-pt") && !e.target.closest("#lcTip")) hideTip(); });
          document.getElementById("statTabs").addEventListener("click", (e) => { const b = e.target.closest("[data-t]"); if (b) setStatTab(b.dataset.t); });
          document.getElementById("statPanelSum").addEventListener("click", (e) => {
            const w = e.target.closest("[data-weak]"), r = e.target.closest("[data-rem]");
            if (w) { const [s, k] = w.dataset.weak.split("|"); BELAJAR.builder.openFor(s, k); }
            if (r) startRemedial(r.dataset.rem, 10);
          });
        }
        document.addEventListener("DOMContentLoaded", () => { bind(); });

        // ---------- kartu beranda ----------
        function renderHomeSmart() {
          const el = document.getElementById("homeRemedial");
          if (!el) return;
          const rows = Object.keys(SUBJECT_NAME).map((s) => ({ s, n: remedialCount(s) })).filter((r) => r.n);
          const tot = rows.reduce((a, r) => a + r.n, 0);
          el.innerHTML = tot
            ? `<div class="smart-card is-on"><div class="smart-title">Remedial</div><div class="smart-sub">${tot} soal yang pernah salah menunggu diulang.</div><div class="smart-actions">${rows.map((r) => `<button type="button" class="ui-btn ui-btn--sm" onclick="BELAJAR.stats.startRemedial('${r.s}',10)">${esc(SUBJECT_NAME[r.s])} · ${Math.min(10, r.n)} soal</button>`).join("")}</div></div>`
            : `<div class="smart-card"><div class="smart-title">Remedial</div><div class="smart-sub">Belum ada soal yang perlu diulang. Soal yang salah atau kosong akan masuk ke sini.</div></div>`;
          if (typeof renderHomeReview === "function") renderHomeReview();
        }
        return { record, save, ensure, load, remedialItems, remedialCount, remedialQuestions, startRemedial, weakness, renderWeakness, renderRemedialCard, lineChartHtml, renderHomeSmart, hideTip, REM_STREAK, REM_MAX, _db: () => db, _reset: () => { db = null; } };
      })();
