// main.js — Ember Coast GP II: bootstrap, input, frame loop, shots.
// Opens the canvas full-window, wires keyboard + mouse, runs the race at a
// fixed step, and draws world then HUD. `?shot=cover|race|bridge|finish`
// renders one frozen moment for screenshots; without it, the menu shows.

import { createGame, startRace, updateCamera, updateGame, playerInput } from './game.js';
import { drawHud, drawWorld } from './render.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const game = createGame();

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot) applyShot(game, shot);

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(innerWidth * dpr);
  canvas.height = Math.floor(innerHeight * dpr);
  canvas.style.width = `${innerWidth}px`;
  canvas.style.height = `${innerHeight}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
addEventListener('resize', resize);
resize();

addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  game.keys[e.code] = true;
  game.audio.resume();
  if (e.code === 'KeyM') game.audio.setMuted(!game.audio.isMuted());
  if (e.code === 'KeyR' && (game.phase === 'racing' || game.phase === 'finished')) startRace(game);
  if ((e.code === 'Enter' || e.code === 'Space') && game.phase === 'menu') startRace(game);
});
addEventListener('keyup', (e) => { game.keys[e.code] = false; });

canvas.addEventListener('click', (e) => {
  game.audio.resume();
  if (game.phase === 'menu' && game.startButton) {
    const b = game.startButton;
    if (e.clientX >= b.x && e.clientX <= b.x + b.w && e.clientY >= b.y && e.clientY <= b.y + b.h) {
      game.audio.click();
      startRace(game);
    }
  }
});
canvas.addEventListener('mousedown', () => game.audio.resume());

// Camera needs a first placement before the opening frame.
updateCamera(game, innerWidth, innerHeight, 1);

let last = performance.now();
let acc = 0;
const STEP = 1 / 60;

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  acc += dt;
  let steps = 0;
  while (acc >= STEP && steps < 5) {
    updateGame(game, STEP);
    acc -= STEP;
    steps++;
  }
  updateCamera(game, innerWidth, innerHeight, dt);
  render();
  requestAnimationFrame(frame);
}

function render() {
  const W = innerWidth;
  const H = innerHeight;
  const cam = game.camera;
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);
  drawWorld(ctx, game, cam);
  ctx.restore();
  // Speed lines at high speed: short streaks at the screen edges.
  const player = game.cars[0];
  const kmh = Math.abs(player.speed) * 0.42;
  if (game.phase === 'racing' && kmh > 190) {
    ctx.strokeStyle = `rgba(255,255,255,${Math.min(0.35, (kmh - 190) / 300)})`;
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      const y = ((i * 97 + Math.floor(game.time * 900)) % H);
      ctx.beginPath();
      ctx.moveTo(0, y); ctx.lineTo(46, y);
      ctx.moveTo(W, y); ctx.lineTo(W - 46, y);
      ctx.stroke();
    }
  }
  drawHud(ctx, game, W, H);
  if (status) {
    const pos = game.positions.indexOf(player) + 1;
    status.textContent = `Ember Coast GP II. Lap ${Math.max(1, Math.min(player.lap, 3))} of 3, position ${pos} of 8, ${Math.round(kmh)} kilometres per hour.`;
  }
  void playerInput;
}

requestAnimationFrame(frame);
