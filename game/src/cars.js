// cars.js — Ember Coast GP II: car physics and the seven AI rivals.
// One arcade model for every car; the rivals differ by profile (top speed,
// acceleration, cornering grip, lateral offset) so each drives differently.
// AI rule that matters most: follow the racing line and brake BEFORE the
// hairpin, never run wide onto the sand.

import { SAMPLE_COUNT, lateralOffset, nearestSample, sampleHeading, samplePosition } from './track.js';

export const KMH_PER_SPEED = 0.42; // world units/sec -> displayed km/h

export const DRIVERS = [
  { name: 'EMBER', number: 1, color: '#ff5a1f', dark: '#c73a08', top: 575, accel: 430, grip: 3.55, lat: 3200, offset: 0, player: true },
  { name: 'KALA', number: 7, color: '#14b8a6', dark: '#0a7a6e', top: 592, accel: 400, grip: 3.0, lat: 2400, offset: -18 },
  { name: 'MIRA', number: 3, color: '#ec4899', dark: '#a92a68', top: 572, accel: 425, grip: 3.42, lat: 3000, offset: 14 },
  { name: 'BAYU', number: 5, color: '#84cc16', dark: '#4d7c0f', top: 556, accel: 440, grip: 3.9, lat: 3400, offset: 22 },
  { name: 'SARI', number: 9, color: '#8b5cf6', dark: '#5b21b6', top: 566, accel: 470, grip: 3.35, lat: 2900, offset: -10 },
  { name: 'DEWA', number: 2, color: '#f59e0b', dark: '#92400e', top: 588, accel: 410, grip: 3.2, lat: 2600, offset: 8 },
  { name: 'LUNA', number: 4, color: '#38bdf8', dark: '#0369a1', top: 562, accel: 435, grip: 3.5, lat: 3100, offset: -24 },
  { name: 'RAKA', number: 6, color: '#ef4444', dark: '#991b1b', top: 578, accel: 445, grip: 3.28, lat: 2800, offset: 18 },
];

export function makeCar(driver, sample, lateral) {
  return {
    driver,
    x: 0, y: 0, heading: 0,
    speed: 0, velX: 0, velY: 0,
    sample, lateral,
    lap: 0, progress: sample, finished: false, finishTime: 0,
    // `lap` counts start-line crossings: 0 on the grid, 1 once the gun
    // crossing starts lap 1, 4 when lap 3 is done. progress stays
    // monotonic because it is lap * N + sample.
    passedMid: false, // set after the mid-track checkpoint; only then does a
    // start-line crossing count as a completed lap.
    offTrack: false, drifting: false, boosting: 0,
    skid: 0, steerVis: 0, wrongWay: false, lastProgress: sample,
  };
}

/** Place a car on the centreline at a sample with a lateral offset. */
export function placeOnTrack(track, car, sample, lateral) {
  const [x, y] = samplePosition(track, sample, lateral);
  car.x = x; car.y = y;
  car.heading = sampleHeading(track, sample);
  car.sample = sample; car.lateral = lateral;
  car.progress = sample;
  car.lastProgress = sample;
}

/** Grid the field behind the start line, rivals ahead, player at the back. */
export function gridField(track, cars) {
  const start = 0;
  cars.forEach((car, i) => {
    const slot = cars.length - 1 - i; // player (index 0) takes the last slot
    const row = Math.floor(slot / 2);
    const side = slot % 2 === 0 ? -26 : 26;
    // Stagger the second car of each row half a car-length back, so the
    // grid order is a strict order (no tied progress on the start line).
    const stagger = slot % 2 === 1 ? 8 : 0;
    placeOnTrack(track, car, (start - 26 - row * 34 - stagger + SAMPLE_COUNT) % SAMPLE_COUNT, side);
    car.speed = 0; car.velX = 0; car.velY = 0;
    car.passedMid = false;
  });
}

function angleDiff(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** Shared arcade step: heading, velocity, grip, off-track drag, boost. */
export function stepCarPhysics(track, car, dt, input) {
  const d = car.driver;
  const onBoostPad = car.boosting > 0;
  const top = d.top * (onBoostPad ? 1.14 : 1) * (car.offTrack ? 0.58 : 1);
  const accel = d.accel * (car.offTrack ? 0.55 : 1);

  if (input.throttle) car.speed += accel * dt;
  if (input.brake) car.speed -= (car.speed > 0 ? 760 : 260) * dt;
  if (!input.throttle && !input.brake) car.speed -= car.speed * 0.35 * dt;
  if (input.throttle && car.speed < 0) car.speed += 500 * dt; // recover from reverse
  car.speed = Math.max(-140, Math.min(top, car.speed));
  if (Math.abs(car.speed) < 4 && !input.throttle && !input.brake) car.speed = 0;

  const speedFactor = Math.min(1, Math.abs(car.speed) / 220);
  const steerRate = 2.9 * (1 - 0.35 * speedFactor);
  const drifting = input.drift && Math.abs(car.speed) > 180;
  car.drifting = drifting;
  const steer = input.steer * steerRate * (drifting ? 1.45 : 1) * (car.speed < 0 ? -1 : 1);
  car.heading += steer * dt;
  car.steerVis = input.steer;

  // Velocity follows heading with grip; drifting keeps old velocity (slide).
  const grip = (car.offTrack ? 2.2 : d.grip) * (drifting ? 0.45 : 1);
  const hx = Math.cos(car.heading);
  const hy = Math.sin(car.heading);
  const targetVx = hx * car.speed;
  const targetVy = hy * car.speed;
  const k = Math.min(1, grip * dt);
  car.velX += (targetVx - car.velX) * k;
  car.velY += (targetVy - car.velY) * k;
  car.x += car.velX * dt;
  car.y += car.velY * dt;
  if (car.boosting > 0) car.boosting -= dt;
  car.skid = drifting ? 1 : Math.max(0, car.skid - dt * 3);
}

/** Refresh a car's track position, lap and progress after moving. */
export function updateTrackState(track, car, raceTime) {
  const near = nearestSample(track, car.x, car.y, car.sample);
  const prev = car.sample;
  car.sample = near.index;
  car.lateral = lateralOffset(track, near.index, car.x, car.y);
  car.offTrack = Math.abs(car.lateral) > 62;
  // Mid-track checkpoint (sample N/2) arms the lap counter.
  if (prev < SAMPLE_COUNT / 2 && near.index >= SAMPLE_COUNT / 2) car.passedMid = true;
  // Lap crossing: sample wrapped from high to low while moving forward.
  // The first crossing (lap 0, before the mid checkpoint) starts lap 1;
  // later crossings count only after the mid checkpoint was passed.
  if (prev > SAMPLE_COUNT - 120 && near.index < 120) {
    if (car.passedMid || car.lap === 0) {
      car.lap += 1;
      car.passedMid = false;
    }
    car.progress = car.lap * SAMPLE_COUNT + near.index;
  } else if (prev < 120 && near.index > SAMPLE_COUNT - 120) {
    car.lap = Math.max(0, car.lap - 1); // crossed backwards over the line
    car.progress = car.lap * SAMPLE_COUNT + near.index;
  } else {
    car.progress = car.lap * SAMPLE_COUNT + near.index;
  }
  car.wrongWay = car.progress < car.lastProgress - 6;
  if (car.progress > car.lastProgress) car.lastProgress = car.progress;
  void raceTime;
}

/**
 * AI brain: pure pursuit of a point ahead on the racing line, with a speed
 * target read from the curvature ahead — so the car brakes before the
 * hairpin instead of sailing onto the sand. A gentle rubber band keeps the
 * pack close all race long.
 */
export function aiInput(track, car, dt, playerProgress, boostPads) {
  const d = car.driver;
  const N = SAMPLE_COUNT;
  // Off the asphalt: aim back at the centreline, slowly, instead of
  // chasing a lookahead point from a stale sample.
  const look = car.offTrack ? 8 : Math.round(18 + Math.abs(car.speed) * 0.085);
  // Racing line: centreline plus the driver's own offset, swaying gently.
  // Kept well inside the asphalt: the car's half-width needs ~13 units.
  const sway = Math.sin(car.progress * 0.004 + d.number * 1.7) * 8;
  const lateral = Math.max(-26, Math.min(26, d.offset + sway));
  const target = samplePosition(track, car.sample + look, car.offTrack ? 0 : lateral);
  const desired = Math.atan2(target[1] - car.y, target[0] - car.x);
  const steer = Math.max(-1, Math.min(1, angleDiff(car.heading, desired) * 2.6));

  // Slowest corner in the next ~1.6 s of road sets the speed target.
  // Two limits: cornering grip (v^2 * k) and the car's own yaw rate —
  // the yaw limit is the binding one in the hairpin, so the car brakes
  // BEFORE it, instead of sailing onto the sand.
  let maxCurv = 0.0004;
  const scan = Math.round(30 + Math.abs(car.speed) * 0.35);
  for (let s = 6; s < scan; s += 2) {
    const c = track.curvature[(car.sample + s) % N];
    if (c > maxCurv) maxCurv = c;
  }
  let targetSpeed = Math.min(Math.sqrt(d.lat / maxCurv), 1.35 / maxCurv);
  targetSpeed = Math.min(d.top, targetSpeed);
  if (car.offTrack) targetSpeed = Math.min(targetSpeed, 140);
  // Rubber band: a car far behind the player gets a little more, ahead a little less.
  const gap = playerProgress - car.progress;
  if (gap > 250) targetSpeed *= 1.05;
  else if (gap < -350) targetSpeed *= 0.96;
  // Boost pads: AI takes them too.
  for (const pad of boostPads) {
    const ds = ((pad.sample - car.sample) % N + N) % N;
    if (ds < 10 && Math.abs(car.lateral) < 40) car.boosting = Math.max(car.boosting, 0.9);
  }
  void dt;
  const throttle = car.speed < targetSpeed;
  const brake = car.speed > targetSpeed + 26;
  return { throttle, brake, steer, drift: Math.abs(steer) > 0.85 && car.speed > 380 };
}

/** Soft circle collision so cars bump instead of passing through each other. */
export function separateCars(cars) {
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const min = 44;
      if (dist > 0.01 && dist < min) {
        const push = (min - dist) / 2;
        const nx = dx / dist;
        const ny = dy / dist;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
        const swap = (a.speed + b.speed) / 2;
        a.speed = a.speed * 0.92 + swap * 0.08;
        b.speed = b.speed * 0.92 + swap * 0.08;
      }
    }
  }
}
