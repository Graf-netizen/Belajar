      // ===== 5. Ujian: mulai, pengerjaan, hasil =====
      function shuffleGroups(qs) {
        const out = [];
        let g = [], last = null;
        qs.forEach((q) => {
          const s = (q.stimPage || "") + "|" + (q.stimulus || "");
          if (g.length && s !== last) { out.push(...shuf(g)); g = []; }
          g.push(q);
          last = s;
        });
        return out.concat(shuf(g));
      }

      const EXAM_RULES = "Mode Ujian\n• Waktu wajib dipakai dan terus berjalan, termasuk saat layar mati atau kamu berpindah aplikasi.\n• Kamu tidak bisa meninggalkan ujian. Untuk berhenti, kumpulkan jawaban.\n• Clue tidak tersedia.\n• Aplikasi web tidak bisa memblokir notifikasi. Aktifkan Jangan Ganggu (atau Sematkan Layar / Akses Terpandu) sebelum mulai.\n\nMulai sekarang?";
      async function startQuiz() {
        const ids = selectedPackageKey ? [selectedPackageKey] : [];
        if (!ids.length) { showToast("Pilih paket soal terlebih dahulu.", true); return; }
        if (!selMode) { showToast("Pilih mode terlebih dahulu: Ujian atau Pembelajaran.", true); return; }
        const sel = $("durationSelect").value;
        if (sel === "") { showToast("Pilih waktu terlebih dahulu.", true); return; }
        const duration = sel === "custom" ? parseInt($("customDuration").value) : parseInt(sel);
        if (sel === "custom" && !(duration >= 1 && duration <= 600)) {
          showToast("Isi waktu antara 1 sampai 600 menit.", true);
          return;
        }
        if (selMode === "ujian") {
          if (!(duration > 0)) { showToast("Mode Ujian wajib memakai waktu. Pilih Mode Pembelajaran bila ingin tanpa batas waktu.", true); return; }
          if (!(await askConfirm(EXAM_RULES, "Mulai Ujian"))) return;
        }
        examMode = selMode;
        currentQuestions = questionsData[currentSubject].filter((q) => ids.includes(q.packageId || q.id));
        if ($("shuffleChk").checked) currentQuestions = shuffleGroups(currentQuestions);
        isRetry = false;
        setupExam(duration);
        lockExamEnv();
        enterExamUI();
      }
      function setupExam(minutes) {
        currentIndex = 0;
        userAnswers = {};
        raguState = {};
        seq = currentQuestions.map((_, i) => i);
        pos = 0;
        reachedMax = 0;
        struck = {};
        clueOpen = {};
        clueUsed = {};
        checkOpen = {};
        pausedAt = 0;
        splitHits = 0;
        instantFb = false; partialCredit = false; dailyMode = false; remedialMode = false; // pembuat latihan mengatur ulang setelah setupExam
        startTime = Date.now();
        finished = false;
        totalSeconds = minutes * 60;
        timeLeft = totalSeconds;
        endTime = startTime + totalSeconds * 1000;
        shownReminders = new Set();
      }
      // ----- Layar tetap menyala selama ujian (Wake Lock; diam-diam dilewati bila browser tidak mendukung) -----
      let wakeLock = null;
      async function keepAwake(on) {
        try {
          if (!on) { if (wakeLock) { const w = wakeLock; wakeLock = null; await w.release(); } return; }
          if (!("wakeLock" in navigator) || wakeLock) return;
          wakeLock = await navigator.wakeLock.request("screen");
          wakeLock.addEventListener("release", () => { wakeLock = null; });
        } catch (e) { wakeLock = null; }
      }
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible" && examLive && !finished) keepAwake(true); // dilepas otomatis saat tab ditinggalkan
      });
      function enterExamUI() {
        hideToast();
        resetStimViewer();
        closeSetting();
        hideViews("quizOptionsView", "quizView");
        $("quizView").classList.remove("hidden");
        $("ujianNote").classList.toggle("hidden", examMode !== "ujian");
        resultReady = false;
        examLive = true;
        maxArea = winArea();
        keepAwake(true);
        nav("ujian");
        $("qNavStrip").innerHTML = "";
        lastShownIdx = -1;
        closeQNav();
        clearInterval(timerInterval);
        if (totalSeconds > 0) {
          timeLeft = Math.max(0, Math.ceil((endTime - Date.now()) / 1000));
          showTime();
          startTimer();
        } else {
          const t = $("timerDisplay");
          t.innerText = "Santai";
          t.className = TIMER_BASE + "bg-slate-100";
        }
        renderQuestion();
      }

      // ===== Panel nomor soal =====
      function renderNavPanel() {
        const strip = $("qNavStrip"), n = currentQuestions.length;
        if (strip.children.length !== n) {
          strip.innerHTML = currentQuestions
            .map((_, i) => `<button type="button" onclick="jumpToQuestion(${i}); closeQNav()" aria-label="Soal ${i + 1}" class="qn h-12 rounded-xl border text-base font-bold">${i + 1}</button>`)
            .join("");
        }
        let done = 0, ragu = 0;
        [...strip.children].forEach((b, i) => {
          const a = answered(userAnswers[i]), r = !!raguState[i];
          if (a) done++;
          if (r) ragu++;
          b.className =
            "qn h-12 rounded-xl border text-base font-bold " +
            (r ? "bg-amber-400 border-amber-400 text-slate-900" : a ? "bg-indigo-600 border-indigo-600 text-white" : "bg-white border-slate-300 text-slate-600") +
            (i === currentIndex ? " qn-cur" : "");
        });
        $("progressLbl").innerText = done + "/" + n + " terjawab" + (ragu ? " · " + ragu + " ragu" : "");
        $("examProgress").innerText = (examMode === "ujian" ? "Ujian · " : "Belajar · ") + done + " terjawab" + (ragu ? " · " + ragu + " ragu" : "");
        // Garis kemajuan bertambah saat pindah ke soal berikutnya (bukan saat menjawab); penuh saat ujian selesai
        reachedMax = Math.max(reachedMax, pos);
        $("progressBar").style.width = (n ? Math.min(100, Math.round((Math.min(reachedMax, n) / n) * 100)) : 0) + "%";
      }
      function openQNav() { renderNavPanel(); $("qNavModal").classList.remove("hidden"); }
      function closeQNav() { $("qNavModal").classList.add("hidden"); }

      // ===== Simpan otomatis ujian (bisa dilanjutkan) =====
      const SESSION_KEY = KEYS.session;
      let examLive = false, isRetry = false, lastResult = null;
      let sync = {}, selMode = "", examMode = "belajar", clueOpen = {}, clueUsed = {}, checkOpen = {}, pausedAt = 0;
      function saveSession() {
        if (!examLive || finished) return;
        try {
          localStorage.setItem(SESSION_KEY, JSON.stringify({
            v: 1, subject: currentSubject, qs: currentQuestions, answers: userAnswers, ragu: raguState,
            seq, pos, idx: currentIndex, start: startTime, end: endTime, total: totalSeconds,
            rem: [...shownReminders], retry: isRetry, strike: struck,
            mode: examMode, split: splitHits, pc: partialCredit, ifb: instantFb, daily: dailyMode, rem: remedialMode,
            remMs: totalSeconds > 0 ? Math.max(0, endTime - (pausedAt || Date.now())) : 0,
            elMs: Math.max(0, (pausedAt || Date.now()) - startTime),
          }));
        } catch (e) {}
      }
      function clearSession() {
        try { localStorage.removeItem(SESSION_KEY); } catch (e) {}
      }
      new MutationObserver(() => {
        if ($("quizView").classList.contains("hidden")) closeQNav();
        if ($("quizView").classList.contains("hidden") && examLive) { examLive = false; clearSession(); keepAwake(false); unlockExamEnv(); }
      }).observe($("quizView"), { attributes: true, attributeFilter: ["class"] });
      // Sesi tersimpan yang valid, tanpa efek samping. Dipakai kartu "Lanjutkan latihan" di beranda.
      function peekSession() {
        let sv = null;
        try { sv = JSON.parse(localStorage.getItem(SESSION_KEY) || "null"); } catch (e) {}
        if (!sv || sv.v !== 1 || !Array.isArray(sv.qs) || !sv.qs.length || !Array.isArray(sv.seq) || !questionsData[sv.subject]) return null;
        const mode = sv.mode === "ujian" ? "ujian" : "belajar";
        const hasMs = typeof sv.remMs === "number" && typeof sv.elMs === "number";
        const expired = mode === "ujian" ? sv.total > 0 && Date.now() >= sv.end : hasMs ? sv.total > 0 && sv.remMs <= 0 : sv.total > 0 && Date.now() >= sv.end;
        return { subject: sv.subject, mode, expired, total: sv.qs.length, done: sv.qs.filter((x, i) => answered((sv.answers || {})[i])).length, pkg: sv.qs[0].packageName || "Soal Demo" };
      }
      function resumeSaved() { return offerResume(true); }
      function discardSaved() { clearSession(); if (typeof renderHome === "function") renderHome(); }
      async function offerResume(force) {
        let sv = null;
        try { sv = JSON.parse(localStorage.getItem(SESSION_KEY) || "null"); } catch (e) {}
        if (!sv || sv.v !== 1) return;
        if (!Array.isArray(sv.qs) || !sv.qs.length || !Array.isArray(sv.seq) || !questionsData[sv.subject]) { clearSession(); return; }
        const sMode = sv.mode === "ujian" ? "ujian" : "belajar";
        const hasMs = typeof sv.remMs === "number" && typeof sv.elMs === "number";
        // Mode pembelajaran: waktu berhenti saat aplikasi ditutup. Mode ujian: waktu mengikuti jam, termasuk saat layar mati.
        const expired = sMode === "ujian"
          ? sv.total > 0 && Date.now() >= sv.end
          : hasMs ? sv.total > 0 && sv.remMs <= 0 : sv.total > 0 && Date.now() >= sv.end;
        const done = sv.qs.filter((q, i) => answered((sv.answers || {})[i])).length;
        const pkg = sv.qs[0].packageName || "Soal Demo";
        // Mode pembelajaran yang dijeda: tidak lagi memblokir dengan dialog saat aplikasi dibuka. Tampil sebagai kartu di beranda.
        if (sMode !== "ujian" && !expired && !force) { if (typeof renderHome === "function") renderHome(); return; }
        if (sMode !== "ujian" && !force) {
          const msg = expired
            ? "Waktu ujian “" + pkg + "” sudah habis. Lihat hasilnya sekarang?"
            : "Ada ujian yang dijeda: “" + pkg + "” (" + done + "/" + sv.qs.length + " terjawab). Waktu berhenti saat kamu keluar. Lanjutkan?";
          const no = $("confirmNo");
          no.innerText = "Buang";
          const ok = await askConfirm(msg, expired ? "Lihat Hasil" : "Lanjutkan");
          no.innerText = "Batal";
          if (!ok) { clearSession(); return; }
        }
        currentSubject = sv.subject;
        currentQuestions = sv.qs;
        userAnswers = sv.answers || {};
        raguState = sv.ragu || {};
        seq = sv.seq;
        pos = Math.min(sv.pos || 0, seq.length - 1);
        reachedMax = pos;
        currentIndex = sv.idx || 0;
        examMode = sMode;
        partialCredit = !!sv.pc; instantFb = !!sv.ifb; dailyMode = !!sv.daily; remedialMode = !!sv.rem;
        splitHits = Number.isFinite(sv.split) ? sv.split : 0;
        clueOpen = {};
        clueUsed = {};
        pausedAt = 0;
        if (hasMs && sMode === "belajar") {
          const now = Date.now();
          startTime = now - sv.elMs;
          endTime = sv.total > 0 ? now + sv.remMs : sv.end;
        } else {
          startTime = sv.start;
          endTime = sv.end;
        }
        totalSeconds = sv.total;
        shownReminders = new Set(sv.rem || []);
        isRetry = !!sv.retry;
        struck = sv.strike && typeof sv.strike === "object" && !Array.isArray(sv.strike) ? sv.strike : {};
        finished = false;
        enterExamUI();
        if (expired) {
          startTime = Date.now() - totalSeconds * 1000;
          finishQuiz();
          if (sMode === "ujian") setTimeout(() => showToast("Waktu habis saat layar mati atau aplikasi ditinggalkan. Ujian diselesaikan otomatis.", true), 80);
        } else if (sMode === "ujian") showToast("Ujian dilanjutkan. Waktu tetap berjalan.");
      }

      // ===== Mode ujian / pembelajaran =====
      // Mode ujian tidak selesai sendiri saat layar mati atau aplikasi ditinggalkan. Waktu mengikuti jam.
      // Keluar dari ujian hanya lewat pilihan mengumpulkan. Mode pembelajaran menjeda waktu saat ditinggalkan.
      const examActive = () => examLive && !finished;
      function lockExamEnv() {
        if (examMode !== "ujian") return;
        try {
          const el = document.documentElement;
          // Esc ditahan (bukan sekali tekan) untuk keluar layar penuh di desktop; Keyboard Lock hanya ada di Chromium
          if (!document.fullscreenElement && el.requestFullscreen)
            el.requestFullscreen({ navigationUI: "hide" }).then(() => { try { navigator.keyboard.lock(["Escape"]).catch(() => {}); } catch (e) {} }).catch(() => {});
        } catch (e) {}
      }
      function unlockExamEnv() {
        setSplit(false);
        try { if (navigator.keyboard && navigator.keyboard.unlock) navigator.keyboard.unlock(); } catch (e) {}
        try { if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {}); } catch (e) {}
      }
      // Layar penuh terlepas saat ujian. Layar mati / pindah aplikasi: ujian jalan terus, layar penuh dipasang lagi saat disentuh.
      // Esc (desktop) atau gestur kembali (HP) saat layar menyala: tanya kumpulkan atau tetap di ujian.
      let fsAsking = false;
      function armRelock() {
        showToast("Layar penuh dimatikan. Ketuk layar untuk kembali ke ujian. Jawaban belum dikumpulkan.", true);
        const again = () => {
          document.removeEventListener("pointerdown", again, true);
          if (examActive() && examMode === "ujian") lockExamEnv();
        };
        document.addEventListener("pointerdown", again, true);
      }
      document.addEventListener("fullscreenchange", () => {
        if (document.fullscreenElement || !examActive() || examMode !== "ujian") return;
        setTimeout(async () => { // tunggu sebentar: layar mati ikut memicu peristiwa ini
          if (document.fullscreenElement || !examActive() || examMode !== "ujian") return;
          if (document.visibilityState === "hidden") { armRelock(); return; }
          if (fsAsking || !$("confirmModal").classList.contains("hidden")) return;
          fsAsking = true;
          try { await confirmLeaveExam("Keluar dari ujian?"); } finally { fsAsking = false; }
          if (examActive() && examMode === "ujian") lockExamEnv();
        }, 200);
      });
      // ----- Deteksi layar terbagi: luas jendela (piksel fisik, kebal zoom) turun jauh dari yang terbesar selama ujian -----
      // shortcut: hanya mendeteksi akibatnya (jendela mengecil), tidak bisa memblokir; pemblokiran sebenarnya lewat Sematkan Layar / Akses Terpandu.
      let splitHits = 0, splitOn = false, maxArea = 0, splitTick = null, splitTimer = null;
      const winArea = () => window.innerWidth * window.innerHeight * (window.devicePixelRatio || 1) ** 2;
      function setSplit(on) {
        if (on === splitOn) return;
        splitOn = on;
        $("splitGuard").classList.toggle("hidden", !on);
        clearInterval(splitTick);
        if (!on) return;
        splitHits++;
        saveSession();
        const t = () => { $("splitTime").innerText = $("timerDisplay").innerText; };
        t();
        splitTick = setInterval(t, 1000);
      }
      function checkSplit() {
        if (!examActive() || examMode !== "ujian") { setSplit(false); return; }
        const a = winArea();
        if (document.visibilityState === "hidden" || !(a > 0)) return; // layar mati: ukuran bisa terbaca nol
        if (a > maxArea) maxArea = a;
        setSplit(a < maxArea * 0.75);
      }
      window.addEventListener("resize", () => { clearTimeout(splitTimer); splitTimer = setTimeout(checkSplit, 300); });
      function syncUjianClock() {
        if (!examActive() || examMode !== "ujian" || totalSeconds <= 0) return false;
        timeLeft = Math.max(0, Math.ceil((endTime - Date.now()) / 1000));
        showTime();
        clearInterval(timerInterval);
        if (timeLeft <= 0) {
          finishQuiz();
          setTimeout(() => showToast("Waktu habis! Ujian diselesaikan otomatis.", true), 80);
          return true;
        }
        startTimer();
        return false;
      }
      function onExamLeave() {
        if (!examActive()) return;
        if (examMode === "ujian") {
          saveSession(); // layar mati / pindah aplikasi: ujian tidak dikumpulkan, waktu tetap jalan
          return;
        }
        if (!pausedAt) {
          pausedAt = Date.now();
          clearInterval(timerInterval);
          saveSession();
        }
      }
      function onExamReturn() {
        if (!examActive()) { pausedAt = 0; return; }
        if (examMode === "ujian") {
          if (!syncUjianClock()) { lockExamEnv(); saveSession(); }
          return;
        }
        if (pausedAt) {
          const d = Date.now() - pausedAt;
          pausedAt = 0;
          startTime += d;
          if (totalSeconds > 0) {
            endTime += d;
            timeLeft = Math.max(0, Math.ceil((endTime - Date.now()) / 1000));
            showTime();
            clearInterval(timerInterval);
            startTimer();
          }
          showToast("Waktu dilanjutkan.");
        }
      }
      document.addEventListener("visibilitychange", () => (document.visibilityState === "hidden" ? onExamLeave() : onExamReturn()));
      window.addEventListener("pagehide", onExamLeave);
      window.addEventListener("pageshow", onExamReturn);
      window.addEventListener("beforeunload", (e) => {
        if (examActive() && examMode === "ujian") { e.preventDefault(); e.returnValue = ""; return ""; }
      });
      // Keluar lewat menu aplikasi. Mode ujian: kumpulkan atau tetap di ujian. Mode pembelajaran: progres dibuang. true = boleh pindah halaman.
      async function confirmLeaveExam(ctx) {
        if (examMode === "ujian") {
          const no = $("confirmNo");
          no.innerText = "Tetap di ujian";
          const ok = await askConfirm("Ujian masih berlangsung.\n\nKumpulkan jawaban dan lihat nilai sekarang, atau tetap mengerjakan?", "Kumpulkan");
          no.innerText = "Batal";
          if (ok) finishQuiz();
          return false;
        }
        return askConfirm(ctx + " Progres ujian ini tidak tersimpan.", "Keluar", true);
      }
      function setMode(m) {
        selMode = m === "ujian" ? "ujian" : "belajar";
        if (selMode === "ujian" && $("durationSelect").value === "0") { $("durationSelect").value = ""; toggleCustomDuration(); showToast("Mode Ujian wajib memakai waktu. Pilih waktu pengerjaan.", true); }
        paintMode();
      }
      function paintMode() {
        document.querySelectorAll("#modeChips button").forEach((b) => {
          const on = b.dataset.m === selMode;
          b.setAttribute("aria-checked", on);
          b.className = "flex-1 py-2 rounded-lg text-xs font-semibold transition " + (on ? "bg-white shadow-sm text-indigo-600" : "text-slate-500 hover:text-slate-700");
        });
        paintDuration();
      }
      // ----- Clue (hanya mode pembelajaran) -----
      function paintClue() {
        const btn = $("clueBtn"), box = $("clueBox"), q = currentQuestions[currentIndex];
        const on = examMode === "belajar" && !!q;
        btn.classList.toggle("hidden", !on);
        btn.classList.toggle("flex", on);
        if (!on) { box.classList.add("hidden"); return; }
        const st = clueOpen[currentIndex];
        btn.querySelector("span").innerText = st === "none" ? "Tidak ada clue" : st === 1 ? "Tutup Clue" : "Clue";
        if (!st) { box.classList.add("hidden"); return; }
        box.classList.remove("hidden");
        if (st === "none") {
          box.className = "mt-3 rounded-xl border border-slate-200 bg-slate-100 text-slate-500 px-3 py-2.5 text-sm";
          box.innerText = "Tidak ada clue untuk soal ini.";
        } else {
          box.className = "mt-3 rounded-xl border border-slate-200 bg-indigo-50 text-indigo-700 px-3 py-2.5 text-sm";
          box.innerHTML = "<b>Clue:</b> " + esc(q.clue);
        }
      }
      function toggleClue() {
        const q = currentQuestions[currentIndex];
        if (!q || examMode !== "belajar") return;
        if (clueOpen[currentIndex]) delete clueOpen[currentIndex];
        else if (q.clue && String(q.clue).trim()) { clueOpen[currentIndex] = 1; clueUsed[currentIndex] = true; }
        else clueOpen[currentIndex] = "none";
        paintClue();
        typeset($("clueBox"));
      }
      document.addEventListener("DOMContentLoaded", paintMode);

