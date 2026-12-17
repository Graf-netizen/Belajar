      // ===== 10. Cadangan data (ekspor/impor) + service worker =====
      // Kunci Fase 3-5 ditulis sebagai teks karena modulnya dimuat setelah berkas ini: preset latihan, statistik per soal, soal tersimpan, posisi baca PDF.
      const BACKUP_KEYS = [SUBJ_KEY, KOMP_KEY, KEYS.questions, KEYS.images, KEYS.history, KEYS.materi, KEYS.stimFiles, KEYS.review, "belajar_presets_v1", "belajar_qstats_v1", "belajar_marks_v1", "belajar_viewpos_v1", "belajar_motiv_v1", "belajar_settings_v1", KEYS.theme, KEYS.fontScale];
      // Kunci yang baru ada di cadangan versi 2. Cadangan lama tidak memilikinya, jadi saat memulihkan cadangan lama pengaturan saat ini dibiarkan.
      const BACKUP_V2_ONLY = ["belajar_settings_v1", KEYS.theme, KEYS.fontScale], BACKUP_VERSION = 2;
      const blobToB64 = (b) =>
        new Promise((res, rej) => {
          const r = new FileReader();
          r.onload = () => res(String(r.result).split(",")[1] || "");
          r.onerror = () => rej(r.error);
          r.readAsDataURL(b);
        });
      const b64ToBlob = (b64, type) => {
        const bin = atob(b64), u = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
        return new Blob([u], { type: type || "application/octet-stream" });
      };
      function openBackup() {
        $("backupModal").classList.remove("hidden");
      }
      function closeBackup() {
        $("backupModal").classList.add("hidden");
      }
      // ===== Ekspor / impor cadangan =====
      async function exportBackup() {
        const btn = $("backupExportBtn");
        btn.disabled = true;
        btn.innerText = "Menyiapkan...";
        try {
          const data = { app: "BELAJAR", version: BACKUP_VERSION, time: Date.now(), ls: {}, files: {} };
          BACKUP_KEYS.forEach((k) => {
            const v = localStorage.getItem(k);
            if (v !== null) data.ls[k] = v;
          });
          let missing = 0;
          for (const f of materiData.folders)
            for (const m of f.items)
              for (const x of m.files || []) {
                let b = null;
                try { b = await idbGet(x.id); } catch (e) {}
                if (b) data.files[x.id] = { type: b.type || x.type, data: await blobToB64(b) };
                else missing++;
              }
          for (const m of Object.values(stimFiles))
            for (const x of m.files || []) {
              let b = null;
              try { b = await idbGet(x.id); } catch (e) {}
              if (b) data.files[x.id] = { type: b.type || x.type, data: await blobToB64(b) };
              else missing++;
            }
          const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: "application/json" }));
          const a = document.createElement("a");
          a.href = url;
          a.download = "belajar-cadangan-" + new Date().toISOString().slice(0, 10) + ".json";
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 4000);
          store.set(KEYS.lastBackup, Date.now());
          renderHomeBackup();
          showToast("Cadangan diunduh." + (missing ? " " + missing + " file (materi/stimulus) tidak ditemukan dan tidak ikut." : ""));
        } catch (err) {
          showToast("Gagal membuat cadangan: " + (err && err.message ? err.message : err), true);
        }
        btn.disabled = false;
        btn.innerText = "Unduh Cadangan";
      }
      // ----- Validasi isi file cadangan -----
      // Cadangan dari orang lain tidak boleh menyisipkan kode. Fungsi ini menolak bentuk data yang tidak valid.
      // Mengembalikan teks alasan penolakan, atau null bila cadangan aman dipulihkan.
      const SAFE_IMG = /^data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=]*$/;
      const SAFE_MIME = /^[\w.+-]+\/[\w.+-]+$/;
      const isNum = (v) => typeof v === "number" && isFinite(v);
      const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
      function validateBackup(data) {
        const bad = (msg) => { throw new Error(msg); };
        try {
          const ls = {};
          BACKUP_KEYS.forEach((k) => {
            const raw = data.ls[k];
            if (raw === undefined || raw === null) return;
            if (typeof raw !== "string") bad("format data salah");
            ls[k] = JSON.parse(raw);
          });
          const q = ls[KEYS.questions];
          if (q !== undefined) {
            if (!isObj(q)) bad("data soal");
            Object.keys(q).forEach((sj) => {
              if (q[sj] === undefined) return;
              if (!Array.isArray(q[sj]) || !q[sj].every(isObj)) bad("data soal");
            });
          }
          const img = ls[KEYS.images];
          if (img !== undefined) {
            if (!isObj(img)) bad("data gambar");
            Object.values(img).forEach((arr) => {
              if (!Array.isArray(arr) || !arr.every((u) => typeof u === "string" && SAFE_IMG.test(u))) bad("gambar bukan data gambar yang sah");
            });
          }
          const stim = ls[KEYS.stimFiles];
          if (stim !== undefined) {
            if (!isObj(stim)) bad("data stimulus");
            Object.values(stim).forEach((v) => {
              if (!isObj(v) || !Array.isArray(v.files) || !v.files.every(isObj)) bad("data stimulus");
            });
          }
          const hist = ls[KEYS.history];
          if (hist !== undefined) {
            if (!Array.isArray(hist)) bad("data riwayat");
            hist.forEach((h) => {
              if (!isObj(h)) bad("data riwayat");
              if (typeof h.id !== "string" || h.id.length > 80) bad("id riwayat tidak valid");
              if (!Array.isArray(h.packages) || !h.packages.every((p) => typeof p === "string")) bad("nama paket riwayat tidak valid");
              ["time", "total", "correct", "wrong", "blank", "ragu", "score", "seconds", "split"].forEach((f) => {
                if (h[f] != null && !isNum(h[f])) bad("angka riwayat tidak valid"); // null (dari NaN) tidak berbahaya
              });
              if (h.detail !== undefined) {
                if (!Array.isArray(h.detail)) bad("detail riwayat");
                h.detail.forEach((d) => {
                  if (!isObj(d) || !isNum(d.n) || !["Benar", "Salah", "Kosong"].includes(d.s)) bad("detail riwayat tidak valid");
                });
              }
            });
          }
          const rv = ls[KEYS.review];
          if (rv !== undefined) {
            if (!isObj(rv)) bad("data ulangan terjadwal");
            Object.values(rv).forEach((it) => {
              if (!isObj(it) || typeof it.s !== "string" || !isNum(it.box) || !isNum(it.due)) bad("data ulangan terjadwal tidak valid");
            });
          }
          const pre = ls.belajar_presets_v1;
          if (pre !== undefined && (!isObj(pre) || !Array.isArray(pre.items) || !pre.items.every((p) => isObj(p) && typeof p.name === "string" && isObj(p.cfg)))) bad("data preset latihan");
          const qst = ls.belajar_qstats_v1;
          if (qst !== undefined) {
            if (!isObj(qst) || !isObj(qst.items)) bad("data statistik soal");
            Object.values(qst.items).forEach((it) => { if (!isObj(it) || typeof it.s !== "string" || typeof it.fp !== "string" || !["c", "w", "k", "t"].every((f) => isNum(it[f]))) bad("data statistik soal tidak valid"); });
          }
          const mrk = ls.belajar_marks_v1;
          if (mrk !== undefined) {
            if (!isObj(mrk) || !isObj(mrk.items)) bad("data soal tersimpan");
            Object.values(mrk.items).forEach((it) => { if (!isObj(it) || typeof it.s !== "string" || typeof it.fp !== "string" || (it.note !== undefined && typeof it.note !== "string")) bad("data soal tersimpan tidak valid"); });
          }
          const mt = ls.belajar_motiv_v1;
          if (mt !== undefined && (!isObj(mt) || !isNum(mt.xp ?? 0) || (mt.badges !== undefined && !isObj(mt.badges)) || (mt.goalHit !== undefined && !isObj(mt.goalHit)))) bad("data motivasi");
          const sg = ls.belajar_settings_v1;
          if (sg !== undefined && !isObj(sg)) bad("data pengaturan");
          const th = ls[KEYS.theme];
          if (th !== undefined && !["light", "dark", "pixel", ""].includes(th)) bad("tema tidak dikenal");
          const fz = ls[KEYS.fontScale];
          if (fz !== undefined && !(Number.isInteger(fz) && fz >= 0 && fz < 10)) bad("ukuran teks tidak valid");
          const vp = ls.belajar_viewpos_v1;
          if (vp !== undefined && (!isObj(vp) || !isObj(vp.items))) bad("data posisi baca");
          const mat = ls[KEYS.materi];
          if (mat !== undefined) {
            if (!isObj(mat) || !Array.isArray(mat.folders)) bad("data materi");
            mat.folders.forEach((f) => {
              if (!isObj(f) || !Array.isArray(f.items) || !f.items.every(isObj)) bad("data materi");
              f.items.forEach((m) => {
                if (typeof m.id !== "string" || (m.files !== undefined && !Array.isArray(m.files))) bad("data materi");
                if (m.mode === "file" && !Array.isArray(m.files)) bad("data materi");
              });
            });
          }
          if (data.files !== undefined) {
            if (!isObj(data.files)) bad("data file");
            Object.values(data.files).forEach((f) => {
              if (!isObj(f) || typeof f.data !== "string" || typeof f.type !== "string" || !SAFE_MIME.test(f.type)) bad("data file");
            });
          }
          return null;
        } catch (e) {
          return e && e.message ? e.message : "data tidak valid";
        }
      }
      // Ringkasan isi cadangan yang sudah lolos validasi, ditampilkan sebelum memulihkan.
      function backupSummary(data) {
        const g = (k) => { try { return JSON.parse(data.ls[k]); } catch (e) { return undefined; } };
        const q = g(KEYS.questions) || {}, h = g(KEYS.history), mk = g("belajar_marks_v1"), pr = g("belajar_presets_v1");
        const nq = Object.values(q).reduce((n, a) => n + (Array.isArray(a) ? a.length : 0), 0);
        const parts = [nq + " soal", (Array.isArray(h) ? h.length : 0) + " riwayat", (mk && mk.items ? Object.keys(mk.items).length : 0) + " tersimpan", (pr && pr.items ? pr.items.length : 0) + " preset"];
        const when = isNum(data.time) ? new Date(data.time).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" }) : "";
        return "Cadangan" + (when ? " " + when : "") + ": " + parts.join(", ") + (Number(data.version) >= 2 ? "." : " (format lama; tema dan ukuran teks tidak diubah).");
      }
      async function importBackup(e) {
        const file = e.target.files[0];
        e.target.value = "";
        if (!file) return;
        let data;
        try {
          data = JSON.parse(await file.text());
        } catch (err) {
          showToast("File bukan cadangan yang valid.", true);
          return;
        }
        if (!data || data.app !== "BELAJAR" || typeof data.ls !== "object") {
          showToast("File ini bukan cadangan BELAJAR.", true);
          return;
        }
        if (Number(data.version) > BACKUP_VERSION) {
          showToast("Cadangan ini dibuat oleh versi BELAJAR yang lebih baru. Perbarui aplikasi dulu. Data Anda tidak diubah.", true);
          return;
        }
        const reason = validateBackup(data);
        if (reason) {
          showToast("Cadangan ditolak karena isinya tidak valid (" + reason + "). Data Anda tidak diubah.", true);
          return;
        }
        if (!(await askConfirm(backupSummary(data) + " Semua data di perangkat ini akan diganti. Lanjutkan?", "Pulihkan", true))) return;
        try {
          BACKUP_KEYS.forEach((k) => {
            if (!(Number(data.version) >= 2) && BACKUP_V2_ONLY.includes(k)) return; // cadangan lama: pengaturan saat ini tidak disentuh
            if (typeof data.ls[k] === "string") localStorage.setItem(k, data.ls[k]);
            else localStorage.removeItem(k);
          });
          for (const [id, f] of Object.entries(data.files || {})) await idbPut(id, b64ToBlob(f.data, f.type));
          showToast("Data dipulihkan. Memuat ulang...");
          setTimeout(() => location.reload(), 900);
        } catch (err) {
          showToast("Gagal memulihkan (penyimpanan penuh?): " + (err && err.message ? err.message : err), true);
        }
      }

      // ===== Petunjuk penggunaan =====
      // >>> BISA DIGANTI: isi tiap langkah petunjuk (judul + isi HTML sederhana)
      const GUIDE_MENU_DESC = {
        beranda: "Pilih pelajaran, paket soal, dan waktu, lalu mulai ujian.",
        materi: "Simpan dan baca bahan belajar berupa teks.",
        kelola: "Tambah, ubah, atau hapus paket soal dari file PDF/TXT.",
        riwayat: "Lihat skor dan grafik hasil ujian sebelumnya.",
        pengaturan: "Atur tema dan ukuran teks, buat prompt AI, dan cadangkan data.",
      };
      const guideNavRows = () =>
        NAV.map(([n, l, , d]) =>
          `<div class="flex items-start gap-3"><span class="shrink-0 w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center"><svg class="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg></span><span class="min-w-0"><b class="block text-sm text-slate-800">${l}</b><span class="block text-xs text-slate-500">${GUIDE_MENU_DESC[n] || ""}</span></span></div>`,
        ).join("");
      const GUIDE_STEPS = [
        { t: "Selamat datang", h: () => `<p class="text-sm text-slate-600">Aplikasi ini membantu kamu latihan soal dan belajar materi. Semua data tersimpan di perangkatmu sendiri.</p><p class="text-sm text-slate-600 mt-3">Panduan singkat ini menjelaskan fungsi tiap menu. Bisa dibuka lagi kapan saja lewat <b>Pengaturan › Cara Pakai</b>.</p>` },
        { t: "Menu di bagian bawah", h: () => `<div class="space-y-3">${guideNavRows()}</div>` },
        { t: "Cara mulai ujian", h: () => `<ol class="list-decimal pl-5 space-y-2 text-sm text-slate-600"><li>Di <b>Home</b>, pilih pelajaran.</li><li>Pilih <b>mode</b>: <b>Ujian</b> (waktu wajib, tidak bisa keluar sebelum mengumpulkan jawaban, waktu tetap berjalan saat layar mati, tanpa clue) atau <b>Pembelajaran</b> (boleh tanpa waktu, waktu berhenti saat kamu keluar, ada tombol Clue).</li><li>Pilih <b>paket soal</b>, atur waktu dan opsi acak bila perlu.</li><li>Tekan <b>Mulai Kerjakan</b>.</li></ol><p class="text-xs text-slate-500 mt-3">Belum ada soal? Tambahkan lewat menu <b>Kelola Soal</b>.</p>` },
        { t: "Saat ujian berlangsung", h: () => `<ul class="space-y-2.5 text-sm text-slate-600"><li><b class="text-slate-800">Ikon kotak + nomor soal:</b> buka daftar soal dan lompat ke nomor mana saja.</li><li><b class="text-slate-800">Stimulus:</b> ketuk untuk membukanya satu halaman penuh.</li><li><b class="text-slate-800">Waktu:</b> ketuk untuk menyembunyikan atau menampilkan.</li><li><b class="text-slate-800">Ragu-ragu:</b> tandai soal yang ingin ditinjau lagi.</li><li><b class="text-slate-800">Coret jawaban:</b> tekan lama pada pilihan.</li><li><b class="text-slate-800">Titik tiga (⋮):</b> ganti tema dan ukuran teks tanpa keluar dari ujian.</li></ul>` },
        { t: "Setelah ujian", h: () => `<p class="text-sm text-slate-600">Kamu akan melihat skor, pembahasan, dan jumlah soal benar, salah, kosong, serta ragu.</p><ul class="space-y-2.5 text-sm text-slate-600 mt-3"><li><b class="text-slate-800">Ulangi soal salah:</b> kerjakan lagi hanya soal yang salah atau kosong.</li><li><b class="text-slate-800">Riwayat:</b> pantau perkembangan skormu. Buka satu riwayat untuk membagikannya atau menyimpannya sebagai PDF.</li></ul>` },
      ];
      let guideIdx = 0;
      function renderGuide() {
        const n = GUIDE_STEPS.length, st = GUIDE_STEPS[guideIdx];
        $("guideCount").innerText = guideIdx + 1 + " / " + n;
        $("guideBody").innerHTML = `<h3 class="font-bold text-lg mb-3">${st.t}</h3>` + st.h();
        $("guideBody").scrollTop = 0;
        $("guideBody").classList.remove("q-in");
        void $("guideBody").offsetWidth;
        $("guideBody").classList.add("q-in");
        $("guideDots").innerHTML = GUIDE_STEPS.map((_, i) => `<i class="block h-1.5 rounded-full transition-all ${i === guideIdx ? "w-4 bg-indigo-600" : "w-1.5 bg-slate-300"}"></i>`).join("");
        const last = guideIdx === n - 1;
        $("guidePrev").style.visibility = guideIdx === 0 ? "hidden" : "visible";
        $("guideSkip").style.visibility = last ? "hidden" : "visible";
        $("guideNext").innerText = last ? "Mulai" : "Lanjut";
      }
      function guideStep(d) {
        const next = guideIdx + d;
        if (next >= GUIDE_STEPS.length) return closeGuide();
        guideIdx = Math.max(0, next);
        renderGuide();
      }
      function openGuide() {
        guideIdx = 0;
        renderGuide();
        $("guideModal").classList.remove("hidden");
      }
      function closeGuide() {
        $("guideModal").classList.add("hidden");
        store.set(KEYS.guideSeen, 1);
      }
      // Tampil otomatis sekali untuk pengguna baru (tidak saat ada ujian yang bisa dilanjutkan).
      document.addEventListener("DOMContentLoaded", () => {
        setTimeout(() => {
          try {
            if (store.get(KEYS.guideSeen, 0)) return;
            if (localStorage.getItem(KEYS.session)) return;
            openGuide();
          } catch (e) {}
        }, 400);
      });


      // Angka skor naik perlahan dari 0 (dilewati bila pengguna memilih gerakan minimal)
      function countUp(el, to) {
        if (!to || (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches)) { el.innerText = to; return; }
        const t0 = performance.now(), dur = 700;
        const step = (t) => {
          const p = Math.min(1, (t - t0) / dur);
          el.innerText = Math.round(to * (1 - Math.pow(1 - p, 3)));
          if (p < 1) requestAnimationFrame(step);
          else el.innerText = to;
        };
        el.innerText = 0;
        requestAnimationFrame(step);
      }


      // Ganti nama paket di Kelola Soal -> nama di Riwayat ikut berubah.
      // Cocok lewat id paket (riwayat baru); riwayat lama dicocokkan lewat nama lama.
      function renameInHistory(pkgId, oldName, newName) {
        if (!oldName || oldName === newName || !Array.isArray(examHistory)) return;
        let changed = false;
        examHistory.forEach((h) => {
          if (!h || !Array.isArray(h.packages)) return;
          const byId = Array.isArray(h.pkgIds) && h.pkgIds.length === h.packages.length;
          h.packages = h.packages.map((p, i) => {
            const base = String(p).replace(/ \(Ulangi\)$/, ""), suf = String(p).slice(base.length);
            const hit = byId ? h.pkgIds[i] === pkgId : base === oldName;
            if (hit && base !== newName) { changed = true; return newName + suf; }
            return p;
          });
        });
        if (changed) saveHistory();
      }


      // ===== Buka editor paket pada soal yang perlu diperiksa (setelah impor) =====
      function openMgReview(pkgId, count) {
        openMgEdit(pkgId);
        const box = $("mgEdit");
        if (!box || box.classList.contains("hidden")) return;
        const u = mgUnit();
        const ids = u ? u.questions.filter((q) => q.needsReview).map((q) => q.id) : [];
        if (!ids.length) return;
        box.insertAdjacentHTML("afterbegin", `<div class="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-xs text-amber-800"><b>${ids.length} soal perlu diperiksa.</b> Opsi atau kunci jawabannya belum terbaca. Soal bertanda ! sudah dibuka di bawah; lengkapi lalu perubahan tersimpan otomatis.</div>`);
        let first = null;
        ids.forEach((id) => {
          const d = box.querySelector('details[data-q="' + (window.CSS && CSS.escape ? CSS.escape(id) : id) + '"]');
          if (d) { d.open = true; if (!first) first = d; }
        });
        if (first) setTimeout(() => first.scrollIntoView({ behavior: "smooth", block: "center" }), 80);
      }

      // ===== Ekspor riwayat: bagikan teks / simpan PDF lewat cetak =====
      const histById = (id) => (Array.isArray(examHistory) ? examHistory : []).find((h) => h.id === id);
      function histMeta(x) {
        const d = new Date(x.time);
        return {
          title: (x.packages || []).join(", ") || "Ujian",
          subject: (SUBJECT_NAME[x.subject] || x.subject) + (x.mode ? (x.mode === "ujian" ? " · Mode Ujian" : " · Mode Pembelajaran") : ""),
          when: d.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" }) + ", " + d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }),
          sum: `Nilai ${x.score} · ${x.correct} benar, ${x.wrong} salah, ${x.blank} kosong, ${x.ragu} ragu · ${fmtDur(x.seconds)}`,
        };
      }
      function histPlain(x) {
        const m = histMeta(x);
        let t = `${m.title}\n${m.subject} · ${m.when}\n${m.sum}\n`;
        if (Array.isArray(x.detail) && x.detail.length) {
          t += "\n";
          x.detail.forEach((i) => {
            t += `${i.n}. [${i.s}] ${plainMathText(i.q)}\n`;
            if (i.s !== "Benar") t += `   Jawabanmu: ${plainMathText(i.a) || "-"}\n   Kunci: ${plainMathText(i.k) || "-"}\n`;
          });
        }
        return t.trim();
      }
      async function shareHistory(id) {
        const x = histById(id);
        if (!x) return;
        const text = histPlain(x), title = "Hasil ujian · " + histMeta(x).title;
        try {
          if (navigator.share) { await navigator.share({ title, text }); return; }
        } catch (e) {
          if (e && e.name === "AbortError") return;
        }
        try {
          await navigator.clipboard.writeText(text);
          showToast("Hasil disalin. Tempel di aplikasi pesan atau catatan.");
        } catch (e) {
          showToast("Tidak bisa membagikan atau menyalin di perangkat ini.", true);
        }
      }
      function printHistory(id) {
        const x = histById(id);
        if (!x) return;
        const m = histMeta(x), e = esc, col = { Benar: "#059669", Salah: "#e11d48", Kosong: "#64748b" };
        const rows = (Array.isArray(x.detail) ? x.detail : [])
          .map((i) => `<div class="q"><div><b>${i.n}.</b> ${e(plainMathText(i.q))} <span style="color:${col[i.s] || "#334155"};font-weight:700">[${e(i.s)}]</span></div><div class="s">Jawabanmu: ${e(plainMathText(i.a)) || "-"}</div><div class="s">Kunci: ${e(plainMathText(i.k)) || "-"}</div></div>`)
          .join("");
        const html = `<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Hasil ujian · ${e(m.title)}</title><style>body{font:14px/1.5 Arial,sans-serif;color:#0f172a;margin:24px}h1{font-size:20px;margin:0 0 4px}.m{color:#475569;margin-bottom:12px}.q{padding:8px 0;border-top:1px solid #e2e8f0;break-inside:avoid}.s{color:#475569;font-size:13px}.n{font-size:34px;font-weight:800;margin:6px 0}</style></head><body><h1>${e(m.title)}</h1><div class="m">${e(m.subject)} · ${e(m.when)}</div><div class="n">${e(String(x.score))}</div><div class="m">${e(m.sum)}</div>${rows || '<p class="m">Rincian soal tidak tersedia untuk riwayat ini.</p>'}</body></html>`;
        const w = window.open("", "_blank");
        if (!w) { showToast("Jendela cetak diblokir browser. Izinkan pop-up lalu coba lagi.", true); return; }
        w.document.write(html);
        w.document.close();
        w.focus();
        setTimeout(() => { try { w.print(); } catch (err) {} }, 350);
      }


