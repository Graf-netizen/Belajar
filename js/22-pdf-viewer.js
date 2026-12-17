      // =====================================================================
      // PENAMPIL PDF (Fase 4). Namespace: BELAJAR.viewer
      //  - Pas lebar (100% = lebar layar, maks 1000px di layar lebar); zoom 50%-400%.
      //  - Scroll kontinu vertikal; halaman digambar malas (IntersectionObserver) dan dibuang bila jauh.
      //  - Cubit (2 jari) lewat Pointer Events: saat bergerak hanya CSS transform, saat jari dilepas halaman digambar ulang tajam.
      //    Satu jari menggeser (geser manual + inersia karena touch-action: none). Ketuk dua kali = perbesar/pas lebar.
      //    Desktop: Ctrl+roda, tombol +/-/Pas lebar, tombol papan ketik (+ - 0, PageUp/Down, Home/End, Ctrl+F).
      //  - Posisi terakhir per materi disimpan di localStorage "belajar_viewpos_v1".
      //  - Pencarian teks bila PDF punya lapisan teks (hasil pindai: ada pesan).
      // Batas yang disengaja: resolusi kanvas dibatasi (sisi terpanjang 4096px, area 16 juta px) agar memori aman, jadi di zoom 400%
      // pada layar beresolusi tinggi ketajaman bisa turun sedikit.
      // =====================================================================
      window.BELAJAR = window.BELAJAR || {};
      BELAJAR.viewer = (function () {
        const MIN = 0.5, MAX = 4, STEP = 1.25, MAXFIT = 1000, PAD = 8, MAXPX = 4096, MAXAREA = 16e6, POSKEY = "belajar_viewpos_v1", CONC = 2;
        const el = (id) => document.getElementById(id);
        const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
        let S = null, seq = 0;

        // ---------- posisi terakhir ----------
        function loadPos() { try { const o = JSON.parse(localStorage.getItem(POSKEY)); if (o && o.items && typeof o.items === "object") return o; } catch (e) {} return { schemaVersion: 1, items: {} }; }
        function savePos() {
          if (!S || !S.key) return;
          const p = getPos(), db = loadPos();
          db.items[S.key] = { p: p.page, f: Math.round(p.frac * 1000) / 1000, t: Date.now() };
          const ks = Object.keys(db.items);
          if (ks.length > 100) ks.sort((a, b) => db.items[a].t - db.items[b].t).slice(0, ks.length - 100).forEach((k) => delete db.items[k]);
          try { localStorage.setItem(POSKEY, JSON.stringify(db)); } catch (e) {}
        }
        const lastPos = (key) => (key ? loadPos().items[key] || null : null);

        // ---------- tata letak ----------
        const baseWidth = () => Math.max(120, Math.min(MAXFIT, el("pdfvScroll").clientWidth - 2 * PAD));
        function sizeWrap(p) { const W = baseWidth() * S.zoom; p.wrap.style.width = W + "px"; p.wrap.style.height = (W * p.h) / p.w + "px"; }
        function layout() { S.pages.forEach(sizeWrap); }
        // Posisi baca = halaman di sekitar 1/3 atas layar + bagian di dalamnya (0..1)
        function pageAt(y) {
          let lo = 0, hi = S.pages.length - 1;
          while (lo < hi) { const m = (lo + hi + 1) >> 1; if (S.pages[m].wrap.offsetTop <= y) lo = m; else hi = m - 1; }
          return S.pages[lo];
        }
        function getPos() {
          const sc = el("pdfvScroll"), p = pageAt(sc.scrollTop + PAD + 1);
          return { page: p.n, frac: clamp((sc.scrollTop - p.wrap.offsetTop) / Math.max(1, p.wrap.offsetHeight), 0, 1) };
        }
        function setPos(pos) {
          const p = S.pages[clamp(pos.page, 1, S.n) - 1];
          el("pdfvScroll").scrollTop = p.wrap.offsetTop - PAD + pos.frac * p.wrap.offsetHeight;
        }
        function curPage() { const sc = el("pdfvScroll"); return pageAt(sc.scrollTop + sc.clientHeight * 0.35).n; }

        // ---------- menggambar ----------
        function wantScale(p) {
          const css = parseFloat(p.wrap.style.width) || baseWidth(), dpr = Math.min(window.devicePixelRatio || 1, 3);
          return Math.min((css * dpr) / p.w, MAXPX / p.w, MAXPX / p.h, Math.sqrt(MAXAREA / (p.w * p.h)));
        }
        function schedule(p) { if (!p.queued) { p.queued = true; S.q.push(p); } pump(); }
        function pump() {
          while (S && S.active < CONC && S.q.length) {
            const cur = S.cur;
            S.q.sort((a, b) => Math.abs(a.n - cur) - Math.abs(b.n - cur));
            const p = S.q.shift(); p.queued = false;
            if (!p.visible) continue;
            const k = wantScale(p);
            if (p.canvas && Math.abs(p.rscale - k) / k < 0.05) continue;
            S.active++;
            renderPage(p, k).finally(() => { if (S) { S.active--; pump(); } });
          }
        }
        async function renderPage(p, k) {
          const tok = S.tok;
          try {
            if (p.task) { try { p.task.cancel(); } catch (e) {} }
            const page = await S.pdf.getPage(p.n);
            if (!S || tok !== S.tok) return;
            const vp = page.getViewport({ scale: k }), c = document.createElement("canvas");
            c.width = Math.max(1, Math.floor(vp.width)); c.height = Math.max(1, Math.floor(vp.height));
            const task = page.render({ canvasContext: c.getContext("2d"), viewport: vp });
            p.task = task;
            await task.promise;
            if (!S || tok !== S.tok) return;
            if (p.canvas) p.canvas.remove();
            p.wrap.insertBefore(c, p.wrap.firstChild); p.canvas = c; p.rscale = k; p.wrap.classList.add("is-ready"); S.rendered.add(p.n);
          } catch (e) { /* dibatalkan */ } finally { p.task = null; }
          evict();
        }
        function evict() {
          if (!S) return;
          [...S.rendered].forEach((n) => {
            const p = S.pages[n - 1];
            if (!p.visible && Math.abs(n - S.cur) > 3) {
              if (p.canvas) { p.canvas.width = 0; p.canvas.remove(); p.canvas = null; }
              p.wrap.classList.remove("is-ready"); S.rendered.delete(n);
            }
          });
        }
        function rerenderVisible() { S.pages.forEach((p) => { if (p.visible) schedule(p); }); }

        // ---------- indikator, zoom, geser ----------
        function paintBar() {
          if (!S) return;
          const inp = el("pdfvPage");
          if (document.activeElement !== inp) inp.value = S.cur;
          el("pdfvZoom").textContent = Math.round(S.zoom * 100) + "%";
          el("pdfvZoomOut").disabled = S.zoom <= MIN + 0.001; el("pdfvZoomIn").disabled = S.zoom >= MAX - 0.001;
        }
        let rafId = 0, saveT = 0;
        function onScroll() {
          if (rafId) return;
          rafId = requestAnimationFrame(() => { rafId = 0; if (!S) return; S.cur = curPage(); paintBar(); evict(); clearTimeout(saveT); saveT = setTimeout(savePos, 400); });
        }
        // Zoom ke nilai baru; titik jangkar (halaman + pecahan) dipertahankan di titik layar (sx, sy) milik #pdfvScroll.
        function zoomTo(z, anchor, sx, sy) {
          z = clamp(z, MIN, MAX);
          const sc = el("pdfvScroll");
          if (!anchor) { sx = sc.clientWidth / 2; sy = sc.clientHeight / 2; anchor = anchorAt(sx, sy); }
          S.zoom = z; layout();
          const p = S.pages[anchor.n - 1];
          sc.scrollLeft = p.wrap.offsetLeft + anchor.fx * p.wrap.offsetWidth - sx;
          sc.scrollTop = p.wrap.offsetTop + anchor.fy * p.wrap.offsetHeight - sy;
          S.cur = curPage(); paintBar(); rerenderVisible(); clearTimeout(saveT); saveT = setTimeout(savePos, 400);
        }
        function anchorAt(sx, sy) {
          const sc = el("pdfvScroll"), cx = sc.scrollLeft + sx, cy = sc.scrollTop + sy, p = pageAt(cy);
          return { n: p.n, fx: (cx - p.wrap.offsetLeft) / Math.max(1, p.wrap.offsetWidth), fy: (cy - p.wrap.offsetTop) / Math.max(1, p.wrap.offsetHeight) };
        }
        const rel = (e) => { const r = el("pdfvScroll").getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
        function clearPreview() { const r = el("pdfvPages"); r.style.transform = ""; r.style.transformOrigin = ""; }

        // Pratinjau zoom lewat CSS transform (tanpa menggambar ulang) lalu dikunci saat selesai.
        let pinch = null, pan = null, inertia = 0, lastTap = null, wheelT = 0, wheel = null;
        function startPinch(a, b) {
          const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, sc = el("pdfvScroll");
          pinch = { d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, z0: S.zoom, m0: m, m: m, k: 1, anchor: anchorAt(m.x, m.y), ox: sc.scrollLeft + m.x, oy: sc.scrollTop + m.y };
          const r = el("pdfvPages"); r.style.transformOrigin = pinch.ox + "px " + pinch.oy + "px";
        }
        function movePinch(a, b) {
          const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
          pinch.k = clamp((pinch.z0 * d) / pinch.d0, MIN, MAX) / pinch.z0; pinch.m = m;
          el("pdfvPages").style.transform = "translate(" + (m.x - pinch.m0.x) + "px," + (m.y - pinch.m0.y) + "px) scale(" + pinch.k + ")";
        }
        function endPinch() {
          if (!pinch) return;
          const p = pinch; pinch = null;
          clearPreview();
          zoomTo(p.z0 * p.k, p.anchor, p.m.x, p.m.y);
        }
        function stopInertia() { if (inertia) { cancelAnimationFrame(inertia); inertia = 0; } }
        function glide(vx, vy) {
          const sc = el("pdfvScroll"); let last = performance.now();
          const step = (t) => {
            const dt = Math.min(48, t - last); last = t;
            sc.scrollLeft -= vx * dt; sc.scrollTop -= vy * dt;
            const f = Math.pow(0.94, dt / 16); vx *= f; vy *= f;
            inertia = Math.abs(vx) > 0.02 || Math.abs(vy) > 0.02 ? requestAnimationFrame(step) : 0;
          };
          inertia = requestAnimationFrame(step);
        }
        const touches = new Map();
        function onDown(e) {
          if (!S || e.pointerType === "mouse") return;
          stopInertia();
          el("pdfvScroll").setPointerCapture && el("pdfvScroll").setPointerCapture(e.pointerId);
          touches.set(e.pointerId, rel(e));
          if (touches.size === 1) pan = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t0: performance.now(), tl: performance.now(), vx: 0, vy: 0 };
          else if (touches.size === 2) { pan = null; const [a, b] = [...touches.values()]; startPinch(a, b); }
        }
        function onMove(e) {
          if (!S || !touches.has(e.pointerId)) return;
          touches.set(e.pointerId, rel(e));
          if (pinch && touches.size >= 2) { const [a, b] = [...touches.values()]; movePinch(a, b); return; }
          if (pan && touches.size === 1) {
            const dx = e.clientX - pan.x, dy = e.clientY - pan.y, now = performance.now(), dt = Math.max(1, now - pan.tl), sc = el("pdfvScroll");
            sc.scrollLeft -= dx; sc.scrollTop -= dy;
            pan.vx = 0.7 * pan.vx + 0.3 * (dx / dt); pan.vy = 0.7 * pan.vy + 0.3 * (dy / dt);
            pan.x = e.clientX; pan.y = e.clientY; pan.tl = now;
          }
        }
        function onUp(e) {
          if (!S || !touches.has(e.pointerId)) return;
          const pt = touches.get(e.pointerId); touches.delete(e.pointerId);
          if (pinch) {
            if (touches.size < 2) {
              endPinch();
              if (touches.size === 1) { const [id] = touches.keys(); const q = touches.get(id); pan = { x: q.x + el("pdfvScroll").getBoundingClientRect().left, y: q.y + el("pdfvScroll").getBoundingClientRect().top, sx: 0, sy: 0, t0: 0, tl: performance.now(), vx: 0, vy: 0, nottap: true }; }
            }
            return;
          }
          if (!pan) return;
          const p = pan; pan = null;
          const moved = Math.hypot(e.clientX - p.sx, e.clientY - p.sy), now = performance.now();
          if (e.type === "pointerup" && !p.nottap && moved < 10 && now - p.t0 < 300) {
            if (lastTap && now - lastTap.t < 320 && Math.hypot(pt.x - lastTap.x, pt.y - lastTap.y) < 40) {
              lastTap = null;
              const an = anchorAt(pt.x, pt.y);
              zoomTo(S.zoom > 1.05 ? 1 : 2.5, an, pt.x, pt.y);
            } else lastTap = { t: now, x: pt.x, y: pt.y };
            return;
          }
          if (now - p.tl < 80 && (Math.abs(p.vx) > 0.15 || Math.abs(p.vy) > 0.15)) glide(p.vx, p.vy);
        }
        function onWheel(e) {
          if (!S || !(e.ctrlKey || e.metaKey)) return; // roda biasa = scroll bawaan
          e.preventDefault();
          const pt = rel(e);
          if (!wheel) { wheel = { z0: S.zoom, z: S.zoom, an: anchorAt(pt.x, pt.y), pt, ox: el("pdfvScroll").scrollLeft + pt.x, oy: el("pdfvScroll").scrollTop + pt.y }; el("pdfvPages").style.transformOrigin = wheel.ox + "px " + wheel.oy + "px"; }
          // satu klik roda mouse (≥ 50px) = satu langkah zoom; trackpad (delta kecil) = zoom halus
          const d = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
          wheel.z = clamp(wheel.z * (Math.abs(d) >= 50 ? Math.pow(STEP, -Math.sign(d) * Math.min(3, Math.round(Math.abs(d) / 100))) : Math.exp(-d * 0.01)), MIN, MAX);
          el("pdfvPages").style.transform = "scale(" + wheel.z / wheel.z0 + ")";
          clearTimeout(wheelT);
          wheelT = setTimeout(() => { const w = wheel; wheel = null; clearPreview(); if (S) zoomTo(w.z, w.an, w.pt.x, w.pt.y); }, 160);
        }

        // ---------- pencarian teks ----------
        const normS = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
        // Indeks teks disusun sekali; pemanggil berikutnya menunggu proses yang sama sampai selesai.
        function buildText() {
          if (S.textP) return S.textP;
          const sess = S, tok = S.tok;
          S.textP = (async () => {
            const T = { pages: [], chars: 0, done: false };
            for (let n = 1; n <= sess.n; n++) {
              if (!S || tok !== S.tok) return T;
              const page = await sess.pdf.getPage(n), tc = await page.getTextContent(), v = page.getViewport({ scale: 1 });
              const items = tc.items.filter((i) => i.str && i.str.trim()).map((i) => ({ s: normS(i.str), o: i.str, tr: i.transform, w: i.width, h: i.height || Math.abs(i.transform[3]) }));
              T.chars += items.reduce((a, i) => a + i.s.length, 0);
              T.pages.push({ items, vt: v.transform, w: v.width, h: v.height });
              if (S && tok === S.tok && !S.text) el("pdfvCount").textContent = "Menyiapkan " + n + "/" + sess.n;
            }
            T.done = true; sess.text = T; return T;
          })();
          return S.textP;
        }
        // Lebar relatif potongan teks diukur dengan huruf sungguhan (bukan sekadar jumlah huruf) agar sorotan pas pada font proporsional.
        let mctx = null;
        function frac(it, a, b) {
          const len = Math.max(1, it.s.length);
          if (!mctx) { mctx = document.createElement("canvas").getContext("2d"); mctx.font = "100px Helvetica, Arial, sans-serif"; }
          if (it.o && it.o.length === it.s.length) {
            const tot = mctx.measureText(it.o).width;
            if (tot > 0) return [mctx.measureText(it.o.slice(0, a)).width / tot, mctx.measureText(it.o.slice(0, b)).width / tot];
          }
          return [a / len, b / len];
        }
        function findAll(q) {
          const out = [], nq = normS(q).trim();
          if (!nq) return out;
          S.text.pages.forEach((pg, pi) => {
            const full = pg.items.map((i) => i.s).join(" "), starts = []; let off = 0;
            pg.items.forEach((i) => { starts.push(off); off += i.s.length + 1; });
            let at = 0;
            while ((at = full.indexOf(nq, at)) >= 0) {
              const end = at + nq.length, rects = [];
              pg.items.forEach((it, ii) => {
                const a = Math.max(at, starts[ii]), b = Math.min(end, starts[ii] + it.s.length);
                if (a >= b) return;
                const [x, y] = pdfjsLib.Util.applyTransform([it.tr[4], it.tr[5]], pg.vt), [f0, f1] = frac(it, a - starts[ii], b - starts[ii]);
                rects.push({ l: ((x + f0 * it.w) / pg.w) * 100, t: ((y - it.h) / pg.h) * 100, w: ((f1 - f0) * it.w / pg.w) * 100, h: (it.h / pg.h) * 100 });
              });
              out.push({ page: pi + 1, rects }); at = end;
            }
          });
          return out;
        }
        function clearHits() { document.querySelectorAll(".pdfv-hl").forEach((n) => n.remove()); }
        function paintHits() {
          clearHits();
          S.hits.forEach((h, i) => { const wrap = S.pages[h.page - 1].wrap; h.rects.forEach((r) => { const d = document.createElement("div"); d.className = "pdfv-hl" + (i === S.hi ? " on" : ""); d.style.cssText = "left:" + r.l + "%;top:" + r.t + "%;width:" + r.w + "%;height:" + r.h + "%"; wrap.appendChild(d); }); });
          el("pdfvCount").textContent = S.hits.length ? S.hi + 1 + " / " + S.hits.length : "0 hasil";
        }
        async function search(q) {
          if (!S) return;
          el("pdfvCount").textContent = "Mencari…";
          const T = await buildText();
          if (!S || !T.done) return;
          if (T.chars < 5) { S.hits = []; clearHits(); el("pdfvCount").textContent = "PDF ini berupa gambar pindaian; pencarian teks tidak tersedia."; return; }
          S.hits = findAll(q); S.hi = 0; paintHits(); if (S.hits.length) gotoHit(0);
        }
        function gotoHit(i) {
          if (!S || !S.hits.length) return;
          S.hi = (i + S.hits.length) % S.hits.length;
          const h = S.hits[S.hi], p = S.pages[h.page - 1], top = h.rects.length ? h.rects[0].t / 100 : 0;
          el("pdfvScroll").scrollTop = p.wrap.offsetTop - PAD + Math.max(0, top - 0.12) * p.wrap.offsetHeight;
          paintHits();
        }
        function toggleSearch(on) {
          const bar = el("pdfvSearch"), show = on === undefined ? bar.classList.contains("hidden") : on;
          bar.classList.toggle("hidden", !show);
          if (show) { el("pdfvQ").focus(); el("pdfvQ").select(); if (S) buildText(); } else { if (S) { S.hits = []; } clearHits(); el("pdfvCount").textContent = ""; el("pdfvScroll").focus(); }
        }

        // ---------- buka / tutup ----------
        async function open(opt) {
          if (!window.pdfjsLib) { showToast("Pembaca PDF belum termuat. Periksa koneksi internet.", true); return false; }
          close(true);
          const my = ++seq, root = el("pdfViewer");
          root.classList.remove("hidden"); document.body.classList.add("pdfv-open");
          el("pdfvTitle").textContent = opt.title || "PDF"; el("pdfvLoading").classList.remove("hidden"); el("pdfvPages").innerHTML = "";
          let pdf = null, first = null;
          try { pdf = await openPdf(await opt.blob.arrayBuffer()); first = await (await pdf.getPage(1)).getViewport({ scale: 1 }); }
          catch (e) { if (my === seq) { showToast("PDF tidak bisa dibuka.", true); close(true); } try { pdf && pdf.destroy(); } catch (x) {} return false; }
          if (my !== seq) { try { pdf.destroy(); } catch (x) {} return false; }
          S = { pdf, n: pdf.numPages, key: opt.key || "", zoom: 1, cur: 1, pages: [], q: [], active: 0, rendered: new Set(), tok: my, text: null, textP: null, hits: [], hi: 0 };
          const host = el("pdfvPages"), frag = document.createDocumentFragment();
          for (let n = 1; n <= S.n; n++) {
            const wrap = document.createElement("div"); wrap.className = "pdfv-page"; wrap.dataset.n = n;
            frag.appendChild(wrap); S.pages.push({ n, w: first.width, h: first.height, wrap, canvas: null, rscale: 0, visible: false, queued: false, task: null });
          }
          host.appendChild(frag); layout();
          S.io = new IntersectionObserver((es) => es.forEach((e) => { const p = S.pages[+e.target.dataset.n - 1]; p.visible = e.isIntersecting; if (p.visible) schedule(p); }), { root: el("pdfvScroll"), rootMargin: "1400px 0px" });
          S.pages.forEach((p) => S.io.observe(p.wrap));
          S.ro = new ResizeObserver(() => { clearTimeout(S.rt); S.rt = setTimeout(() => { if (!S) return; const pos = getPos(); layout(); setPos(pos); rerenderVisible(); paintBar(); }, 120); });
          S.ro.observe(el("pdfvScroll"));
          el("pdfvTotal").textContent = S.n; el("pdfvPage").max = S.n; el("pdfvLoading").classList.add("hidden");
          const want = opt.page ? { page: opt.page, frac: 0 } : (lastPos(S.key) && { page: lastPos(S.key).p, frac: lastPos(S.key).f });
          if (want && want.page > 0) { setPos({ page: clamp(want.page, 1, S.n), frac: want.frac || 0 }); if (!opt.page && want.page > 1) showToast("Melanjutkan dari halaman " + want.page + "."); }
          S.cur = curPage(); paintBar();
          loadSizes(); el("pdfvScroll").focus();
          if (opt.query) { toggleSearch(true); el("pdfvQ").value = opt.query; search(opt.query); }
          return true;
        }
        // Ukuran asli tiap halaman dimuat di latar belakang; letak baca dijaga bila halaman di atas layar berubah tinggi.
        async function loadSizes() {
          const tok = S.tok;
          for (let n = 2; n <= S.n; n++) {
            if (!S || tok !== S.tok) return;
            const v = (await S.pdf.getPage(n)).getViewport({ scale: 1 });
            if (!S || tok !== S.tok) return;
            const p = S.pages[n - 1];
            if (Math.abs(v.width - p.w) > 0.5 || Math.abs(v.height - p.h) > 0.5) {
              const sc = el("pdfvScroll"), above = p.wrap.offsetTop < sc.scrollTop, h0 = p.wrap.offsetHeight;
              p.w = v.width; p.h = v.height; sizeWrap(p);
              if (above) sc.scrollTop += p.wrap.offsetHeight - h0;
            }
            if (n % 8 === 0) await new Promise((r) => setTimeout(r, 0));
          }
        }
        function close(silent) {
          if (S) { savePos(); S.tok = -1; try { S.io.disconnect(); S.ro.disconnect(); } catch (e) {} S.pages.forEach((p) => { try { p.task && p.task.cancel(); } catch (e) {} if (p.canvas) p.canvas.width = 0; }); try { S.pdf.destroy(); } catch (e) {} S = null; }
          seq++; stopInertia(); touches.clear(); pinch = null; pan = null; wheel = null;
          const root = el("pdfViewer");
          if (!root) return;
          clearPreview(); el("pdfvPages").innerHTML = ""; el("pdfvSearch").classList.add("hidden"); el("pdfvCount").textContent = ""; el("pdfvQ").value = "";
          root.classList.add("hidden"); document.body.classList.remove("pdfv-open");
        }
        // Buka PDF milik materi (opsional lompat ke halaman / kata cari). fileId kosong = PDF pertama.
        async function openMateri(materiId, fileId, page, query) {
          const m = findMateri(materiId);
          const f = m && (m.files || []).find((x) => (fileId ? x.id === fileId : isPdf(x)) && isPdf(x));
          if (!f) { showToast("PDF materi tidak ditemukan.", true); return false; }
          let blob = null;
          try { blob = await idbGet(f.id); } catch (e) {}
          if (!blob) { showToast("File tidak ditemukan di penyimpanan browser.", true); return false; }
          return open({ blob, title: m.title + (m.files.filter(isPdf).length > 1 ? " · " + f.name : ""), key: m.id + ":" + f.id, page, query });
        }

        // ---------- tautan dari soal ke materi ----------
        // Soal boleh punya materialRef: { title: "Judul materi", page: 3, query?: "kata" }. Dicocokkan lewat judul materi (tanpa beda huruf besar/kecil).
        function resolveRef(ref) {
          if (!ref || typeof ref.title !== "string" || typeof materiData === "undefined") return null;
          const t = ref.title.trim().toLowerCase();
          for (const f of materiData.folders) for (const m of f.items) if ((m.title || "").trim().toLowerCase() === t) { const file = (m.files || []).find(isPdf); if (file) return { m, file }; }
          return null;
        }
        const refLink = (ref) => { const r = resolveRef(ref); return r ? `<div class="mt-2"><button type="button" class="ui-btn ui-btn--sm ui-btn--secondary" data-mref="${esc(JSON.stringify({ title: ref.title, page: ref.page || 1, query: ref.query || "" }))}" onclick="BELAJAR.viewer.openRefFromBtn(this)">Lihat materi (hal. ${ref.page || 1})</button></div>` : ""; };
        function openRef(ref) {
          const r = resolveRef(ref);
          if (!r) { showToast("Materi \"" + (ref && ref.title) + "\" belum ada di aplikasi ini.", true); return false; }
          return openMateri(r.m.id, r.file.id, ref.page || 1, ref.query || "");
        }
        function openRefFromBtn(btn) { try { openRef(JSON.parse(btn.dataset.mref)); } catch (e) {} }

        // ---------- pengikatan ----------
        function bind() {
          const sc = el("pdfvScroll");
          sc.addEventListener("scroll", onScroll, { passive: true });
          sc.addEventListener("pointerdown", onDown); sc.addEventListener("pointermove", onMove);
          sc.addEventListener("pointerup", onUp); sc.addEventListener("pointercancel", onUp);
          sc.addEventListener("wheel", onWheel, { passive: false });
          el("pdfvZoomIn").addEventListener("click", () => S && zoomTo(S.zoom * STEP));
          el("pdfvZoomOut").addEventListener("click", () => S && zoomTo(S.zoom / STEP));
          el("pdfvFit").addEventListener("click", () => S && zoomTo(1));
          el("pdfvSearchBtn").addEventListener("click", () => toggleSearch());
          el("pdfvSClose").addEventListener("click", () => toggleSearch(false));
          el("pdfvPrev").addEventListener("click", () => gotoHit(S.hi - 1)); el("pdfvNext").addEventListener("click", () => gotoHit(S.hi + 1));
          el("pdfvQ").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); if (S && S.hits.length && S.lastQ === el("pdfvQ").value) gotoHit(S.hi + (e.shiftKey ? -1 : 1)); else { S.lastQ = el("pdfvQ").value; search(el("pdfvQ").value); } } });
          el("pdfvPage").addEventListener("keydown", (e) => { if (e.key === "Enter" && S) { e.preventDefault(); const n = clamp(parseInt(el("pdfvPage").value, 10) || 1, 1, S.n); setPos({ page: n, frac: 0 }); el("pdfvScroll").focus(); } });
          document.addEventListener("keydown", (e) => {
            if (!S || el("pdfViewer").classList.contains("hidden")) return;
            const typing = e.target.tagName === "INPUT";
            if (e.key === "Escape") { e.stopImmediatePropagation(); e.preventDefault(); if (!el("pdfvSearch").classList.contains("hidden")) toggleSearch(false); else close(); return; }
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") { e.preventDefault(); toggleSearch(true); return; }
            if (typing) return;
            const h = el("pdfvScroll").clientHeight * 0.9;
            if (e.key === "+" || e.key === "=") { e.preventDefault(); zoomTo(S.zoom * STEP); }
            else if (e.key === "-") { e.preventDefault(); zoomTo(S.zoom / STEP); }
            else if (e.key === "0") { e.preventDefault(); zoomTo(1); }
            else if (e.key === "PageDown") { e.preventDefault(); el("pdfvScroll").scrollTop += h; }
            else if (e.key === "PageUp") { e.preventDefault(); el("pdfvScroll").scrollTop -= h; }
            else if (e.key === "Home") { e.preventDefault(); setPos({ page: 1, frac: 0 }); }
            else if (e.key === "End") { e.preventDefault(); setPos({ page: S.n, frac: 0 }); }
          }, true);
        }
        document.addEventListener("DOMContentLoaded", bind);
        return { open, openMateri, openRef, openRefFromBtn, resolveRef, refLink, close, zoomTo: (z) => S && zoomTo(z), goTo: (n, f) => S && setPos({ page: n, frac: f || 0 }), lastPos, isOpen: () => !!S, _state: () => S, limits: { MIN, MAX } };
      })();
