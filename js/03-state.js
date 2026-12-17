      let questionsData = JSON.parse(JSON.stringify(DEFAULT_DATA));
      let currentSubject = "indo", currentQuestions = [], currentIndex = 0;
      let userAnswers = {}, raguState = {}, timerInterval = null, timeLeft = 0;
      let totalSeconds = 0, endTime = 0, shownReminders = new Set(), toastTimer = null;
      const TIMER_BASE = "text-sm font-mono px-3 py-1 rounded-lg font-bold ";
      let timerHidden = false; // waktu disembunyikan (tetap muncul otomatis saat tersisa 1 menit)
      try { timerHidden = localStorage.getItem(KEYS.timerHidden) === "1"; } catch (e) {}
      let examHistory = [], startTime = 0, finished = false;
      let instantFb = false, partialCredit = false, dailyMode = false, remedialMode = false; // Fase 3: pembahasan langsung, nilai sebagian, latihan harian
      let seq = [], pos = 0, reachedMax = 0, lastSaveOk = true, mjq = Promise.resolve(), _db = null;

      const $ = (id) => document.getElementById(id);
      const esc = (s) =>
        String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
      const answered = (v) => (typeof v === "string" ? v.trim() !== "" : Array.isArray(v) ? v.some((x) => x !== null && x !== undefined) : v !== undefined);
      const hasKey = (q) =>
        q.type === "short" ? BELAJAR.qtypes.T.short.hasKey(q) : q.type === "kat"
          ? Array.isArray(q.answer) && q.answer.length === q.options.length && q.answer.every((a) => a >= 0)
          : Array.isArray(q.answer) ? q.answer.length > 0 : q.answer != null && !!q.options[q.answer];
      const isCorrect = (q, ua) =>
        q.type === "short" ? BELAJAR.qtypes.T.short.grade(q, ua) === 1 : q.type === "kat"
          ? hasKey(q) && Array.isArray(ua) && ua.length === q.answer.length && q.answer.every((a, i) => ua[i] === a)
          : Array.isArray(q.answer)
            ? Array.isArray(ua) && ua.length === q.answer.length && q.answer.every((a) => ua.includes(a))
            : q.answer != null && ua === q.answer;
      const fmtAns = (q, v) =>
        q.type === "short" ? BELAJAR.qtypes.T.short.fmt(q, v) : q.type === "kat"
          ? (v || []).map((c, i) => String.fromCharCode(65 + i) + ": " + (c == null || c < 0 ? "-" : (q.cats || [])[c])).join(" | ")
          : (Array.isArray(v) ? v : [v]).map((i) => q.options[i]).filter(Boolean).join(" | ");
      // Rumus: render LaTeX ($...$) memakai MathJax, berurutan agar tidak bentrok.
      const mjPending = new Set();
