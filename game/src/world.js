// world.js — builds the archipelago: seeded terrain, islands, landmarks, scatter.
// Nothing here draws. It answers questions: what is at (x, y)? Can feet / a hull go there?

import { WORLD, LANDMARKS, DOCKS, ROUTE, EMBER_COUNT, TREE_COUNT, ROCK_COUNT, FLOWER_COUNT } from './config.js';

/** mulberry32 — a tiny deterministic PRNG, so the world is the same every load. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function nextRandom() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smoothstep helper for blending terrain heights. */
function smoothstep(edge0, edge1, x) {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Value noise on a coarse lattice, bilinearly smoothed. Deterministic per seed. */
export function makeNoise(seed) {
  const rand = mulberry32(seed);
  const size = 64;
  const grid = new Float32Array((size + 1) * (size + 1));
  for (let i = 0; i < grid.length; i++) grid[i] = rand();
  const at = (gx, gy) => grid[((gy % size + size) % size) * (size + 1) + ((gx % size + size) % size)];
  return function noise(x, y) {
    const fx = Math.floor(x);
    const fy = Math.floor(y);
    const tx = x - fx;
    const ty = y - fy;
    const sx = tx * tx * (3 - 2 * tx);
    const sy = ty * ty * (3 - 2 * ty);
    const a = at(fx, fy);
    const b = at(fx + 1, fy);
    const c = at(fx, fy + 1);
    const d = at(fx + 1, fy + 1);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
}

/**
 * buildWorld — generate the whole archipelago once.
 * Returns the elevation grid, the scatter (trees, rocks, flowers, embers),
 * the landmarks, docks, route and the helpers the game asks about the world.
 */
export function buildWorld() {
  const cols = Math.ceil(WORLD.width / WORLD.tile);
  const rows = Math.ceil(WORLD.height / WORLD.tile);
  const noise = makeNoise(WORLD.seed);
  const noise2 = makeNoise(WORLD.seed + 7);
  const elevation = new Float32Array(cols * rows);

  // Island mask: one big island left-centre, a second big island right,
  // a small islet south-west and one south-east, all ringed by sea.
  const islandCentres = [
    { x: 0.30, y: 0.50, r: 0.34, h: 0.62 },
    { x: 0.78, y: 0.42, r: 0.26, h: 0.55 },
    { x: 0.20, y: 0.82, r: 0.13, h: 0.45 },
    { x: 0.62, y: 0.86, r: 0.15, h: 0.48 },
  ];

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const nx = (col + 0.5) / cols;
      const ny = (row + 0.5) / rows;
      let h = 0;
      for (const isle of islandCentres) {
        const dx = (nx - isle.x) / isle.r;
        const dy = (ny - isle.y) / isle.r;
        const d = Math.sqrt(dx * dx + dy * dy);
        h = Math.max(h, isle.h * (1 - smoothstep(0.55, 1.0, d)));
      }
      // Rolling hills and a mountain ridge near the Twin Falls.
      const hills = noise(col / 9, row / 9) * 0.28 + noise2(col / 4, row / 4) * 0.12;
      const ridge = 0.30 * Math.exp(-(((nx - 0.5) ** 2) / 0.02 + ((ny - 0.22) ** 2) / 0.012));
      elevation[row * cols + col] = Math.min(1, Math.max(0, h * 0.85 + hills * h + ridge));
    }
  }

  const elevationAt = (x, y) => {
    const col = Math.floor(x / WORLD.tile);
    const row = Math.floor(y / WORLD.tile);
    if (col < 0 || row < 0 || col >= cols || row >= rows) return 0;
    return elevation[row * cols + col];
  };

  // Carve flat, walkable ground under every landmark and the post office, and
  // make sure each dock stands on land while its boat floats in water beside it.
  // Without this a shrine could land on a cliff or in open sea and never be reachable.
  const carve = (cx, cy, innerR, outerR, target) => {
    const c0 = Math.max(0, Math.floor((cx - outerR) / WORLD.tile));
    const c1 = Math.min(cols - 1, Math.ceil((cx + outerR) / WORLD.tile));
    const r0 = Math.max(0, Math.floor((cy - outerR) / WORLD.tile));
    const r1 = Math.min(rows - 1, Math.ceil((cy + outerR) / WORLD.tile));
    for (let row = r0; row <= r1; row++) {
      for (let col = c0; col <= c1; col++) {
        const x = (col + 0.5) * WORLD.tile;
        const y = (row + 0.5) * WORLD.tile;
        const d = Math.hypot(x - cx, y - cy);
        if (d >= outerR) continue;
        const t = d <= innerR ? 1 : 1 - smoothstep(innerR, outerR, d);
        const i = row * cols + col;
        elevation[i] = elevation[i] * (1 - t) + target * t;
      }
    }
  };
  for (const l of LANDMARKS) carve(l.x, l.y, 110, 200, 0.6);
  carve(620, 1500, 120, 220, 0.55); // Lantern Post
  carve(1450, 1560, 110, 200, 0.55); // Ember Market
  for (const d of DOCKS) {
    // Water first, then land: the boat's berth is ~140px from the dock, so the
    // two carves (outer radius 90) never overlap and never fight each other.
    carve(d.boatX, d.boatY, 45, 90, 0.12); // the boat's berth: open water
    carve(d.x, d.y, 45, 90, 0.45); // the dock itself: dry land
  }

  const isWaterAt = (x, y) => elevationAt(x, y) < WORLD.seaLevel;
  const isSandAt = (x, y) => {
    const e = elevationAt(x, y);
    return e >= WORLD.seaLevel && e < WORLD.sandLevel;
  };
  const isCliffAt = (x, y) => elevationAt(x, y) >= WORLD.cliffLevel;

  const rand = mulberry32(WORLD.seed + 101);

  // Scatter: trees on grass, rocks on cliffs, flowers on meadows, embers everywhere land.
  const scatterPoint = (minElev, maxElev, tries = 40) => {
    for (let i = 0; i < tries; i++) {
      const x = 60 + rand() * (WORLD.width - 120);
      const y = 60 + rand() * (WORLD.height - 120);
      const e = elevationAt(x, y);
      if (e >= minElev && e < maxElev) return { x, y };
    }
    return null;
  };

  const trees = [];
  for (let i = 0; i < TREE_COUNT; i++) {
    const p = scatterPoint(WORLD.sandLevel + 0.02, WORLD.cliffLevel - 0.05);
    if (p) trees.push({ ...p, size: 0.8 + rand() * 0.7, kind: rand() < 0.7 ? 'pine' : 'palm' });
  }
  const rocks = [];
  for (let i = 0; i < ROCK_COUNT; i++) {
    const p = scatterPoint(WORLD.cliffLevel - 0.15, 1.01);
    if (p) rocks.push({ ...p, size: 0.6 + rand() * 1.1 });
  }
  const flowers = [];
  for (let i = 0; i < FLOWER_COUNT; i++) {
    const p = scatterPoint(WORLD.sandLevel + 0.02, WORLD.cliffLevel - 0.1);
    if (p) flowers.push({ ...p, hue: Math.floor(rand() * 5) });
  }
  let embers = [];
  for (let i = 0; i < EMBER_COUNT; i++) {
    const p = scatterPoint(WORLD.sandLevel, WORLD.cliffLevel - 0.05);
    if (p) embers.push({ ...p, taken: false, phase: rand() * Math.PI * 2 });
  }
  // Keep the post office, the route and the landmarks clear of trees and rocks.
  const clearings = [
    { x: 620, y: 1500, r: 130 },
    ...LANDMARKS.map((l) => ({ x: l.x, y: l.y, r: 150 })),
    ...DOCKS.map((d) => ({ x: d.x, y: d.y, r: 110 })),
    ...ROUTE.map((p) => ({ x: p.x, y: p.y, r: 90 })),
  ];
  const insideClearing = (x, y) => clearings.some((c) => (x - c.x) ** 2 + (y - c.y) ** 2 < c.r * c.r);
  const keepTrees = trees.filter((t) => !insideClearing(t.x, t.y));
  const keepRocks = rocks.filter((r) => !insideClearing(r.x, r.y));

  /** A circle of radius r can stand at (x, y) on foot: no water, cliff, tree or rock. */
  function canWalkAt(x, y, r) {
    if (x < r || y < r || x > WORLD.width - r || y > WORLD.height - r) return false;
    if (isWaterAt(x, y) || isCliffAt(x, y)) return false;
    for (const t of keepTrees) {
      if ((x - t.x) ** 2 + (y - t.y) ** 2 < (r + 12 * t.size) ** 2) return false;
    }
    for (const rk of keepRocks) {
      if ((x - rk.x) ** 2 + (y - rk.y) ** 2 < (r + 14 * rk.size) ** 2) return false;
    }
    return true;
  }

  /** A hull of radius r can float at (x, y): water only, never land or rock. */
  function canSailAt(x, y, r) {
    if (x < r || y < r || x > WORLD.width - r || y > WORLD.height - r) return false;
    if (!isWaterAt(x, y)) return false;
    for (const rk of keepRocks) {
      if ((x - rk.x) ** 2 + (y - rk.y) ** 2 < (r + 14 * rk.size) ** 2) return false;
    }
    return true;
  }

  // Embers must sit where the courier can actually reach them: drop any that
  // landed against a tree or a rock, then top the count back up.
  embers = embers.filter((e) => canWalkAt(e.x, e.y, 14));
  let emberTries = 0;
  while (embers.length < EMBER_COUNT && emberTries < 400) {
    emberTries++;
    const p = scatterPoint(WORLD.sandLevel, WORLD.cliffLevel - 0.05);
    if (p && canWalkAt(p.x, p.y, 14)) embers.push({ ...p, taken: false, phase: rand() * Math.PI * 2 });
  }

  /** Nearest landmark within range, or null. */
  function nearestLandmark(x, y, range) {
    let best = null;
    let bestD = range * range;
    for (const l of LANDMARKS) {
      const d = (x - l.x) ** 2 + (y - l.y) ** 2;
      if (d < bestD) {
        bestD = d;
        best = l;
      }
    }
    return best;
  }

  /** Nearest dock within range, or null. */
  function nearestDock(x, y, range) {
    let best = null;
    let bestD = range * range;
    for (const d of DOCKS) {
      const dd = (x - d.x) ** 2 + (y - d.y) ** 2;
      if (dd < bestD) {
        bestD = dd;
        best = d;
      }
    }
    return best;
  }

  return {
    cols,
    rows,
    elevation,
    elevationAt,
    isWaterAt,
    isSandAt,
    isCliffAt,
    trees: keepTrees,
    rocks: keepRocks,
    flowers,
    embers,
    landmarks: LANDMARKS,
    docks: DOCKS,
    route: ROUTE,
    canWalkAt,
    canSailAt,
    nearestLandmark,
    nearestDock,
  };
}
