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

// Guling (tekan ↓ / ▼ sekali)
const ROLL_FPS = 12;     // kecepatan animasi guling (makin kecil = guling makin lama)
const ROLL_LOW_FROM = 1; // hitbox rendah mulai frame guling ke-2 ...
const ROLL_LOW_TO = 5;   // ... sampai frame ke-6 (hitungan dari 0)
const ROLL_TICKS = (PLAYER_SETS.roll * 60) / ROLL_FPS;

// Pencapaian: suara berbunyi tiap kelipatan skor ini (pertama = "Wah, sudah seribu langkah")
const MILESTONE_STEP = 1000;

// ----- Audio -----
// MUSIK: 1 = volume asli lagu (tidak dikecilkan). Atur lewat slider di Pengaturan.
const MUSIC_GAIN = 1;
// EFEK SUARA: pengali volume SEMUA efek (makin besar, efek makin keras)
const SFX_BOOST = 2;
// dorongan frekuensi tengah-atas (sekitar 3 kHz) dalam dB supaya efek "menembus" musik
// di speaker HP/laptop. 0 = mati, makin besar makin tajam (batas yang enak: sekitar 9)
const SFX_PRESENCE_DB = 6;
const ROUTE_MUSIC = true;         // true = musik lewat mixer (volume iPhone jalan); false = cara lama
const GAME_MUSIC_OVER_MULT = 0.3; // volume musik main saat game over
const MENU_FALLBACK_MULT = 0.6;   // kalau musik menu tidak ada, musik main dipakai dengan volume ini
const SFX_FILES = {
  jump: "sfx_jump", roll: "sfx_roll", step: "sfx_step", hit: "sfx_hit", click: "sfx_click",
  seribu: "voice_1000", lagi: "voice_more",
};
// volume dasar tiap efek: naikkan kalau satu efek masih kurang terdengar
const SFX_BASE_VOL = { jump: 1.2, roll: 1.2, step: 0.7, hit: 1.5, click: 2.2, seribu: 1.6, lagi: 1.6 };
// DUCKING (musik mengecil sebentar saat efek berbunyi): sekarang DIMATIKAN supaya musik tidak dikecilkan.
// Kalau suatu saat ingin menyalakannya untuk satu efek, isi seperti contoh ini:
//   const SFX_DUCK = { hit: [0.5, 0.6] };  // [musik jadi 50%, selama 0,6 detik]
const SFX_DUCK = {};
// KURVA SLIDER VOLUME: 1 = linear (terasa tidak rata), 2 = kuadrat (lebih halus di telinga),
// 3 = lebih halus lagi di volume kecil. Kalau diubah, pengaturan tersimpan otomatis disesuaikan.
const VOL_CURVE = 2;
const volGain = (v) => Math.pow(v, VOL_CURVE);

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

// ---------- ASSET GAMBAR ----------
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
const clamp01 = (v) => Math.max(0, Math.min(1, v));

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
let exitOpen = false;     // dialog "Yakin mau keluar dari game?" terbuka

let score = 0;
let speed = 6;
let frame = 0;
let far = 0;
let nextMilestone = MILESTONE_STEP; // skor berikutnya yang memicu suara pencapaian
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
let lastStepIdx = -1;   // frame lari terakhir (untuk memicu suara langkah)

const player = {
  x: PCX - STAND.w / 2, y: GROUND_Y - STAND.h, w: STAND.w, h: STAND.h,
  vy: 0, onGround: true, ducking: false,
};

// ---------- KONTROL ----------
function resetGame() {
  score = 0;
  speed = 6;
  frame = 0;
  nextMilestone = MILESTONE_STEP;
  obstacles = [];
  distSinceSpawn = 0;
  nextGap = 400;
  runPhase = 0;
  airT = 0;
  landT = 0;
  deadT = 0;
  rollT = -1;
  rollQueued = false;
  lastStepIdx = -1;
  player.w = STAND.w;
  player.h = STAND.h;
  player.y = GROUND_Y - player.h;
  player.vy = 0;
  player.onGround = true;
  player.ducking = false;
  state = "playing";
}

function jump() {
  ensureAudio();
  if (settingsOpen || exitOpen) return;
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
    playSfx("jump");
  }
}

function startRoll() {
  rollT = 0;
  playSfx("roll");
}

function duck() {
  ensureAudio();
  if (settingsOpen || exitOpen || state !== "playing") return;
  if (player.onGround) {
    if (rollT < 0) startRoll();
  } else {
    rollQueued = true; // di udara: jatuh cepat, lalu langsung berguling saat mendarat
  }
}

document.addEventListener("keydown", (e) => {
  // saat dialog keluar atau pengaturan terbuka, tombol game tidak aktif (Esc menutupnya)
  if (exitOpen) {
    if (e.code === "Escape") closeExit();
    return;
  }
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

  // suara pencapaian: "Wah, sudah seribu langkah" di 1000, lalu "Yuk, tambah..." di 2000, 3000, dst
  if (Math.floor(score) >= nextMilestone) {
    playSfx(nextMilestone === MILESTONE_STEP ? "seribu" : "lagi");
    nextMilestone += MILESTONE_STEP;
  }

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
        landT = 0;
        startRoll(); // langsung berguling saat mendarat
      } else {
        landT = 7; // pose mendarat sebentar
        playSfx("step", 1.2, 0.85);
      }
    }
    player.onGround = true;
  }

  if (!player.onGround) airT += dt;
  if (landT > 0) landT -= dt;
  if (player.onGround) runPhase += dt * speed * RUN_ANIM;

  // suara langkah kaki: dua kali per siklus lari (saat kaki menyentuh tanah)
  if (player.onGround && rollT < 0) {
    const idx = Math.floor(runPhase) % PLAYER_SETS.run;
    if (idx !== lastStepIdx) {
      lastStepIdx = idx;
      if (idx === 0 || idx === PLAYER_SETS.run / 2) {
        playSfx("step", 1, 0.95 + Math.random() * 0.1);
      }
    }
  }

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
      playSfx("hit");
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
  ensureAudio();
  playSfx("click");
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

// ---------- PREFERENSI AUDIO ----------
// Posisi slider disimpan sebagai angka 0..1, volume sebenarnya = volGain(posisi).
// Nilai awal disetel setara volume lama (musik 50%, efek 80%) supaya terdengar sama.
let musicOn = true;
let userVol = Math.pow(0.5, 1 / VOL_CURVE);
let sfxOn = true;
let sfxVol = Math.pow(0.8, 1 / VOL_CURVE);
try {
  musicOn = localStorage.getItem("dinoMusic") !== "0";
  sfxOn = localStorage.getItem("dinoSfx") !== "0";

  // simpanan lama memakai skala linear (kurva 1): ubah ke kurva baru supaya volumenya terdengar sama
  const savedCurve = Number(localStorage.getItem("dinoVolCurve")) || 1;
  const ratio = savedCurve / VOL_CURVE;

  const mv = localStorage.getItem("dinoVol");
  if (mv !== null && !isNaN(Number(mv))) userVol = clamp01(Math.pow(clamp01(Number(mv)), ratio));
  const sv = localStorage.getItem("dinoSfxVol");
  if (sv !== null && !isNaN(Number(sv))) sfxVol = clamp01(Math.pow(clamp01(Number(sv)), ratio));
} catch (e) {}

function savePrefs() {
  try {
    localStorage.setItem("dinoMusic", musicOn ? "1" : "0");
    localStorage.setItem("dinoSfx", sfxOn ? "1" : "0");
    localStorage.setItem("dinoVol", String(userVol));
    localStorage.setItem("dinoSfxVol", String(sfxVol));
    localStorage.setItem("dinoVolCurve", String(VOL_CURVE));
  } catch (e) {}
}
savePrefs(); // simpan hasil konversi

// ---------- MIXER & EFEK SUARA (Web Audio API) ----------
const AudioCtx = window.AudioContext || window.webkitAudioContext;
let actx = null;
let sfxBus = null;   // jalur efek suara (dikuatkan + dorongan frekuensi + pembatas puncak)
let musicBus = null; // jalur musik
const SFX = {};

function decode(data) {
  return new Promise((resolve, reject) => {
    const p = actx.decodeAudioData(data, resolve, reject);
    if (p && p.catch) p.catch(reject);
  });
}

async function loadSfx(name, base) {
  const urls = [
    `assets/${base}.mp3`, `assets/${base}.mp3.mp3`,
    `assets/${base}.wav`, `assets/${base}.wav.wav`,
  ];
  for (const url of urls) {
    try {
      const r = await fetch(url);
      if (!r.ok) continue;
      SFX[name] = await decode(await r.arrayBuffer());
      return;
    } catch (e) {}
  }
}

// ducking (default mati karena SFX_DUCK kosong)
let duckLevel = 1; // pengali volume musik saat ini (1 = normal)
let duckDepth = 1;
let duckUntil = 0;

function duckMusic(depth, seconds) {
  const now = performance.now();
  duckDepth = now < duckUntil ? Math.min(duckDepth, depth) : depth;
  duckUntil = Math.max(duckUntil, now + seconds * 1000);
}

function playSfx(name, vol = 1, rate = 1) {
  if (!sfxOn || !actx || !sfxBus || !SFX[name]) return;
  const src = actx.createBufferSource();
  src.buffer = SFX[name];
  src.playbackRate.value = rate;
  const g = actx.createGain();
  g.gain.value = (SFX_BASE_VOL[name] || 1) * volGain(sfxVol) * vol;
  src.connect(g);
  g.connect(sfxBus);
  src.start();

  const d = SFX_DUCK[name];
  if (d) duckMusic(d[0], d[1] || SFX[name].duration + 0.25);
}

// ---------- MUSIK (menu & main, berpindah halus) ----------
function makeTrack(urls) {
  const t = { el: new Audio(), vol: 0, tryT: 0, broken: false, i: 0, gain: null };
  t.el.loop = true;
  t.el.preload = "auto";
  t.el.addEventListener("error", () => {
    if (++t.i < urls.length) t.el.src = urls[t.i];
    else t.broken = true;
  });
  t.el.src = urls[0];
  return t;
}

const menuTrack = makeTrack(["assets/music_menu.mp3", "assets/music_menu.mp3.mp3"]);
const gameTrack = makeTrack([
  "assets/music_game.mp3", "assets/music_game.mp3.mp3",
  "assets/music.mp3", "assets/music.mp3.mp3", // musik lama sebagai cadangan
]);

// sambungkan lagu ke mixer supaya volumenya bisa diatur (juga di iPhone)
function connectTrack(t) {
  if (!ROUTE_MUSIC || !actx || !musicBus || t.gain) return;
  try {
    const node = actx.createMediaElementSource(t.el);
    t.gain = actx.createGain();
    t.gain.gain.value = 0;
    node.connect(t.gain);
    t.gain.connect(musicBus);
    t.el.volume = 1;
  } catch (e) {
    t.gain = null; // gagal: pakai cara lama (volume elemen audio)
  }
}

// dibuat sekali saat halaman dibuka, supaya semua efek sudah siap sebelum tombol pertama ditekan
function initAudio() {
  if (!AudioCtx || actx) return;
  try { actx = new AudioCtx(); } catch (e) { actx = null; return; }

  // jalur efek: dorongan frekuensi tengah-atas -> pembatas puncak -> keluar
  const presence = actx.createBiquadFilter();
  presence.type = "peaking";
  presence.frequency.value = 3000;
  presence.Q.value = 0.8;
  presence.gain.value = SFX_PRESENCE_DB;

  const limiter = actx.createDynamicsCompressor();
  limiter.threshold.value = -6;
  limiter.knee.value = 3;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.12;

  sfxBus = actx.createGain();
  sfxBus.gain.value = SFX_BOOST;
  sfxBus.connect(presence);
  presence.connect(limiter);
  limiter.connect(actx.destination);

  // jalur musik (langsung, tanpa pengolahan)
  musicBus = actx.createGain();
  musicBus.gain.value = 1;
  musicBus.connect(actx.destination);

  connectTrack(menuTrack);
  connectTrack(gameTrack);
  Object.entries(SFX_FILES).forEach(([n, b]) => loadSfx(n, b));
}

// browser baru mengizinkan suara setelah pemain menyentuh/menekan sesuatu
function ensureAudio() {
  if (!actx) initAudio();
  if (actx && actx.state === "suspended") actx.resume().catch(() => {});
}

initAudio();

function driveTrack(t, target, dt) {
  if (t.broken) return;
  if (t.el.paused) t.vol = 0; // mulai dari senyap, lalu naik pelan
  t.vol += (target - t.vol) * Math.min(1, 0.08 * dt);

  const out = t.vol * duckLevel;
  if (t.gain) t.gain.gain.value = out;
  else t.el.volume = clamp01(out);

  if (target > 0) {
    if (t.el.paused) {
      t.tryT -= dt;
      if (t.tryT <= 0) {
        t.tryT = 30; // kalau diblokir browser, coba lagi tiap setengah detik
        t.el.play().catch(() => {});
      }
    }
  } else if (!t.el.paused && t.vol < 0.01) {
    t.el.pause();
  }
}

function updateMusic(dt) {
  // ducking: turun cepat, naik pelan (tidak aktif kalau SFX_DUCK kosong)
  const wantDuck = performance.now() < duckUntil ? duckDepth : 1;
  duckLevel += (wantDuck - duckLevel) * Math.min(1, (wantDuck < duckLevel ? 0.4 : 0.06) * dt);

  const base = musicOn ? volGain(userVol) * MUSIC_GAIN : 0;
  let menuT = 0;
  let gameT = 0;
  if (state === "ready") {
    if (!menuTrack.broken) menuT = base;
    else gameT = base * MENU_FALLBACK_MULT;
  } else {
    gameT = base * (state === "over" ? GAME_MUSIC_OVER_MULT : 1);
  }
  driveTrack(menuTrack, menuT, dt);
  driveTrack(gameTrack, gameT, dt);
}

// iPhone hanya mengizinkan play() langsung di dalam sentuhan pemain
function kickMusic() {
  if (!musicOn) return;
  const t = state === "ready" && !menuTrack.broken ? menuTrack : gameTrack;
  if (!t.broken && t.el.paused) t.el.play().catch(() => {});
}

function onInteract() {
  ensureAudio();
  kickMusic();
}
["pointerdown", "pointerup", "touchend", "click", "keydown"].forEach((ev) =>
  window.addEventListener(ev, onInteract, { passive: true })
);

// ---------- MENU, PENGATURAN & TOMBOL SENTUH ----------
const stageEl = document.getElementById("stage");
const menuEl = document.getElementById("menu");
const settingsEl = document.getElementById("settings");
const exitEl = document.getElementById("exitDlg");
const toastEl = document.getElementById("toast");
const gearBtn = document.getElementById("gearBtn");
const gearImg = document.getElementById("gearImg");
const playBtn = document.getElementById("playBtn");
const startImg = document.getElementById("startImg");
const menuLogo = document.getElementById("menuLogo");
const menuInfo = document.getElementById("menuInfo");
const closeSettingsBtn = document.getElementById("closeSettingsBtn");
const toMenuBtn = document.getElementById("toMenuBtn");
const setFsBtn = document.getElementById("setFsBtn");
const resetHiBtn = document.getElementById("resetHiBtn");
const musicToggle = document.getElementById("musicToggle");
const musicVolEl = document.getElementById("musicVol");
const sfxToggle = document.getElementById("sfxToggle");
const sfxVolEl = document.getElementById("sfxVol");
const tJump = document.getElementById("tJump");
const tRoll = document.getElementById("tRoll");
const upImg = document.getElementById("upImg");
const downImg = document.getElementById("downImg");
const dlgCard = document.getElementById("dlgCard");
const dlgImg = document.getElementById("dlgImg");
const yesBtn = document.getElementById("yesBtn");
const noBtn = document.getElementById("noBtn");
const yesImg = document.getElementById("yesImg");
const noImg = document.getElementById("noImg");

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
loadFirst(["assets/btn_up.png", "assets/btn_up.png.png"], (u) => {
  upImg.src = u;
  tJump.classList.add("has-img");
});
loadFirst(["assets/btn_down.png", "assets/btn_down.png.png"], (u) => {
  downImg.src = u;
  tRoll.classList.add("has-img");
});
loadFirst(["assets/dialog_exit.png", "assets/dialog_exit.png.png"], (u) => {
  dlgImg.src = u;
  dlgCard.classList.add("has-img");
});
loadFirst(["assets/btn_yes.png", "assets/btn_yes.png.png"], (u) => {
  yesImg.src = u;
  yesBtn.classList.add("has-img");
});
loadFirst(["assets/btn_no.png", "assets/btn_no.png.png"], (u) => {
  noImg.src = u;
  noBtn.classList.add("has-img");
});
loadFirst(["assets/menu_info.png", "assets/menu_info.png.png"], (u) => {
  menuInfo.src = u;
  menuInfo.style.display = "block";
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
  ensureAudio();
  settingsOpen = true;
}
function closeSettings() {
  settingsOpen = false;
}
function toggleSettings() {
  if (exitOpen) return;
  if (settingsOpen) closeSettings();
  else openSettings();
}
function goMenu() {
  resetGame();
  state = "ready";
  settingsOpen = false;
  exitOpen = false;
}

// semua tombol menu memakai fungsi ini: berbunyi klik lalu menjalankan aksinya
function press(btn, fn) {
  btn.addEventListener("click", () => {
    ensureAudio();
    playSfx("click");
    fn();
    btn.blur();
  });
}
press(gearBtn, toggleSettings);
press(playBtn, resetGame);
press(closeSettingsBtn, closeSettings);
press(toMenuBtn, goMenu);
press(setFsBtn, toggleFullscreen);

// tombol sentuh ▲ ▼ (hanya tampil di HP/tablet lewat CSS)
[[tJump, jump], [tRoll, duck]].forEach(([btn, fn]) => {
  btn.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    fn();
  });
  btn.addEventListener("contextmenu", (e) => e.preventDefault());
});
// cadangan: perangkat yang disentuh walau bukan layar sentuh utama
window.addEventListener(
  "touchstart",
  () => document.body.classList.add("is-touch"),
  { once: true, passive: true }
);

// pengaturan musik & efek suara
// langkah slider 1% (bukan 5%) supaya geserannya mulus; harus diatur SEBELUM nilainya diisi
musicVolEl.step = "1";
sfxVolEl.step = "1";

musicToggle.checked = musicOn;
musicVolEl.value = String(Math.round(userVol * 100));
sfxToggle.checked = sfxOn;
sfxVolEl.value = String(Math.round(sfxVol * 100));

musicToggle.addEventListener("change", () => {
  musicOn = musicToggle.checked;
  playSfx("click");
  savePrefs();
});
musicVolEl.addEventListener("input", () => {
  userVol = Number(musicVolEl.value) / 100;
  savePrefs();
});
sfxToggle.addEventListener("change", () => {
  sfxOn = sfxToggle.checked;
  playSfx("click"); // hanya berbunyi kalau efek suara sedang dinyalakan
  savePrefs();
});
sfxVolEl.addEventListener("input", () => {
  sfxVol = Number(sfxVolEl.value) / 100;
  savePrefs();
});
sfxVolEl.addEventListener("change", () => playSfx("click")); // contoh suara saat geseran dilepas

document.addEventListener("keydown", (e) => {
  if (e.code === "KeyM" && !e.repeat) {
    musicOn = !musicOn;
    musicToggle.checked = musicOn;
    savePrefs();
  }
});

// reset skor tertinggi (dua kali tap supaya tidak terhapus tidak sengaja)
let resetArmed = false;
let resetTimer = null;
resetHiBtn.addEventListener("click", () => {
  ensureAudio();
  playSfx("click");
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

// sinkronkan tampilan menu/pengaturan/dialog dengan kondisi game
function syncUI() {
  stageEl.dataset.state = state;
  stageEl.dataset.exit = exitOpen ? "1" : "0";
  menuEl.style.display = state === "ready" && !settingsOpen ? "block" : "none";
  settingsEl.style.display = settingsOpen ? "flex" : "none";
  exitEl.style.display = exitOpen ? "flex" : "none";
  toMenuBtn.style.display = state === "ready" ? "none" : "";
}

// ---------- TOMBOL BACK (HP) & DIALOG KELUAR ----------
let toastTimer = null;
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.style.display = "block";
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toastEl.style.display = "none"), 3500);
}

function openExit() {
  exitOpen = true;
}
function closeExit() {
  exitOpen = false;
}

// halaman web tidak bisa memaksa menutup dirinya sendiri: kita lepas "penjaga" back,
// coba menutup jendela, dan kalau gagal, back berikutnya keluar seperti biasa
function confirmExit() {
  exitOpen = false;
  guardOn = false;
  rearmAt = performance.now() + 1500;
  showToast("Tekan tombol back sekali lagi untuk keluar");
  try { history.back(); } catch (e) {}
  setTimeout(() => {
    try { window.close(); } catch (e) {}
  }, 150);
}

press(yesBtn, confirmExit);
press(noBtn, closeExit);

// Trik riwayat browser: satu entri "penjaga" dipasang supaya tombol back
// menembakkan event popstate (bisa kita tangani) dan tidak langsung keluar dari game.
let guardOn = true;
let guardPushed = false;
let rearmAt = 0;

function pushGuard() {
  try {
    history.pushState({ guard: 1 }, "");
    guardPushed = true;
  } catch (e) {}
}

// dipasang setelah pemain menyentuh/menekan sesuatu (syarat browser agar entri tidak dilewati)
function onGuardEvent() {
  if (!guardPushed) {
    pushGuard();
  } else if (!guardOn && performance.now() > rearmAt) {
    guardOn = true; // pemain batal keluar: aktifkan penjaga lagi
    pushGuard();
  }
}
["pointerup", "touchend", "click", "keydown"].forEach((ev) =>
  window.addEventListener(ev, onGuardEvent, { passive: true })
);

function handleBack() {
  if (exitOpen) { closeExit(); return; }        // dialog terbuka: back = batal keluar
  if (settingsOpen) { closeSettings(); return; } // pengaturan terbuka: tutup dulu
  if (state === "ready") { openExit(); return; } // di menu awal: tanya mau keluar
  goMenu();                                      // saat main / game over: kembali ke menu awal
}

window.addEventListener("popstate", () => {
  if (!guardOn) return;
  pushGuard(); // pasang penjaga lagi supaya back berikutnya tetap tertangkap
  handleBack();
});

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
