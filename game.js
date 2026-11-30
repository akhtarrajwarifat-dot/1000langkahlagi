const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const W = canvas.width;
const H = canvas.height;

const GROUND_Y = 260;
const GRAVITY = 0.7;
const JUMP_POWER = -13;

// ---------- STATE ----------
let state = "ready"; // ready | playing | over
let score = 0;
let speed = 6;
let frame = 0;
let highScore = 0;
try { highScore = Number(localStorage.getItem("dinoHigh")) || 0; } catch (e) {}

let obstacles = [];
let distSinceSpawn = 0;
let nextGap = 400;

let theme = "siang";
let obstacleType = "kaktus";
let headImg = null;
let obstacleImg = null;
let bgImg = null;
let groundImg = null;

let groundOffset = 0;
let groundScroll = 0;

const clouds = [
  { x: 100, y: 50 },
  { x: 420, y: 80 },
  { x: 700, y: 40 },
];
const stars = Array.from({ length: 40 }, () => ({
  x: Math.random() * W,
  y: Math.random() * 180,
}));

const THEMES = {
  siang: { sky: "#bfe8ff", ground: "#c9a66b", line: "#535353", cloud: "#ffffff", text: "#333" },
  senja: { sky: "#ffb36b", ground: "#7a4a2b", line: "#3b2416", cloud: "#ffd9b0", text: "#3b2416" },
  malam: { sky: "#10163a", ground: "#2b2f55", line: "#8890c9", cloud: "#2a3163", text: "#e8e8ff" },
};

// ---------- PLAYER ----------
const STAND_W = 40, STAND_H = 60;
const DUCK_W = 54, DUCK_H = 34;
const keys = { down: false };

const player = {
  x: 60, y: GROUND_Y - STAND_H, w: STAND_W, h: STAND_H,
  vy: 0, onGround: true, ducking: false,
};

function resetGame() {
  score = 0;
  speed = 6;
  frame = 0;
  obstacles = [];
  distSinceSpawn = 0;
  nextGap = 400;
  player.h = STAND_H;
  player.w = STAND_W;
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

// tombol nunduk untuk HP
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
  let w, h;

  // burung muncul setelah skor 150, ketinggian acak
  if (score > 150 && Math.random() < 0.3) {
    const lift = Math.random() < 0.6 ? 34 : 80; // 34 = rendah (nunduk), 80 = tinggi (lewat di atas kepala)
    obstacles.push({ x: W + 20, y: GROUND_Y - 24 - lift, w: 44, h: 24, type: "bird" });
    return;
  }

  if (obstacleImg) {
    h = 50;
    w = Math.min(90, h * (obstacleImg.width / obstacleImg.height));
  } else if (obstacleType === "kaktus") {
    w = 28;
    h = 40 + Math.random() * 25;
  } else if (obstacleType === "batu") {
    w = 44;
    h = 28;
  } else {
    w = 36;
    h = 36;
  }
  obstacles.push({ x: W + 20, y: GROUND_Y - h, w, h });
}

function hit(a, b) {
  const pad = 6; // hitbox dikecilkan sedikit biar terasa adil
  return (
    a.x + pad < b.x + b.w &&
    a.x + a.w - pad > b.x &&
    a.y + pad < b.y + b.h &&
    a.y + a.h > b.y
  );
}

// ---------- UPDATE ----------
function update() {
  groundOffset = (groundOffset + (state === "playing" ? speed : 1)) % 40;
  groundScroll += state === "playing" ? speed : 1;

  clouds.forEach((c) => {
    c.x -= 0.5;
    if (c.x < -80) c.x = W + 40;
  });

  if (state !== "playing") return;

  frame++;
  speed = Math.min(14, 6 + score / 200);
  score += speed * 0.03;

  // nunduk (hanya bisa kalau di tanah)
  const ducking = keys.down && player.onGround;
  player.ducking = ducking;
  player.h = ducking ? DUCK_H : STAND_H;
  player.w = ducking ? DUCK_W : STAND_W;
  if (player.onGround) player.y = GROUND_Y - player.h;

  // fisika (tahan ↓ di udara = jatuh lebih cepat)
  player.vy += keys.down && !player.onGround ? GRAVITY * 3 : GRAVITY;
  player.y += player.vy;
  if (player.y >= GROUND_Y - player.h) {
    player.y = GROUND_Y - player.h;
    player.vy = 0;
    player.onGround = true;
  }

  // spawn obstacle
  distSinceSpawn += speed;
  if (distSinceSpawn >= nextGap) {
    spawnObstacle();
    distSinceSpawn = 0;
    nextGap = 350 + Math.random() * 350 + speed * 20;
  }

  // gerak + tabrakan
  obstacles.forEach((o) => (o.x -= speed));
  obstacles = obstacles.filter((o) => o.x + o.w > -10);

  for (const o of obstacles) {
    if (hit(player, o)) {
      state = "over";
      const s = Math.floor(score);
      if (s > highScore) {
        highScore = s;
        try { localStorage.setItem("dinoHigh", s); } catch (e) {}
      }
      break;
    }
  }
}

// ---------- DRAW ----------
function drawBackground() {
  const t = THEMES[theme];
  ctx.fillStyle = t.sky;
  ctx.fillRect(0, 0, W, H);

  if (bgImg) {
    // gambar dipotong dari tengah supaya memenuhi area langit
    const scale = Math.max(W / bgImg.width, GROUND_Y / bgImg.height);
    const sw = W / scale;
    const sh = GROUND_Y / scale;
    ctx.drawImage(bgImg, (bgImg.width - sw) / 2, (bgImg.height - sh) / 2, sw, sh, 0, 0, W, GROUND_Y);
  } else {
    if (theme === "malam") {
      ctx.fillStyle = "#ffffff";
      stars.forEach((s) => ctx.fillRect(s.x, s.y, 2, 2));
      ctx.fillStyle = "#f5f0c8";
      ctx.beginPath();
      ctx.arc(680, 60, 24, 0, Math.PI * 2);
      ctx.fill();
    }
    if (theme === "senja") {
      ctx.fillStyle = "#ff7043";
      ctx.beginPath();
      ctx.arc(120, GROUND_Y, 60, Math.PI, 0);
      ctx.fill();
    }
    ctx.fillStyle = t.cloud;
    clouds.forEach((c) => {
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, 30, 12, 0, 0, Math.PI * 2);
      ctx.ellipse(c.x + 22, c.y - 6, 20, 10, 0, 0, Math.PI * 2);
      ctx.ellipse(c.x - 20, c.y - 4, 18, 9, 0, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  // tanah / rumput
  if (groundImg) {
    const gh = H - GROUND_Y;
    const tw = Math.max(20, Math.round((groundImg.width * gh) / groundImg.height));
    const off = groundScroll % tw;
    for (let x = -off; x
