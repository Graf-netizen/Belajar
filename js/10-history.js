      // ===== 8. Riwayat ujian =====
      function loadHistory() {
        const h = store.get(KEYS.history, []);
        examHistory = (Array.isArray(h) ? h : [])
          .filter((x) => x && typeof x === "object" && !Array.isArray(x))
          .map((x) => ({ ...x, id: typeof x.id === "string" ? x.id : "h_" + Math.random().toString(36).slice(2, 10), packages: Array.isArray(x.packages) ? x.packages.map(String) : [] }));
      }
      function saveHistory() {
        setTimeout(() => { try { renderHome(); } catch (e) {} }, 0);
        examHistory = examHistory.slice(0, 200);
        let trimmed = false;
        for (let i = examHistory.length; i >= 0; i = i > 20 ? i - 20 : i - 1) {
          try {
            localStorage.setItem(KEYS.history, JSON.stringify(examHistory));
            if (trimmed) {
              try { showToast("Penyimpanan hampir penuh: rincian soal pada riwayat lama dihapus agar hasil terbaru tetap tersimpan. Unduh cadangan di Pengaturan, lalu hapus data yang tidak dipakai.", true); } catch (e2) {}
            }
            return;
          } catch (e) {
            // penyimpanan penuh: buang detail dari riwayat terlama lalu coba lagi
            trimmed = true;
            for (let j = Math.max(1, i - 20); j < examHistory.length; j++) delete examHistory[j].detail;
          }
        }
        try { showToast("Riwayat ujian gagal disimpan: penyimpanan browser penuh atau diblokir. Unduh cadangan dan kosongkan data yang tidak dipakai.", true); } catch (e3) {}
      }
      function fmtDur(s) {
        const m = Math.floor(s / 60);
        return m ? `${m} mnt ${s % 60} dtk` : `${s} dtk`;
      }
      function scoreColor(s) {
        return s >= 75 ? "text-emerald-600" : s >= 50 ? "text-amber-600" : "text-rose-600";
      }
      // >>> BISA DIGANTI: nama pelajaran di Riwayat
      const SUBJECT_NAME = { indo: "Bahasa Indonesia", mtk: "Matematika" };

      let statTab = "sum"; // sum | hist | saved
      function setStatTab(t) { statTab = t === "hist" || t === "saved" || t === "badge" ? t : "sum"; renderHistory(); }
      function paintStatTabs() {
        if (statTab === "badge" && !BELAJAR.motiv.enabled()) statTab = "sum";
        document.querySelectorAll("#statTabs button").forEach((b) => b.setAttribute("aria-selected", b.dataset.t === statTab));
        $("statPanelSum").classList.toggle("hidden", statTab !== "sum");
        $("statPanelHist").classList.toggle("hidden", statTab !== "hist");
        $("statPanelSaved").classList.toggle("hidden", statTab !== "saved");
        $("statPanelBadge").classList.toggle("hidden", statTab !== "badge");
        $("histModeChips").classList.toggle("hidden", statTab === "saved" || statTab === "badge");
      }
      async function openHistory(tab) {
        if (!$("quizView").classList.contains("hidden") && !finished) {
          if (!(await confirmLeaveExam("Ujian sedang berjalan. Keluar dan lihat riwayat?"))) return;
        }
        clearInterval(timerInterval);
        hideToast();
        hideViews("historyView");
        $("historyView").classList.remove("hidden");
        nav("riwayat");
        if (tab === "hist" || tab === "sum" || tab === "saved" || tab === "badge") statTab = tab;
        if (examHistory.length) histMode = histModeOf(examHistory[0]); // langsung ke mode yang terakhir dipakai
        renderHistory();
      }
      let chartType = "line";
      function setChartType(t) {
        chartType = t;
        renderHistory();
      }
      function renderHistoryChart(items) {
        const on = "bg-white text-indigo-600 shadow-sm", off = "text-slate-500";
        $("chartBtnBar").className = "px-3 py-1 rounded-md " + (chartType === "line" ? on : off);
        $("chartBtnPie").className = "px-3 py-1 rounded-md " + (chartType === "pie" ? on : off);
        const chart = $("historyChart");
        if (chartType === "line") {
          $("chartTitle").innerText = `Perkembangan skor (${Math.min(30, items.length)} terakhir)`;
          chart.innerHTML = BELAJAR.stats.lineChartHtml(items, chart.clientWidth);
          return;
        }
        const tot = items.reduce((a, x) => ({ c: a.c + x.correct, w: a.w + x.wrong, b: a.b + x.blank }), { c: 0, w: 0, b: 0 });
        const all = tot.c + tot.w + tot.b;
        $("chartTitle").innerText = `Komposisi jawaban (${items.length} percobaan, ${all} soal)`;
        const parts = [
          ["Benar", tot.c, "#10b981"],
          ["Salah", tot.w, "#f43f5e"],
          ["Kosong", tot.b, "#94a3b8"],
        ];
        const R = 42, C = 2 * Math.PI * R;
        const shownParts = parts.filter((p) => p[1] > 0), gap = shownParts.length > 1 ? 2.5 : 0;
        let off2 = 0;
        const arcs = all
          ? shownParts
              .map((p, i) => {
                const len = (p[1] / all) * C, draw = Math.max(0.5, len - gap);
                const el = `<circle class="donut-arc" cx="60" cy="60" r="${R}" fill="none" stroke="${p[2]}" stroke-width="16" stroke-dasharray="${draw} ${C - draw}" stroke-dashoffset="${-off2}" transform="rotate(-90 60 60)" style="--c:${C};animation-delay:${i * 0.15}s"/>`;
                off2 += len;
                return el;
              })
              .join("")
          : "";
        const pct = (v) => (all ? Math.round((v / all) * 100) : 0);
        chart.innerHTML = `<div class="flex items-center justify-center gap-6 flex-wrap">
    <svg viewBox="0 0 120 120" class="w-36 h-36" role="img" aria-label="Diagram lingkaran jawaban">
      <circle class="donut-track" cx="60" cy="60" r="${R}" fill="none" stroke="#e2e8f0" stroke-width="16"/>${arcs}
      <text x="60" y="62" text-anchor="middle" font-size="24" font-weight="800" fill="#1e3a5f" class="donut-text">${tot.c}</text>
      <text x="60" y="76" text-anchor="middle" font-size="7.5" fill="#64748b" class="donut-sub">benar dari ${all}</text>
    </svg>
    <div class="space-y-2 text-xs">${parts
      .map((p, i) => `<div class="fade-up flex items-center gap-2" style="animation-delay:${0.3 + i * 0.1}s"><span class="w-3 h-3 rounded-full" style="background:${p[2]}"></span><span class="w-12">${p[0]}</span><b class="w-8 text-right">${p[1]}</b><span class="text-slate-400 w-10">(${pct(p[1])}%)</span></div>`)
      .join("")}</div></div>`;
      }
      let histMode = "ujian"; // riwayat Mode Ujian dan Mode Pembelajaran ditampilkan terpisah
      const histModeOf = (x) => (x.mode === "ujian" ? "ujian" : "belajar"); // riwayat lama (tanpa mode) dianggap Pembelajaran
      function setHistMode(m) {
        histMode = m === "belajar" ? "belajar" : "ujian";
        renderHistory();
      }
      function renderHistory() {
        const f = $("historyFilter").value;
        const days = +($("historyRange").value || 0);
        const bySubject = examHistory.filter((x) => (f === "all" || x.subject === f) && (!days || Date.now() - x.time <= days * 86400000));
        const cnt = { ujian: 0, belajar: 0 };
        bySubject.forEach((x) => cnt[histModeOf(x)]++);
        document.querySelectorAll("#histModeChips button").forEach((b) => {
          const on = b.dataset.m === histMode;
          b.setAttribute("aria-selected", on);
          b.innerText = (b.dataset.m === "ujian" ? "Ujian" : "Pembelajaran") + " (" + cnt[b.dataset.m] + ")";
          b.className = "flex-1 py-2 rounded-lg text-xs font-semibold transition " + (on ? "bg-white shadow-sm text-indigo-600" : "text-slate-500 hover:text-slate-700");
        });
        BELAJAR.stats.renderWeakness(f, days);
        BELAJAR.stats.renderRemedialCard(f);
        BELAJAR.marks.renderSaved();
        BELAJAR.motiv.renderBadges();
        paintStatTabs();
        const items = bySubject.filter((x) => histModeOf(x) === histMode);
        const sum = $("historySummary"), chart = $("historyChart"), list = $("historyList");
        $("clearHistoryBtn").classList.toggle("hidden", !examHistory.length);
        $("chartCard").classList.toggle("hidden", !items.length);
        $("typeStatsCard").classList.toggle("hidden", !items.length);
        if (!items.length) {
          sum.innerHTML = "";
          chart.innerHTML = "";
          list.innerHTML =
            '<p class="text-slate-400 italic bg-white border border-slate-200 rounded-xl p-6 text-center">Belum ada riwayat ' + (histMode === "ujian" ? "Mode Ujian" : "Mode Pembelajaran") + '. Selesaikan satu ujian dan hasilnya akan muncul di sini.</p>';
          return;
        }
        const avg = Math.round(items.reduce((a, x) => a + x.score, 0) / items.length);
        const best = Math.max(...items.map((x) => x.score));
        const box = (v, l) => `<div class="bg-white border border-slate-200 rounded-xl p-3 text-center"><div class="text-lg font-bold text-indigo-600">${v}</div>${l}</div>`;
        sum.innerHTML = box(items.length, "Percobaan") + box(avg, "Rata-rata Skor") + box(best, "Skor Tertinggi");
        renderHistoryChart(items);
        renderTypeStats(items);
        list.innerHTML = "";
        items.forEach((x) => {
          const d = new Date(x.time);
          const row = document.createElement("div");
          row.className = "bg-white border border-slate-200 rounded-xl overflow-hidden";
          row.innerHTML = `<div class="hrow flex items-center gap-4 p-4 cursor-pointer hover:bg-slate-50" role="button" tabindex="0" aria-expanded="false">
      <div class="text-2xl font-extrabold w-14 text-center ${scoreColor(x.score)}">${x.score}</div>
      <div class="flex-grow min-w-0">
        <div class="font-semibold truncate">${esc(x.packages.join(", "))}</div>
        <div class="text-slate-500">${esc(SUBJECT_NAME[x.subject] || x.subject)}${x.mode ? (x.mode === "ujian" ? " · Ujian" : " · Belajar") : ""} · ${esc(d.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" }))}, ${esc(d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }))}</div>
        <div class="text-slate-400">${x.correct} benar · ${x.wrong} salah · ${x.blank} kosong · ${x.ragu} ragu · ${esc(fmtDur(x.seconds))}</div>
      </div>
      <button class="hdel kebab-btn" aria-label="Opsi">⋮</button>
      <span class="harr text-slate-400 transition-transform">›</span></div>
      <div class="hdetail hidden border-t border-slate-100 p-4 space-y-3 bg-slate-50"></div>`;
          const head = row.querySelector(".hrow"), box = row.querySelector(".hdetail");
          row.querySelector(".hdel").onclick = (ev) =>
            kebab(ev, () => {
              examHistory = examHistory.filter((h) => h.id !== x.id);
              saveHistory();
              renderHistory();
            });
          const toggle = () => {
            const open = box.classList.toggle("hidden") === false;
            head.setAttribute("aria-expanded", open);
            row.querySelector(".harr").style.transform = open ? "rotate(90deg)" : "";
            if (open) {
              box.innerHTML = historyDetailHtml(x);
              typeset(box);
            }
          };
          head.onclick = toggle;
          head.onkeydown = (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); toggle(); } };
          list.appendChild(row);
        });
      }
      // Rincian seluruh soal (benar, salah, kosong) pada satu riwayat
      function historyDetailHtml(x) {
        const missedN = Array.isArray(x.detail) ? x.detail.filter((d) => d.s !== "Benar").length : 0;
        const retry = missedN ? `<button type="button" data-id="${esc(x.id)}" onclick="retryFromHistory(this.dataset.id)" class="w-full py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold">Kerjakan Ulang Soal Salah &amp; Kosong (${missedN})</button>` : "";
        const sp = Number(x.split) > 0 ? `<p class="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">Terdeteksi layar terbagi ${Math.floor(Number(x.split))} kali selama ujian.</p>` : "";
        const bar = `<div class="space-y-2">${sp}${retry}<div class="flex gap-2"><button type="button" data-id="${esc(x.id)}" onclick="shareHistory(this.dataset.id)" class="px-3 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-medium">Bagikan</button><button type="button" data-id="${esc(x.id)}" onclick="printHistory(this.dataset.id)" class="px-3 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-medium">Simpan PDF</button></div></div>`;
        return bar + historyDetailBody(x);
      }
      function historyDetailBody(x) {
        if (!Array.isArray(x.detail))
          return '<p class="text-slate-400 italic">Riwayat ini dibuat sebelum rincian jawaban disimpan, jadi rincian soal tidak tersedia. Kerjakan ujian baru untuk melihat rincian.</p>';
        const d = x.detail;
        if (!d.length) return '<p class="text-emerald-600 font-semibold">Semua soal dijawab benar.</p>';
        const by = (st) => d.filter((i) => i.s === st);
        const chips = (arr, cls) => arr.map((i) => `<span class="inline-block min-w-[2rem] text-center px-2 py-0.5 rounded-md font-semibold ${cls}">${i.n}</span>`).join(" ");
        const row = (label, arr, lc, cls) => (arr.length ? `<div><span class="font-semibold ${lc}">${label}</span> ${chips(arr, cls)}</div>` : "");
        const legacy = d.length < (x.total || 0) && !by("Benar").length;
        const fbtn = (f, l, n) => `<button type="button" data-f="${f}" onclick="histFilter(this)" class="hf px-3 py-1.5 rounded-full text-xs font-medium ${f === "all" ? "bg-indigo-600 text-white" : "bg-slate-200 text-slate-700 hover:bg-slate-300"}">${l} (${n})</button>`;
        const col = { Benar: "text-emerald-600", Salah: "text-rose-600", Kosong: "text-slate-500" };
        return `${legacy ? '<p class="text-[11px] text-slate-400 italic">Riwayat ini dibuat sebelum soal yang benar ikut disimpan, jadi hanya soal salah dan kosong yang tampil.</p>' : ""}
      <div class="space-y-1.5">
      ${row("Benar di nomor:", by("Benar"), "text-emerald-600", "bg-emerald-100 text-emerald-700")}
      ${row("Salah di nomor:", by("Salah"), "text-rose-600", "bg-rose-100 text-rose-700")}
      ${row("Kosong di nomor:", by("Kosong"), "text-slate-500", "bg-slate-200 text-slate-600")}</div>
      <div class="flex flex-wrap gap-2">${fbtn("all", "Semua", d.length)}${fbtn("Benar", "Benar", by("Benar").length)}${fbtn("Salah", "Salah", by("Salah").length)}${fbtn("Kosong", "Kosong", by("Kosong").length)}</div>
      <div class="space-y-2">${d
        .map(
          (i) => `<div class="hd-item bg-white border border-slate-200 rounded-lg p-3 space-y-1" data-s="${i.s}">
        <div class="text-[10px] uppercase tracking-wide text-slate-400">${esc(i.t)}</div>
        <div class="font-semibold">${i.n}. ${esc(i.q)} <span class="${col[i.s] || "text-slate-500"}">[${i.s}]</span></div>
        <div>Jawabanmu: ${i.a ? esc(i.a) : "-"}</div>
        <div>Kunci: ${i.k ? esc(i.k) : "<i>belum diisi</i>"}</div>${BELAJAR.viewer.refLink(i.mr)}</div>`,
        )
        .join("")}</div>`;
      }
      function histFilter(btn) {
        const box = btn.closest(".hdetail"), f = btn.dataset.f;
        box.querySelectorAll(".hd-item").forEach((el) => el.classList.toggle("hidden", f !== "all" && el.dataset.s !== f));
        box.querySelectorAll(".hf").forEach((b) => {
          b.className = "hf px-3 py-1.5 rounded-full text-xs font-medium " + (b.dataset.f === f ? "bg-indigo-600 text-white" : "bg-slate-200 text-slate-700 hover:bg-slate-300");
        });
      }
      async function clearHistory() {
        if (!(await askConfirm("Hapus semua riwayat hasil? Tindakan ini tidak bisa dibatalkan.", "Hapus", true))) return;
        examHistory = [];
        saveHistory();
        renderHistory();
      }

      // ===== Tombol kembali browser + navigasi =====
      let navSuppress = false, resultReady = false;
      function nav(name) {
        curNav = { soal: "beranda", ujian: "beranda", hasil: "beranda", "materi-folder": "materi" }[name] || name;
        paintNav(curNav);
        if (location.hash !== "#" + name) {
          navSuppress = true;
          location.hash = name;
        }
      }
      window.addEventListener("hashchange", async () => {
        if (navSuppress) { navSuppress = false; return; }
        closeSetting();
        closeAllModals();
        paintNav(curNav);
        const name = location.hash.slice(1);
        const inQuiz = !$("quizView").classList.contains("hidden") && !finished;
        if (inQuiz) {
          if (name === "ujian") return;
          if (!(await confirmLeaveExam("Keluar dari ujian?"))) {
            if (finished) return; // mode ujian: sudah dikirim
            navSuppress = true;
            location.hash = "ujian";
            return;
          }
          finished = true;
          clearInterval(timerInterval);
          hideToast();
        }
        if (name === "soal") openSubject(currentSubject);
        else if (name === "riwayat") openHistory();
        else if (name === "pengaturan") openSettings();
        else if (name === "kelola") openManage();
        else if (name === "materi" || name === "materi-folder") openMateri(name === "materi-folder");
        else if (name === "hasil" && resultReady) {
          hideViews("resultView");
          $("resultView").classList.remove("hidden");
        } else {
          if (name !== "beranda") history.replaceState(null, "", "#beranda");
          goHome();
        }
      });

      async function goHomeSafe() {
        if (
          !$("quizView").classList.contains("hidden") && !finished &&
          !(await confirmLeaveExam("Keluar dari ujian?"))
        )
          return;
        closeSetting();
        goHome();
      }
      // Mode ujian: taskbar disembunyikan, ikon pengaturan tema muncul di kanan atas
      const syncFab = () => {
        const inQ = !$("quizView").classList.contains("hidden");
        document.body.classList.toggle("in-quiz", inQ);
        if (!inQ) document.body.classList.remove("revisit-mode");
      };
      new MutationObserver(syncFab).observe($("quizView"), { attributes: true, attributeFilter: ["class"] });
      syncFab();

