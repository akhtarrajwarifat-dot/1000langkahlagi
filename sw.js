const CACHE_NAME = '1000-langkah-v1';

// Daftarkan SEMUA file yang dibutuhkan game agar bisa jalan offline
const ASSETS_TO_CACHE = [
  '/',
  '/index.html',
  '/style.css',       // sesuaikan dengan nama file CSS kamu
  '/game.js',       // sesuaikan dengan nama file JS kamu
  '/manifest.json',
  '/icons/icon-192.png',
  '/icons/icon-512.png'
  // Tambahkan semua gambar background, karakter, audio mp3/wav di sini!
];

// Tahap Install: Simpan semua file ke cache
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(ASSETS_TO_CACHE);
    })
  );
  self.skipWaiting();
});

// Tahap Fetch: Ambil dari cache dulu kalau offline
self.addEventListener('fetch', (event) => {
  event.respondWith(
    caches.match(event.request).then((response) => {
      return response || fetch(event.request);
    })
  );
});

// Tahap Activate: Hapus cache lama jika nanti ada update versi
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      );
    })
  );
});
