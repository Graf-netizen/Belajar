      // =====================================================================
      // IKON (Fase 7). Namespace: BELAJAR.icons
      // Tema terang/gelap memakai ikon garis (SVG path, currentColor). Tema Pixel memakai ikon bitmap 10x10 yang digambar
      // sebagai kotak SVG (shape-rendering: crispEdges). Pemilihan mengikuti body.theme-pixel; refresh() menggambar ulang
      // ikon menu, kartu motivasi, dan grafik saat tema berganti.
      // =====================================================================
      window.BELAJAR = window.BELAJAR || {};
      BELAJAR.icons = (function () {
        const BMP = {
          home: ["....##....", "...####...", "..######..", ".########.", "##########", ".########.", ".###..###.", ".###..###.", ".###..###.", ".########."],
          book: [".########.", ".#......#.", ".#.####.#.", ".#......#.", ".#.####.#.", ".#......#.", ".#.####.#.", ".#......#.", ".########.", ".########."],
          folder: ["..........", "####......", "#####.....", "##########", "##########", "##########", "##########", "##########", "##########", ".........."],
          clock: ["..######..", ".#......#.", "#...##...#", "#...##...#", "#...##...#", "#...####.#", "#........#", ".#......#.", "..######..", ".........."],
          sliders: [".#..#..#..", ".#..#..#..", "###.#..#..", ".#..#..#..", ".#.###.#..", ".#..#..#..", ".#..#.###.", ".#..#..#..", ".#..#..#..", ".........."],
          star: ["....##....", "....##....", "...####...", "##########", ".########.", "..######..", "..######..", ".###..###.", ".##....##.", ".........."],
          flame: ["....#.....", "....##....", "...###....", "...####...", "..#####.#.", ".########.", ".########.", ".########.", "..######..", "...####..."],
          target: ["..######..", ".#......#.", "#..####..#", "#.#....#.#", "#.#.##.#.#", "#.#.##.#.#", "#.#....#.#", "#..####..#", ".#......#.", "..######.."],
          check: ["..######..", ".########.", "##########", "##########", "#######.##", "##.###.###", "###.#.####", "####.#####", ".########.", "..######.."],
          shield: [".########.", "##########", "####..####", "####..####", "##......##", "####..####", ".###..###.", "..######..", "...####...", "....##...."],
          calc: [".########.", ".#......#.", ".#.####.#.", ".#......#.", ".#.#.#..#.", ".#......#.", ".#.#.#..#.", ".#......#.", ".#.#.#..#.", ".########."],
          trophy: ["##########", "#.######.#", "#.######.#", ".#.####.#.", "..######..", "...####...", "....##....", "....##....", "...####...", "..######.."],
        };
        const NAVKEY = { beranda: "home", materi: "book", kelola: "folder", riwayat: "clock", pengaturan: "sliders" };
        const isPixel = () => document.body.classList.contains("theme-pixel");
        function bitmap(key, cls) {
          const rows = BMP[key];
          if (!rows) return "";
          let r = "";
          rows.forEach((row, y) => { const m = row.matchAll(/#+/g); for (const g of m) r += `<rect x="${g.index}" y="${y}" width="${g[0].length}" height="1"/>`; });
          return `<svg class="pix-ico ${cls || ""}" viewBox="0 0 10 10" fill="currentColor" aria-hidden="true">${r}</svg>`;
        }
        const line = (d, cls) => `<svg class="${cls || ""}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
        // Ikon menu: key = id menu (beranda, materi, ...), d = path ikon garis
        const nav = (key, d) => (isPixel() && BMP[NAVKEY[key]] ? bitmap(NAVKEY[key]) : line(d));
        // Ikon lencana: key = nama bitmap (star, flame, ...), d = path ikon garis
        const badge = (key, d) => (isPixel() && BMP[key] ? bitmap(key, "mt-ico") : line(d, "mt-ico"));
        function refresh() {
          document.querySelectorAll("#bottomNav button[data-n], #sideNav button[data-n]").forEach((b) => {
            const ico = b.querySelector(".nav-ico"), d = (typeof NAV !== "undefined" && (NAV.find((x) => x[0] === b.dataset.n) || [])[3]) || "";
            if (ico) ico.innerHTML = nav(b.dataset.n, d);
          });
          document.querySelectorAll(".subj-ico[data-ico]").forEach((el) => { // ikon kartu mata pelajaran
            if (el.dataset.line === undefined) el.dataset.line = el.innerHTML;
            el.innerHTML = isPixel() && BMP[el.dataset.ico] ? bitmap(el.dataset.ico) : el.dataset.line;
          });
          if (BELAJAR.motiv) BELAJAR.motiv.refresh();
          const hv = document.getElementById("historyView");
          if (hv && !hv.classList.contains("hidden") && typeof renderHistory === "function") renderHistory();
        }
        return { nav, badge, bitmap, refresh, isPixel, KEYS: Object.keys(BMP), NAVKEY };
      })();
