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

const RUN_BOB = 3;       // pantulan saat lari (0 = mati)
const LOGO_H = 60; // tinggi logo di pojok kiri atas (lebar mengikuti rasio asli)

// Background & gedung
const BG_SPEED = 0.1;       // kecepatan background
const BG_MIRROR = true;     // balik selang-seling supaya sambungan mulus
const BUILDING_H = 190;     // tinggi gedung
const BUILDING_GAP = 1200;  // jarak antar gedung (makin besar = makin jarang)
const BUILDING_SPEED = 0.3; // kecepatan gedung

// Ukuran karakter: sprite = tinggi gambar, w/h = hitbox
const STAND = { w: 26, h: 70, sprite: 84 };
const DUCK = { w: 40, h: 44, sprite: 52 };

// Obstacle tanah: h = tinggi gambar, hit = ukuran hitbox
const GROUND_OBS = [
  { key: "obstacle1", h: 50, hit: { w: 40, h: 44 } },
  { key: "obstacle2", h: 56, hit: { w: 60, h: 48 } },
  { key: "obstacle3", h: 46, hit: { w: 30, h: 40 } },
];

// Obstacle terbang
const FLY = { h: 40, hit: { w: 44, h: 22 } };
const FLY_LIFTS = [48, 100]; // 48 = rendah (merunduk), 100 = tinggi
const FLY_START_SCORE = 150;
const FLY_CHANCE = 0.3;

// Daftar gedung yang bergantian
const BUILDINGS = [
  { key: "building", h: BUILDING_H },
  { key: "building2", h: BUILDING_H },
  { key: "building3", h: BUILDING_H },
];

// ---------- ASSET ----------
const NAMES = [
  "run", "duck",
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
let state = "ready"; // ready | playing | over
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

const keys = { down: false };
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
  player.w = STAND.w;
  player.h = STAND.h;
  player.y = GROUND_Y - player.h;
  player.vy = 0;
  player.onGround = true;
  player.ducking = false;
  state = "playing";
}

function jump() {
  if (state !== "playing") {
    resetGame();
    return;
  }
  if (player.onGround) {
    player.vy = JUMP_POWER;
    player.onGround = false;
  }
}

document.addEventListener("keydown", (e) => {
  if (e.code === "Space" || e.code === "ArrowUp") {
    e.preventDefault();
    if (!e.repeat) jump();
  }
  if (e.code === "ArrowDown") {
    e.preventDefault();
    keys.down = true;
  }
});
document.addEventListener("keyup", (e) => {
  if (e.code === "ArrowDown") keys.down = false;
});
window.addEventListener("blur", () => (keys.down = false));
canvas.addEventListener("pointerdown", jump);

const duckBtn = document.getElementById("duckBtn");
duckBtn.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  keys.down = true;
});
["pointerup", "pointerleave", "pointercancel"].forEach((ev) =>
  duckBtn.addEventListener(ev, () => (keys.down = false))
);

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

  // gedung baru hanya dibuat kalau gedung terakhir sudah cukup jauh ke kiri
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
    x: Math.max(nextX, W + 20), // selalu mulai dari luar layar kanan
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

  if (state !== "playing") return;

  frame += dt;
  speed = Math.min(14, 6 + score / 200);
  score += speed * 0.03 * dt;

  player.ducking = keys.down && player.onGround;
  const box = player.ducking ? DUCK : STAND;
  player.w = box.w;
  player.h = box.h;
  player.x = PCX - player.w / 2;
  if (player.onGround) player.y = GROUND_Y - player.h;

  player.vy += (keys.down && !player.onGround ? GRAVITY * 3 : GRAVITY) * dt;
  player.y += player.vy * dt;
  if (player.y >= GROUND_Y - player.h) {
    player.y = GROUND_Y - player.h;
    player.vy = 0;
    player.onGround = true;
  }

  distSinceSpawn += speed * dt;
  if (distSinceSpawn >= nextGap) {
    spawnObstacle();
    distSinceSpawn = 0;
    nextGap = 350 + Math.random() * 350 + speed * 20;
  }

  obstacles.forEach((o) => (o.x -= speed * dt));
  obstacles = obstacles.filter((o) => o.x + o.w > -10);

  for (const o of obstacles) {
    if (hit(player, o)) {
      state = "over";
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

function drawPlayer() {
  let bottom = player.y + player.h;

  if (player.ducking && state === "playing") {
    sprite("duck", PCX, bottom, DUCK.sprite, { w: player.w, color: "#4caf50" });
    return;
  }

  if (state === "playing" && player.onGround && RUN_BOB > 0) {
    bottom -= Math.abs(Math.sin(frame * 0.35)) * RUN_BOB;
  }
  sprite("run", PCX, bottom, STAND.sprite, { w: player.w, color: "#4caf50" });
}

function drawHUD() {
  // logo kampanye di pojok kiri atas
  const logo = IMG.logo;
  if (ok(logo)) {
    const lw = (LOGO_H * logo.naturalWidth) / logo.naturalHeight;
    ctx.drawImage(logo, 16, 12, lw, LOGO_H);
  }

  // skor
  ctx.fillStyle = "#2f4f1f";
  ctx.font = "bold 20px monospace";
  ctx.textAlign = "right";
  const pad = (n) => String(n).padStart(5, "0");
  ctx.fillText(`HI ${pad(highScore)}   ${pad(Math.floor(score))}`, W - 16, 30);

  ctx.textAlign = "center";
  if (state === "ready") {
    ctx.font = "bold 22px sans-serif";
    ctx.fillText("Tekan SPASI atau tap untuk mulai", W / 2, 120);
  }
  if (state === "over") {
    // panel putih transparan supaya tulisan terbaca di atas background apa pun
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
// X (PlayStation) / A (Xbox) = lompat, O (PlayStation) / B (Xbox) = merunduk
let padJumpHeld = false;
let padDuckHeld = false;

function pollGamepad() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  let jumpNow = false;
  let duckNow = false;

  for (const p of pads) {
    if (!p) continue;
    if (p.buttons[0] && p.buttons[0].pressed) jumpNow = true;  // X / A
    if (p.buttons[12] && p.buttons[12].pressed) jumpNow = true; // D-pad atas
    if (p.buttons[1] && p.buttons[1].pressed) duckNow = true;  // O / B
    if (p.buttons[13] && p.buttons[13].pressed) duckNow = true; // D-pad bawah
  }

  // lompat hanya sekali per tekan (tidak berulang saat ditahan)
  if (jumpNow && !padJumpHeld) jump();
  padJumpHeld = jumpNow;

  // merunduk: aktif selama ditahan
  if (duckNow !== padDuckHeld) {
    padDuckHeld = duckNow;
    keys.down = duckNow;
  }
}

// ---------- LOOP (selalu di paling bawah) ----------
let lastTime = performance.now();

function loop(now) {
  now = now || performance.now();
  // selisih waktu dibanding 60 fps, dibatasi supaya tidak "loncat" saat tab sempat berhenti
  const dt = Math.min(3, (now - lastTime) / (1000 / 60));
  lastTime = now;

  try {
    pollGamepad();
    resizeCanvas();
    update(dt);
    draw();
  } catch (err) {
    console.error(err);
  }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
