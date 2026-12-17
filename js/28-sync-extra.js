      // =====================================================================
      // SINKRONISASI DATA BELAJAR (Fase 8): preset latihan, soal tersimpan + catatan, statistik per soal, motivasi.
      // Dipanggil dari 15-sync.js lewat BELAJAR.syncx. Memakai tabel "items" yang sama dengan paket/materi:
      //   kind "preset" (1 baris per preset)      · timpa per item: yang terbaru menang, hapus ikut tersinkron
      //   kind "mark"   (1 baris per soal)        · timpa per item: yang terbaru menang, hapus ikut tersinkron
      //   kind "qstat"  (1 baris per paket)       · DIGABUNG per soal: catatan dengan waktu jawab (t) terbaru menang; tidak pernah menghapus
      //   kind "motiv"  (1 baris)                 · DIGABUNG: angka diambil yang terbesar, lencana digabung, hari target digabung
      // Pengaturan (tema, ukuran teks, mode fokus, target harian) sengaja tidak disinkronkan: itu pilihan per perangkat.
      // "Terbaru" = waktu sinkron terakhir item itu (updated_at dari 15-sync.js), bukan jam ketika soal dijawab.
      // =====================================================================
      window.BELAJAR = window.BELAJAR || {};
      BELAJAR.syncx = (function () {
        const KINDS = ["preset", "mark", "qstat", "motiv"], MERGE = ["qstat", "motiv"];
        const PKEY = "belajar_presets_v1", MKEY = "belajar_marks_v1", QKEY = "belajar_qstats_v1", VKEY = "belajar_motiv_v1";
        const has = (k) => KINDS.includes(k), keep = (key) => MERGE.includes(String(key).split(":", 1)[0]);
        const isO = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
        const num = (v, max) => (typeof v === "number" && isFinite(v) && v >= 0 ? Math.min(v, max || 1e12) : 0);
        const str = (v, n) => (typeof v === "string" ? v.slice(0, n) : "");
        function hid(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36) + "." + s.length.toString(36); }
        function deepEq(a, b) {
          if (a === b) return true;
          if (!isO(a) && !Array.isArray(a)) return false;
          if (!isO(b) && !Array.isArray(b)) return false;
          if (Array.isArray(a) !== Array.isArray(b)) return false;
          const ka = Object.keys(a).filter((k) => a[k] !== undefined), kb = Object.keys(b).filter((k) => b[k] !== undefined);
          return ka.length === kb.length && ka.every((k) => deepEq(a[k], b[k]));
        }
        const demo = (pk) => String(pk || "").startsWith("demo_");
        const isNum = (v) => typeof v === "number" && isFinite(v) && v >= 0;
        // Item dengan angka yang tidak sah ditolak seluruhnya (bukan diperbaiki diam-diam).
        const cleanStat = (it) => (isO(it) && typeof it.fp === "string" && typeof it.s === "string" && ["c", "w", "k", "t"].every((f) => isNum(it[f])) ? { s: str(it.s, 10), pk: str(it.pk, 80), fp: str(it.fp, 200), c: num(it.c, 1e6), w: num(it.w, 1e6), k: num(it.k, 1e6), t: num(it.t), rem: it.rem ? 1 : 0 } : null);
        const cleanMark = (it) => (isO(it) && typeof it.fp === "string" && typeof it.s === "string" && isNum(it.t) ? { s: str(it.s, 10), pk: str(it.pk, 80), fp: str(it.fp, 200), qt: str(it.qt, 200), note: str(it.note, 300), t: num(it.t) } : null);

        // ---------- snapshot lokal → baris sinkron ----------
        function snapshot(out) {
          try { BELAJAR.builder.loadPresets().forEach((p) => { out["preset:" + p.id] = { kind: "preset", id: p.id, data: { name: p.name, cfg: p.cfg } }; }); } catch (e) {}
          try {
            const m = BELAJAR.marks.ensure();
            Object.entries(m.items).forEach(([k, it]) => { const c = cleanMark(it); if (c && !demo(c.pk)) { const id = hid(k); out["mark:" + id] = { kind: "mark", id, data: { key: k, item: c } }; } });
          } catch (e) {}
          try {
            const q = BELAJAR.stats.ensure(), by = {};
            Object.entries(q.items).forEach(([k, it]) => { const c = cleanStat(it); if (c && !demo(c.pk)) (by[c.s + "|" + c.pk] || (by[c.s + "|" + c.pk] = { s: c.s, pk: c.pk, items: {} })).items[k] = c; });
            Object.entries(by).forEach(([bk, b]) => { const id = hid(bk); out["qstat:" + id] = { kind: "qstat", id, data: b }; });
          } catch (e) {}
          try {
            const v = BELAJAR.motiv.ensure();
            if (v && (v.xp || v.sessions || Object.keys(v.badges || {}).length)) out["motiv:main"] = { kind: "motiv", id: "main", data: { xp: num(v.xp), answered: num(v.answered), sessions: num(v.sessions), exited: num(v.exited), perfect: num(v.perfect), goalHit: v.goalHit || {}, badges: v.badges || {} } };
          } catch (e) {}
        }

        // ---------- baris dari server → data lokal ----------
        // Mengembalikan true bila hasil di perangkat ini berbeda dari baris server (harus didorong balik).
        function apply(row) {
          const d = row.data, kind = row.kind;
          if (kind === "preset") {
            let items = BELAJAR.builder.loadPresets().filter((p) => p.id !== row.item_id);
            if (!row.deleted && isO(d) && typeof d.name === "string" && isO(d.cfg) && /^[\w.-]{1,40}$/.test(row.item_id)) items.push({ id: row.item_id, name: d.name.slice(0, 30), cfg: BELAJAR.builder.cleanCfg(d.cfg) });
            items = items.slice(-30);
            try { localStorage.setItem(PKEY, JSON.stringify({ schemaVersion: 1, items })); } catch (e) {}
            return false;
          }
          if (kind === "mark") {
            const m = BELAJAR.marks.ensure();
            if (row.deleted) { Object.keys(m.items).forEach((k) => { if (hid(k) === row.item_id) delete m.items[k]; }); }
            else if (isO(d) && typeof d.key === "string" && hid(d.key) === row.item_id) { const c = cleanMark(d.item); if (c && d.key === c.s + "|" + c.pk + "|" + c.fp) m.items[d.key] = c; }
            try { localStorage.setItem(MKEY, JSON.stringify(m)); } catch (e) {}
            try { BELAJAR.marks.paint(); } catch (e) {}
            return false;
          }
          if (kind === "qstat") {
            if (row.deleted || !isO(d) || !isO(d.items)) return false;
            const q = BELAJAR.stats.ensure();
            Object.entries(d.items).slice(0, 3000).forEach(([k, it]) => {
              const c = cleanStat(it); if (!c || k !== c.s + "|" + c.pk + "|" + c.fp) return;
              const l = q.items[k]; if (!l || c.t > l.t) q.items[k] = c;
            });
            BELAJAR.stats.save();
            const mine = {}; Object.entries(q.items).forEach(([k, it]) => { if (it.s === str(d.s, 10) && (it.pk || "") === str(d.pk, 80)) mine[k] = cleanStat(it); });
            return !deepEq(mine, Object.fromEntries(Object.entries(d.items).map(([k, it]) => [k, cleanStat(it)]).filter((x) => x[1])));
          }
          if (kind === "motiv") {
            if (row.deleted || !isO(d)) return false;
            const v = BELAJAR.motiv.ensure();
            ["xp", "answered", "sessions", "exited", "perfect"].forEach((f) => { v[f] = Math.max(num(v[f]), num(d[f])); });
            v.goalHit = Object.assign({}, isO(d.goalHit) ? Object.fromEntries(Object.entries(d.goalHit).filter(([k]) => /^[\w-]{1,20}$/.test(k)).map(([k]) => [k, 1])) : {}, v.goalHit || {});
            if (isO(d.badges)) Object.entries(d.badges).forEach(([k, t]) => { if (/^[\w-]{1,30}$/.test(k) && typeof t === "number") v.badges[k] = v.badges[k] ? Math.min(v.badges[k], t) : t; });
            try { localStorage.setItem(VKEY, JSON.stringify(v)); } catch (e) {}
            const mine = { xp: v.xp, answered: v.answered, sessions: v.sessions, exited: v.exited, perfect: v.perfect, goalHit: v.goalHit, badges: v.badges };
            return !deepEq(mine, { xp: num(d.xp), answered: num(d.answered), sessions: num(d.sessions), exited: num(d.exited), perfect: num(d.perfect), goalHit: d.goalHit || {}, badges: d.badges || {} });
          }
          return false;
        }
        return { has, keep, snapshot, apply, KINDS, hid, deepEq };
      })();
