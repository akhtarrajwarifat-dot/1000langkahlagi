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
let highScore = Number(localStorage.getItem("dinoHigh")) || 0;

let obstacles = [];
let distSinceSpawn = 0;
let nextGap = 400;

let theme = "siang";
let obstacleType = "kaktus";
let headImg = null; // hasil foto kartun

let groundOffset = 0;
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
const player = { x: 60, y: GROUND_Y - 60, w: 40, h: 60, vy: 0, onGround: true };

function resetGame() {
  score = 0;
  speed = 6;
  frame = 0;
  obstacles = [];
  distSinceSpawn = 0;
  nextGap = 400;
  player.y = GROUND_Y - player.h;
  player.vy = 0;
  player.onGround = true;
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
    jump();
  }
});
canvas.addEventListener("pointerdown", jump);

// ---------- OBSTACLE ----------
function spawnObstacle() {
  let w, h;
  if (obstacleType === "kaktus") {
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
  // hitbox dikecilkan sedikit biar terasa adil
  const pad = 6;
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

  clouds.forEach((c) => {
    c.x -= 0.5;
    if (c.x < -80) c.x = W + 40;
  });

  if (state !== "playing") return;

  frame++;
  speed = Math.min(14, 6 + score / 200);
  score += speed * 0.03;

  // fisika
  player.vy += GRAVITY;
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
    }
  }
}

// ---------- DRAW ----------
function drawBackground() {
  const t = THEMES[theme];
  ctx.fillStyle = t.sky;
  ctx.fillRect(0, 0, W, H);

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

  // awan
  ctx.fillStyle = t.cloud;
  clouds.forEach((c) => {
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, 30, 12, 0, 0, Math.PI * 2);
    ctx.ellipse(c.x + 22, c.y - 6, 20, 10, 0, 0, Math.PI * 2);
    ctx.ellipse(c.x - 20, c.y - 4, 18, 9, 0, 0, Math.PI * 2);
    ctx.fill();
  });

  // tanah
  ctx.fillStyle = t.ground;
  ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
  ctx.fillStyle = t.line;
  ctx.fillRect(0, GROUND_Y, W, 2);
  for (let x = -groundOffset; x < W; x += 40) {
    ctx.fillRect(x, GROUND_Y + 14, 12, 2);
  }
}

function drawObstacle(o) {
  if (obstacleType === "kaktus") {
    ctx.fillStyle = "#2e7d32";
    ctx.fillRect(o.x + 8, o.y, 12, o.h);
    ctx.fillRect(o.x, o.y + 12, 8, 6);
    ctx.fillRect(o.x, o.y + 6, 5, 12);
    ctx.fillRect(o.x + 20, o.y + 20, 8, 6);
    ctx.fillRect(o.x + 23, o.y + 12, 5, 14);
  } else if (obstacleType === "batu") {
    ctx.fillStyle = "#757575";
    ctx.beginPath();
    ctx.moveTo(o.x, o.y + o.h);
    ctx.lineTo(o.x + 8, o.y + 6);
    ctx.lineTo(o.x + 24, o.y);
    ctx.lineTo(o.x + o.w, o.y + o.h);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.fillStyle = "#a1662f";
    ctx.fillRect(o.x, o.y, o.w, o.h);
    ctx.strokeStyle = "#5d3a1a";
    ctx.lineWidth = 3;
    ctx.strokeRect(o.x + 1.5, o.y + 1.5, o.w - 3, o.h - 3);
    ctx.beginPath();
    ctx.moveTo(o.x, o.y);
    ctx.lineTo(o.x + o.w, o.y + o.h);
    ctx.stroke();
  }
}

function drawPlayer() {
  const { x, y } = player;
  const headSize = 44;
  const cx = x + player.w / 2;
  const cy = y + headSize / 2;

  // badan
  ctx.fillStyle = "#4caf50";
  ctx.fillRect(x + 10, y + 42, 20, 12);

  // kaki (animasi lari)
  const step = player.onGround && Math.floor(frame / 6) % 2 === 0;
  ctx.fillStyle = "#37474f";
  ctx.fillRect(x + 10, y + 54, 8, step ? 6 : 3);
  ctx.fillRect(x + 22, y + 54, 8, step ? 3 : 6);

  // kepala
  if (headImg) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, headSize / 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(headImg, cx - headSize / 2, cy - headSize / 2, headSize, headSize);
    ctx.restore();
  } else {
    ctx.fillStyle = "#ffcc80";
    ctx.beginPath();
    ctx.arc(cx, cy, headSize / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#222";
    ctx.fillRect(cx - 8, cy - 4, 4, 5);
    ctx.fillRect(cx + 5, cy - 4, 4, 5);
  }
  ctx.strokeStyle = "#222";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, headSize / 2, 0, Math.PI * 2);
  ctx.stroke();
}

function drawHUD() {
  const t = THEMES[theme];
  ctx.fillStyle = t.text;
  ctx.font = "bold 18px monospace";
  ctx.textAlign = "right";
  const pad = (n) => String(n).padStart(5, "0");
  ctx.fillText(`HI ${pad(highScore)}   ${pad(Math.floor(score))}`, W - 16, 28);

  ctx.textAlign = "center";
  if (state === "ready") {
    ctx.font = "bold 22px sans-serif";
    ctx.fillText("Tekan SPASI atau tap untuk mulai", W / 2, 130);
  }
  if (state === "over") {
    ctx.font = "bold 36px sans-serif";
    ctx.fillText("GAME OVER", W / 2, 120);
    ctx.font = "18px sans-serif";
    ctx.fillText("Tekan SPASI atau tap untuk main lagi", W / 2, 150);
  }
}

function draw() {
  drawBackground();
  obstacles.forEach(drawObstacle);
  drawPlayer();
  drawHUD();
}

function loop() {
  update();
  draw();
  requestAnimationFrame(loop);
}
loop();

// ---------- FOTO -> KARTUN ----------
function cartoonify(img) {
  const S = 96;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d");

  // crop persegi dari tengah foto
  const m = Math.min(img.width, img.height);
  g.drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, S, S);

  const data = g.getImageData(0, 0, S, S);
  const px = data.data;

  // hitung kecerahan tiap pixel
  const gray = new Float32Array(S * S);
  for (let i = 0; i < S * S; i++) {
    gray[i] = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2];
  }

  const EDGE = 22; // makin kecil = garis tepi makin banyak
  const STEP = 48; // makin besar = warna makin sedikit (lebih "kartun")

  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const i = y * S + x;
      const right = x < S - 1 ? gray[i + 1] : gray[i];
      const down = y < S - 1 ? gray[i + S] : gray[i];
      const edge = Math.abs(gray[i] - right) + Math.abs(gray[i] - down);
      const p = i * 4;

      if (edge > EDGE) {
        px[p] = px[p + 1] = px[p + 2] = 20; // garis hitam
      } else {
        const avg = (px[p] + px[p + 1] + px[p + 2]) / 3;
        for (let k = 0; k < 3; k++) {
          let v = avg + (px[p + k] - avg) * 1.4; // saturasi naik
          v = Math.round(v / STEP) * STEP; // posterize
          px[p + k] = Math.max(0, Math.min(255, v));
        }
      }
    }
  }
  g.putImageData(data, 0, 0);
  return c;
}

document.getElementById("photoInput").addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const img = new Image();
  img.onload = () => {
    headImg = cartoonify(img);
    URL.revokeObjectURL(img.src);
  };
  img.src = URL.createObjectURL(file);
  e.target.blur();
});

// ---------- MENU ----------
document.getElementById("themeSelect").addEventListener("change", (e) => {
  theme = e.target.value;
  e.target.blur();
});
document.getElementById("obstacleSelect").addEventListener("change", (e) => {
  obstacleType = e.target.value;
  obstacles = [];
  e.target.blur();
});
