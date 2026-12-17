      // =====================================================================
      // MESIN SOAL: registry tipe soal (Fase 3). Namespace: BELAJAR.qtypes
      // Tipe: pg (pilihan ganda), pgk (PG jamak), bs (benar/salah), kat (PG kategori), short (isian singkat, baru)
      // Tiap tipe: { id, label, short, hasKey(q), answered(ua), grade(q, ua, partial) -> 0..1, fmt(q, v) }
      //   - grade() = poin 0..1. partial=false: 1 hanya bila benar semua. partial=true: PG jamak = (benar - salah) / jumlah kunci
      //     (minimal 0); PG kategori = pernyataan benar / jumlah pernyataan.
      //   - Tipe lama memakai fungsi lama (hasKey/isCorrect/fmtAns di 03-state.js) agar perilakunya tidak berubah.
      //   - Hanya "short" yang punya render() sendiri (input teks). Tampilan tipe lama tetap di renderQuestion().
      // Format soal short: { type: "short", question, options: [], answer: ["jawaban", "alias", ...], discussion? }
      // =====================================================================
      window.BELAJAR = window.BELAJAR || {};
      BELAJAR.qtypes = (function () {
        // Normalisasi isian: huruf kecil, tanpa aksen, tanda baca dibuang, spasi dirapikan.
        // Angka dijaga: koma desimal = titik desimal ("1,5" = "1.5"), minus di depan angka tetap ("-3").
        function norm(s) {
          let t = String(s == null ? "" : s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
          t = t.replace(/(\d),(\d)/g, "$1.$2").replace(/(^|\s)-(?=\d)/g, "$1\u0001").replace(/(\d)\.(?=\d)/g, "$1\u0002");
          t = t.replace(/[^\p{L}\p{N}\s\u0001\u0002]/gu, " ").replace(/\u0001/g, "-").replace(/\u0002/g, ".");
          return t.replace(/\s+/g, " ").trim();
        }
        const keyList = (q) => (Array.isArray(q.answer) ? q.answer : [q.answer]).filter((a) => typeof a === "string" && a.trim() !== "");
        const words = (s) => norm(s).split(" ").filter(Boolean).length;

        const T = {};
        T.pg = {
          id: "pg", legacy: true,
          hasKey: (q) => hasKey(q), answered: (ua) => answered(ua),
          grade: (q, ua) => (isCorrect(q, ua) ? 1 : 0), fmt: (q, v) => fmtAns(q, v),
        };
        T.bs = Object.assign({}, T.pg, { id: "bs" });
        T.pgk = Object.assign({}, T.pg, {
          id: "pgk",
          grade(q, ua, partial) {
            if (isCorrect(q, ua)) return 1;
            if (!partial || !hasKey(q) || !Array.isArray(ua) || !q.answer.length) return 0;
            const hit = ua.filter((i) => q.answer.includes(i)).length, miss = ua.length - hit;
            return Math.max(0, (hit - miss) / q.answer.length);
          },
        });
        T.kat = Object.assign({}, T.pg, {
          id: "kat",
          grade(q, ua, partial) {
            if (isCorrect(q, ua)) return 1;
            if (!partial || !hasKey(q) || !Array.isArray(ua)) return 0;
            return q.answer.filter((a, i) => ua[i] === a).length / q.answer.length;
          },
        });
        T.short = {
          id: "short", legacy: false,
          hasKey: (q) => keyList(q).length > 0,
          answered: (ua) => typeof ua === "string" && ua.trim() !== "",
          grade(q, ua) {
            if (typeof ua !== "string" || !ua.trim()) return 0;
            const n = norm(ua);
            return keyList(q).some((k) => norm(k) === n) ? 1 : 0;
          },
          fmt: (q, v) => (Array.isArray(v) ? v.join(" / ") : String(v == null ? "" : v)),
          // Menggambar kolom isian ke container. ctx: { onChange(value), onSubmit(value) }
          render(container, q, cur, ctx) {
            const wrap = document.createElement("div");
            wrap.className = "short-answer";
            const inp = document.createElement("input");
            inp.type = "text"; inp.id = "shortInput"; inp.className = "ui-input short-input";
            inp.maxLength = 80; inp.autocomplete = "off"; inp.spellcheck = false;
            inp.setAttribute("autocapitalize", "none"); inp.setAttribute("aria-label", "Jawaban isian singkat");
            inp.placeholder = "Ketik jawabanmu (1–3 kata)";
            inp.value = typeof cur === "string" ? cur : "";
            inp.addEventListener("input", () => ctx && ctx.onChange && ctx.onChange(inp.value));
            inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); ctx && ctx.onSubmit && ctx.onSubmit(inp.value); } });
            wrap.appendChild(inp);
            container.appendChild(wrap);
            if (window.matchMedia && matchMedia("(pointer: fine)").matches) setTimeout(() => inp.focus({ preventScroll: true }), 0);
            return inp;
          },
        };

        const get = (type) => T[type] || T.pg;
        // Poin 0..1 untuk satu soal (0 bila belum dijawab).
        function grade(q, ua, partial) {
          const t = get(q.type || "pg");
          return t.answered(ua) ? t.grade(q, ua, !!partial) : 0;
        }
        return { T, get, grade, norm, words, keyList, ORDER: ["pg", "pgk", "bs", "kat", "short"] };
      })();
