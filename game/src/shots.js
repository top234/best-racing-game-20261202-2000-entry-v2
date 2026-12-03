// shots.js — Ember Coast GP II: deterministic screenshot moments.
// Each shot places the whole field at exact track samples with exact
// speeds, then freezes the simulation so the browser captures the same
// frame every time. The cover puts the player in P1 at ~240 km/h with
// the chequered line in frame and the pack behind — a leader's shot.

import { SAMPLE_COUNT } from './track.js';
import { placeOnTrack } from './cars.js';

function setSpeed(car, kmh) {
  car.speed = kmh / 0.42;
  const hx = Math.cos(car.heading);
  const hy = Math.sin(car.heading);
  car.velX = hx * car.speed;
  car.velY = hy * car.speed;
}

function arrange(game, placements) {
  game.cars.forEach((car, i) => {
    const p = placements[i];
    placeOnTrack(game.track, car, p.sample, p.lateral);
    setSpeed(car, p.kmh);
    car.lap = p.lap;
    car.progress = p.lap * SAMPLE_COUNT + p.sample;
    car.lastProgress = car.progress;
    car.passedMid = true;
    car.finished = false;
    car.finishTime = 0;
  });
  game.positions = [...game.cars].sort((a, b) => b.progress - a.progress);
  game.frozen = true;
}

export const SHOT_NAMES = ['cover', 'race', 'bridge', 'finish'];

/** Apply a named shot to the game. Returns false for an unknown name. */
export function applyShot(game, name) {
  game.shotName = name;
  const N = SAMPLE_COUNT;
  if (name === 'cover') {
    // Lap 2, player leading by a nose, 240 km/h, finish line just ahead.
    game.phase = 'racing';
    game.raceTime = 92.4;
    game.lapStart = 48.1;
    game.currentLapTime = 44.3;
    game.bestLap = 44.812;
    game.boostMeter = 0.85;
    arrange(game, [
      { sample: N - 25, lateral: 6, kmh: 240, lap: 2 },
      { sample: N - 70, lateral: -20, kmh: 232, lap: 2 },
      { sample: N - 85, lateral: 22, kmh: 229, lap: 2 },
      { sample: N - 120, lateral: -6, kmh: 226, lap: 2 },
      { sample: N - 145, lateral: 18, kmh: 224, lap: 2 },
      { sample: N - 180, lateral: -22, kmh: 221, lap: 2 },
      { sample: N - 205, lateral: 8, kmh: 219, lap: 2 },
      { sample: N - 245, lateral: -12, kmh: 216, lap: 2 },
    ]);
    return true;
  }
  if (name === 'race') {
    // Lap 1, Sunset Sweeper: player P4, drifting through the fast right-hander.
    game.phase = 'racing';
    game.raceTime = 31.7;
    game.lapStart = 0;
    game.currentLapTime = 31.7;
    game.bestLap = null;
    game.boostMeter = 0.6;
    const sweeper = 290; // centreline sample inside the Sunset Sweeper
    arrange(game, [
      { sample: sweeper + 6, lateral: 10, kmh: 198, lap: 1 },
      { sample: sweeper + 42, lateral: -16, kmh: 204, lap: 1 },
      { sample: sweeper + 58, lateral: 20, kmh: 201, lap: 1 },
      { sample: sweeper + 88, lateral: -8, kmh: 196, lap: 1 },
      { sample: sweeper - 22, lateral: 14, kmh: 192, lap: 1 },
      { sample: sweeper - 48, lateral: -18, kmh: 190, lap: 1 },
      { sample: sweeper - 80, lateral: 6, kmh: 188, lap: 1 },
      { sample: sweeper - 104, lateral: -10, kmh: 186, lap: 1 },
    ]);
    game.cars[0].drifting = true;
    game.cars[0].skid = 1;
    game.skids = [];
    for (let k = 0; k < 14; k++) {
      const t = k / 14;
      game.skids.push({
        x1: game.cars[0].x - Math.cos(game.cars[0].heading) * (30 + t * 90) - 11,
        y1: game.cars[0].y - Math.sin(game.cars[0].heading) * (30 + t * 90),
        x2: game.cars[0].x - Math.cos(game.cars[0].heading) * (36 + t * 90) - 11,
        y2: game.cars[0].y - Math.sin(game.cars[0].heading) * (36 + t * 90),
        life: 0.9,
      });
    }
    game.particles = [
      { x: game.cars[0].x - 40, y: game.cars[0].y + 18, size: 14, life: 0.8 },
      { x: game.cars[0].x - 58, y: game.cars[0].y + 26, size: 18, life: 0.6 },
      { x: game.cars[0].x - 76, y: game.cars[0].y + 12, size: 22, life: 0.45 },
    ];
    return true;
  }
  if (name === 'bridge') {
    // Lap 2, Bay Bridge: the pack bunched over the lagoon causeway.
    game.phase = 'racing';
    game.raceTime = 74.2;
    game.lapStart = 46.9;
    game.currentLapTime = 27.3;
    game.bestLap = 45.104;
    game.boostMeter = 0.4;
    const bridge = 725; // centreline sample on the Bay Bridge (lagoon crossing)
    arrange(game, [
      { sample: bridge + 4, lateral: -4, kmh: 214, lap: 2 },
      { sample: bridge + 26, lateral: 16, kmh: 218, lap: 2 },
      { sample: bridge + 38, lateral: -20, kmh: 212, lap: 2 },
      { sample: bridge - 14, lateral: 10, kmh: 210, lap: 2 },
      { sample: bridge - 30, lateral: -14, kmh: 208, lap: 2 },
      { sample: bridge - 52, lateral: 20, kmh: 205, lap: 2 },
      { sample: bridge - 70, lateral: -8, kmh: 203, lap: 2 },
      { sample: bridge - 96, lateral: 12, kmh: 200, lap: 2 },
    ]);
    return true;
  }
  if (name === 'finish') {
    // Race over: player wins, results panel on screen, finish line behind.
    game.phase = 'finished';
    game.raceTime = 138.642;
    game.bestLap = 44.812;
    game.currentLapTime = 45.218;
    game.boostMeter = 1;
    const order = [0, 1, 4, 2, 5, 3, 6, 7]; // car indices in finishing order
    const times = [138.642, 139.911, 141.203, 141.870, 143.455, 144.102, 145.738, 147.319];
    game.cars.forEach((car, i) => {
      const rank = order.indexOf(i);
      placeOnTrack(game.track, car, (40 - rank * 46 + SAMPLE_COUNT) % SAMPLE_COUNT, rank % 2 === 0 ? -18 : 18);
      car.lap = 4;
      car.finished = true;
      car.finishTime = times[rank];
      car.speed = 0; car.velX = 0; car.velY = 0;
      car.progress = 4 * SAMPLE_COUNT + car.sample;
    });
    game.positions = order.map((i) => game.cars[i]);
    game.frozen = true;
    return true;
  }
  game.shotName = null;
  return false;
}
