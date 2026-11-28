// Small seeded randomness. mulberry32 gives a stream of numbers for world generation and the
// screenshot scenes, so one seed always builds one world; `hash2`/`hash3` are the stable, stateless
// hashes the renderer and the cave carver use to pick a tile variant or a speck from a cell's
// coordinates (they must not touch the world's stream, or drawing a frame would change the next
// block that falls).
//
// The noise here is deliberately tiny: a lattice value over `hash3`, smoothed, then four octaves of
// fractal noise, plus a ridged variant that carves the quarry's caves into connected tunnels instead
// of round bubbles. Everything is integer-hashed, so large world coordinates never fall into a
// visible lattice pattern the way a multiplied seed can.

export function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** An integer in [lo, hi], both ends included. */
export function randInt(random, lo, hi) {
  if (hi < lo) return lo;
  return lo + Math.floor(random() * (hi - lo + 1));
}

/** One element of `list`, or undefined for an empty one. */
export function pick(random, list) {
  if (!list.length) return undefined;
  return list[Math.min(list.length - 1, Math.floor(random() * list.length))];
}

/**
 * One element of `list` chosen by `weight` (a function of the element). A list whose weights are all
 * zero falls back to an even pick, so a caller can never spin here.
 */
export function pickWeighted(random, list, weight) {
  let total = 0;
  for (const item of list) total += Math.max(0, weight(item));
  if (total <= 0) return pick(random, list);
  let roll = random() * total;
  for (const item of list) {
    roll -= Math.max(0, weight(item));
    if (roll <= 0) return item;
  }
  return list[list.length - 1];
}

/** Fisher–Yates shuffle of a copy of `list`, so world features are placed in a different order. */
export function shuffled(random, list) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Clamp a number into [lo, hi]. */
export function clamp(value, lo, hi) {
  return value < lo ? lo : value > hi ? hi : value;
}

/** Move `from` toward `to` by at most `step`. */
export function approach(from, to, step) {
  if (from < to) return Math.min(to, from + step);
  return Math.max(to, from - step);
}

/** Smooth Hermite ease of `t` (0 to 1), clamped. */
export function smoothstep(t) {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

/** A stateless hash of two integers, in [0, 1). */
export function hash2(x, y) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** A stateless hash of three integers, in [0, 1): used to vary a tile's art per world cell. */
export function hash3(x, y, z) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  h = Math.imul(h ^ (h >>> 13), 3266489917);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * A hash that also takes a float, for per-frame glints that must stay tied to a cell rather than to
 * the frame: the cave's strata shimmer and the crystal's sparkle both key off the world, not a clock,
 * so a paused frame is identical to the next.
 */
export function hashAt(x, y, t) {
  return hash3(x, y, Math.floor(t * 6.0) + 977);
}

/**
 * A 32-bit hash of a string, so a world can be named ("basalt-9", "quarry") instead of only numbered
 * and still rebuild the same way. FNV-1a, with the sign dropped.
 */
export function hashString(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 15;
  return h >>> 0;
}

/** An integer in [0, count) that stays stable for a cell (no stream, so drawing never shifts a world). */
export function pickAt(x, y, salt, count) {
  return Math.floor(hash3(x, y, salt) * count) % count;
}

/** A value hash for one lattice point of a noise field, from a seed and two coordinates. */
function latticeAt(seed, x, y) {
  return hash3(x, y, seed * 31 + 7);
}

/** A smooth value-noise field from a seed, sampled at (x, y) and interpolated between integers. */
export function createNoise(seed) {
  return function noise(x, y) {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = smoothstep(x - x0);
    const fy = smoothstep(y - y0);
    const a = latticeAt(seed, x0, y0) * (1 - fx) + latticeAt(seed, x0 + 1, y0) * fx;
    const b = latticeAt(seed, x0, y0 + 1) * (1 - fx) + latticeAt(seed, x0 + 1, y0 + 1) * fx;
    return a * (1 - fy) + b * fy;
  };
}

/**
 * Fractal noise: several octaves of `createNoise` added at halving amplitude and doubling frequency,
 * then normalised back to [0, 1). This is what gives the quarry's horizon its long roll and its
 * small bumps at once, instead of a staircase of single-tile steps.
 */
export function createFbm(seed, octaves = 3) {
  const layers = [];
  for (let i = 0; i < octaves; i += 1) {
    layers.push({ noise: createNoise(seed + i * 101), freq: 2 ** i, amp: 0.5 ** i });
  }
  let norm = 0;
  for (const layer of layers) norm += layer.amp;
  return function fbm(x, y) {
    let sum = 0;
    for (const layer of layers) sum += layer.noise(x * layer.freq, y * layer.freq) * layer.amp;
    return sum / norm;
  };
}

/**
 * Ridged noise: fold each octave around its middle (|2n - 1|) so valleys become thin ridges. A cave
 * carved where this field is low ends up as a winding tunnel instead of a polka dot of bubbles.
 */
export function createRidged(seed, octaves = 3) {
  const fbm = createFbm(seed, octaves);
  return (x, y) => 1 - Math.abs(fbm(x, y) * 2 - 1);
}

/**
 * A cheap, stable wobble in [-1, 1] for a cell and a step, used where a curve must look hand-drawn:
 * the cave strata and the island's crystal drips both read better with it than with raw noise.
 */
export function wobble(x, y, salt = 0) {
  const a = hash3(x, y, 41 + salt) * Math.PI * 2;
  const b = hash3(y, x, 97 + salt) * Math.PI * 2;
  return Math.sin(a) * 0.6 + Math.cos(b) * 0.4;
}
