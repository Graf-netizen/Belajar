      // ===== Statistik per jenis soal (Riwayat) =====
      function renderTypeStats(items) {
        const by = {};
        items.forEach((x) =>
          (Array.isArray(x.detail) ? x.detail : []).forEach((d) => {
            if (!d || !d.t) return;
            const r = by[d.t] || (by[d.t] = { c: 0, n: 0 });
            r.n++;
            if (d.s === "Benar") r.c++;
          }),
        );
        const rows = Object.entries(by).filter(([, r]) => r.n > 0);
        const box = $("typeStats"), hint = $("typeHint");
        if (!rows.length) { box.innerHTML = '<p class="text-xs text-slate-400 italic">Belum ada data per jenis soal.</p>'; hint.classList.add("hidden"); return; }
        rows.sort((a, b) => b[1].n - a[1].n);
        box.innerHTML = rows
          .map(([t, r]) => {
            const w = Math.round((r.c / r.n) * 100);
            const bar = w >= 75 ? "bg-emerald-500" : w >= 50 ? "bg-amber-400" : "bg-rose-500";
            return `<div><div class="flex justify-between text-xs mb-1"><span class="font-medium text-slate-700">${esc(t)}</span><span class="text-slate-500">${r.c} dari ${r.n} benar</span></div><div class="h-1.5 rounded-full bg-slate-100 overflow-hidden"><div class="h-full ${bar} rounded-full bar-x" style="width:${w}%"></div></div></div>`;
          })
          .join("");
        const cand = rows.filter(([, r]) => r.n >= 3).sort((a, b) => a[1].c / a[1].n - b[1].c / b[1].n)[0];
        if (cand && rows.length > 1 && cand[1].c / cand[1].n < 0.75) {
          hint.innerHTML = "Perlu lebih banyak latihan: <b>" + esc(cand[0]) + "</b>.";
          hint.classList.remove("hidden");
        } else hint.classList.add("hidden");
      }

      // ===== Streak belajar (beranda) =====
      const dayKey = (t) => { const d = new Date(t); return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate(); };
      function calcStreak() {
        const days = new Set((Array.isArray(examHistory) ? examHistory : []).map((x) => dayKey(x.time)));
        const d = new Date();
        const today = days.has(dayKey(d));
        if (!today) d.setDate(d.getDate() - 1);
        let n = 0;
        while (days.has(dayKey(d))) { n++; d.setDate(d.getDate() - 1); }
        return { n, today };
      }
      function renderHomeStreak() {
        const el = $("homeStreak");
        if (!el) return;
        const { n, today } = calcStreak();
        el.classList.toggle("hidden", n < 1);
        if (n < 1) return;
        const flame = '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2c1 3.5 5 5.5 5 10.5A5 5 0 0 1 7 13c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-6 1-10z"/></svg>';
        // Menyala (kuning) hanya bila hari ini sudah menyelesaikan ujian; selain itu redup (abu-abu)
        const cls = today ? "bg-amber-50 text-amber-700" : "bg-slate-100 text-slate-400";
        el.innerHTML = `<span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full ${cls} text-xs font-semibold">${flame}${n} hari berturut-turut${today ? "" : " · kerjakan soal hari ini agar tetap menyala"}</span>`;
      }

      // ===== Pengingat cadangan data (beranda) =====
      const BACKUP_EVERY_DAYS = 14, BACKUP_SNOOZE_DAYS = 7;
      function snoozeBackup() {
        store.set(KEYS.backupSnooze, Date.now() + BACKUP_SNOOZE_DAYS * 86400000);
        renderHomeBackup();
      }
      function renderHomeBackup() {
        const el = $("homeBackup");
        if (!el) return;
        let first = store.get(KEYS.firstSeen, 0);
        if (!first) { first = Date.now(); store.set(KEYS.firstSeen, first); }
        const last = Math.max(first, store.get(KEYS.lastBackup, 0) || 0);
        const days = Math.floor((Date.now() - last) / 86400000);
        const hasData = Array.isArray(examHistory) && examHistory.length > 0;
        const show = hasData && days >= BACKUP_EVERY_DAYS && (store.get(KEYS.backupSnooze, 0) || 0) < Date.now();
        el.classList.toggle("hidden", !show);
        if (!show) { el.innerHTML = ""; return; }
        el.innerHTML = `<div class="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3"><div class="text-sm font-semibold text-amber-800">Saatnya cadangkan data</div><div class="text-xs text-amber-700 mt-0.5">Sudah ${days} hari sejak cadangan terakhir. Data hanya tersimpan di perangkat ini.</div><div class="flex gap-2 mt-2.5"><button type="button" onclick="openBackup()" class="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg">Cadangkan</button><button type="button" onclick="snoozeBackup()" class="px-3 py-1.5 text-xs font-medium text-amber-700 hover:underline">Nanti</button></div></div>`;
      }
      if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
        window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
      }
