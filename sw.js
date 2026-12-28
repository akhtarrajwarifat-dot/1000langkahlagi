// Service worker "1000 Langkah Lagi": membuat game bisa dimainkan tanpa internet.
//
// NAIKKAN angka VERSION ("v1" -> "v2", dst) setiap kali kamu mengganti atau menghapus file di
// folder assets (misalnya mengganti ikon), supaya perangkat pemain membersihkan simpanan lamanya.
const VERSION = "v1";
const CACHE = "1000langkah-" + VERSION;

// file inti: harus ada, kalau tidak pemasangan dibatalkan
const CORE = ["./", "index.html", "style.css", "game.js"];

// file lain yang ikut disimpan kalau ada (yang tidak ada dilewati begitu saja)
const EXTRA = ["app.css", "manifest.json"];
const ICONS = [
  "assets/icons/icon-192.png",
  "assets/icons/icon-512.png",
  "assets/icons/icon-maskable-512.png",
  "assets/icons/apple-touch-icon.png",
];

// daftar aset game (nama sama dengan di game.js). Varian ".png.png" dan sejenisnya ikut dicoba
// karena Windows kadang menggandakan ekstensi; yang tidak ada dilewati.
const imageNames = [];
const sets = { run: 8, jump: 6, roll: 8, dead: 5 };
for (const [k, n] of Object.entries(sets)) {
  for (let i = 1; i <= n; i++) imageNames.push(k + i);
}
imageNames.push(
  "obstacle1", "obstacle2", "obstacle3", "fly1", "fly2", "road", "background",
  "building", "building2", "building3", "logo",
  "btn_start", "btn_gear", "btn_up", "btn_down", "btn_yes", "btn_no",
  "dialog_exit", "menu_info"
);
const audioNames = [
  "sfx_click", "sfx_jump", "sfx_roll", "sfx_step", "sfx_hit",
  "voice_1000", "voice_more", "music_menu", "music_game", "music",
];

const MEDIA = [];
imageNames.forEach((n) => MEDIA.push(`assets/${n}.png`, `assets/${n}.png.png`));
["jpg", "jpg.jpg", "jpeg", "png", "png.png"].forEach((e) => MEDIA.push(`assets/menu_bg.${e}`));
audioNames.forEach((n) =>
  MEDIA.push(`assets/${n}.mp3`, `assets/${n}.mp3.mp3`, `assets/${n}.wav`, `assets/${n}.wav.wav`)
);

// ---------- PASANG ----------
self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await cache.addAll(CORE.map((u) => new Request(u, { cache: "reload" })));
      await Promise.allSettled(
        [...EXTRA, ...ICONS, ...MEDIA].map((u) => cache.add(new Request(u, { cache: "reload" })))
      );
      await self.skipWaiting();
    })()
  );
});

// ---------- AKTIFKAN: buang simpanan versi lama ----------
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => k.startsWith("1000langkah-") && k !== CACHE).map((k) => caches.delete(k))
      );
      await self.clients.claim();
    })()
  );
});

// ---------- STRATEGI PENGAMBILAN FILE ----------

// kode (html, js, css, json): ambil dari internet dulu supaya selalu versi terbaru;
// kalau offline atau lambat (lebih dari 4 detik), pakai simpanan
async function networkFirst(req) {
  const cache = await caches.open(CACHE);
  try {
    const res = await Promise.race([
      fetch(req),
      new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 4000)),
    ]);
    if (res && res.ok) cache.put(req, res.clone());
    return res;
  } catch (e) {
    const cached = await cache.match(req);
    if (cached) return cached;
    if (req.mode === "navigate") {
      const home = (await cache.match("index.html")) || (await cache.match("./"));
      if (home) return home;
    }
    return new Response("Sedang offline", { status: 503, statusText: "Offline" });
  }
}

// gambar & suara: tampilkan simpanan langsung (cepat), lalu perbarui diam-diam di belakang layar
async function staleWhileRevalidate(event) {
  const req = event.request;
  const cache = await caches.open(CACHE);
  const cached = await cache.match(req);
  const refresh = fetch(req)
    .then((res) => {
      if (res && res.ok) cache.put(req, res.clone());
      return res;
    })
    .catch(() => null);
  if (cached) {
    event.waitUntil(refresh);
    return cached;
  }
  const res = await refresh;
  return res || new Response("", { status: 504, statusText: "Offline" });
}

// musik diminta potong-potong ("Range") oleh pemutar audio, jadi harus dilayani dari simpanan secara khusus
const warming = new Set();
async function rangeFromCache(event) {
  const req = event.request;
  const cache = await caches.open(CACHE);
  const cached = await cache.match(req.url);

  if (!cached) {
    // belum tersimpan: ambil langsung dari internet, dan simpan utuh di belakang layar
    if (!warming.has(req.url)) {
      warming.add(req.url);
      event.waitUntil(
        cache.add(new Request(req.url)).catch(() => {}).finally(() => warming.delete(req.url))
      );
    }
    return fetch(req);
  }

  const buf = await cached.arrayBuffer();
  const size = buf.byteLength;
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.get("range") || "");
  if (!m) return cached;

  let start = m[1] ? parseInt(m[1], 10) : 0;
  let end = m[2] ? parseInt(m[2], 10) : size - 1;
  if (!m[1] && m[2]) {
    start = Math.max(0, size - parseInt(m[2], 10)); // "ambil N byte terakhir"
    end = size - 1;
  }
  end = Math.min(end, size - 1);
  if (start > end) {
    return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
  }
  return new Response(buf.slice(start, end + 1), {
    status: 206,
    statusText: "Partial Content",
    headers: {
      "Content-Type": cached.headers.get("Content-Type") || "audio/mpeg",
      "Content-Length": String(end - start + 1),
      "Content-Range": `bytes ${start}-${end}/${size}`,
      "Accept-Ranges": "bytes",
    },
  });
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // hanya file milik game sendiri

  if (req.headers.has("range")) {
    event.respondWith(rangeFromCache(event));
    return;
  }
  const isCode =
    req.mode === "navigate" ||
    url.pathname.endsWith("/") ||
    /\.(?:html|js|css|json)$/i.test(url.pathname);
  event.respondWith(isCode ? networkFirst(req) : staleWhileRevalidate(event));
});
