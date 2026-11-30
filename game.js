const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const GROUND_Y = 260;
const GRAVITY = 0.7;
const JUMP_POWER = -13;

const player = {
  x: 50,
  y: GROUND_Y - 40,
  w: 40,
  h: 40,
  vy: 0,
  onGround: true,
};

function jump() {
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

function update() {
  player.vy += GRAVITY;
  player.y += player.vy;

  if (player.y >= GROUND_Y - player.h) {
    player.y = GROUND_Y - player.h;
    player.vy = 0;
    player.onGround = true;
  }
}

function draw() {
  // background
  ctx.fillStyle = "#f7f7f7";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // tanah
  ctx.fillStyle = "#535353";
  ctx.fillRect(0, GROUND_Y, canvas.width, 2);

  // karakter
  ctx.fillStyle = "#4caf50";
  ctx.fillRect(player.x, player.y, player.w, player.h);
}

function loop() {
  update();
  draw();
  requestAnimationFrame(loop);
}
loop();