      // =====================================================================
      // PENGATURAN BARU (Fase 1): tema (otomatis/terang/gelap/pixel), ukuran teks soal, mode fokus.
      // Tema tetap disimpan di KEYS.theme ("light" | "dark" | "pixel"; kosong = otomatis) agar kompatibel.
      // Pengaturan baru disimpan satu objek bersandi versi: belajar_settings_v1 { schemaVersion, qFont, focus }.
      // Ukuran teks seluruh aplikasi (KEYS.fontScale) tidak diubah.
      // =====================================================================
      window.BELAJAR = window.BELAJAR || {};
      BELAJAR.settings = (function () {
        const KEY = "belajar_settings_v1", SCHEMA = 1;
        const QFS = [0.9, 1, 1.15, 1.3], QNAMES = ["Kecil", "Normal", "Besar", "Sangat Besar"];
        let cfg = { schemaVersion: SCHEMA, qFont: 1, focus: false, motiv: true, goal: 10 };
        function load() {
          let raw = null;
          try { raw = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
          if (raw && typeof raw === "object") {
            // migrasi: versi lama/tanpa versi → isi bidang yang hilang dengan bawaan
            const q = Number.isInteger(raw.qFont) && raw.qFont >= 0 && raw.qFont < QFS.length ? raw.qFont : 1;
            cfg = { schemaVersion: SCHEMA, qFont: q, focus: !!raw.focus, motiv: raw.motiv !== false, goal: [5, 10, 20, 30].includes(raw.goal) ? raw.goal : 10 };
          }
        }
        function save() { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) {} }
        const $$ = (id) => document.getElementById(id);

        function paintTheme() {
          const saved = store.get(KEYS.theme, "");
          const cur = saved === "light" || saved === "dark" || saved === "pixel" ? saved : "auto";
          const seg = $$("themeSeg");
          if (seg) BELAJAR.ui.markSeg(seg, (b) => b.dataset.theme === cur);
        }
        function setTheme(name) {
          const b = document.body;
          if (name === "auto") { try { localStorage.removeItem(KEYS.theme); } catch (e) {} }
          else store.set(KEYS.theme, name);
          const sysDark = window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches;
          const resolved = name === "auto" ? (sysDark ? "dark" : "light") : name;
          b.classList.toggle("dark-mode", resolved === "dark");
          b.classList.toggle("theme-pixel", resolved === "pixel");
          if (typeof syncThemeLabel === "function") syncThemeLabel();
          paintTheme();
          if (BELAJAR.icons) BELAJAR.icons.refresh(); // ikon menu/lencana/grafik mengikuti tema
        }
        function paintQ() {
          const i = cfg.qFont;
          document.documentElement.style.setProperty("--qfs", QFS[i]);
          if (i === 1) document.body.removeAttribute("data-qfs"); else document.body.setAttribute("data-qfs", String(i));
          const seg = $$("qfsSeg"); if (seg) BELAJAR.ui.markSeg(seg, (b) => +b.dataset.qfs === i);
          const lb = $$("qfsLabel"); if (lb) lb.textContent = QNAMES[i];
        }
        function setQuestionFont(i) { cfg.qFont = BELAJAR.ui.clamp(+i, 0, QFS.length - 1); save(); paintQ(); }
        function paintFocus() {
          document.body.classList.toggle("focus-mode", cfg.focus);
          const c = $$("focusChk"); if (c) c.checked = cfg.focus;
        }
        function setFocus(on) { cfg.focus = !!on; save(); paintFocus(); }
        function paintMotiv() {
          const c = $$("motivChk"); if (c) c.checked = cfg.motiv;
          const seg = $$("goalSeg"); if (seg) { BELAJAR.ui.markSeg(seg, (b) => +b.dataset.goal === cfg.goal); seg.classList.toggle("is-off", !cfg.motiv); seg.querySelectorAll("button").forEach((b) => (b.disabled = !cfg.motiv)); }
          document.body.classList.toggle("motiv-off", !cfg.motiv);
        }
        const afterMotiv = () => { paintMotiv(); if (BELAJAR.motiv) BELAJAR.motiv.refresh(); if (typeof renderHistory === "function" && !$$("historyView").classList.contains("hidden")) renderHistory(); };
        function setMotiv(on) { cfg.motiv = !!on; save(); afterMotiv(); }
        function setGoal(n) { cfg.goal = [5, 10, 20, 30].includes(+n) ? +n : 10; save(); afterMotiv(); }

        document.addEventListener("DOMContentLoaded", () => {
          load();
          const saved = store.get(KEYS.theme, "");
          if (saved === "pixel") setTheme("pixel"); else paintTheme();
          paintQ(); paintFocus(); paintMotiv();
          $$("themeSeg").addEventListener("click", (e) => { const b = e.target.closest("button[data-theme]"); if (b) setTheme(b.dataset.theme); });
          $$("qfsSeg").addEventListener("click", (e) => { const b = e.target.closest("button[data-qfs]"); if (b) setQuestionFont(b.dataset.qfs); });
          $$("focusChk").addEventListener("change", (e) => setFocus(e.target.checked));
          $$("motivChk").addEventListener("change", (e) => setMotiv(e.target.checked));
          $$("goalSeg").addEventListener("click", (e) => { const b = e.target.closest("button[data-goal]"); if (b && !b.disabled) setGoal(b.dataset.goal); });
        });
        return { setTheme, setQuestionFont, setFocus, setMotiv, setGoal, get: () => Object.assign({}, cfg), QFS };
      })();
