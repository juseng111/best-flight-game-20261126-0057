// noise.js — SkyCourier's seeded terrain maths.
// One small deterministic value-noise field, shared by the terrain mesh
// (terrain.js) and by the flight model, which asks it how high the ground
// is under the aircraft (physics.js). Nothing here touches the DOM.

export function makeRng(seed) {
  // Mulberry32: tiny, fast, repeatable from one integer seed.
  let a = seed >>> 0;
  return function nextRandom() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashGrid(ix, iz, seed) {
  // A stable pseudo-random value in [0, 1) for one integer grid corner.
  let h = (ix * 374761393 + iz * 668265263 + seed * 974634211) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (((h ^ (h >>> 16)) >>> 0) % 10000) / 10000;
}

function smooth(t) {
  return t * t * (3 - 2 * t);
}

export function valueNoise2D(x, z, seed) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = smooth(x - ix);
  const fz = smooth(z - iz);
  const a = hashGrid(ix, iz, seed);
  const b = hashGrid(ix + 1, iz, seed);
  const c = hashGrid(ix, iz + 1, seed);
  const d = hashGrid(ix + 1, iz + 1, seed);
  const ab = a + (b - a) * fx;
  const cd = c + (d - c) * fx;
  return ab + (cd - ab) * fz;
}

export function fbm2D(x, z, seed, octaves) {
  // Fractal Brownian motion: layered noise, each layer twice as fine and
  // half as strong, so hills get both broad shapes and fine detail.
  let sum = 0;
  let amp = 1;
  let freq = 1;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += amp * valueNoise2D(x * freq, z * freq, seed + o * 101);
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return sum / norm;
}

// Island shape: 1 in the middle, falling to 0 past the shore radius.
export function islandFalloff(x, z, radius) {
  const d = Math.sqrt(x * x + z * z) / radius;
  const t = Math.max(0, Math.min(1, d));
  return Math.pow(Math.max(0, 1 - t * t), 1.4);
}

// The one height function for the whole island. x and z are metres from the
// island centre; the answer is metres above sea level.
export function terrainHeightAt(x, z) {
  const island = islandFalloff(x, z, 1500);
  if (island <= 0) return -6; // open sea floor, below the water line
  const rolling = fbm2D(x * 0.0016, z * 0.0016, 11, 4); // broad hills
  const rugged = fbm2D(x * 0.006, z * 0.006, 47, 3); // rocky detail
  const ridge = 1 - Math.abs(2 * fbm2D(x * 0.0011 + 7.3, z * 0.0011 - 2.1, 83, 3) - 1);
  let height = 6 + rolling * 46 + rugged * 16 + ridge * ridge * 95;
  height *= 0.35 + 0.65 * island;
  // The airfield valley: flatten a strip around the runway so landings read.
  const valley = valleyFlatten(x, z);
  height = height * (1 - valley) + 8 * valley;
  // The river bed: carve a shallow channel winding down to the lake.
  const river = riverCarve(x, z);
  height -= river * 12;
  // The lake basin in the west: press the ground down so the lake sits
  // in a bowl instead of being buried under a hill.
  const lakeDx = (x + 1150) / 210;
  const lakeDz = (z + 180) / 210;
  const lakeD2 = lakeDx * lakeDx + lakeDz * lakeDz;
  if (lakeD2 < 1) {
    const t = Math.pow(1 - lakeD2, 2);
    height = height * (1 - t) + 0.5 * t;
  }
  return height;
}

function valleyFlatten(x, z) {
  // Runway runs east-west centred near (150, -260). Flatten fully over
  // the strip itself, then fall off softly, so the strip sits on level
  // ground instead of being buried by the hills at its edges.
  const dx = Math.abs(x - 150) / 420;
  const dz = Math.abs(z + 260) / 190;
  const d = Math.max(dx / 0.62, dz / 0.3);
  if (d <= 1) return 1;
  if (d >= 1.6) return 0;
  const t = (d - 1) / 0.6;
  return Math.pow(1 - t, 2);
}

export function riverPathZ(x) {
  // The river's centre line: a gentle S-curve from the north hills to the
  // lake in the south-west.
  return 120 * Math.sin(x * 0.0016) + 60 * Math.sin(x * 0.004 + 1.7) - 80;
}

function riverCarve(x, z) {
  const dz = Math.abs(z - riverPathZ(x));
  if (dz > 90) return 0;
  const t = 1 - dz / 90;
  return t * t;
}

export function clampToIsland(x, z, radius) {
  const d = Math.sqrt(x * x + z * z);
  if (d <= radius) return [x, z];
  const s = radius / d;
  return [x * s, z * s];
}
