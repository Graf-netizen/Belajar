      // =====================================================================
      // BOOKMARK & CATATAN (Fase 5). Namespace: BELAJAR.marks
      // Tersimpan di "belajar_marks_v1" { schemaVersion:1, items:{ "pelajaran|paket|sidik": { s, pk, fp, qt, note, t } } }.
      // Kunci memakai sidik teks soal (bukan id) agar tetap cocok untuk soal contoh yang id-nya berganti. Catatan maks 300 huruf.
      // Tombol "Simpan"/"Catatan" ada di layar latihan (tidak tampil saat Ujian) dan di pembahasan hasil. Daftar ada di Statistik > Tersimpan.
      // =====================================================================
      window.BELAJAR = window.BELAJAR || {};
      BELAJAR.marks = (function () {
        const KEY = "belajar_marks_v1", NOTE_MAX = 300, CAP = 500;
        let db = null, editKey = null;
        const $$ = (id) => document.getElementById(id);
        const fp = (q) => String(q.question || "").slice(0, 120);
        const keyOf = (q, s) => (s || currentSubject) + "|" + (q.packageId || "") + "|" + fp(q);
        function ensure() {
          if (db) return db;
          try { const o = JSON.parse(localStorage.getItem(KEY)); if (o && o.items && typeof o.items === "object" && !Array.isArray(o.items)) { db = o; return db; } } catch (e) {}
          db = { schemaVersion: 1, items: {} }; return db;
        }
        function save() {
          const ks = Object.keys(db.items);
          if (ks.length > CAP) ks.sort((a, b) => db.items[a].t - db.items[b].t).slice(0, ks.length - CAP).forEach((k) => delete db.items[k]);
          try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {}
          if (typeof syncSoon === "function") syncSoon();
        }
        const get = (q) => ensure().items[keyOf(q)] || null;
        const count = () => Object.keys(ensure().items).length;
        const mk = (q) => ({ s: currentSubject, pk: q.packageId || "", fp: fp(q), qt: String(q.question || "").slice(0, 200), note: "", t: Date.now() });
        function toggle(q) {
          ensure(); const k = keyOf(q), had = !!db.items[k];
          if (had) delete db.items[k]; else db.items[k] = mk(q);
          save(); paint(); paintReview(); return !had;
        }
        function setNoteByKey(k, text, q) {
          ensure(); text = String(text || "").trim().slice(0, NOTE_MAX);
          let it = db.items[k];
          if (!it) { if (!text) return; it = db.items[k] = q ? mk(q) : null; if (!it) return; }
          it.note = text; it.t = Date.now(); save();
        }
        // ---------- tombol di layar latihan ----------
        const cur = () => (typeof currentQuestions !== "undefined" ? currentQuestions[currentIndex] : null);
        function paint() {
          const q = cur(), b = $$("markBtn"), n = $$("noteBtn");
          if (!b || !n) return;
          const show = !!q && examMode !== "ujian";
          b.classList.toggle("hidden", !show); n.classList.toggle("hidden", !show);
          if (!show) return;
          const it = get(q);
          b.textContent = it ? "Tersimpan" : "Simpan"; b.setAttribute("aria-pressed", !!it);
          b.classList.toggle("is-on", !!it);
          n.textContent = it && it.note ? "Catatan (ada)" : "Catatan";
        }
        function toggleCurrent() { const q = cur(); if (q) { const on = toggle(q); showToast(on ? "Soal disimpan ke Tersimpan." : "Soal dihapus dari Tersimpan."); } }
        function openNote(k, q) {
          ensure(); editKey = k; editQ = q || null;
          $$("noteText").value = (db.items[k] && db.items[k].note) || "";
          $$("noteCount").textContent = $$("noteText").value.length + "/" + NOTE_MAX;
          $$("noteModal").classList.remove("hidden"); $$("noteText").focus();
        }
        let editQ = null;
        function openCurrentNote() { const q = cur(); if (q) openNote(keyOf(q), q); }
        function closeNote() { $$("noteModal").classList.add("hidden"); editKey = null; editQ = null; }
        function saveNote() {
          if (editKey) { setNoteByKey(editKey, $$("noteText").value, editQ); showToast($$("noteText").value.trim() ? "Catatan disimpan." : "Catatan dikosongkan."); }
          closeNote(); paint(); paintReview(); renderSaved();
        }
        // ---------- pembahasan hasil ----------
        function paintReview() {
          document.querySelectorAll("#reviewList [data-mk]").forEach((b) => {
            const q = currentQuestions[+b.dataset.mk], it = q && get(q);
            b.textContent = it ? "Tersimpan" : "Simpan";
          });
        }
        // ---------- halaman Tersimpan ----------
        function find(it) { return (questionsData[it.s] || []).find((q) => (q.packageId || "") === it.pk && fp(q) === it.fp) || null; }
        function renderSaved() {
          const box = $$("savedList");
          if (!box) return;
          const f = $$("historyFilter") ? $$("historyFilter").value : "all", items = Object.entries(ensure().items).filter(([, it]) => f === "all" || it.s === f).sort((a, b) => b[1].t - a[1].t);
          const tab = $$("statTabSaved"); if (tab) tab.textContent = "Tersimpan (" + count() + ")";
          if (!items.length) { box.innerHTML = '<p class="stat-empty">Belum ada soal tersimpan. Ketuk "Simpan" di layar latihan atau di pembahasan hasil.</p>'; return; }
          const subs = [...new Set(items.map(([, it]) => it.s))];
          const train = subs.map((s) => { const n = items.filter(([, it]) => it.s === s && find(it)).length; return n ? `<button type="button" class="ui-btn ui-btn--sm" data-train="${esc(s)}">Latih ${esc(SUBJECT_NAME[s] || s)} (${n})</button>` : ""; }).join("");
          box.innerHTML = `<div class="saved-train">${train}</div>` + items.map(([k, it]) => {
            const q = find(it), unit = q && (typeof getUnits === "function" ? getUnits(it.s).find((u) => u.questions.includes(q)) : null);
            return `<div class="saved-item"><div class="saved-meta">${esc(SUBJECT_NAME[it.s] || it.s)}${unit ? " · " + esc(unit.name) : ""}${q ? "" : " · soal sudah dihapus"}</div><div class="saved-q">${esc(it.qt)}</div>${it.note ? `<div class="saved-note">${esc(it.note)}</div>` : ""}<div class="saved-act"><button type="button" class="ui-btn ui-btn--sm ui-btn--secondary" data-note="${esc(k)}">${it.note ? "Ubah catatan" : "Tambah catatan"}</button><button type="button" class="ui-btn ui-btn--sm ui-btn--ghost" data-del="${esc(k)}">Hapus</button></div></div>`;
          }).join("");
        }
        function train(subject) {
          const qs = Object.values(ensure().items).filter((it) => it.s === subject).map(find).filter(Boolean);
          if (!qs.length) { showToast("Soal tersimpan tidak ditemukan.", true); return; }
          BELAJAR.builder.launch(qs, { subject, partial: true, instant: true });
        }
        function bind() {
          $$("savedList").addEventListener("click", (e) => {
            const t = e.target.closest("button"); if (!t) return;
            if (t.dataset.train) train(t.dataset.train);
            else if (t.dataset.note) openNote(t.dataset.note, null);
            else if (t.dataset.del) { delete db.items[t.dataset.del]; save(); renderSaved(); }
          });
          $$("reviewList").addEventListener("click", (e) => {
            const b = e.target.closest("[data-mk]"), n = e.target.closest("[data-mn]");
            if (b) toggle(currentQuestions[+b.dataset.mk]);
            if (n) { const q = currentQuestions[+n.dataset.mn]; if (q) { if (!get(q)) toggle(q); openNote(keyOf(q), q); } }
          });
          $$("noteText").addEventListener("input", () => { $$("noteCount").textContent = $$("noteText").value.length + "/" + NOTE_MAX; });
          $$("noteText").addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Escape") closeNote(); });
          $$("noteOk").addEventListener("click", saveNote); $$("noteCancel").addEventListener("click", closeNote);
        }
        document.addEventListener("DOMContentLoaded", bind);
        return { toggle, toggleCurrent, openCurrentNote, paint, paintReview, renderSaved, get, count, keyOf, ensure, closeNote, NOTE_MAX, _db: () => db };
      })();
