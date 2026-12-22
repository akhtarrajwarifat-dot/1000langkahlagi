const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

// Ukuran dunia game (tetap). Resolusi gambar menyesuaikan.
const W = 800;
const H = 450;
const FORCE_1080 = true; // true = selalu 1920x1080, false = ikut ukuran layar
const SMOOTH = true;     // true = halus & HD, false = kotak-kotak tajam ala pixel art

function resizeCanvas() {
  let bw, bh;
  if (FORCE_1080) {
    bw = 1920;
    bh = 1080;
  } else {
    const dpr = window.devicePixelRatio || 1;
    const cw = canvas.clientWidth;
    const ch = canvas.clientHeight;
    if (!cw || !ch) return;
    bw = Math.round(cw * dpr);
    bh = Math.round(ch * dpr);
  }
  if (canvas.width !== bw || canvas.height !== bh) {
    canvas.width = bw;
    canvas.height = bh;
  }
  ctx.setTransform(bw / W, 0, 0, bh / H, 0, 0);
  ctx.imageSmoothingEnabled = SMOOTH;
  ctx.imageSmoothingQuality = "high";
}

// ---------- PENGATURAN ----------
const ROAD_Y = H - 62;   // bagian atas jalan (batas langit)
const GROUND_Y = H - 24; // posisi kaki karakter & dasar obstacle
const GRAVITY = 0.7;
const JUMP_POWER = -13;
const PCX = 83;          // posisi tengah karakter (sumbu X)
const DEBUG = false;     // true = tampilkan kotak hitbox

const LOGO_H = 60;       // tinggi logo di pojok kiri atas saat bermain

// Jumlah frame tiap animasi karakter
const PLAYER_SETS = { run: 8, jump: 6, roll: 8, dead: 5 };

// Animasi karakter
const RUN_DRAW_H = 84;      // tinggi gambar run1 di dalam game (frame lain mengikuti skalanya)
const SPRITE_Y_OFFSET = 0;  // geser gambar karakter ke bawah (+) atau atas (-)
const RUN_ANIM = 0.025;     // makin besar, ayunan kaki makin cepat

// Skala tiap set gambar (tiap sheet dibuat terpisah, jadi ukuran karakternya bisa beda)
const SET_SCALE = { run: 1, jump: 1, roll: 1.45, dead: 1 };

// Guling (tekan ↓ sekali)
const ROLL_FPS = 12;     // kecepatan animasi guling (makin kecil = guling makin lama)
const ROLL_LOW_FROM = 1; // hitbox rendah mulai frame guling ke-2 ...
const ROLL_LOW_TO = 5;   // ... sampai frame ke-6 (hitungan dari 0)
const ROLL_TICKS = (PLAYER_SETS.roll * 60) / ROLL_FPS;

// Musik: pengali volume sesuai kondisi game
const MUSIC_MULT = { ready: 0.6, playing: 1, over: 0.3 };

// Background & gedung
const BG_SPEED = 0.1;       // kecepatan background
const BG_MIRROR = true;     // balik selang-seling supaya sambungan mulus
const BUILDING_H = 190;     // tinggi gedung
const BUILDING_GAP = 1200;  // jarak antar gedung (makin besar = makin jarang)
const BUILDING_SPEED = 0.3; // kecepatan gedung

// Ukuran hitbox karakter (area tabrakan, tidak terkait ukuran gambar)
const STAND = { w: 26, h: 70 };
const DUCK = { w: 40, h: 44 };

// Obstacle tanah: h = tinggi gambar, hit = ukuran hitbox
const GROUND_OBS = [
  { key: "obstacle1", h: 50, hit: { w: 40, h: 44 } },
  { key: "obstacle2", h: 56, hit: { w: 60, h: 48 } },
  { key: "obstacle3", h: 46, hit: { w: 30, h: 40 } },
];

// Obstacle terbang
const FLY = { h: 40, hit: { w: 44, h: 22 } };
const FLY_LIFTS = [48, 100]; // 48 = rendah (harus berguling), 100 = tinggi
const FLY_START_SCORE = 150;
const FLY_CHANCE = 0.3;

// Daftar gedung yang bergantian
const BUILDINGS = [
  { key: "building", h: BUILDING_H },
  { key: "building2", h: BUILDING_H },
  { key: "building3", h: BUILDING_H },
];

// ---------- ASSET ----------
const PLAYER_FRAMES = [];
for (const [k, n] of Object.entries(PLAYER_SETS)) {
  for (let i = 1; i <= n; i++) PLAYER_FRAMES.push(k + i);
}

const NAMES = [
  ...PLAYER_FRAMES,
  "obstacle1", "obstacle2", "obstacle3",
  "fly1", "fly2",
  "road", "background",
  "building", "building2", "building3",
  "logo",
];
const IMG = {};

// coba "nama.png" dulu, kalau gagal coba "nama.png.png"
function loadImg(n) {
  const img = new Image();
  let retried = false;
  img.onerror = () => {
    if (!retried) {
      retried = true;
      img.src = `assets/${n}.png.png`;
    }
  };
  img.src = `assets/${n}.png`;
  return img;
}
NAMES.forEach((n) => (IMG[n] = loadImg(n)));

const ok = (img) => img && img.complete && img.naturalWidth > 0;
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

function sprite(name, cx, bottom, h, fb) {
  const img = IMG[name];
  if (ok(img)) {
    const w = (h * img.naturalWidth) / img.naturalHeight;
    ctx.drawImage(img, Math.round(cx - w / 2), Math.round(bottom - h), Math.round(w), Math.round(h));
    return true;
  }
  if (fb) {
    ctx.fillStyle = fb.color;
    ctx.fillRect(cx - fb.w / 2, bottom - h, fb.w, h);
  }
  return false;
}

function tileRow(name, y, h, scroll, mirror) {
  const img = IMG[name];
  if (!ok(img)) return false;
  const w = Math.max(1, Math.round((h * img.naturalWidth) / img.naturalHeight));
  const k0 = Math.floor(scroll / w);
  const off = scroll - k0 * w;
  for (let i = 0; -off + i * w < W; i++) {
    const x = Math.round(-off + i * w);
    if (mirror && (k0 + i) % 2 !== 0) {
      ctx.save();
      ctx.translate(x + w, y);
      ctx.scale(-1, 1);
      ctx.drawImage(img, 0, 0, w, h);
      ctx.restore();
    } else {
      ctx.drawImage(img, x, y, w, h);
    }
  }
  return true;
}

// ---------- STATE ----------
// ready = layar menu awal | playing = main | over = game over
let state = "ready";
let settingsOpen = false; // panel pengaturan terbuka (game berhenti sementara kalau sedang main)
let interacted = false;   // pemain sudah menyentuh/menekan sesuatu (syarat browser untuk memutar musik)

let score = 0;
let speed = 6;
let frame = 0;
let far = 0;
let highScore = 0;
try { highScore = Number(localStorage.getItem("dinoHigh")) || 0; } catch (e) {}

let obstacles = [];
let distSinceSpawn = 0;
let nextGap = 400;

let bldgs = [];
let lastBuildingKey = null;

// penghitung waktu animasi karakter (satuan: 1 = satu frame di layar 60 Hz)
let runPhase = 0;       // posisi siklus lari
let airT = 0;           // lama di udara sejak lompat
let landT = 0;          // sisa waktu pose mendarat
let deadT = 0;          // lama sejak game over
let rollT = -1;         // lama berguling (-1 = sedang tidak berguling)
let rollQueued = false; // ↓ ditekan di udara: jatuh cepat lalu berguling saat mendarat

const player = {
  x: PCX - STAND.w / 2, y: GROUND_Y - STAND.h, w: STAND.w, h: STAND.h,
  vy: 0, onGround: true, ducking: false,
};

// ---------- KONTROL ----------
function resetGame() {
  score = 0;
  speed = 6;
  frame = 0;
  obstacles = [];
  distSinceSpawn = 0;
  nextGap = 400;
  runPhase = 0;
  airT = 0;
  landT = 0;
  deadT = 0;
  rollT = -1;
  rollQueued = false;
  player.w = STAND.w;
  player.h = STAND.h;
  player.y = GROUND_Y - player.h;
  player.vy = 0;
  player.onGround = true;
  player.ducking = false;
  state = "playing";
}

function jump() {
  interacted = true;
  if (settingsOpen) return;
  if (state !== "playing") {
    // tunggu animasi tersandung sebentar supaya tidak langsung restart tanpa sengaja
    if (state === "over" && deadT < 30) return;
    resetGame();
    return;
  }
  if (player.onGround) {
    player.vy = JUMP_POWER;
    player.onGround = false;
    airT = 0;
    landT = 0;
    rollT = -1; // lompat membatalkan guling
  }
}

function duck() {
  interacted = true;
  if (settingsOpen || state !== "playing") return;
  if (player.onGround) {
    if (rollT < 0) rollT = 0; // mulai berguling
  } else {
    rollQueued = true; // di udara: jatuh cepat, lalu langsung berguling saat mendarat
  }
}

window.addEventListener("pointerdown", () => (interacted = true), { passive: true });
window.addEventListener("keydown", () => (interacted = true));

document.addEventListener("keydown", (e) => {
  // saat pengaturan terbuka, tombol game tidak aktif (Esc menutup panel)
  if (settingsOpen) {
    if (e.code === "Escape") closeSettings();
    return;
  }
  if (e.code === "Space" || e.code === "ArrowUp") {
    e.preventDefault();
    if (!e.repeat) jump();
  }
  if (e.code === "ArrowDown") {
    e.preventDefault();
    if (!e.repeat) duck();
  }
});
canvas.addEventListener("pointerdown", jump);

const duckBtn = document.getElementById("duckBtn");
duckBtn.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  duck();
});

// ---------- OBSTACLE ----------
function spawnObstacle() {
  if (score > FLY_START_SCORE && Math.random() < FLY_CHANCE) {
    const lift = pick(FLY_LIFTS);
    obstacles.push({
      x: W + 20,
      y: GROUND_Y - lift - FLY.hit.h,
      w: FLY.hit.w,
      h: FLY.hit.h,
      fly: true,
    });
    return;
  }
  const d = pick(GROUND_OBS);
  obstacles.push({ x: W + 20, y: GROUND_Y - d.hit.h, w: d.hit.w, h: d.hit.h, def: d });
}

function hit(a, b) {
  const pad = 4;
  return (
    a.x + pad < b.x + b.w &&
    a.x + a.w - pad > b.x &&
    a.y + pad < b.y + b.h &&
    a.y + a.h > b.y
  );
}

// ---------- GEDUNG ----------
function updateBuildings(delta) {
  bldgs.forEach((b) => (b.x -= delta * BUILDING_SPEED));
  bldgs = bldgs.filter((b) => b.x + b.w > -10);

  const avail = BUILDINGS.filter((d) => ok(IMG[d.key]));
  if (avail.length === 0) return;

  const last = bldgs[bldgs.length - 1];
  const nextX = last ? last.x + last.w + last.gap : W + 20;
  if (nextX > W + 20) return;

  let choices = avail.filter((d) => d.key !== lastBuildingKey);
  if (choices.length === 0) choices = avail;
  const def = pick(choices);
  lastBuildingKey = def.key;

  const img = IMG[def.key];
  bldgs.push({
    key: def.key,
    h: def.h,
    w: Math.round((def.h * img.naturalWidth) / img.naturalHeight),
    x: Math.max(nextX, W + 20),
    gap: BUILDING_GAP * (0.8 + Math.random() * 0.6),
  });
}

function drawBuildings() {
  bldgs.forEach((b) => {
    ctx.drawImage(IMG[b.key], Math.round(b.x), ROAD_Y + 4 - b.h, b.w, b.h);
  });
}

// ---------- UPDATE ----------
function update(dt) {
  // dt = 1 artinya satu frame di layar 60 Hz
  const delta = (state === "playing" ? speed : 0.5) * dt;
  far += delta;
  updateBuildings(delta);

  if (state === "over") deadT += dt;
  if (state !== "playing") return;

  frame += dt;
  speed = Math.min(14, 6 + score / 200);
  score += speed * 0.03 * dt;

  // guling: berjalan sampai selesai, hitbox rendah hanya di bagian tengah
  if (rollT >= 0) {
    rollT += dt;
    if (rollT >= ROLL_TICKS) rollT = -1;
  }
  const rf = rollT >= 0 ? Math.floor((rollT * ROLL_FPS) / 60) : -1;
  const low = rf >= ROLL_LOW_FROM && rf <= ROLL_LOW_TO;
  player.ducking = low;

  // ukuran hitbox ikut berubah, posisi kaki dipertahankan
  const box = low ? DUCK : STAND;
  const feet = player.y + player.h;
  player.w = box.w;
  player.h = box.h;
  player.x = PCX - player.w / 2;
  player.y = feet - player.h;
  if (player.onGround) player.y = GROUND_Y - player.h;

  // fisika (↓ di udara = jatuh lebih cepat)
  player.vy += (rollQueued && !player.onGround ? GRAVITY * 3 : GRAVITY) * dt;
  player.y += player.vy * dt;
  if (player.y >= GROUND_Y - player.h) {
    player.y = GROUND_Y - player.h;
    player.vy = 0;
    if (!player.onGround) {
      if (rollQueued) {
        rollQueued = false;
        rollT = 0; // langsung berguling saat mendarat
        landT = 0;
      } else {
        landT = 7; // pose mendarat sebentar
      }
    }
    player.onGround = true;
  }

  if (!player.onGround) airT += dt;
  if (landT > 0) landT -= dt;
  if (player.onGround) runPhase += dt * speed * RUN_ANIM;

  // munculkan obstacle
  distSinceSpawn += speed * dt;
  if (distSinceSpawn >= nextGap) {
    spawnObstacle();
    distSinceSpawn = 0;
    nextGap = 350 + Math.random() * 350 + speed * 20;
  }

  // gerak + tabrakan
  obstacles.forEach((o) => (o.x -= speed * dt));
  obstacles = obstacles.filter((o) => o.x + o.w > -10);

  for (const o of obstacles) {
    if (hit(player, o)) {
      state = "over";
      deadT = 0;
      rollT = -1;
      rollQueued = false;
      player.ducking = false;
      player.y = GROUND_Y - player.h;
      const sc = Math.floor(score);
      if (sc > highScore) {
        highScore = sc;
        try { localStorage.setItem("dinoHigh", sc); } catch (e) {}
      }
      break;
    }
  }
}

// ---------- GAMBAR ----------
function drawBackground() {
  ctx.fillStyle = "#a8dcf5";
  ctx.fillRect(0, 0, W, ROAD_Y + 10);

  tileRow("background", 0, ROAD_Y + 10, far * BG_SPEED, BG_MIRROR);

  drawBuildings();

  if (!tileRow("road", ROAD_Y, H - ROAD_Y, far, false)) {
    ctx.fillStyle = "#555";
    ctx.fillRect(0, ROAD_Y, W, H - ROAD_Y);
    ctx.fillStyle = "#ddd";
    for (let x = -(far % 80); x < W; x += 80) ctx.fillRect(x, ROAD_Y + 30, 40, 3);
  }
}

function drawObstacle(o) {
  if (o.fly) {
    let name = Math.floor(frame / 8) % 2 === 0 ? "fly1" : "fly2";
    if (!ok(IMG[name])) name = "fly1";
    const midY = o.y + o.h / 2;
    sprite(name, o.x + o.w / 2, midY + FLY.h / 2, FLY.h, { w: o.w, color: "#6d4c41" });
    return;
  }
  const d = o.def;
  sprite(d.key, o.x + o.w / 2, GROUND_Y, d.h, { w: o.w, color: "#a1662f" });
}

// pilih frame karakter sesuai kondisi
function playerFrame() {
  if (state === "over") {
    if (deadT < 6) return "dead1";
    if (deadT < 14) return "dead2";
    if (deadT < 26) return "dead3";
    if (deadT < 46) return "dead4";
    return "dead5";
  }
  if (state === "ready") return "run1";

  if (rollT >= 0 && player.onGround) {
    const f = Math.min(PLAYER_SETS.roll - 1, Math.floor((rollT * ROLL_FPS) / 60));
    return "roll" + (f + 1);
  }
  if (!player.onGround) {
    if (airT < 3) return "jump1"; // bersiap
    if (airT < 6) return "jump2"; // menolak tanah
    if (player.vy < -3) return "jump3"; // naik
    if (player.vy < 3) return "jump4";  // puncak
    return "jump5";                     // turun
  }
  if (landT > 0) return "jump6"; // mendarat
  return "run" + (1 + (Math.floor(runPhase) % PLAYER_SETS.run));
}

function drawPlayer() {
  const bottom = player.y + player.h + SPRITE_Y_OFFSET;
  let name = playerFrame();
  if (!ok(IMG[name])) name = "run1"; // frame belum ada: pakai run1
  const img = IMG[name];
  const ref = IMG.run1;

  if (ok(img) && ok(ref)) {
    // semua frame memakai skala yang sama (acuan: tinggi run1) dikali skala set-nya
    const set = name.replace(/\d+$/, "");
    const s = (RUN_DRAW_H / ref.naturalHeight) * (SET_SCALE[set] || 1);
    const w = img.naturalWidth * s;
    const h = img.naturalHeight * s;
    ctx.drawImage(img, Math.round(PCX - w / 2), Math.round(bottom - h), Math.round(w), Math.round(h));
  } else {
    ctx.fillStyle = "#4caf50";
    ctx.fillRect(PCX - player.w / 2, player.y, player.w, player.h);
  }
}

function drawHUD() {
  if (state === "ready") return; // layar menu punya tampilannya sendiri

  // logo kampanye di pojok kiri atas
  const logo = IMG.logo;
  if (ok(logo)) {
    const lw = (LOGO_H * logo.naturalWidth) / logo.naturalHeight;
    ctx.drawImage(logo, 16, 12, lw, LOGO_H);
  }

  // skor (digeser ke kiri supaya tidak tertutup tombol pengaturan)
  ctx.fillStyle = "#2f4f1f";
  ctx.font = "bold 20px monospace";
  ctx.textAlign = "right";
  const pad = (n) => String(n).padStart(5, "0");
  ctx.fillText(`HI ${pad(highScore)}   ${pad(Math.floor(score))}`, W - 84, 30);

  ctx.textAlign = "center";
  if (state === "over") {
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.fillRect(W / 2 - 270, 70, 540, 112);

    ctx.fillStyle = "#2f4f1f";
    ctx.font = "bold 30px sans-serif";
    ctx.fillText("Wah, Gapapa.", W / 2, 108);
    ctx.fillText("Ayo coba 1000 langkah lagi!!", W / 2, 146);

    ctx.font = "16px sans-serif";
    ctx.fillText("Tekan SPASI atau tap untuk main lagi", W / 2, 172);
  }
}

function draw() {
  drawBackground();
  obstacles.forEach(drawObstacle);
  drawPlayer();
  drawHUD();

  if (DEBUG) {
    ctx.strokeStyle = "red";
    ctx.lineWidth = 1;
    ctx.strokeRect(player.x, player.y, player.w, player.h);
    obstacles.forEach((o) => ctx.strokeRect(o.x, o.y, o.w, o.h));
  }
}

// ---------- FULLSCREEN ----------
const wrap = document.getElementById("wrap");
const fsBtn = document.getElementById("fsBtn");

function toggleFullscreen() {
  if (document.fullscreenElement) {
    document.exitFullscreen();
  } else if (wrap.requestFullscreen) {
    wrap.requestFullscreen();
  } else if (wrap.webkitRequestFullscreen) {
    wrap.webkitRequestFullscreen();
  } else {
    alert("Browser ini tidak mendukung fullscreen. Coba pakai Chrome.");
  }
}

fsBtn.addEventListener("click", () => {
  toggleFullscreen();
  fsBtn.blur();
});
document.addEventListener("keydown", (e) => {
  if (e.code === "KeyF" && !e.repeat) toggleFullscreen();
});

// ---------- GAMEPAD ----------
// X (PlayStation) / A (Xbox) = lompat, O (PlayStation) / B (Xbox) = berguling,
// Start/Options = buka-tutup pengaturan
let padJumpHeld = false;
let padDuckHeld = false;
let padStartHeld = false;

function pollGamepad() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  let jumpNow = false;
  let duckNow = false;
  let startNow = false;

  for (const p of pads) {
    if (!p) continue;
    if (p.buttons[0] && p.buttons[0].pressed) jumpNow = true;   // X / A
    if (p.buttons[12] && p.buttons[12].pressed) jumpNow = true; // D-pad atas
    if (p.buttons[1] && p.buttons[1].pressed) duckNow = true;   // O / B
    if (p.buttons[13] && p.buttons[13].pressed) duckNow = true; // D-pad bawah
    if (p.buttons[9] && p.buttons[9].pressed) startNow = true;  // Start / Options
  }

  if (jumpNow && !padJumpHeld) jump();
  padJumpHeld = jumpNow;

  if (duckNow && !padDuckHeld) duck();
  padDuckHeld = duckNow;

  if (startNow && !padStartHeld) toggleSettings();
  padStartHeld = startNow;
}

// ---------- MUSIK ----------
const music = new Audio("assets/music.mp3");
music.loop = true;
music.preload = "auto";

// kalau file ternyata bernama music.mp3.mp3, coba itu; kalau tetap gagal, musik dilewati
let musicRetried = false;
let musicBroken = false;
music.addEventListener("error", () => {
  if (!musicRetried) {
    musicRetried = true;
    music.src = "assets/music.mp3.mp3";
  } else {
    musicBroken = true;
  }
});

let musicOn = true;
let userVol = 0.5;
try {
  musicOn = localStorage.getItem("dinoMusic") !== "0";
  const v = localStorage.getItem("dinoVol");
  if (v !== null && !isNaN(Number(v))) userVol = Math.max(0, Math.min(1, Number(v)));
} catch (e) {}

let musicVol = 0;
let musicTry = 0;

function updateMusic(dt) {
  if (musicBroken) return;
  const wantPlay = interacted && musicOn;
  const target = wantPlay ? userVol * (MUSIC_MULT[state] || 1) : 0;

  // naik/turun volume secara halus
  musicVol += (target - musicVol) * Math.min(1, 0.08 * dt);
  music.volume = Math.max(0, Math.min(1, musicVol));

  if (wantPlay && music.paused) {
    musicTry -= dt;
    if (musicTry <= 0) {
      musicTry = 30; // kalau diblokir browser, coba lagi tiap setengah detik
      music.play().catch(() => {});
    }
  } else if (!wantPlay && !music.paused && musicVol < 0.01) {
    music.pause();
  }
}

// ---------- MENU & PENGATURAN ----------
const menuEl = document.getElementById("menu");
const menuHiEl = document.getElementById("menuHi");
const settingsEl = document.getElementById("settings");
const gearBtn = document.getElementById("gearBtn");
const gearImg = document.getElementById("gearImg");
const playBtn = document.getElementById("playBtn");
const startImg = document.getElementById("startImg");
const closeSettingsBtn = document.getElementById("closeSettingsBtn");
const toMenuBtn = document.getElementById("toMenuBtn");
const setFsBtn = document.getElementById("setFsBtn");
const resetHiBtn = document.getElementById("resetHiBtn");
const musicToggle = document.getElementById("musicToggle");
const musicVolEl = document.getElementById("musicVol");
const menuLogo = document.getElementById("menuLogo");

// memuat gambar dengan beberapa kemungkinan nama file (misalnya .png atau .png.png)
function loadFirst(urls, onOk) {
  let i = 0;
  const probe = new Image();
  probe.onload = () => onOk(urls[i]);
  probe.onerror = () => {
    if (++i < urls.length) probe.src = urls[i];
  };
  probe.src = urls[0];
}

loadFirst(["assets/logo.png", "assets/logo.png.png"], (u) => {
  menuLogo.src = u;
  menuLogo.style.display = "block";
});
loadFirst(["assets/btn_start.png", "assets/btn_start.png.png"], (u) => {
  startImg.src = u;
  playBtn.classList.add("has-img");
});
loadFirst(["assets/btn_gear.png", "assets/btn_gear.png.png"], (u) => {
  gearImg.src = u;
  gearBtn.classList.add("has-img");
});
loadFirst(
  [
    "assets/menu_bg.jpg",
    "assets/menu_bg.jpg.jpg",
    "assets/menu_bg.jpeg",
    "assets/menu_bg.png",
    "assets/menu_bg.png.png",
  ],
  (u) => {
    menuEl.style.backgroundImage = `url("${u}")`;
  }
);

function openSettings() {
  interacted = true;
  settingsOpen = true;
}
function closeSettings() {
  settingsOpen = false;
}
function toggleSettings() {
  if (settingsOpen) closeSettings();
  else openSettings();
}
function goMenu() {
  resetGame();
  state = "ready";
  settingsOpen = false;
}

function press(btn, fn) {
  btn.addEventListener("click", () => {
    fn();
    btn.blur();
  });
}
press(gearBtn, toggleSettings);
press(playBtn, () => {
  interacted = true;
  resetGame();
});
press(closeSettingsBtn, closeSettings);
press(toMenuBtn, goMenu);
press(setFsBtn, toggleFullscreen);

// musik: saklar, volume, dan tombol M
musicToggle.checked = musicOn;
musicVolEl.value = String(Math.round(userVol * 100));

function saveMusicPrefs() {
  try {
    localStorage.setItem("dinoMusic", musicOn ? "1" : "0");
    localStorage.setItem("dinoVol", String(userVol));
  } catch (e) {}
}
musicToggle.addEventListener("change", () => {
  musicOn = musicToggle.checked;
  interacted = true;
  saveMusicPrefs();
});
musicVolEl.addEventListener("input", () => {
  userVol = Number(musicVolEl.value) / 100;
  interacted = true;
  saveMusicPrefs();
});
document.addEventListener("keydown", (e) => {
  if (e.code === "KeyM" && !e.repeat) {
    musicOn = !musicOn;
    musicToggle.checked = musicOn;
    saveMusicPrefs();
  }
});

// reset skor tertinggi (dua kali tap supaya tidak terhapus tidak sengaja)
let resetArmed = false;
let resetTimer = null;
resetHiBtn.addEventListener("click", () => {
  clearTimeout(resetTimer);
  if (!resetArmed) {
    resetArmed = true;
    resetHiBtn.textContent = "Yakin? Tap lagi";
    resetTimer = setTimeout(() => {
      resetArmed = false;
      resetHiBtn.textContent = "Reset";
    }, 3000);
  } else {
    resetArmed = false;
    highScore = 0;
    try { localStorage.removeItem("dinoHigh"); } catch (e) {}
    resetHiBtn.textContent = "Sudah direset";
    resetTimer = setTimeout(() => (resetHiBtn.textContent = "Reset"), 1500);
  }
  resetHiBtn.blur();
});

// sinkronkan tampilan menu/pengaturan dengan kondisi game
let lastHi = -1;
function syncUI() {
  menuEl.style.display = state === "ready" && !settingsOpen ? "block" : "none";
  settingsEl.style.display = settingsOpen ? "flex" : "none";
  toMenuBtn.style.display = state === "ready" ? "none" : "";
  if (highScore !== lastHi) {
    lastHi = highScore;
    menuHiEl.textContent = "Skor tertinggi: " + String(highScore).padStart(5, "0");
  }
}
// ---------- LOOP (selalu di paling bawah) ----------
let lastTime = performance.now();

function loop(now) {
  now = now || performance.now();
  const dt = Math.min(3, (now - lastTime) / (1000 / 60));
  lastTime = now;

  try {
    pollGamepad();
    resizeCanvas();
    // game berhenti sementara kalau pengaturan dibuka saat sedang main
    if (!(settingsOpen && state === "playing")) update(dt);
    updateMusic(dt);
    syncUI();
    draw();
  } catch (err) {
    console.error(err);
  }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
