// Service worker BELAJAR. Naikkan VERSION setiap kali index.html diperbarui agar cache lama dibuang.
const VERSION = 'belajar-v27';
// File inti (index.html, CSS, JS, data) wajib berhasil disimpan agar aplikasi jalan offline; sisanya (ikon, manifest) tidak boleh menggagalkan pemasangan.
const CORE = [
  './', './index.html',
  './css/base.css', './css/themes.css', './css/layout.css', './css/components.css', './css/pixel.css', './css/refine.css', './fonts/pixelify-sans-400.woff2', './fonts/pixelify-sans-700.woff2',
  './data/default-data.js',
  './js/01-config.js', './js/29-subjects.js', './js/30-start.js', './js/31-komposisi.js', './js/32-ringkas.js', './js/02-patterns.js', './js/03-state.js', './js/04-math-nav.js', './js/05-home.js',
  './js/06-quiz.js', './js/07-review.js', './js/08-import.js', './js/09-manage.js', './js/10-history.js',
  './js/11-materi.js', './js/12-backup.js', './js/13-viewer-materi-edit.js', './js/14-package-io.js',
  './js/15-sync.js', './js/16-stats-boot.js', './js/17-ui.js', './js/18-help.js', './js/19-settings.js', './js/20-question-types.js', './js/21-quiz-builder.js', './js/22-pdf-viewer.js', './js/23-stats.js', './js/24-bookmarks.js', './js/25-motivasi.js', './js/26-pixel-icons.js', './js/27-io-tools.js', './js/28-sync-extra.js'
];
const OPTIONAL = ['./manifest.json', './components.html', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png'];
const LIBS = [
  'https://cdn.tailwindcss.com/3.4.17',
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.16.105/pdf.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.16.105/pdf.worker.min.js',
  'https://cdn.jsdelivr.net/npm/mathjax@3.2.2/es5/tex-svg.js',
  'https://cdnjs.cloudflare.com/ajax/libs/mathjax/3.2.2/es5/tex-svg.js',
  'https://fonts.googleapis.com/css2?family=Source+Sans+3:wght@400;500;600;700&family=Source+Serif+4:wght@600;700&display=swap',
  'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js',
  'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js'
];
// Hanya library/font ini yang di-cache. Permintaan lain (mis. server sinkron Supabase) langsung ke jaringan agar datanya selalu terbaru.
const LIB_HOSTS = ['cdn.tailwindcss.com', 'cdnjs.cloudflare.com', 'cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'];
// Jaringan lambat: setelah batas ini, tampilkan versi cache dulu (pembaruan tetap diambil di latar belakang).
const NETWORK_TIMEOUT_MS = 4000;

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    await cache.addAll(CORE);
    await Promise.allSettled(OPTIONAL.map(u => cache.add(u)));
    // Library eksternal disimpan saat pemasangan; jika gagal (offline), akan disimpan saat pertama dipakai.
    await Promise.allSettled(LIBS.map(async u => { const r = await fetch(new Request(u, { mode: 'no-cors' })); await cache.put(u, r); }));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== VERSION) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    // File sendiri: utamakan versi terbaru dari jaringan; bila offline atau terlalu lambat, pakai cache.
    const net = fetch(req).then(res => {
      if (res.status === 200) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)).catch(() => {}); } // 206/304 tidak boleh masuk cache
      return res;
    });
    e.waitUntil(net.catch(() => {}));
    e.respondWith(
      Promise.race([net, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), NETWORK_TIMEOUT_MS))])
        .catch(async () => {
          const cached = (await caches.match(req, { ignoreSearch: true })) || (req.mode === 'navigate' ? await caches.match('./index.html') : null);
          if (cached) return cached;
          try { return await net; } catch (err) { return Response.error(); }
        })
    );
  } else if (LIB_HOSTS.includes(url.hostname)) {
    // Library eksternal: pakai cache dulu, perbarui di latar belakang.
    e.respondWith(caches.match(req).then(cached => {
      const net = fetch(req).then(res => {
        if (res && (res.status === 200 || res.type === 'opaque')) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)).catch(() => {}); }
        return res;
      }).catch(() => cached || Response.error());
      return cached || net;
    }));
  }
});
