// game.js — Ember Coast GP II: the race itself.
// State machine (menu → countdown → racing → finished), lap timing, live
// positions, boost pads, skid marks and drift smoke, camera follow.

import { buildTrack, resolveBoostPads, TOTAL_LAPS, SAMPLE_COUNT } from './track.js';
import { DRIVERS, aiInput, gridField, makeCar, placeOnTrack, separateCars, stepCarPhysics, updateTrackState, KMH_PER_SPEED } from './cars.js';
import { buildDecor } from './render.js';
import { createAudio } from './audio.js';

export function createGame() {
  const track = buildTrack();
  const boostPads = resolveBoostPads(track);
  const cars = DRIVERS.map((d) => makeCar(d, 0, 0));
  const game = {
    track, boostPads, cars,
    decor: buildDecor(track),
    phase: 'menu', // menu | countdown | racing | finished
    time: 0, raceTime: 0, countdownT: 0, lights: 0,
    lapStart: 0, currentLapTime: 0, lastLap: null, bestLap: null,
    positions: [...cars],
    skids: [], particles: [],
    boostMeter: 1, banner: null, bannerT: 0,
    camera: { x: 0, y: 0, zoom: 1.3, view: { left: 0, top: 0, right: 0, bottom: 0 } },
    audio: createAudio(),
    startButton: null,
    keys: {},
    playerLapSeen: 0,
    frozen: false, // shot mode: render a fixed moment, never advance
    shotName: null,
  };
  gridField(track, cars);
  // Grid order is the starting order: the player starts at the back (P8).
  game.positions = [...cars].sort((a, b) => b.progress - a.progress);
  return game;
}

/** Reset the field to the grid and start the light sequence. */
export function startRace(game) {
  gridField(game.track, game.cars);
  game.cars.forEach((c) => { c.lap = 0; c.finished = false; c.finishTime = 0; c.progress = c.sample; c.lastProgress = c.sample; });
  game.phase = 'countdown';
  game.countdownT = 0;
  game.lights = 0;
  game.raceTime = 0;
  game.lapStart = 0;
  game.currentLapTime = 0;
  game.lastLap = null;
  game.bestLap = null;
  game.skids = [];
  game.particles = [];
  game.boostMeter = 1;
  game.banner = null;
  game.positions = [...game.cars].sort((a, b) => b.progress - a.progress);
  game.playerLapSeen = 0;
  game.audio.resume();
}

/** Player input from the held keys. */
export function playerInput(game) {
  const k = game.keys;
  return {
    throttle: !!(k.ArrowUp || k.KeyW),
    brake: !!(k.ArrowDown || k.KeyS),
    steer: (k.ArrowLeft || k.KeyA ? -1 : 0) + (k.ArrowRight || k.KeyD ? 1 : 0),
    drift: !!k.Space,
  };
}

function sortPositions(game) {
  game.positions = [...game.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
}

function checkBoostPad(game, car) {
  if (game.boostMeter < 1 && car.driver.player) return;
  for (const pad of game.boostPads) {
    const ds = ((pad.sample - car.sample) % SAMPLE_COUNT + SAMPLE_COUNT) % SAMPLE_COUNT;
    if (ds < 8 && Math.abs(car.lateral) < 46) {
      if (car.boosting <= 0) {
        car.boosting = 1.1;
        if (car.driver.player) {
          game.boostMeter = 0;
          game.audio.boost();
        }
      }
    }
  }
}

function lapCompleted(game, car) {
  if (car.lap > TOTAL_LAPS && !car.finished) {
    car.finished = true;
    car.finishTime = game.raceTime;
    if (car.driver.player) {
      game.phase = 'finished';
      game.audio.finish();
      // Rivals keep their projected times so the standings read true.
      game.cars.forEach((other) => {
        if (!other.finished) {
          const remaining = (TOTAL_LAPS * SAMPLE_COUNT + SAMPLE_COUNT - other.progress) / Math.max(60, other.speed);
          other.finishTime = game.raceTime + remaining;
        }
      });
      sortPositions(game);
    }
  } else if (car.driver.player && car.lap >= 2 && car.lap <= TOTAL_LAPS) {
    // lap 2 starts = lap 1 done; lap 3 starts = lap 2 done. The gun
    // crossing (lap 1) starts the clock, it completes no lap.
    const lapTime = game.raceTime - game.lapStart;
    game.lastLap = lapTime;
    if (!game.bestLap || lapTime < game.bestLap) game.bestLap = lapTime;
    game.lapStart = game.raceTime;
    game.banner = car.lap === TOTAL_LAPS ? 'FINAL LAP!' : `LAP ${car.lap}`;
    game.bannerT = 2.2;
  }
}

/** One simulation step. */
export function updateGame(game, dt) {
  game.time += dt;
  if (game.frozen) return;
  if (game.phase === 'countdown') {
    game.countdownT += dt;
    const want = Math.min(3, Math.floor(game.countdownT / 0.7) + 1);
    if (want > game.lights) {
      game.lights = want;
      game.audio.countBeep(want >= 3);
      if (want >= 3) {
        game.phase = 'racing';
        game.raceTime = 0;
        game.lapStart = 0;
      }
    }
    return;
  }
  if (game.phase !== 'racing') {
    // Finished: let the world idle (smoke fades, confetti drifts).
    updateParticles(game, dt);
    return;
  }
  game.raceTime += dt;
  game.currentLapTime = game.raceTime - game.lapStart;
  if (game.bannerT > 0) {
    game.bannerT -= dt;
    if (game.bannerT <= 0) game.banner = null;
  }
  game.boostMeter = Math.min(1, game.boostMeter + dt / 6);

  const player = game.cars[0];
  const input = playerInput(game);
  stepCarPhysics(game.track, player, dt, input);
  updateTrackState(game.track, player, game.raceTime);
  checkBoostPad(game, player);
  spawnSkids(game, player, dt);
  // Lap line crossed: the lap counter moved since the last frame.
  if (player.lap !== game.playerLapSeen) {
    game.playerLapSeen = player.lap;
    lapCompleted(game, player);
  }

  for (let i = 1; i < game.cars.length; i++) {
    const car = game.cars[i];
    if (car.finished) continue;
    const ai = aiInput(game.track, car, dt, player.progress, game.boostPads);
    stepCarPhysics(game.track, car, dt, ai);
    updateTrackState(game.track, car, game.raceTime);
    checkBoostPad(game, car);
    spawnSkids(game, car, dt);
    if (car.lap > TOTAL_LAPS) lapCompleted(game, car);
  }
  separateCars(game.cars);
  sortPositions(game);
  updateParticles(game, dt);
  game.audio.update(Math.abs(player.speed) * KMH_PER_SPEED, player.drifting, true);
}

function spawnSkids(game, car, dt) {
  if (!car.drifting && !car.offTrack) return;
  const rear = 20;
  const hx = Math.cos(car.heading);
  const hy = Math.sin(car.heading);
  const px = car.x - hx * rear;
  const py = car.y - hy * rear;
  const nx = -hy;
  const ny = hx;
  for (const side of [-11, 11]) {
    const x = px + nx * side;
    const y = py + ny * side;
    game.skids.push({ x1: x, y1: y, x2: x + car.velX * dt, y2: y + car.velY * dt, life: 1 });
  }
  if (game.skids.length > 500) game.skids.splice(0, game.skids.length - 500);
  if (car.drifting && Math.random() < 0.6) {
    game.particles.push({
      x: px + (Math.random() - 0.5) * 20,
      y: py + (Math.random() - 0.5) * 20,
      size: 6 + Math.random() * 10,
      life: 1,
    });
  }
}

function updateParticles(game, dt) {
  for (const p of game.particles) { p.life -= dt * 1.4; p.size += dt * 14; }
  game.particles = game.particles.filter((p) => p.life > 0);
  for (const s of game.skids) s.life -= dt * 0.08;
  game.skids = game.skids.filter((s) => s.life > 0);
}

/** Follow camera: close on the player, eases in, widens slightly with speed. */
export function updateCamera(game, W, H, dt) {
  const player = game.cars[0];
  const speedKmh = Math.abs(player.speed) * KMH_PER_SPEED;
  const targetZoom = game.shotName === 'cover' ? 1.55 : 1.3 - Math.min(0.18, speedKmh / 260 * 0.18);
  const cam = game.camera;
  cam.zoom += (targetZoom - cam.zoom) * Math.min(1, dt * 3);
  const tx = player.x + Math.cos(player.heading) * 60;
  const ty = player.y + Math.sin(player.heading) * 60;
  cam.x += (tx - cam.x) * Math.min(1, dt * 5);
  cam.y += (ty - cam.y) * Math.min(1, dt * 5);
  const vw = W / cam.zoom;
  const vh = H / cam.zoom;
  cam.view = { left: cam.x - vw / 2, top: cam.y - vh / 2, right: cam.x + vw / 2, bottom: cam.y + vh / 2 };
}
