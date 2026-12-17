      // ===== 4. Data paket, beranda & pilihan paket =====
      function getUnits(subject) {
        const map = new Map();
        (questionsData[subject] || []).forEach((q) => {
          const key = q.packageId || q.id;
          if (!map.has(key)) map.set(key, { key, name: q.packageName || q.question, questions: [] });
          map.get(key).questions.push(q);
        });
        return [...map.values()];
      }
      function updateCounts() {
        $("indoCount").innerText = getUnits("indo").length;
        $("mtkCount").innerText = getUnits("mtk").length;
        renderHome();
      }
      let homeRecentOpen = false;
      function toggleHomeRecent() {
        homeRecentOpen = !homeRecentOpen;
        renderHome();
      }
      function renderHome() {
        if (!$("homeGreeting")) return;
        subjectCards();
        renderHomeStreak();
        renderHomeBackup();
        renderHomeHero();
        BELAJAR.stats.renderHomeSmart();
        BELAJAR.motiv.renderHome();
        const now = new Date(), hr = now.getHours();
        $("homeGreeting").innerText = hr < 11 ? "Selamat pagi" : hr < 15 ? "Selamat siang" : hr < 18 ? "Selamat sore" : "Selamat malam";
        $("homeDate").innerText = now.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
        const hist = Array.isArray(examHistory) ? examHistory : [];
        const avg = (a) => (a.length ? Math.round(a.reduce((x, y) => x + (y.score || 0), 0) / a.length) : null);
        const dShort = (t) => new Date(t).toLocaleDateString("id-ID", { day: "numeric", month: "short" });
        const stat = (label, val, sub) =>
          `<div class="stat-cell"><div class="stat-label">${label}</div><div class="stat-val">${val}</div><div class="stat-sub">${sub || ""}</div></div>`;
        const all = avg(hist);
        $("homeStats").innerHTML =
          stat("Ujian selesai", hist.length, hist.length ? "sejak " + dShort(hist[hist.length - 1].time) : "belum ada") +
          stat("Rata-rata nilai", all === null ? "–" : all, "") +
          stat("Nilai terakhir", hist.length ? hist[0].score : "–", hist.length ? dShort(hist[0].time) : "");
        ["indo", "mtk"].forEach((sj) => {
          const units = getUnits(sj);
          $(sj + "Q").innerText = units.reduce((n, u) => n + u.questions.length, 0);
          const hs = hist.filter((x) => x.subject === sj), a = avg(hs);
          $(sj + "Meta").innerHTML = hs.length
            ? `<div class="flex justify-between text-[11px] text-slate-500 mb-1"><span>Rata-rata nilai · ${hs.length} ujian</span><span class="font-semibold">${a}</span></div><div class="h-1.5 rounded-full bg-slate-100 overflow-hidden"><div class="h-full bg-indigo-600" style="width:${a}%"></div></div>`
            : '<p class="text-[11px] text-slate-400">Belum ada riwayat ujian</p>';
        });
        const pill = (n) => (n >= 75 ? "bg-emerald-50 text-emerald-700" : n >= 50 ? "bg-amber-50 text-amber-700" : "bg-rose-50 text-rose-700");
        $("homeRecent").innerHTML = hist.length
          ? `<button onclick="toggleHomeRecent()" aria-expanded="${homeRecentOpen}" class="w-full flex items-center justify-between bg-white border border-slate-200 rounded-xl px-4 py-3 text-sm font-medium hover:shadow-md transition"><span>Aktivitas Terakhir</span><span class="flex items-center gap-2 text-xs text-slate-400">${hist.length} ujian<span class="inline-block transition-transform" style="transform:rotate(${homeRecentOpen ? 90 : 0}deg)">›</span></span></button>` +
            (homeRecentOpen
              ? `<div class="space-y-2 mt-2">` +
                hist.slice(0, 3).map((x) => `<div class="bg-white border border-slate-200 rounded-xl px-4 py-3 flex items-center justify-between gap-3"><div class="min-w-0"><div class="text-sm font-semibold truncate">${esc((x.packages || []).join(", ") || "Soal")}</div><div class="text-[11px] text-slate-400">${esc(SUBJECT_NAME[x.subject] || "")} · ${dShort(x.time)} · ${x.correct}/${x.total} benar</div></div><span class="shrink-0 text-xs font-bold px-2.5 py-1 rounded-lg ${pill(x.score)}">${x.score}</span></div>`).join("") +
                `</div><button onclick="openHistory()" class="mt-3 text-xs text-indigo-600 font-medium">Lihat semua riwayat →</button>`
              : "")
          : "";
      }
      // Kartu utama beranda: lanjutkan latihan yang dijeda, atau ajak latihan lagi di pelajaran terakhir.
      function renderHomeHero() {
        const el = $("homeHero");
        if (!el) return;
        const sv = typeof peekSession === "function" ? peekSession() : null;
        const hist = Array.isArray(examHistory) ? examHistory : [];
        let html = "";
        if (sv && sv.mode !== "ujian" && !sv.expired) {
          const pct = Math.round((sv.done / sv.total) * 100);
          html = `<div class="hero-eyebrow">Lanjutkan latihan</div>
            <div class="hero-title">${esc(sv.pkg)}</div>
            <div class="hero-sub">${esc(SUBJECT_NAME[sv.subject] || "")} · ${sv.done} dari ${sv.total} soal terjawab</div>
            <div class="hero-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><span style="width:${pct}%"></span></div>
            <div class="hero-actions"><button type="button" class="ui-btn" onclick="resumeSaved()">Lanjutkan</button><button type="button" class="ui-btn ui-btn--ghost" onclick="discardSaved()">Buang</button></div>`;
        } else if (hist.length && SUBJECT_NAME[hist[0].subject]) {
          const last = hist[0];
          html = `<div class="hero-eyebrow">Latihan berikutnya</div>
            <div class="hero-title">${esc(SUBJECT_NAME[last.subject])}</div>
            <div class="hero-sub">Terakhir kamu mendapat nilai ${Math.round(last.score || 0)}. Latihan lagi untuk menjaga ritme.</div>
            <div class="hero-actions"><button type="button" class="ui-btn" onclick="openSubject('${last.subject}')">Mulai latihan</button><button type="button" class="ui-btn ui-btn--secondary" onclick="BELAJAR.builder.quickDaily('${last.subject}')">Latihan harian (5 soal)</button></div>`;
        }
        el.innerHTML = html;
        el.classList.toggle("hidden", !html);
      }
      function goHome() {
        nav("beranda");
        clearInterval(timerInterval);
        hideToast();
        $("homeView").classList.remove("hidden");
        hideViews("homeView");
        updateCounts();
      }
      // Menekan folder mata pelajaran: muncul modal pilih paket + waktu pengerjaan
      function openSubject(subject) {
        nav("soal");
        currentSubject = subject;
        $("selectedSubjectTitle").innerText = SUBJECT_NAME[subject];
        $("shuffleChk").checked = subject === "mtk";
        renderQuestionSelectList();
        // mode dan waktu sengaja dikosongkan: pengguna wajib memilih sendiri setiap kali
        selMode = "";
        $("durationSelect").value = "";
        $("customDuration").value = "";
        toggleCustomDuration();
        paintMode();
        hideViews("homeView", "quizOptionsView");
        $("homeView").classList.remove("hidden");
        $("quizOptionsView").classList.remove("hidden");
      }
      function renderQuestionSelectList() {
        const sel = $("packageSelect"), units = getUnits(currentSubject), prev = selectedPackageKey;
        sel.innerHTML =
          '<option value="">Pilih paket soal...</option>' +
          units.map((u, i) => `<option value="${esc(u.key)}">${i + 1}. ${esc(u.name)} (${u.questions.length} soal)</option>`).join("");
        $("packageEmpty").classList.toggle("hidden", units.length > 0);
        $("packageSearch").value = "";
        sel.value = units.some((u) => u.key === prev) ? prev : units.length === 1 ? units[0].key : "";
        onPackageChange();
        paintDuration();
        setOptOpen(null); // default tertutup, terbuka saat ditekan
      }
      const pkgStimCount = (u) => new Set(u.questions.map((q) => (q.stimPage ? "p" + q.stimPage : q.stimulus)).filter(Boolean)).size;
      // Menyaring paket menurut kata kunci. Semua kata harus ada di nama paket (huruf besar/kecil diabaikan).
      function filterUnits(units, query) {
        const words = String(query || "").toLowerCase().split(/\s+/).filter(Boolean);
        return words.length ? units.filter((u) => words.every((w) => String(u.name).toLowerCase().includes(w))) : units;
      }
      const matchingUnits = () => filterUnits(getUnits(currentSubject), $("packageSearch").value);
      // Enter di kolom cari: kalau hasilnya tinggal satu paket, langsung dipilih.
      function packageSearchEnter() {
        const m = matchingUnits();
        if (m.length === 1) pickPackage(m[0].key);
      }
      function renderPackageList() {
        const all = getUnits(currentSubject), units = matchingUnits();
        $("packageSearchWrap").classList.toggle("hidden", !all.length);
        $("packageNoMatch").classList.toggle("hidden", !all.length || units.length > 0);
        $("packageList").innerHTML = units
          .map((u) => {
            const on = u.key === selectedPackageKey;
            return `<button type="button" role="radio" aria-checked="${on}" data-k="${esc(u.key)}" onclick="pickPackage(this.dataset.k)" class="w-full text-left px-3.5 py-2.5 rounded-lg transition flex items-center justify-between gap-3 ${on ? "bg-indigo-50" : "hover:bg-slate-50"}">
              <span class="text-sm truncate ${on ? "font-semibold text-indigo-600" : "font-medium text-slate-700"}">${esc(u.name)}</span>
              <span class="shrink-0 text-xs ${on ? "text-indigo-600" : "text-slate-400"}">${u.questions.length} soal</span></button>`;
          })
          .join("");
        $("startBtn").classList.toggle("opacity-50", !selectedPackageKey);
        paintOptValues();
      }
      let optOpen = null;
      function setOptOpen(k) {
        optOpen = k;
        ["pkg", "time"].forEach((n) => {
          $(n + "Panel").classList.toggle("hidden", n !== k);
          $(n + "Chevron").style.transform = n === k ? "rotate(90deg)" : "";
        });
      }
      const toggleOptSection = (k) => setOptOpen(optOpen === k ? null : k);
      function paintOptValues() {
        const u = getUnits(currentSubject).find((x) => x.key === selectedPackageKey);
        $("pkgValue").innerText = u ? u.name + " · " + u.questions.length + " soal" : "Belum dipilih";
        const v = $("durationSelect").value, c = $("customDuration").value;
        $("timeValue").innerText = v === "" ? "Belum dipilih" : v === "60" ? "1 Jam" : v === "120" ? "2 Jam" : v === "0" ? "Santai (tanpa batas waktu)" : c ? c + " menit" : "Kustom";
      }
      function pickPackage(k) {
        $("packageSearch").value = "";
        $("packageSelect").value = k;
        onPackageChange();
        setOptOpen(null);
      }
      function setDuration(v) {
        if (v === "0" && selMode === "ujian") { showToast("Mode Ujian wajib memakai waktu. Pilih Mode Pembelajaran untuk tanpa batas waktu.", true); return; }
        $("durationSelect").value = v;
        toggleCustomDuration();
        if (v === "custom") setTimeout(() => $("customDuration").focus(), 30);
        else setOptOpen(null);
      }
      function paintDuration() {
        const v = $("durationSelect").value;
        paintOptValues();
        document.querySelectorAll("#durationChips button").forEach((b) => {
          const on = b.dataset.v === v;
          b.setAttribute("aria-checked", on);
          b.className = "flex-1 py-2 rounded-lg text-xs font-medium transition " + (on ? "bg-white shadow-sm text-indigo-600" : "text-slate-500 hover:text-slate-700") + (selMode === "ujian" && b.dataset.v === "0" ? " opacity-40 line-through" : "");
        });
      }
      function onPackageChange() {
        const u = getUnits(currentSubject).find((x) => x.key === $("packageSelect").value);
        selectedPackageKey = u ? u.key : null;
        $("deletePkgBtn").classList.toggle("hidden", !u);
        $("packageInfo").innerText = u ? u.questions.length + " soal · " + pkgStimCount(u) + " stimulus" : "";
        renderPackageList();
      }
      function deleteSelectedPackage() {
        if (selectedPackageKey) deletePackage(selectedPackageKey);
      }
      let selectedPackageKey = null;
      function closeSetting() {
        $("quizOptionsView").classList.add("hidden");
      }
      async function deletePackage(key) {
        const u = getUnits(currentSubject).find((x) => x.key === key);
        if (!u) return;
        if (!(await askConfirm("Hapus paket “" + u.name + "” (" + u.questions.length + " soal)? Tindakan ini tidak bisa dibatalkan.", "Hapus", true))) return;
        questionsData[currentSubject] = questionsData[currentSubject].filter((q) => (q.packageId || q.id) !== key);
        delete packageImages[key];
        saveImages();
        await dropStimFiles(key);
        saveToLocalStorage();
        renderQuestionSelectList();
      }

      // Acak urutan soal hanya di dalam kelompok stimulus yang sama.
      const shuf = (a) => {
        a = a.slice();
        for (let i = a.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [a[i], a[j]] = [a[j], a[i]];
        }
        return a;
      };
