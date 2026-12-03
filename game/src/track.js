// track.js — Ember Coast GP II: the coastal circuit itself.
// A closed Catmull-Rom loop through hand-placed control points, sampled into a
// dense centreline with curvature, named corners, boost pads and checkpoints.
// Nothing here is copied from any other game: the shape, the corner names and
// the numbers are this game's own.

export const TRACK_WIDTH = 124;
export const SAMPLE_COUNT = 900;
export const TOTAL_LAPS = 3;

// Control points in travel order (world units, y grows downwards).
// Bottom: beach straight along the sea. East: Sunset Sweeper. Top: fast
// straight into the Anchor Hairpin. West: the return leg runs through the
// middle of the map (Chicane Pasar, Bay Bridge over the inland lagoon,
// Cliff Tunnel dive) so it stays well clear of the beach straight.
const CONTROL_POINTS = [
  [470, 1240], [800, 1268], [1300, 1256], [1750, 1215],
  [2050, 1060], [2180, 830], [2080, 620], [1800, 520],
  [1400, 500], [1050, 540], [820, 640], [830, 880],
  [950, 990], [830, 1080], [620, 1010], [430, 1060], [360, 1120], [385, 1205],
];

export const NAMED_CORNERS = [
  { name: 'BEACH STRAIGHT', at: [1300, 1256], radius: 260 },
  { name: 'SUNSET SWEEPER', at: [2120, 950], radius: 300 },
  { name: 'ANCHOR HAIRPIN', at: [820, 640], radius: 240 },
  { name: 'CHICANE PASAR', at: [900, 1040], radius: 220 },
  { name: 'BAY BRIDGE', at: [520, 1030], radius: 220 },
  { name: 'TEROWONGAN TEBING', at: [370, 1130], radius: 100 },
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Build the sampled centreline: points, tangents, normals and curvature. */
export function buildTrack() {
  const n = CONTROL_POINTS.length;
  const pts = [];
  const per = SAMPLE_COUNT / n;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL_POINTS[(i - 1 + n) % n];
    const p1 = CONTROL_POINTS[i];
    const p2 = CONTROL_POINTS[(i + 1) % n];
    const p3 = CONTROL_POINTS[(i + 2) % n];
    const steps = Math.round(per);
    for (let s = 0; s < steps; s++) pts.push(catmullRom(p0, p1, p2, p3, s / steps));
  }
  while (pts.length > SAMPLE_COUNT) pts.pop();
  while (pts.length < SAMPLE_COUNT) pts.push(pts[pts.length - 1]);

  const tangents = [];
  const normals = [];
  const curvature = [];
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const a = pts[(i - 1 + SAMPLE_COUNT) % SAMPLE_COUNT];
    const b = pts[(i + 1) % SAMPLE_COUNT];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    tangents.push([dx / len, dy / len]);
    normals.push([-dy / len, dx / len]);
  }
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const a = Math.atan2(tangents[i][1], tangents[i][0]);
    const b = Math.atan2(tangents[(i + 2) % SAMPLE_COUNT][1], tangents[(i + 2) % SAMPLE_COUNT][0]);
    let d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    const seg = Math.hypot(
      pts[(i + 2) % SAMPLE_COUNT][0] - pts[i][0],
      pts[(i + 2) % SAMPLE_COUNT][1] - pts[i][1],
    ) || 1;
    curvature.push(Math.abs(d) / seg);
  }
  // One light smoothing pass only: the hairpin's peak curvature must stay
  // a peak, or the AI reads it as a fast corner and runs off the road.
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    curvature[i] = (curvature[(i - 1 + SAMPLE_COUNT) % SAMPLE_COUNT] + curvature[i] * 2 + curvature[(i + 1) % SAMPLE_COUNT]) / 4;
  }
  const length = pts.reduce((sum, p, i) => {
    const q = pts[(i + 1) % SAMPLE_COUNT];
    return sum + Math.hypot(q[0] - p[0], q[1] - p[1]);
  }, 0);
  return { points: pts, tangents, normals, curvature, length };
}

/** Nearest centreline sample to (x, y), searching a window around a hint. */
export function nearestSample(track, x, y, hint) {
  const N = SAMPLE_COUNT;
  let best = hint;
  let bestD = Infinity;
  const window = 48;
  for (let k = -window; k <= window; k++) {
    const i = (((hint + k) % N) + N) % N;
    const p = track.points[i];
    const d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
    if (d < bestD) { bestD = d; best = i; }
  }
  // If the window lost the car (teleport / shot setup), fall back to a full
  // scan — but only accept a sample that is actually near the car, so a
  // car lost in the sand never snaps to the wrong side of the circuit.
  if (bestD > 120 * 120) {
    let fullBest = best;
    let fullD = bestD;
    for (let i = 0; i < N; i++) {
      const p = track.points[i];
      const d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
      if (d < fullD) { fullD = d; fullBest = i; }
    }
    if (fullD < 300 * 300) { best = fullBest; bestD = fullD; }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

/** Lateral offset from the centreline at a sample (positive = left of travel). */
export function lateralOffset(track, sample, x, y) {
  const p = track.points[sample];
  const n = track.normals[sample];
  return (x - p[0]) * n[0] + (y - p[1]) * n[1];
}

/** World position of a centreline sample plus a lateral offset. */
export function samplePosition(track, sample, lateral) {
  const i = (((sample % SAMPLE_COUNT) + SAMPLE_COUNT) % SAMPLE_COUNT);
  const p = track.points[i];
  const n = track.normals[i];
  return [p[0] + n[0] * lateral, p[1] + n[1] * lateral];
}

/** Heading (radians) of the centreline at a sample. */
export function sampleHeading(track, sample) {
  const i = (((sample % SAMPLE_COUNT) + SAMPLE_COUNT) % SAMPLE_COUNT);
  const t = track.tangents[i];
  return Math.atan2(t[1], t[0]);
}

/** Named corner whose zone contains (x, y), or null. */
export function cornerAt(x, y) {
  for (const c of NAMED_CORNERS) {
    const d = Math.hypot(x - c.at[0], y - c.at[1]);
    if (d < c.radius) return c.name;
  }
  return null;
}

// Boost pads: centreline sample nearest a point, drawn as cyan chevrons.
export const BOOST_PADS = [
  { at: [1300, 1256], label: 'BOOST' },
  { at: [1600, 510], label: 'BOOST' },
  { at: [500, 1030], label: 'BOOST' },
];

/** Resolve boost-pad sample indices once the track exists. */
export function resolveBoostPads(track) {
  return BOOST_PADS.map((pad) => {
    const { index } = nearestSample(track, pad.at[0], pad.at[1], 0);
    return { ...pad, sample: index };
  });
}

/** Deterministic pseudo-random helper for decorations (no Math.random in layout). */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
