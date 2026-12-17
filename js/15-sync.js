      // ===== Sambungkan perangkat: sinkron paket soal + materi teks lewat Supabase =====
      // Aturan gabung: yang terbaru menang (tanda waktu ubah per paket / materi); penghapusan ikut tersinkron.
      // >>> BISA DIGANTI: isi sekali di sini (Project URL dan kunci publishable Supabase) supaya di aplikasi tidak perlu mengetik apa pun.
      // Keduanya memang publik; pengamannya ada di aturan akses Supabase. Kosongkan bila ingin mengisi lewat kolom di aplikasi.
      const SYNC_URL = "https://pmnwfrxqxrhaflvpgogr.supabase.co", SYNC_KEY = "sb_publishable_buzV5zARZI6GlAzTn6RNlw_ooXjvD0C";
      const SYNC_STORE = "tka_sync";
      const SUPABASE_JS = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js";
      const QR_JS = "https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js";
      const JOIN_HASH = location.hash; // dibaca sebelum aplikasi mengganti hash (tautan dari QR: #join=...)
      let sbClient = null, sbChannel = null, syncTimer = null, syncBusy = false;
      const scriptCache = {};
      const loadScript = (src) => scriptCache[src] || (scriptCache[src] = new Promise((res, rej) => {
        const el = document.createElement("script");
        el.src = src;
        el.onload = res;
        el.onerror = () => { delete scriptCache[src]; rej(new Error("Pustaka gagal dimuat. Periksa koneksi internet.")); };
        document.head.appendChild(el);
      }));
      const saveSync = () => { try { localStorage.setItem(SYNC_STORE, JSON.stringify(sync)); } catch (e) {} };
      const hashStr = (t) => { let h = 5381; for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) | 0; return (h >>> 0).toString(36) + "." + t.length; };
      // ----- file kecil (PDF/gambar) ikut disinkron sebagai teks base64 di baris yang sama -----
      const SYNC_CAP = 220 * 1024, SYNC_IMG = 120 * 1024; // batas total file per item; gambar yang lebih besar dikecilkan otomatis
      let syncSkipped = 0;
      const isImgType = (t) => /^image\//.test(t || "");
      const fileCost = (f) => (isImgType(f.type) ? Math.min(f.size || 0, SYNC_IMG) : f.size || 0);
      async function shrinkImage(blob) {
        const bmp = await createImageBitmap(blob);
        let scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height)), q = 0.75, out = blob;
        for (let i = 0; i < 6 && out.size > SYNC_IMG; i++) {
          const c = document.createElement("canvas");
          c.width = Math.max(1, Math.round(bmp.width * scale));
          c.height = Math.max(1, Math.round(bmp.height * scale));
          const ctx = c.getContext("2d");
          ctx.fillStyle = "#fff";
          ctx.fillRect(0, 0, c.width, c.height);
          ctx.drawImage(bmp, 0, 0, c.width, c.height);
          out = await new Promise((res) => c.toBlob(res, "image/jpeg", q));
          scale *= 0.8;
          q = Math.max(0.5, q - 0.05);
        }
        return out;
      }
      async function filesForUpload(metas) {
        const out = [];
        for (const f of metas) {
          let blob = null;
          try { blob = await idbGet(f.id); } catch (e) {}
          if (!blob) { out.push({ ...f }); continue; } // file tidak ada di perangkat ini: kirim keterangannya saja
          let type = f.type;
          if (isImgType(type) && blob.size > SYNC_IMG) { blob = await shrinkImage(blob); type = "image/jpeg"; }
          if (blob.size > SYNC_CAP) throw new Error("File “" + f.name + "” terlalu besar untuk disinkronkan (maksimal sekitar 220 KB).");
          out.push({ ...f, type, size: blob.size, b64: await blobToB64(blob) });
        }
        return out;
      }
      async function storeFiles(list) {
        for (const f of list || []) {
          if (!f || typeof f.b64 !== "string" || !/^[\w\-]{1,120}$/.test(f.id || "") || f.b64.length > 400000) continue;
          try { if (!(await idbGet(f.id))) await idbPut(f.id, b64ToBlob(f.b64, impStr(f.type, 80))); } catch (e) {}
        }
      }
      const cleanFileMeta = (f) => ({ id: impStr(f.id, 120), name: impStr(f.name, 200) || "file", type: impStr(f.type, 80), size: Number.isFinite(f.size) ? f.size : 0, ...(Number.isFinite(f.pages) ? { pages: f.pages } : {}) });
      const canonQ = (q) => ({ id: q.id, stimulus: q.stimulus || "", stimPage: q.stimPage || null, type: q.type || "pg", question: q.question || "", options: q.options || [], cats: q.cats || null, answer: q.answer === undefined ? null : q.answer, discussion: q.discussion || "", clue: q.clue || "", needsReview: !!q.needsReview, materialRef: q.materialRef || null, difficulty: q.difficulty || null });
      function syncSnapshot() {
        const out = {};
        syncSkipped = 0;
        const cost = (files) => files.reduce((a, f) => a + fileCost(f), 0);
        subjectIds().forEach((subject) => getUnits(subject).forEach((u) => {
          if (String(u.key).startsWith("demo_")) return;
          const sf = u.questions.some((q) => q.stimPage) ? ((stimFiles[u.key] || {}).files || []).map(({ id, name, type, size, pages }) => ({ id, name, type, size, pages })) : [];
          if (cost(sf) > SYNC_CAP) { syncSkipped++; return; }
          const data = { subject, ...(SUBJ_BASE.includes(subject) ? {} : { subjectName: SUBJECT_NAME[subject] }), name: u.name, questions: u.questions.map(canonQ) };
          if (sf.length) data.stimFiles = sf;
          out["paket:" + u.key] = { kind: "paket", id: u.key, data };
        }));
        materiData.folders.forEach((f) => f.items.forEach((m) => {
          if (String(m.id).startsWith("m_demo")) return;
          if (m.mode === "text") out["materi:" + m.id] = { kind: "materi", id: m.id, data: { folder: f.name, title: m.title, mode: "text", content: m.content } };
          else if (m.mode === "file") {
            const files = (m.files || []).map(({ id, name, type, size }) => ({ id, name, type, size }));
            if (cost(files) > SYNC_CAP) { syncSkipped++; return; }
            out["materi:" + m.id] = { kind: "materi", id: m.id, data: { folder: f.name, title: m.title, mode: "file", note: m.note || "", files } };
          }
        }));
        if (window.BELAJAR && BELAJAR.syncx) BELAJAR.syncx.snapshot(out); // preset, tersimpan, statistik, motivasi (Fase 8)
        Object.values(out).forEach((o) => { o.h = hashStr(JSON.stringify(o.data)); });
        return out;
      }
      function syncCleanQ(x, pid, name, i) {
        const q = importQuestion(x, i, pid, name, 0);
        q.id = impStr(x && x.id, 60) || q.id;
        if (Number.isInteger(x && x.stimPage) && x.stimPage > 0 && x.stimPage < 1000) q.stimPage = x.stimPage;
        return q;
      }
      // menerapkan baris dari server; mengembalikan true bila ada yang berubah
      async function applyRows(rows) {
        const applied = [], again = new Set();
        for (const row of rows) {
          const key = row.kind + ":" + row.item_id, m = sync.meta[key], u = Number(row.updated_at);
          if (m && Math.max(m.u || 0, (m.pend && m.pend.u) || 0) >= u) continue;
          try {
            const d = row.data;
            if (row.kind === "paket") {
              if (mg && mg.pkg === row.item_id && !$("mgEdit").classList.contains("hidden")) closeMgEdit();
              const oldIds = ((stimFiles[row.item_id] || {}).files || []).map((f) => f.id);
              subjectIds().forEach((s) => { questionsData[s] = questionsData[s].filter((q) => (q.packageId || q.id) !== row.item_id); });
              if (!row.deleted) {
                const subject = subjectResolve(d.subject, d.subjectName), name = impStr(d.name, 80) || "Paket";
                if (!Array.isArray(d.questions) || d.questions.length > 500) throw new Error("paket tidak valid");
                const qs = d.questions.map((x, i) => ({ ...syncCleanQ(x, row.item_id, name, i), packageId: row.item_id, packageName: name }));
                const sf = Array.isArray(d.stimFiles) ? d.stimFiles.slice(0, 10) : [];
                await storeFiles(sf);
                questionsData[subject].push(...qs);
                if (sf.length) stimFiles[row.item_id] = { files: sf.map(cleanFileMeta) }; else delete stimFiles[row.item_id];
                oldIds.filter((id) => !sf.some((f) => f.id === id)).forEach((id) => idbDel(id).catch(() => {}));
              } else { oldIds.forEach((id) => idbDel(id).catch(() => {})); delete stimFiles[row.item_id]; }
              saveStimMeta();
            } else if (row.kind === "materi") {
              let oldIds = [];
              materiData.folders.forEach((f) => { f.items.forEach((it) => { if (it.id === row.item_id) oldIds = (it.files || []).map((x) => x.id); }); f.items = f.items.filter((it) => it.id !== row.item_id); });
              if (!row.deleted) {
                const fname = impStr(d.folder, 80) || "Materi", isFile = d.mode === "file", fl = isFile && Array.isArray(d.files) ? d.files.slice(0, 20) : [];
                await storeFiles(fl);
                let f = materiData.folders.find((x) => x.name === fname);
                if (!f) { f = { id: "f_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name: fname, items: [] }; materiData.folders.push(f); }
                const item = { id: row.item_id, title: impStr(d.title, 200) || "Materi", mode: isFile ? "file" : "text", content: isFile ? "" : impStr(d.content, 200000), files: fl.map(cleanFileMeta), updated: u };
                if (isFile && impStr(d.note, 200000)) item.note = impStr(d.note, 200000);
                f.items.push(item);
                oldIds.filter((id) => !fl.some((x) => x.id === id)).forEach((id) => idbDel(id).catch(() => {}));
              } else oldIds.forEach((id) => idbDel(id).catch(() => {}));
            } else if (window.BELAJAR && BELAJAR.syncx && BELAJAR.syncx.has(row.kind)) {
              if (BELAJAR.syncx.apply(row)) again.add(key); // data digabung dan berbeda dari server → dorong balik
            } else continue;
            sync.meta[key] = { u, del: !!row.deleted, h: null };
            applied.push(key);
          } catch (err) { /* baris rusak dilewati */ }
        }
        if (applied.length) {
          const snap = syncSnapshot();
          applied.forEach((k) => { sync.meta[k].h = snap[k] && !again.has(k) ? snap[k].h : null; });
          store.set(KEYS.questions, questionsData);
          store.set(KEYS.materi, materiData);
          saveSync();
          try { updateCounts(); renderCustomList(); renderMateri(); } catch (e) {}
        }
        return applied.length > 0;
      }
      async function getClient() {
        if (sbClient) return sbClient;
        if (!sync.url || !sync.key) throw new Error("Isi Project URL dan publishable key dulu.");
        await loadScript(SUPABASE_JS);
        const c = window.supabase.createClient(sync.url, sync.key);
        const { data } = await c.auth.getSession();
        if (!data || !data.session) {
          const { error } = await c.auth.signInAnonymously();
          if (error) throw new Error("Login anonim gagal: " + error.message + ". Pastikan Anonymous sign-ins sudah diaktifkan.");
        }
        return (sbClient = c);
      }
      async function syncPull(c) {
        const { data, error } = await c.from("items").select("kind,item_id,data,updated_at,deleted").eq("room_id", sync.room);
        if (error) throw new Error(error.message);
        await applyRows(data || []);
      }
      async function syncPush(c) {
        const snap = syncSnapshot(), rows = [], now = Date.now();
        const stamp = (k, h) => { const m = sync.meta[k]; const u = m && m.pend && m.pend.h === h ? m.pend.u : Math.max(now, (m ? m.u || 0 : 0) + 1); sync.meta[k] = { ...(m || {}), pend: { h, u } }; return u; };
        Object.entries(snap).forEach(([k, o]) => {
          const m = sync.meta[k];
          if (m && !m.del && m.h === o.h) return;
          rows.push({ k, h: o.h, del: false, row: { room_id: sync.room, kind: o.kind, item_id: o.id, data: o.data, updated_at: stamp(k, o.h), deleted: false } });
        });
        Object.entries(sync.meta).forEach(([k, m]) => {
          if (snap[k] || m.del || (window.BELAJAR && BELAJAR.syncx && BELAJAR.syncx.keep(k))) return;
          const i = k.indexOf(":");
          rows.push({ k, h: null, del: true, row: { room_id: sync.room, kind: k.slice(0, i), item_id: k.slice(i + 1), data: null, updated_at: stamp(k, "del"), deleted: true } });
        });
        // lampirkan isi file (base64) ke item yang punya file; item yang terlalu besar dilewati dan dicatat
        let skipMsg = "";
        for (const r of rows) {
          if (r.del) continue;
          try {
            const d = r.row.data;
            if (d.files) d.files = await filesForUpload(d.files);
            if (d.stimFiles) d.stimFiles = await filesForUpload(d.stimFiles);
            if (JSON.stringify(d).length > 380000) throw new Error("Ada paket atau materi yang terlalu besar untuk disinkronkan.");
          } catch (err) { skipMsg = skipMsg || err.message; r.skip = true; }
        }
        rows.splice(0, rows.length, ...rows.filter((r) => !r.skip));
        const isX = (r) => !!(window.BELAJAR && BELAJAR.syncx && BELAJAR.syncx.has(r.row.kind));
        const upsertAll = async (list, tooBig) => {
          for (let i = 0; i < list.length; i += 20) {
            const part = list.slice(i, i + 20);
            const { error } = await c.from("items").upsert(part.map((r) => r.row), { onConflict: "room_id,kind,item_id" });
            if (error) throw new Error(tooBig && /400000|check/i.test(error.message) ? "Ada paket atau materi yang terlalu besar untuk disinkronkan." : error.message);
            part.forEach((r) => { sync.meta[r.k] = { u: r.row.updated_at, del: r.del, h: r.h }; });
          }
        };
        await upsertAll(rows.filter((r) => !isX(r)), true);
        // Data belajar (preset, tersimpan, statistik, motivasi) didorong terpisah: bila server menolak jenis data baru,
        // paket dan materi tetap tersinkron dan percobaan diulang paling cepat 24 jam lagi.
        const xr = rows.filter(isX);
        if (xr.length && !(sync.xfail && Date.now() - sync.xfail < 864e5)) {
          try { await upsertAll(xr, false); sync.xerr = ""; delete sync.xfail; }
          catch (err) { sync.xfail = Date.now(); sync.xerr = (err && err.message ? err.message : "ditolak server").slice(0, 120); }
        }
        saveSync();
        if (skipMsg) throw new Error(skipMsg);
      }
      async function syncNow(manual) {
        if (!sync.room || syncBusy || (examLive && !finished)) return; // tidak menyinkron saat ujian berlangsung
        syncBusy = true;
        try {
          const c = await getClient();
          await syncPull(c);
          await syncPush(c);
          sync.last = Date.now();
          sync.err = "";
          if (manual) showToast("Sinkron selesai.");
        } catch (e) {
          sync.err = e && e.message ? e.message : "Gagal sinkron.";
          if (manual) showToast(sync.err, true);
        } finally {
          syncBusy = false;
          saveSync();
          paintSync();
        }
      }
      function syncSoon() {
        if (!sync || !sync.room) return;
        clearTimeout(syncTimer);
        syncTimer = setTimeout(() => syncNow(false), 1500);
      }
      async function syncSubscribe() {
        const c = await getClient();
        if (sbChannel) c.removeChannel(sbChannel);
        sbChannel = c.channel("room-" + sync.room)
          .on("postgres_changes", { event: "*", schema: "public", table: "items", filter: "room_id=eq." + sync.room }, async (p) => {
            if (p.new && p.new.kind && (await applyRows([p.new]))) { sync.last = Date.now(); saveSync(); paintSync(); }
          })
          .subscribe();
      }
      const syncCode = () => btoa(unescape(encodeURIComponent(JSON.stringify({ u: sync.url, k: sync.key, r: sync.room })))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
      function parseSyncCode(text) {
        const t = String(text || "").trim(), m = t.match(/#join=([\w\-]+)/), code = m ? m[1] : t;
        try {
          const o = JSON.parse(decodeURIComponent(escape(atob(code.replace(/-/g, "+").replace(/_/g, "/")))));
          if (!/^https:\/\/[\w.\-]+(:\d+)?$/.test(o.u) || typeof o.k !== "string" || o.k.length < 20 || o.k.length > 400 || !/^[0-9a-f-]{36}$/.test(o.r)) return null;
          return o;
        } catch (e) { return null; }
      }
      async function connectRoom(room, create, pw) {
        const c = await getClient();
        if (create) {
          const { data, error } = await c.rpc("create_room", { pw });
          if (error) throw new Error(/kata sandi/i.test(error.message) ? "Kata sandi salah." : /create_room|function/i.test(error.message) ? "Fungsi kata sandi belum dipasang di Supabase. Jalankan SQL kata sandi dulu." : "Gagal membuat ruang: " + error.message);
          room = data;
        } else {
          const { error } = await c.rpc("join_room", { p: room });
          if (error) throw new Error(/tidak ada/i.test(error.message) ? "Ruang tidak ditemukan. Periksa kode gabung." : "Gagal bergabung: " + error.message);
        }
        sync.room = room;
        sync.meta = {};
        saveSync();
        await syncSubscribe();
        await syncNow(false);
        paintSync();
        showSyncQr();
      }
      async function syncCreate() {
        const baked = !!(SYNC_URL && SYNC_KEY);
        const url = (baked ? SYNC_URL : $("syncUrl").value).trim().replace(/(\/rest\/v1)?\/*$/, ""), key = (baked ? SYNC_KEY : $("syncKey").value).trim();
        if (!/^https:\/\/[\w.\-]+(:\d+)?$/.test(url) || key.length < 20) { showToast("Isi Project URL (diawali https://) dan publishable key dengan benar.", true); return; }
        if (/service_role|sb_secret_/i.test(key)) { showToast("Itu kunci rahasia. Pakai kunci publishable (sb_publishable_...) saja.", true); return; }
        const pw = $("syncPw").value;
        if (!pw) { showToast("Isi kata sandi untuk membuat ruang.", true); return; }
        sync = { url, key, meta: {} };
        sbClient = null;
        try { await connectRoom(null, true, pw); $("syncPw").value = ""; showToast("Ruang dibuat. Pindai QR di perangkat lain."); } catch (e) { sync.room = null; saveSync(); paintSync(); showToast(e.message, true); }
      }
      async function syncJoinCode() {
        const o = parseSyncCode($("syncCode").value);
        if (!o) { showToast("Kode gabung tidak valid.", true); return; }
        await joinFrom(o);
      }
      async function joinFrom(o) {
        sync = { url: o.u, key: o.k, meta: {} };
        sbClient = null;
        try { await connectRoom(o.r, false); showToast("Terhubung. Soal dan materi disamakan."); } catch (e) { sync.room = null; saveSync(); paintSync(); showToast(e.message, true); }
      }
      function syncDisconnect() {
        try { if (sbClient && sbChannel) sbClient.removeChannel(sbChannel); } catch (e) {}
        sbChannel = null;
        sync = { url: sync.url, key: sync.key, meta: {} };
        saveSync();
        paintSync();
        showToast("Perangkat diputus. Data di perangkat ini tetap ada.");
      }
      async function syncCopy() {
        try { await navigator.clipboard.writeText(location.origin + location.pathname + "#join=" + syncCode()); showToast("Kode gabung disalin."); } catch (e) { showToast("Tidak bisa menyalin di perangkat ini.", true); }
      }
      async function showSyncQr() {
        const box = $("syncQr");
        if (!sync.room) { box.innerHTML = ""; return; }
        if (!/^https?:$/.test(location.protocol)) { box.innerHTML = '<p class="text-[11px] text-slate-500 p-3">Buka aplikasi dari alamat web (https) agar QR bisa dipindai. Sementara itu, pakai Salin Kode Gabung.</p>'; return; }
        try {
          await loadScript(QR_JS);
          const qr = window.qrcode(0, "L");
          qr.addData(location.origin + location.pathname + "#join=" + syncCode());
          qr.make();
          box.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
        } catch (e) { box.innerHTML = '<p class="text-[11px] text-slate-500 p-3">QR gagal dibuat. Pakai Salin Kode Gabung.</p>'; }
      }
      function paintSync() {
        const on = !!sync.room, st = $("syncStatus");
        if ($("syncSetup")) {
          $("syncSetup").classList.toggle("hidden", on);
          $("syncLinked").classList.toggle("hidden", !on);
          st.innerText = on ? "Tersambung ke ruang " + sync.room.slice(0, 8) + "…" + (sync.last ? " · sinkron terakhir " + new Date(sync.last).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }) : "") + (sync.err ? " · " + sync.err : "") : "Belum tersambung.";
          st.className = "text-xs rounded-lg px-3 py-2 " + (sync.err && on ? "bg-rose-100 text-rose-700" : on ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600");
        }
        if (on && $("syncCounts")) {
          const snap = syncSnapshot(), n = (k) => Object.values(snap).filter((o) => o.kind === k).length;
          $("syncCounts").innerText = "Ikut tersinkron di perangkat ini: " + n("paket") + " paket soal dan " + n("materi") + " materi (teks dan file kecil)." + (syncSkipped ? " Tidak ikut: " + syncSkipped + " item yang filenya lebih dari sekitar 220 KB." : "") + " Data belajar (preset, soal tersimpan, statistik, motivasi) ikut: " + (n("preset") + n("mark") + n("qstat") + n("motiv")) + " item." + (sync.xerr ? " Data belajar belum bisa dikirim (" + sync.xerr + "); paket dan materi tetap tersinkron." : "");
        }
        if ($("syncSub")) $("syncSub").innerText = on ? "Tersambung" + (sync.err ? " (ada kendala)" : "") : "Samakan soal dan materi teks antara HP dan PC";
      }
      function openSync() {
        $("syncFields").classList.toggle("hidden", !!(SYNC_URL && SYNC_KEY));
        $("syncUrl").value = sync.url || "";
        $("syncKey").value = sync.key || "";
        $("syncCode").value = "";
        $("syncPw").value = "";
        paintSync();
        $("syncModal").classList.remove("hidden");
        if (sync.room) showSyncQr();
      }
      function closeSync() { $("syncModal").classList.add("hidden"); }
      function refreshAfterSync() { try { renderHome(); } catch (e) {} }
      window.addEventListener("online", () => syncNow(false));
      document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") syncNow(false); });
      document.addEventListener("DOMContentLoaded", async () => {
        try { sync = JSON.parse(localStorage.getItem(SYNC_STORE) || "null") || {}; } catch (e) { sync = {}; }
        if (!sync.meta) sync.meta = {};
        paintSync();
        const o = JOIN_HASH.startsWith("#join=") ? parseSyncCode(JOIN_HASH) : null;
        if (o) store.set(KEYS.guideSeen, 1); // buka lewat QR: lewati panduan pertama
        if (o && o.r !== sync.room) {
          if (await askConfirm("Gabungkan perangkat ini ke ruang sinkron di " + o.u.replace("https://", "") + "?\n\nPaket soal dan materi teks di perangkat ini akan digabung dengan ruang tersebut.", "Gabung")) await joinFrom(o);
        } else if (sync.room) { try { await syncSubscribe(); } catch (e) {} syncNow(false); }
      });

