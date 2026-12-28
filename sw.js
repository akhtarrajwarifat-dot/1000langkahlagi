const CACHE_NAME = '1000-langkah-v2';

const CORE_ASSETS = [
  './',
  './index.html',
  './style.css',
  './app.css',
  './game.js',
  './manifest.json',
  './logo.png.png'
];

const GAME_ASSETS = [
  // Ikon (folder baru & lokasi lama sebagai cadangan)
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/icon-maskable-512.png',
  './assets/icon-192.png',
  './assets/icon-192.png.png',
  './assets/icon-512.png',
  './assets/icon-512.png.png',

  // Background, jalan, gedung, logo
  './assets/background.png.png',
  './assets/road.png.png',
  './assets/building.png.png',
  './assets/building2.png.png',
  './assets/building3.png.png',
  './assets/logo.png.png',
  './assets/menu_bg.jpeg',
  './assets/menu_bg.png.jpeg',
  './assets/menu_info.png.png',
  './assets/dialog_exit.png.png',

  // Tombol UI
  './assets/btn_down.png.png',
  './assets/btn_gear.png.png',
  './assets/btn_no.png.png',
  './assets/btn_start.png.png',
  './assets/btn_up.png.png',
  './assets/btn_yes.png.png',

  // Rintangan
  './assets/obstacle1.png.png',
  './assets/obstacle2.png.png',
  './assets/obstacle3.png.png',
  './assets/fly1.png.png',
  './assets/fly2.png.png',

  // Sprite karakter
  './assets/duck.png.png',
  './assets/run.png.png',
  './assets/run1.png.png',
  './assets/run2.png.png',
  './assets/run3.png.png',
  './assets/run4.png.png',
  './assets/run5.png.png',
  './assets/run6.png.png',
  './assets/run7.png.png',
  './assets/run8.png.png',
  './assets/jump1.png.png',
  './assets/jump2.png.png',
  './assets/jump3.png.png',
  './assets/jump4.png.png',
  './assets/jump5.png.png',
  './assets/jump6.png.png',
  './assets/roll1.png.png',
  './assets/roll2.png.png',
  './assets/roll3.png.png',
  './assets/roll4.png.png',
  './assets/roll5.png.png',
  './assets/roll6.png.png',
  './assets/roll7.png.png',
  './assets/roll8.png.png',
  './assets/dead1.png.png',
  './assets/dead2.png.png',
  './assets/dead3.png.png',
  './assets/dead4.png.png',
  './assets/dead5.png.png',

  // Musik, SFX, dan Voice
  './assets/music_game.mp3',
  './assets/music_menu.mp3',
  './assets/sfx_click.mp3',
  './assets/sfx_hit.mp3',
  './assets/sfx_jump.mp3',
  './assets/sfx_roll.mp3',
  './assets/voice_1000.mp3',
  './assets/voice_1000.oga',
  './assets/voice_more.mp3',
  './assets/voice_more.oga'
];

// Unduh per batch agar tidak membebani koneksi HP saat pertama kali install
async function cacheInBatches(cache, urls, batchSize = 6) {
  for (let i = 0; i < urls.length; i += batchSize) {
    const batch = urls.slice(i, i + batchSize);
    await Promise.allSettled(
      batch.map(async (url) => {
        try {
          const res = await fetch(new Request(url, { cache: 'reload' }));
          if (res.ok && res.status === 200) {
            await cache.put(url, res);
          } else {
            console.warn(`[SW] Dilewati (HTTP ${res.status}):`, url);
          }
        } catch (err) {
          console.warn('[SW] Dilewati (error jaringan):', url, err);
        }
      })
    );
  }
}

// Layani HTTP Range request untuk audio offline (.mp3 / .oga)
async function createRangeResponse(request, cachedResponse) {
  try {
    const rangeHeader = request.headers.get('range');
    if (!rangeHeader) return cachedResponse;

    const match = /bytes=(\d*)-(\d*)/.exec(rangeHeader);
    if (!match) return cachedResponse;

    const buffer = await cachedResponse.arrayBuffer();
    const total = buffer.byteLength;

    let start;
    let end;
    if (match[1] === '' && match[2] !== '') {
      const suffix = Number(match[2]);
      start = Math.max(0, total - suffix);
      end = total - 1;
    } else {
      start = match[1] ? Number(match[1]) : 0;
      end = match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
    }

    if (start >= total || start > end) {
      return new Response(null, {
        status: 416,
        headers: { 'Content-Range': `bytes */${total}` }
      });
    }

    const chunk = buffer.slice(start, end + 1);
    const headers = new Headers(cachedResponse.headers);
    headers.set('Content-Range', `bytes ${start}-${end}/${total}`);
    headers.set('Content-Length', String(chunk.byteLength));
    headers.set('Accept-Ranges', 'bytes');

    return new Response(chunk, {
      status: 206,
      statusText: 'Partial Content',
      headers
    });
  } catch {
    return cachedResponse;
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      await cacheInBatches(cache, [...CORE_ASSETS, ...GAME_ASSETS], 6);
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith('/sw.js')) return;

  // Permintaan Range (audio MP3 / OGA)
  if (request.headers.has('range')) {
    event.respondWith(
      (async () => {
        const cached = await caches.match(request.url);
        if (cached) return createRangeResponse(request, cached);
        return fetch(request);
      })()
    );
    return;
  }

  // Halaman utama: coba jaringan dulu agar update terbaru masuk, fallback ke cache saat offline
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const fresh = await fetch(request);
          if (fresh && fresh.ok && fresh.status === 200 && !fresh.redirected) {
            const cache = await caches.open(CACHE_NAME);
            cache.put('./index.html', fresh.clone());
          }
          return fresh;
        } catch {
          const cache = await caches.open(CACHE_NAME);
          return (
            (await cache.match('./index.html')) ||
            (await cache.match('./')) ||
            (await cache.match(request, { ignoreSearch: true })) ||
            new Response('Game belum tersimpan untuk mode offline.', {
              status: 503,
              headers: { 'Content-Type': 'text/plain; charset=utf-8' }
            })
          );
        }
      })()
    );
    return;
  }

  // Aset statis: ambil dari cache dulu agar cepat & hemat kuota
  event.respondWith(
    (async () => {
      const cached = await caches.match(request, { ignoreSearch: true });
      if (cached) return cached;

      try {
        const networkRes = await fetch(request);
        if (networkRes && networkRes.ok && networkRes.status === 200) {
          const cache = await caches.open(CACHE_NAME);
          cache.put(request, networkRes.clone());
        }
        return networkRes;
      } catch {
        return new Response('', { status: 504, statusText: 'Offline' });
      }
    })()
  );
});
