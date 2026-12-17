      // ===== 3. Rumus matematika & tampilan teks =====
      // Bila MathJax tidak termuat (mis. offline), rumus ditampilkan dalam bentuk teks sederhana, lalu dikembalikan begitu MathJax siap.
      let mathOffline = false, mathOfflineTimer = null;
      const MATH_RE = /\$\$([^$]+)\$\$|\$([^$\n]+)\$/g;
      function plainTeX(t) {
        let s = String(t);
        for (let i = 0; i < 5; i++)
          s = s
            .replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, "($1)/($2)")
            .replace(/\\sqrt\s*\{([^{}]*)\}/g, "√($1)")
            .replace(/\\text\s*\{([^{}]*)\}/g, "$1");
        const map = { "\\times": "×", "\\cdot": "·", "\\div": "÷", "\\pi": "π", "\\leq": "≤", "\\le": "≤", "\\geq": "≥", "\\ge": "≥", "\\neq": "≠", "\\approx": "≈", "\\circ": "°", "\\degree": "°", "\\pm": "±", "\\left": "", "\\right": "", "\\quad": " ", "\\%": "%" };
        s = s.replace(/\\[a-zA-Z]+|\\[,;% ]/g, (m) => (m in map ? map[m] : /^\\[,; ]$/.test(m) ? " " : m.slice(1)));
        s = s.replace(/\^(\d)(?!\d)|\^\{(\d)\}/g, (m, d1, d2) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[d1 || d2]).replace(/\^\{([^{}]*)\}/g, "^($1)").replace(/_\{([^{}]*)\}/g, "_$1");
        s = s.replace(/√\((\w+)\)/g, "√$1").replace(/\(([\w√.,]+)\)\/\(([\w√.,]+)\)/g, "$1/$2").replace(/\/\(([\w.,]+)\)/g, "/$1");
        return s.replace(/[{}]/g, "").replace(/\s+/g, " ").trim();
      }
      const plainMathText = (str) => String(str || "").replace(MATH_RE, (m, a, b) => plainTeX(a || b));
      function plainifyMath(el) {
        if (!el || !el.isConnected) return;
        const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.nodeValue.includes("$") && !(n.parentElement && n.parentElement.closest("script,style,textarea,pre,code")) ? 1 : 2) });
        const nodes = [];
        while (w.nextNode()) nodes.push(w.currentNode);
        if (!el._mathNodes) el._mathNodes = [];
        nodes.forEach((n) => {
          const orig = n.nodeValue, plain = plainMathText(orig);
          if (plain !== orig) { el._mathNodes.push([n, orig, plain]); n.nodeValue = plain; }
        });
      }
      function restoreMath(el) {
        (el._mathNodes || []).forEach(([n, orig, plain]) => { if (n.isConnected && n.nodeValue === plain) n.nodeValue = orig; });
        el._mathNodes = [];
      }
      function typeset(el) {
        if (!el) return;
        // MathJax belum siap: simpan dulu, diproses begitu siap; bila lama tidak siap (offline), tampilkan rumus sederhana
        if (!window.MathJax || !MathJax.typesetPromise) {
          mjPending.add(el);
          if (mathOffline) plainifyMath(el);
          else if (!mathOfflineTimer)
            mathOfflineTimer = setTimeout(() => {
              mathOfflineTimer = null;
              if (window.MathJax && MathJax.typesetPromise) return;
              mathOffline = true;
              mjPending.forEach(plainifyMath);
              try { showToast("Rumus ditampilkan dalam bentuk sederhana karena pustaka rumus belum termuat (offline).", true); } catch (e) {}
            }, 2500);
          return;
        }
        mjq = mjq
          .then(() => {
            if (MathJax.typesetClear) MathJax.typesetClear([el]);
            return Promise.race([MathJax.typesetPromise([el]), new Promise((r) => setTimeout(r, 5000))]);
          })
          .catch(() => {});
      }
      function afterMathReady() {
        mathOffline = false;
        mjPending.forEach(restoreMath);
        ["quizView", "reviewList", "materiReadBody", "detailContent"].forEach((id) => typeset($(id)));
        mjPending.forEach((el) => typeset(el));
        mjPending.clear();
      }

      // Menyambung baris yang terpotong (mis. dari PDF) menjadi paragraf utuh.
      const isTitleLine = (l) => /^#+/.test(l) || /^-{3,}$/.test(l) || /^stimulus\s*\d+\s*([:.\-]|$)/i.test(l);
      const isHeadLine = (l) => isTitleLine(l) || /^([-•*]\s|\d{1,3}[.)]\s)/.test(l);
      function reflowText(t) {
        const paras = [];
        const run = (ls) => {
          if (!ls.length) return;
          const max = Math.max(...ls.map((l) => l.length));
          if (max > 160) { ls.forEach((l) => paras.push(l)); return; }
          if (max < 65 && ls.length > 1) { paras.push(ls.join("\n")); return; }
          let cur = ls[0];
          for (let i = 1; i < ls.length; i++) {
            const prev = ls[i - 1];
            if (isHeadLine(ls[i]) || (/[.!?:”"]$|&quot;$/.test(prev) && prev.length < max * 0.8)) {
              paras.push(cur);
              cur = ls[i];
            } else
              cur += (/[A-Za-z\u00C0-\u024F]-$/.test(cur) && /^[a-z\u00E0-\u024F]/.test(ls[i]) ? "" : " ") + ls[i];
          }
          paras.push(cur);
        };
        String(t || "").split(/\n\s*\n/).forEach((block) => {
          const ls = [];
          block.split("\n").map((x) => x.trim()).filter(Boolean).forEach((l) => {
            const m = l.match(/^(#{3,}\s*stimulus\s*\d+)\s*([^\s\[(].*)$/i);
            if (m) ls.push(m[1], m[2]);
            else ls.push(l);
          });
          let seg = [];
          ls.forEach((l) => {
            if (isTitleLine(l)) { run(seg); seg = []; paras.push(l); }
            else seg.push(l);
          });
          run(seg);
        });
        return paras;
      }

      // ===== 3. Navigasi & pengaturan: taskbar bawah =====
      // Urutan kiri ke kanan: Home, Materi, Kelola Soal, Riwayat, Pengaturan
      const NAV = [
        ["beranda", "Beranda", "goHomeSafe()", "M3 11.5 12 4l9 7.5M5 10v9a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1v-9"],
        ["materi", "Materi", "openMateri()", "M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5zM8 7h8"],
        ["kelola", "Kelola Soal", "openManage()", "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"],
        ["riwayat", "Statistik", "openHistory()", "M12 7v5l3 2M3 12a9 9 0 1 0 3-6.7M3 4v4h4"],
        ["pengaturan", "Pengaturan", "openSettings()", "M4 6h8M16 6h4M4 12h2M10 12h10M4 18h10M18 18h2M14 4v4M8 10v4M16 16v4"],
      ];
      let curNav = "beranda";
      const SCREEN_NAME = { beranda: "Beranda", materi: "Materi", kelola: "Kelola Soal", riwayat: "Statistik", pengaturan: "Pengaturan", soal: "Latihan" };
      const paintNav = (n) => {
        document.querySelectorAll("#bottomNav button, #sideNav button[data-n]").forEach((b) => {
          const on = b.dataset.n === n;
          b.classList.toggle("on", on);
          if (on) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
        });
        const h = document.getElementById("hdrScreen");
        if (h) h.textContent = SCREEN_NAME[n] || SCREEN_NAME.beranda;
      };
      const inQuizNow = () => !$("quizView").classList.contains("hidden") && !finished;
      const syncThemeLabel = () =>
        document.querySelectorAll(".theme-label").forEach((e) => (e.innerText = document.body.classList.contains("theme-pixel") ? "Pixel" : document.body.classList.contains("dark-mode") ? "Gelap" : "Terang"));
      function openSettings() {
        syncThemeLabel();
        if (inQuizNow()) {
          // Mode ujian: kotak kecil di kanan, ujian tidak terganggu
          $("settingsPanel").classList.toggle("hidden");
          return;
        }
        clearInterval(timerInterval);
        hideToast();
        hideViews("settingsView");
        $("settingsView").classList.remove("hidden");
        nav("pengaturan");
      }
      function closeSettings() {
        $("settingsPanel").classList.add("hidden");
      }
      document.addEventListener("click", (e) => {
        const p = $("settingsPanel");
        if (!p.classList.contains("hidden") && !p.contains(e.target) && !e.target.closest("#quizThemeBtn, #examSettingsBtn")) closeSettings();
      });
      // ===== Menu titik tiga (⋮) untuk aksi hapus =====
      let kebabEl = null;
      function closeKebab() {
        if (kebabEl) { kebabEl.remove(); kebabEl = null; }
      }
      function kebab(ev, fn, extra) {
        ev.stopPropagation();
        const b = ev.currentTarget, same = kebabEl && kebabEl._btn === b;
        closeKebab();
        if (same) return;
        const r = b.getBoundingClientRect(), m = document.createElement("div");
        m.className = "kebab-pop fixed z-[95] bg-white border border-slate-200 rounded-lg shadow-lg py-1 min-w-[8rem]";
        const items = (extra || []).concat([{ label: "Hapus", fn, danger: true }]);
        items.forEach((it) => {
          const b = document.createElement("button");
          b.type = "button";
          b.className = "w-full text-left px-4 py-2 text-xs font-medium " + (it.danger ? "text-rose-600 hover:bg-rose-50" : "text-slate-700 hover:bg-slate-100");
          b.innerText = it.label;
          b.onclick = (e) => { e.stopPropagation(); closeKebab(); it.fn(); };
          m.appendChild(b);
        });
        document.body.appendChild(m);
        const w = m.offsetWidth, h = m.offsetHeight;
        m.style.left = Math.min(Math.max(8, r.right - w), window.innerWidth - w - 8) + "px";
        m.style.top = (r.bottom + h + 12 > window.innerHeight ? Math.max(8, r.top - h - 4) : r.bottom + 4) + "px";
        m._btn = b;
        kebabEl = m;
      }
      document.addEventListener("click", closeKebab);
      window.addEventListener("scroll", closeKebab, true);
      window.addEventListener("resize", closeKebab);

      // ===== Ukuran teks =====
      const FS_STEPS = [0.9, 1, 1.15, 1.3], FS_NAMES = ["Kecil", "Normal", "Besar", "Sangat Besar"];
      let fsIdx = 1;
      function setFontScale(i, save = true) {
        fsIdx = Math.max(0, Math.min(FS_STEPS.length - 1, i));
        document.documentElement.style.setProperty("--fs", FS_STEPS[fsIdx]);
        document.querySelectorAll(".fs-label").forEach((e) => (e.innerText = FS_NAMES[fsIdx]));
        document.querySelectorAll(".fs-seg button").forEach((b) => b.classList.toggle("on", +b.dataset.fs === fsIdx));
        const d = $("fsDown"), u = $("fsUp");
        if (d) d.disabled = fsIdx === 0;
        if (u) u.disabled = fsIdx === FS_STEPS.length - 1;
        if (save) try { localStorage.setItem(KEYS.fontScale, String(fsIdx)); } catch (e) {}
      }
      const stepFontScale = (d) => setFontScale(fsIdx + d);
      function loadFontScale() {
        let i = 1;
        try { const v = parseInt(localStorage.getItem(KEYS.fontScale)); if (v >= 0 && v < FS_STEPS.length) i = v; } catch (e) {}
        setFontScale(i, false);
      }
      function toggleDarkMode() {
        BELAJAR.settings.setTheme(document.body.classList.contains("dark-mode") ? "light" : "dark");
      }
      function applyTheme(dark) {
        document.body.classList.toggle("dark-mode", dark);
        syncThemeLabel();
      }

            document.addEventListener("DOMContentLoaded", () => {
        const navBtn = ([n, l, fn, d]) =>
          `<button data-n="${n}" onclick="${fn}" aria-label="${l}"><span class="nav-ico">${BELAJAR.icons.nav(n, d)}</span><span class="nav-lbl">${l}</span></button>`;
        $("bottomNav").innerHTML = '<div class="max-w-lg mx-auto grid grid-cols-5">' + NAV.map(navBtn).join("") + "</div>";
        // Sidebar desktop (>= 1024px): tujuan yang sama dengan taskbar bawah
        $("sideNav").innerHTML = '<div class="side-brand" role="button" tabindex="0" onkeydown="if(event.key===\'Enter\'||event.key===\' \'){event.preventDefault();this.click()}" onclick="goHomeSafe()">Belajar</div><nav class="side-list" aria-label="Menu">' + NAV.map(navBtn).join("") + "</nav>";
        paintNav("beranda");
        loadFontScale();
        loadFromLocalStorage();
        loadHistory();
        loadSrs();
        renderHome();
        loadMateri();
        loadImages();
        loadStimMeta();
        updateCounts();
        paintStimMode();
        paintMgSteps();
        history.replaceState(null, "", "#beranda");
        $("patternText").innerText = INDO_PATTERN.map((t, i) => i + 1 + "=" + TYPE_SHORT[t]).join(", ");
        const sysDark = window.matchMedia ? matchMedia("(prefers-color-scheme: dark)") : null, savedTheme = store.get(KEYS.theme, "");
        applyTheme(savedTheme ? savedTheme === "dark" : !!(sysDark && sysDark.matches));
        if (sysDark && sysDark.addEventListener) sysDark.addEventListener("change", (ev) => { if (!store.get(KEYS.theme, "")) applyTheme(ev.matches); });
        offerResume();
      });

      function loadFromLocalStorage() {
        const p = store.get(KEYS.questions, null);
        if (p && typeof p === "object") {
          const ids = new Set(subjectIds().concat(Object.keys(p).filter((k) => /^m_[a-z0-9]+$/.test(k) && Array.isArray(p[k]) && p[k].length)));
          questionsData = {};
          ids.forEach((k) => (questionsData[k] = Array.isArray(p[k]) ? p[k].filter((q) => q && typeof q === "object") : []));
          ids.forEach((k) => subjectResolve(k));
        }
        subjectsApply();
      }
      function saveToLocalStorage() {
        lastSaveOk = store.set(KEYS.questions, questionsData);
        updateCounts();
        syncSoon();
      }
