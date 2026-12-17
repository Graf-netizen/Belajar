      // =====================================================================
      // MOTIVASI (Fase 6, opsional; bisa dimatikan di Pengaturan). Namespace: BELAJAR.motiv
      //  - Target harian: jumlah soal terjawab hari ini (benar + salah; kosong tidak dihitung) dari riwayat, target 5/10/20/30.
      //  - XP: benar x10, salah x2 (usaha), +25 bila skor 100 (min. 5 soal), +20 saat target harian pertama kali tercapai hari itu.
      //  - Level: level L bila XP di [60(L-1)^2, 60L^2). Lencana: 10 buah, diberikan sekali (lihat BADGES).
      //  - Rekap setelah sesi: perbandingan dengan sesi sebelumnya (pelajaran + mode yang sama), XP, level naik, lencana baru, target.
      //  - Data: "belajar_motiv_v1" { schemaVersion:1, xp, answered, sessions, exited, perfect, goalHit:{hari:1}, badges:{id:waktu} }.
      //    Diisi dari riwayat lama saat pertama kali (tanpa perayaan). Saat dimatikan: UI tersembunyi dan tidak ada XP/lencana baru.
      //  - Ikon lencana memakai SVG currentColor + token warna, jadi mengikuti tema.
      // =====================================================================
      window.BELAJAR = window.BELAJAR || {};
      BELAJAR.motiv = (function () {
        const KEY = "belajar_motiv_v1", GOAL_BONUS = 20, PERFECT_BONUS = 25, GOALS = [5, 10, 20, 30];
        let db = null;
        const $$ = (id) => document.getElementById(id);
        const ICON = {
          star: "M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z",
          flame: "M12 2c1 3.5 5 5.5 5 10.5A5 5 0 0 1 7 13c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-6 1-10z",
          book: "M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5zM8 7h8",
          target: "M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0-18 0M12 12m-4.5 0a4.5 4.5 0 1 0 9 0a4.5 4.5 0 1 0-9 0M12 12h.01",
          check: "M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0-18 0M8 12.5l2.7 2.7L16 9.5",
          shield: "M12 3l8 3v6c0 4.5-3.2 8.2-8 9-4.8-.8-8-4.5-8-9V6zM9 12l2 2 4-4",
          trophy: "M8 4h8v5a4 4 0 0 1-8 0zM5 5h3v2a2 2 0 0 1-3-2zM19 5h-3v2a2 2 0 0 0 3-2zM12 13v4M8 21h8M10 17h4",
        };
        // c = syarat (ctx: { streak, level }). Diperiksa setelah tiap latihan.
        const BADGES = [
          { id: "first", t: "Langkah Pertama", d: "Selesaikan 1 latihan", i: "star", c: (s) => s.sessions >= 1 },
          { id: "streak3", t: "Mulai Rutin", d: "Belajar 3 hari berturut-turut", i: "flame", c: (s, x) => x.streak >= 3 },
          { id: "streak7", t: "Seminggu Penuh", d: "Belajar 7 hari berturut-turut", i: "flame", c: (s, x) => x.streak >= 7 },
          { id: "streak30", t: "Sebulan Tekun", d: "Belajar 30 hari berturut-turut", i: "flame", c: (s, x) => x.streak >= 30 },
          { id: "q100", t: "100 Soal", d: "Jawab 100 soal", i: "book", c: (s) => s.answered >= 100 },
          { id: "q500", t: "500 Soal", d: "Jawab 500 soal", i: "book", c: (s) => s.answered >= 500 },
          { id: "perfect", t: "Sempurna", d: "Skor 100 pada latihan minimal 5 soal", i: "target", c: (s) => s.perfect >= 1 },
          { id: "goal", t: "Target Tercapai", d: "Capai target harian", i: "check", c: (s) => Object.keys(s.goalHit).length >= 1 },
          { id: "remedial", t: "Penuntas", d: "Tuntaskan 1 soal Remedial", i: "shield", c: (s) => s.exited >= 1 },
          { id: "level5", t: "Level 5", d: "Capai level 5", i: "trophy", c: (s, x) => x.level >= 5 },
        ];
        // ---------- penyimpanan ----------
        const settings = () => (BELAJAR.settings ? BELAJAR.settings.get() : { motiv: true, goal: 10 });
        const enabled = () => settings().motiv !== false;
        const goal = () => (GOALS.includes(settings().goal) ? settings().goal : 10);
        const xpOf = (h) => (h.correct || 0) * 10 + (h.wrong || 0) * 2 + (h.score === 100 && h.total >= 5 ? PERFECT_BONUS : 0);
        const levelOf = (xp) => Math.floor(Math.sqrt(Math.max(0, xp) / 60)) + 1;
        function levelInfo(xp) { const L = levelOf(xp), lo = 60 * (L - 1) * (L - 1), hi = 60 * L * L; return { level: L, lo, hi, into: xp - lo, span: hi - lo, pct: Math.round(((xp - lo) / (hi - lo)) * 100) }; }
        function load() {
          try { const o = JSON.parse(localStorage.getItem(KEY)); if (o && typeof o === "object" && !Array.isArray(o)) { db = Object.assign({ xp: 0, answered: 0, sessions: 0, exited: 0, perfect: 0, goalHit: {}, badges: {} }, o, { schemaVersion: 1 }); db.goalHit = db.goalHit && typeof db.goalHit === "object" ? db.goalHit : {}; db.badges = db.badges && typeof db.badges === "object" ? db.badges : {}; return true; } } catch (e) {}
          return false;
        }
        function save() { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {} if (typeof syncSoon === "function") syncSoon(); }
        function ctx() { return { streak: typeof calcStreak === "function" ? calcStreak().n : 0, level: levelOf(db.xp) }; }
        function evalBadges(silent) {
          const got = [], x = ctx();
          BADGES.forEach((b) => { if (!db.badges[b.id] && b.c(db, x)) { db.badges[b.id] = Date.now(); got.push(b); } });
          return silent ? [] : got;
        }
        // skipFirst: dipanggil dari onFinish saat riwayat sudah memuat sesi yang baru selesai (jangan terhitung dua kali).
        function ensure(skipFirst) {
          if (db) return db;
          if (load()) return db;
          db = { schemaVersion: 1, xp: 0, answered: 0, sessions: 0, exited: 0, perfect: 0, goalHit: {}, badges: {}, backfilled: true };
          (Array.isArray(examHistory) ? (skipFirst ? examHistory.slice(1) : examHistory) : []).forEach((h) => { db.xp += xpOf(h); db.answered += (h.correct || 0) + (h.wrong || 0); db.sessions++; if (h.score === 100 && h.total >= 5) db.perfect++; });
          if (!skipFirst) evalBadges(true); // dari onFinish: lencana ditentukan setelah sesi dihitung, agar diumumkan di rekap
          save(); return db;
        }
        const dayStartOf = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
        function todayAnswered() { const s = dayStartOf(Date.now()); return (Array.isArray(examHistory) ? examHistory : []).filter((h) => dayStartOf(h.time) === s).reduce((a, h) => a + (h.correct || 0) + (h.wrong || 0), 0); }
        const dk = () => (typeof dayKey === "function" ? dayKey(Date.now()) : String(dayStartOf(Date.now())));

        // ---------- setelah latihan selesai ----------
        const fmtSec = (s) => (s >= 60 ? Math.floor(s / 60) + " mnt " : "") + (s % 60) + " dtk";
        function delta(now, prev, unit, better) {
          if (prev == null) return "";
          const d = now - prev;
          if (d === 0) return `<span class="rc-d is-same">sama seperti sebelumnya</span>`;
          const up = d > 0, good = better === "high" ? up : !up;
          return `<span class="rc-d ${good ? "is-good" : "is-bad"}">${up ? "▲ naik" : "▼ turun"} ${Math.abs(Math.round(d))}${unit}</span>`;
        }
        function onFinish(h, exits) {
          const box = $$("resultRecap");
          if (box) { box.innerHTML = ""; box.classList.add("hidden"); }
          if (!enabled()) return null;
          ensure(true);
          const prevLevel = levelOf(db.xp);
          const gain = xpOf(h);
          db.xp += gain; db.answered += (h.correct || 0) + (h.wrong || 0); db.sessions++; db.exited += exits || 0;
          if (h.score === 100 && h.total >= 5) db.perfect++;
          let bonus = 0;
          const g = goal(), today = todayAnswered();
          if (today >= g && !db.goalHit[dk()]) { db.goalHit[dk()] = 1; bonus = GOAL_BONUS; db.xp += bonus; }
          const newB = evalBadges(false), lvl = levelOf(db.xp);
          save();
          const modeOf = (x) => (typeof histModeOf === "function" ? histModeOf(x) : x.mode);
          const prev = examHistory.slice(1).find((x) => x.subject === h.subject && modeOf(x) === modeOf(h));
          const acc = (x) => ((x.correct || 0) + (x.wrong || 0) + (x.blank || 0) ? ((x.correct || 0) / ((x.correct || 0) + (x.wrong || 0) + (x.blank || 0))) * 100 : 0);
          const recap = { gain, bonus, levelUp: lvl > prevLevel ? lvl : 0, badges: newB.map((b) => b.id), today, goal: g, prev: !!prev };
          if (box) {
            const cell = (k, v, d) => `<div class="rc-cell"><div class="rc-k">${k}</div><div class="rc-v">${v}</div>${d || ""}</div>`;
            const showTime = prev && h.seconds > 0 && prev.seconds > 0;
            const li = levelInfo(db.xp);
            box.innerHTML = `<div class="rc-h">Rekap sesi</div>
              <div class="rc-grid">
                ${cell("Skor", h.score, prev ? delta(h.score, prev.score, " poin", "high") : "")}
                ${cell("Ketepatan", Math.round(acc(h)) + "%", prev ? delta(acc(h), acc(prev), " poin", "high") : "")}
                ${cell("Waktu", fmtSec(h.seconds || 0), showTime ? delta(h.seconds, prev.seconds, " dtk", "low") : "")}
                ${cell("XP", "+" + (gain + bonus), `<span class="rc-d is-same">Level ${li.level} · ${db.xp} XP</span>`)}
              </div>
              ${prev ? "" : '<p class="rc-note">Ini sesi pertamamu untuk pelajaran dan mode ini, jadi belum ada pembanding.</p>'}
              ${recap.levelUp ? `<div class="rc-banner">Naik ke <b>Level ${recap.levelUp}</b>!</div>` : ""}
              ${newB.length ? `<div class="rc-badges">${newB.map((b) => `<span class="rc-badge" title="${b.d}">${badgeSvg(b.i)}<span>Lencana baru: <b>${b.t}</b></span></span>`).join("")}</div>` : ""}
              <div class="rc-goal"><div class="rc-goal-top"><span>Target hari ini</span><b>${Math.min(today, g)}/${g} soal${today >= g ? " · tercapai" : ""}</b></div><div class="mt-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${g}" aria-valuenow="${Math.min(today, g)}"><span style="width:${Math.min(100, Math.round((today / g) * 100))}%"></span></div>${bonus ? `<p class="rc-note">Bonus target tercapai: +${bonus} XP</p>` : ""}</div>`;
            box.classList.remove("hidden");
          }
          renderHome();
          return recap;
        }

        // ---------- tampilan ----------
        const badgeSvg = (k) => BELAJAR.icons.badge(k, ICON[k]);
        function renderHome() {
          const el = $$("homeMotiv");
          if (!el) return;
          if (!enabled()) { el.innerHTML = ""; return; }
          ensure();
          const g = goal(), t = todayAnswered(), pct = Math.min(100, Math.round((t / g) * 100)), li = levelInfo(db.xp), n = Object.keys(db.badges).length;
          el.innerHTML = `<div class="ui-card motiv-card">
            <div class="motiv-goal"><div class="motiv-top"><span class="motiv-h">Target hari ini</span><b>${Math.min(t, g)}/${g} soal${t >= g ? " ✓" : ""}</b></div><div class="mt-bar" role="progressbar" aria-label="Target harian" aria-valuemin="0" aria-valuemax="${g}" aria-valuenow="${Math.min(t, g)}"><span style="width:${pct}%"></span></div></div>
            <div class="motiv-lvl"><div class="motiv-lv">Lv ${li.level}</div><div class="motiv-xp"><div class="motiv-top"><span class="motiv-h">XP</span><b>${db.xp}</b></div><div class="mt-bar"><span style="width:${li.pct}%"></span></div></div></div>
            <button type="button" class="ui-btn ui-btn--sm ui-btn--ghost motiv-link" onclick="openHistory('badge')">Lencana ${n}/${BADGES.length} →</button></div>`;
        }
        function renderBadges() {
          const box = $$("badgeList");
          if (!box) return;
          if (!enabled()) { box.innerHTML = ""; return; }
          ensure();
          const li = levelInfo(db.xp), n = Object.keys(db.badges).length;
          box.innerHTML = `<div class="ui-card"><div class="stat-h">Level dan XP</div><div class="motiv-lvl is-big"><div class="motiv-lv">Lv ${li.level}</div><div class="motiv-xp"><div class="motiv-top"><span>${db.xp} XP</span><span class="motiv-h">${li.hi - db.xp} XP lagi ke Level ${li.level + 1}</span></div><div class="mt-bar"><span style="width:${li.pct}%"></span></div></div></div></div>
            <div class="stat-h bd-count">Lencana ${n} dari ${BADGES.length}</div>
            <div class="bd-grid">${BADGES.map((b) => { const ts = db.badges[b.id]; return `<div class="bd ${ts ? "is-on" : "is-off"}" role="img" aria-label="${b.t}: ${ts ? "diraih" : "belum diraih"}. ${b.d}">${badgeSvg(b.i)}<div class="bd-t">${b.t}</div><div class="bd-d">${ts ? "Diraih " + new Date(ts).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" }) : b.d}</div></div>`; }).join("")}</div>`;
        }
        // Menerapkan pengaturan hidup/mati motivasi pada seluruh UI.
        function refresh() {
          document.body.classList.toggle("motiv-off", !enabled());
          renderHome(); renderBadges();
          if (typeof renderHomeStreak === "function") renderHomeStreak();
        }
        document.addEventListener("DOMContentLoaded", () => setTimeout(refresh, 0));
        return { enabled, goal, onFinish, renderHome, renderBadges, refresh, ensure, xpOf, levelOf, levelInfo, todayAnswered, BADGES, GOALS, GOAL_BONUS, _db: () => db, _reset: () => { db = null; } };
      })();
