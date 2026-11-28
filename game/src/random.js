// Small seeded randomness. mulberry32 gives a stream of numbers for world generation and the
// screenshot scenes, so one seed always builds one world; `hash2` is the stable, stateless hash the
// renderer uses to pick a tile variant from a cell's coordinates (it must not touch the world's
// stream, or drawing a frame would change the next block that falls).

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
  return lo + Math.floor(random() * (hi - lo + 1));
}

/** One element of `list`. */
export function pick(random, list) {
  return list[Math.floor(random() * list.length) % list.length];
}

/** A stateless hash of two integers, in [0, 1). */
export function hash2(x, y) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** A value hash for one lattice point of a noise field, from a seed and two coordinates. */
function latticeAt(seed, x, y) {
  return hash2(x + seed * 977, y - seed * 613);
}

/** A smooth value-noise field from a seed, sampled at (x, y) and interpolated between integers. */
export function createNoise(seed) {
  const smooth = (t) => t * t * (3 - 2 * t);
  return function noise(x, y) {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = smooth(x - x0);
    const fy = smooth(y - y0);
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
