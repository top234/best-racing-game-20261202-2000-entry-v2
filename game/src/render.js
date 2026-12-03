// render.js — Ember Coast GP II: everything the player sees.
// A warm sunset coast (sand, sea, palms, market stalls, cliffs), the dark
// asphalt ribbon with kerbs and a chequered finish, eight distinct cars,
// skid marks, drift smoke, speed lines, and a big legible HUD with lap,
// position, speed, times and a minimap. All drawing is canvas 2D.

import { SAMPLE_COUNT, TOTAL_LAPS, TRACK_WIDTH, cornerAt, mulberry32, sampleHeading } from './track.js';
import { KMH_PER_SPEED } from './cars.js';

const SAND_A = '#eccf92';
const SAND_B = '#dda959';
const SEA_A = '#1d7f8e';
const SEA_B = '#0f5a72';
const ASPHALT = '#3b404c';
const ASPHALT_EDGE = '#2c303a';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Decorations placed once, deterministically, off the asphalt. */
export function buildDecor(track) {
  const rnd = mulberry32(20261202);
  const palms = [];
  const umbrellas = [];
  const stalls = [];
  const rocks = [];
  for (let i = 0; i < 900; i++) {
    const x = 150 + rnd() * 2100;
    const y = 350 + rnd() * 1150;
    // Keep clear of the track ribbon.
    let clear = true;
    for (let s = 0; s < SAMPLE_COUNT; s += 6) {
      const p = track.points[s];
      if (Math.hypot(p[0] - x, p[1] - y) < TRACK_WIDTH / 2 + 46) { clear = false; break; }
    }
    if (!clear) continue;
    const r = rnd();
    if (y > 1420 && r < 0.5) umbrellas.push({ x, y, hue: rnd() });
    else if (r < 0.45) palms.push({ x, y, lean: (rnd() - 0.5) * 0.5, s: 0.8 + rnd() * 0.5 });
    else if (r < 0.6) rocks.push({ x, y, s: 0.6 + rnd() * 0.9 });
    else if (x > 780 && x < 1120 && y > 900 && y < 1250 && r < 0.75) stalls.push({ x, y, hue: rnd() });
  }
  return { palms, umbrellas, stalls, rocks };
}

function drawPalm(ctx, p) {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(p.s, p.s);
  ctx.rotate(p.lean);
  ctx.strokeStyle = '#7a5230';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(6, -22, 2, -40); ctx.stroke();
  ctx.strokeStyle = '#2f8f4e';
  ctx.lineWidth = 4;
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + (i - 2.5) * 0.55;
    ctx.beginPath(); ctx.moveTo(2, -40);
    ctx.quadraticCurveTo(2 + Math.cos(a) * 22, -40 + Math.sin(a) * 22, 2 + Math.cos(a) * 34, -40 + Math.sin(a) * 34 + 10);
    ctx.stroke();
  }
  ctx.restore();
}

function drawUmbrella(ctx, u) {
  const colors = ['#ff6b6b', '#ffd93d', '#6bcBef', '#ff9f43'];
  ctx.save();
  ctx.translate(u.x, u.y);
  ctx.fillStyle = '#f7e8c8';
  ctx.beginPath(); ctx.ellipse(0, 4, 26, 9, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = colors[Math.floor(u.hue * colors.length) % colors.length];
  ctx.beginPath(); ctx.moveTo(0, -16); ctx.arc(0, -2, 24, Math.PI, 0); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#8a6d3b'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(0, 4); ctx.stroke();
  ctx.restore();
}

function drawStall(ctx, s) {
  const colors = ['#e74c3c', '#f39c12', '#16a085'];
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.fillStyle = '#8a5a2b';
  ctx.fillRect(-16, -4, 32, 14);
  ctx.fillStyle = colors[Math.floor(s.hue * colors.length) % colors.length];
  ctx.beginPath(); ctx.moveTo(-20, -4); ctx.lineTo(20, -4); ctx.lineTo(14, -18); ctx.lineTo(-14, -18); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fff3d6';
  ctx.fillRect(-12, 0, 24, 6);
  ctx.restore();
}

/** Draw one car: distinct silhouette per driver (spoiler, length, stripe). */
export function drawCar(ctx, car, isPlayer) {
  const d = car.driver;
  const L = isPlayer ? 52 : 48 + (d.number % 3) * 2;
  const W = 26;
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.heading);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath(); ctx.ellipse(2, 3, L * 0.55, W * 0.62, 0, 0, Math.PI * 2); ctx.fill();
  // Body.
  ctx.fillStyle = d.dark;
  roundRect(ctx, -L / 2 - 1, -W / 2 - 1, L + 2, W + 2, 9);
  ctx.fill();
  ctx.fillStyle = d.color;
  roundRect(ctx, -L / 2, -W / 2, L, W, 8);
  ctx.fill();
  // Nose stripe + roof + windshield.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(L * 0.08, -3, L * 0.22, 6);
  ctx.fillStyle = '#1c2733';
  roundRect(ctx, -L * 0.12, -W / 2 + 4, L * 0.3, W - 8, 4);
  ctx.fill();
  ctx.fillStyle = 'rgba(180,220,255,0.75)';
  roundRect(ctx, L * 0.2, -W / 2 + 5, L * 0.14, W - 10, 3);
  ctx.fill();
  // Spoiler for the fast cars, roof fin for the rest.
  if (d.top >= 585) {
    ctx.fillStyle = d.dark;
    ctx.fillRect(-L / 2 - 4, -W / 2 - 2, 6, W + 4);
  } else {
    ctx.fillStyle = d.dark;
    ctx.fillRect(-L * 0.28, -2, L * 0.12, 4);
  }
  // Wheels (steer visually on the front axle).
  ctx.fillStyle = '#111';
  const steer = (car.steerVis || 0) * 0.35;
  for (const [wx, wy] of [[L * 0.32, -W / 2 - 2], [L * 0.32, W / 2 - 2], [-L * 0.32, -W / 2 - 2], [-L * 0.32, W / 2 - 2]]) {
    ctx.save();
    ctx.translate(wx, wy);
    if (wx > 0) ctx.rotate(steer);
    ctx.fillRect(-7, -3, 14, 6);
    ctx.restore();
  }
  // Number + player marker.
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(d.number), -L * 0.05, 0);
  if (isPlayer) {
    ctx.fillStyle = '#ffd93d';
    ctx.beginPath();
    ctx.moveTo(0, -W / 2 - 16); ctx.lineTo(7, -W / 2 - 26); ctx.lineTo(-7, -W / 2 - 26);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

/** The whole world: sand, sea, lagoon, track, kerbs, pads, finish, decor. */
export function drawWorld(ctx, game, cam) {
  const { track, decor, boostPads, skids, particles } = game;
  const view = cam.view;
  // Sand.
  const g = ctx.createLinearGradient(0, view.top, 0, view.bottom);
  g.addColorStop(0, SAND_A);
  g.addColorStop(1, SAND_B);
  ctx.fillStyle = g;
  ctx.fillRect(view.left, view.top, view.right - view.left, view.bottom - view.top);
  // Sea along the south edge + lagoon by Bay Bridge.
  ctx.fillStyle = SEA_A;
  ctx.fillRect(view.left, 1520, view.right - view.left, 400);
  ctx.fillStyle = SEA_B;
  ctx.beginPath(); ctx.ellipse(520, 1030, 150, 110, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 5; i++) {
    const y = 1545 + i * 26;
    ctx.beginPath();
    for (let x = Math.max(view.left, 0); x < Math.min(view.right, 2400); x += 40) {
      const yy = y + Math.sin(x * 0.02 + game.time * 1.4 + i) * 4;
      if (x === Math.max(view.left, 0)) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
  // Track ribbon: wide dark base, then asphalt, edge lines, centre dashes.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = ASPHALT_EDGE;
  ctx.lineWidth = TRACK_WIDTH + 10;
  strokeCentreline(ctx, track);
  ctx.strokeStyle = ASPHALT;
  ctx.lineWidth = TRACK_WIDTH;
  strokeCentreline(ctx, track);
  // Kerbs on the tight corners (red/white blocks where curvature is high).
  for (let i = 0; i < SAMPLE_COUNT; i += 2) {
    if (track.curvature[i] < 0.0016) continue;
    const p = track.points[i];
    const n = track.normals[i];
    const side = (Math.floor(i / 6) % 2 === 0) ? 1 : -1;
    ctx.fillStyle = (Math.floor(i / 6) % 2 === 0) ? '#e74c3c' : '#f5f5f5';
    ctx.fillRect(p[0] + n[0] * side * (TRACK_WIDTH / 2 - 2) - 4, p[1] + n[1] * side * (TRACK_WIDTH / 2 - 2) - 4, 8, 8);
  }
  // Centre dashes.
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 3;
  ctx.setLineDash([26, 34]);
  strokeCentreline(ctx, track);
  ctx.setLineDash([]);
  // Boost pads.
  for (const pad of boostPads) {
    const p = track.points[pad.sample];
    const h = sampleHeading(track, pad.sample);
    ctx.save();
    ctx.translate(p[0], p[1]);
    ctx.rotate(h);
    ctx.fillStyle = 'rgba(34,211,238,0.85)';
    for (let k = -1; k <= 1; k++) {
      ctx.beginPath();
      ctx.moveTo(k * 16 - 8, -26); ctx.lineTo(k * 16 + 8, 0); ctx.lineTo(k * 16 - 8, 26);
      ctx.lineTo(k * 16 + 2, 0); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  // Chequered finish line at sample 0.
  drawFinishLine(ctx, track);
  // Start gantry.
  const fp = track.points[0];
  const fn = track.normals[0];
  const fh = sampleHeading(track, 0);
  ctx.save();
  ctx.translate(fp[0], fp[1]);
  ctx.rotate(fh);
  ctx.fillStyle = '#222';
  ctx.fillRect(-6, -TRACK_WIDTH / 2 - 14, 12, 14);
  ctx.fillRect(-6, TRACK_WIDTH / 2, 12, 14);
  ctx.fillStyle = '#ff5a1f';
  ctx.fillRect(-8, -TRACK_WIDTH / 2 - 14, 16, 12);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('EMBER COAST GP', 0, -TRACK_WIDTH / 2 - 4);
  ctx.restore();
  void fn;
  // Decorations.
  for (const r of decor.rocks) {
    ctx.fillStyle = '#9a8a7a';
    ctx.beginPath(); ctx.ellipse(r.x, r.y, 16 * r.s, 11 * r.s, 0.4, 0, Math.PI * 2); ctx.fill();
  }
  for (const s of decor.stalls) drawStall(ctx, s);
  for (const u of decor.umbrellas) drawUmbrella(ctx, u);
  for (const p of decor.palms) drawPalm(ctx, p);
  // Cliff walls at the tunnel dive (drawn as rock arcs flanking the road).
  ctx.fillStyle = '#8d6b4a';
  for (const [cx, cy, rx, ry] of [[315, 1120, 60, 80], [450, 1320, 70, 50], [300, 1240, 45, 50]]) {
    ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0.3, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#a3805c';
  for (const [cx, cy, rx, ry] of [[315, 1120, 44, 60], [450, 1320, 52, 36]]) {
    ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0.3, 0, Math.PI * 2); ctx.fill();
  }
  // Skid marks (fade with age).
  for (const s of skids) {
    ctx.strokeStyle = `rgba(20,16,12,${(s.life * 0.5).toFixed(2)})`;
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); ctx.stroke();
  }
  // Drift smoke.
  for (const pt of particles) {
    ctx.fillStyle = `rgba(235,230,220,${(pt.life * 0.55).toFixed(2)})`;
    ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2); ctx.fill();
  }
  // Cars, sorted so the player draws on top when overlapping.
  const sorted = [...game.cars].sort((a, b) => (a.driver.player ? 1 : 0) - (b.driver.player ? 1 : 0));
  for (const car of sorted) drawCar(ctx, car, car.driver.player);
}

function strokeCentreline(ctx, track) {
  ctx.beginPath();
  ctx.moveTo(track.points[0][0], track.points[0][1]);
  for (let i = 1; i < SAMPLE_COUNT; i++) ctx.lineTo(track.points[i][0], track.points[i][1]);
  ctx.closePath();
  ctx.stroke();
}

function drawFinishLine(ctx, track) {
  const p = track.points[0];
  const n = track.normals[0];
  const t = track.tangents[0];
  const cell = 9;
  for (let r = -3; r < 3; r++) {
    for (let c = 0; c < Math.floor(TRACK_WIDTH / cell); c++) {
      const lx = p[0] + n[0] * (c * cell - TRACK_WIDTH / 2 + cell / 2) + t[0] * r * cell;
      const ly = p[1] + n[1] * (c * cell - TRACK_WIDTH / 2 + cell / 2) + t[1] * r * cell;
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111' : '#fff';
      ctx.fillRect(lx - cell / 2, ly - cell / 2, cell, cell);
    }
  }
}

/** Big legible HUD: lap, position, speed, times, minimap, tower, banners. */
export function drawHud(ctx, game, W, H) {
  const player = game.cars[0];
  const kmh = Math.round(Math.abs(player.speed) * KMH_PER_SPEED);
  const pos = game.positions.indexOf(player) + 1;
  ctx.textBaseline = 'alphabetic';
  // Top-left: LAP + times.
  panel(ctx, 16, 14, 250, 96, 'rgba(10,14,22,0.72)');
  ctx.fillStyle = '#ffd93d';
  ctx.font = '900 34px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`LAP ${Math.max(1, Math.min(player.lap, TOTAL_LAPS))}/${TOTAL_LAPS}`, 30, 52);
  ctx.fillStyle = '#fff';
  ctx.font = '600 17px system-ui, sans-serif';
  ctx.fillText(`LAP ${fmtTime(game.currentLapTime)}`, 30, 80);
  ctx.fillStyle = '#9fb3c8';
  ctx.fillText(`BEST ${game.bestLap ? fmtTime(game.bestLap) : '--:--.---'}`, 30, 100);
  // Top-centre: position badge.
  ctx.save();
  ctx.translate(W / 2, 14);
  panel(ctx, -78, 0, 156, 76, pos === 1 ? 'rgba(255,90,31,0.92)' : 'rgba(10,14,22,0.78)');
  ctx.fillStyle = '#fff';
  ctx.font = '900 44px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`P${pos}`, 0, 50);
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillText(`/ 8`, 0, 70);
  ctx.restore();
  // Top-right: minimap.
  drawMinimap(ctx, game, W - 216, 14, 200, 132);
  // Bottom-right: speed.
  panel(ctx, W - 226, H - 108, 210, 92, 'rgba(10,14,22,0.72)');
  ctx.fillStyle = player.boosting > 0 ? '#22d3ee' : '#fff';
  ctx.font = '900 56px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(String(kmh), W - 78, H - 42);
  ctx.fillStyle = '#9fb3c8';
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('km/h', W - 68, H - 42);
  // Boost bar.
  ctx.fillStyle = 'rgba(255,255,255,0.2)';
  ctx.fillRect(W - 210, H - 30, 178, 10);
  ctx.fillStyle = '#22d3ee';
  ctx.fillRect(W - 210, H - 30, 178 * game.boostMeter, 10);
  ctx.fillStyle = '#9fb3c8';
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.fillText('BOOST', W - 210, H - 36);
  // Bottom-left: position tower.
  panel(ctx, 16, H - 216, 168, 200, 'rgba(10,14,22,0.66)');
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.textAlign = 'left';
  game.positions.forEach((car, i) => {
    const y = H - 192 + i * 23;
    ctx.fillStyle = car.driver.player ? '#ffd93d' : '#fff';
    ctx.fillText(`${i + 1}. ${car.driver.name}`, 30, y);
    if (car.driver.player) {
      ctx.fillStyle = '#ff5a1f';
      ctx.fillRect(22, y - 12, 4, 14);
    }
  });
  // Corner banner.
  const corner = cornerAt(player.x, player.y);
  if (corner && game.phase === 'racing') {
    ctx.save();
    ctx.globalAlpha = 0.92;
    ctx.fillStyle = 'rgba(10,14,22,0.7)';
    const w = ctx.measureText(corner).width + 44;
    ctx.font = '800 20px system-ui, sans-serif';
    const w2 = ctx.measureText(corner).width + 44;
    void w;
    ctx.fillRect(W / 2 - w2 / 2, 104, w2, 34);
    ctx.fillStyle = '#ffd93d';
    ctx.textAlign = 'center';
    ctx.fillText(corner, W / 2, 128);
    ctx.restore();
  }
  // Centre messages.
  if (game.phase === 'countdown') {
    drawLights(ctx, game, W, H);
  } else if (game.phase === 'finished') {
    drawResults(ctx, game, W, H);
  } else if (game.banner) {
    ctx.fillStyle = 'rgba(10,14,22,0.75)';
    ctx.font = '900 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const bw = ctx.measureText(game.banner).width + 60;
    ctx.fillRect(W / 2 - bw / 2, H / 2 - 66, bw, 64);
    ctx.fillStyle = '#ffd93d';
    ctx.fillText(game.banner, W / 2, H / 2 - 20);
  }
  if (player.wrongWay && game.phase === 'racing') {
    ctx.fillStyle = '#ef4444';
    ctx.font = '900 34px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('⚠ WRONG WAY', W / 2, H - 150);
  }
  if (game.phase === 'menu') drawMenu(ctx, game, W, H);
  // Controls hint.
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('↑ / W accelerate · ↓ / S brake · ← → steer · SPACE drift · M sound · R restart · Click START to race', W / 2, H - 8);
}

function panel(ctx, x, y, w, h, fill) {
  ctx.fillStyle = fill;
  roundRect(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function drawMinimap(ctx, game, x, y, w, h) {
  panel(ctx, x, y, w, h, 'rgba(10,14,22,0.72)');
  ctx.save();
  ctx.translate(x + 10, y + 10);
  const s = Math.min((w - 20) / 2400, (h - 20) / 1750);
  ctx.scale(s, s);
  ctx.translate(-120, -300);
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 5 / s;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(game.track.points[0][0], game.track.points[0][1]);
  for (let i = 1; i < SAMPLE_COUNT; i++) ctx.lineTo(game.track.points[i][0], game.track.points[i][1]);
  ctx.closePath();
  ctx.stroke();
  for (const car of game.cars) {
    ctx.fillStyle = car.driver.color;
    ctx.beginPath();
    ctx.arc(car.x, car.y, car.driver.player ? 7 / s : 4.5 / s, 0, Math.PI * 2);
    ctx.fill();
    if (car.driver.player) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2 / s;
      ctx.stroke();
    }
  }
  ctx.restore();
  ctx.fillStyle = '#9fb3c8';
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('EMBER COAST', x + 12, y + h - 8);
}

function drawLights(ctx, game, W, H) {
  const cx = W / 2;
  const cy = H / 2 - 40;
  ctx.fillStyle = 'rgba(10,14,22,0.8)';
  ctx.fillRect(cx - 150, cy - 46, 300, 92);
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i < game.lights ? '#ef4444' : '#3a1515';
    ctx.beginPath(); ctx.arc(cx - 90 + i * 90, cy, 30, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke();
  }
  if (game.lights >= 3) {
    ctx.fillStyle = '#22c55e';
    ctx.font = '900 52px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('GO!', cx, cy + 110);
  }
}

function drawMenu(ctx, game, W, H) {
  ctx.fillStyle = 'rgba(8,10,18,0.55)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd93d';
  ctx.font = '900 64px system-ui, sans-serif';
  ctx.fillText('EMBER COAST GP II', W / 2, H / 2 - 110);
  ctx.fillStyle = '#fff';
  ctx.font = '700 24px system-ui, sans-serif';
  ctx.fillText('Sunset circuit · 8 cars · 3 laps · boost pads · drift', W / 2, H / 2 - 66);
  ctx.font = '600 18px system-ui, sans-serif';
  ctx.fillStyle = '#cbd5e1';
  ctx.fillText('Beat KALA, MIRA, BAYU, SARI, DEWA, LUNA and RAKA around the coast.', W / 2, H / 2 - 34);
  ctx.fillText('Brake early for the Anchor Hairpin — the sand is slow.', W / 2, H / 2 - 8);
  // START button (mouse-clickable; also Enter / Space).
  ctx.fillStyle = '#ff5a1f';
  roundRect(ctx, W / 2 - 130, H / 2 + 20, 260, 62, 14);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = '900 30px system-ui, sans-serif';
  ctx.fillText('▶  START RACE', W / 2, H / 2 + 60);
  ctx.fillStyle = '#9fb3c8';
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillText('or press ENTER', W / 2, H / 2 + 108);
  game.startButton = { x: W / 2 - 130, y: H / 2 + 20, w: 260, h: 62 };
}

function drawResults(ctx, game, W, H) {
  ctx.fillStyle = 'rgba(8,10,18,0.62)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd93d';
  ctx.font = '900 54px system-ui, sans-serif';
  const player = game.cars[0];
  const pos = game.positions.indexOf(player) + 1;
  ctx.fillText(pos === 1 ? '🏆 YOU WIN THE GP!' : `FINISH — P${pos} / 8`, W / 2, 110);
  ctx.fillStyle = '#fff';
  ctx.font = '700 22px system-ui, sans-serif';
  ctx.fillText(`Total ${fmtTime(game.raceTime)}   ·   Best lap ${game.bestLap ? fmtTime(game.bestLap) : '--:--.---'}`, W / 2, 148);
  // Standings.
  panel(ctx, W / 2 - 260, 178, 520, 320, 'rgba(10,14,22,0.85)');
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.textAlign = 'left';
  game.positions.forEach((car, i) => {
    const y = 216 + i * 36;
    ctx.fillStyle = car.driver.player ? '#ffd93d' : '#e2e8f0';
    const gap = i === 0 ? fmtTime(car.finishTime || game.raceTime) : `+${fmtGap((car.finishTime || game.raceTime) - (game.positions[0].finishTime || game.raceTime))}`;
    ctx.fillText(`${i + 1}.  ${car.driver.name}  #${car.driver.number}`, W / 2 - 240, y);
    ctx.textAlign = 'right';
    ctx.fillText(gap, W / 2 + 240, y);
    ctx.textAlign = 'left';
  });
  ctx.fillStyle = '#fff';
  ctx.font = '900 24px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Press R to race again', W / 2, 540);
}

export function fmtTime(t) {
  if (t === null || t === undefined || !isFinite(t)) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  const ms = Math.floor((t * 1000) % 1000);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

function fmtGap(t) {
  if (!isFinite(t) || t < 0) return '0.000';
  return `${t.toFixed(3)}s`;
}
