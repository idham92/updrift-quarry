// The block grid and how a world grows from a seed.
//
// A run's world has two floors: an ordinary quarry underground (dirt crust, stone, sand pockets, a
// few gem seams, two open chasms down to the void) and a sky island floating above it, its underside
// crusted in sky crystal with the last gems embedded just inside and vines hanging off its edges.
// The tide passes through the world at each flip, so the one block that falls, sand, falls whichever
// way the tide pulls — which is what makes the underside worth mining.
import {
  AIR,
  BEDROCK,
  BLOCKS,
  CLOUD,
  CRYSTAL,
  DIRT,
  FALL_EVERY,
  GEM,
  SAND,
  SPIKE,
  STONE,
  VINE,
  WORLD,
} from './config.js';
import { createFbm } from './random.js';

export function createWorld(random) {
  const w = WORLD.width;
  const h = WORLD.height;
  const cells = new Uint8Array(w * h);
  const state = {
    surface: new Int16Array(w),
    island: { x0: 0, x1: 0, top: 0, center: 0, underside: new Int16Array(w) },
    gems: [],
    chasms: [],
    spawn: { x: 0, y: 0 },
    settleClock: 0,
  };

  const index = (x, y) => y * w + x;
  const inside = (x, y) => x >= 0 && y >= 0 && x < w && y < h;
  const get = (x, y) => (inside(x, y) ? cells[index(x, y)] : BEDROCK);
  const set = (x, y, id) => {
    if (inside(x, y)) cells[index(x, y)] = id;
  };
  const solid = (x, y) => BLOCKS[get(x, y)].solid;
  const hazard = (x, y) => BLOCKS[get(x, y)].hazard;

  /** A lumpy cloud bank: a wide slab with a puff or two on top. */
  function addCloud(cx, cy, halfWidth) {
    for (let dx = -halfWidth; dx <= halfWidth; dx += 1) {
      const edge = Math.abs(dx) / (halfWidth + 0.001);
      const height = dx === 0 ? 3 : edge > 0.6 ? 1 : 2;
      for (let dy = 0; dy < height; dy += 1) if (get(cx + dx, cy + dy) === AIR) set(cx + dx, cy + dy, CLOUD);
    }
  }

  /** A hollow pocket in the stone, sometimes studded with spike crystal: a warning to mine around. */
  function addCave(cx, cy, halfWidth) {
    for (let dx = -halfWidth; dx <= halfWidth; dx += 1) {
      for (let dy = -1; dy <= 1; dy += 1) if (inside(cx + dx, cy + dy)) set(cx + dx, cy + dy, AIR);
    }
    if (random() < 0.7) set(cx, cy + 1, SPIKE);
    if (random() < 0.35) set(cx + halfWidth - 1, cy, SPIKE);
  }

  /** Bury one gem where it can be reached: it finds a stone cell near (x, y) and swaps it. */
  function buryGem(x, y, tag) {
    for (let tries = 0; tries < 10; tries += 1) {
      const gx = Math.max(1, Math.min(w - 2, x + Math.round((random() - 0.5) * 2)));
      const gy = Math.max(2, Math.min(h - 3, y + Math.round((random() - 0.5) * 2)));
      if (get(gx, gy) === STONE) {
        set(gx, gy, GEM);
        state.gems.push([gx, gy, tag]);
        return;
      }
    }
    set(x, y, GEM);
    state.gems.push([x, y, tag]);
  }

  function generate() {
    cells.fill(AIR);
    state.gems.length = 0;
    state.chasms.length = 0;
    for (let x = 0; x < w; x += 1) state.island.underside[x] = 0;

    // 1. Rolling ground: a dirt crust over a stone body, deep rock at the very bottom. Fractal noise
    //    keeps the horizon from reading as a staircase, and the crust thickness varies with it.
    const hills = createFbm(1337, 3);
    for (let x = 0; x < w; x += 1) {
      const roll = (hills(x * 0.075, 0.5) - 0.5) * 8.5;
      const ground = Math.round(WORLD.ground + roll);
      state.surface[x] = ground;
      const crust = 2 + Math.floor(hills(x * 0.42, 9.5) * 3.5);
      for (let y = ground; y < h; y += 1) {
        const depth = y - ground;
        set(x, y, depth < crust ? DIRT : y >= h - 2 ? BEDROCK : STONE);
      }
      set(x, h - 1, BEDROCK);
    }

    // 2. Sand pockets just under the crust: the one block that falls when the tide turns.
    for (let pocket = 0; pocket < 7; pocket += 1) {
      const cx = 4 + Math.floor(random() * (w - 8));
      const cy = state.surface[cx] + 3 + Math.floor(random() * 7);
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -2; dx <= 2; dx += 1) if (get(cx + dx, cy + dy) === STONE) set(cx + dx, cy + dy, SAND);
      }
    }

    // 2b. Dirt blobs and crystal veins through the stone body, so a deep wall is not one flat grey:
    //     a few soft ellipses of dirt and short sparkles of sky crystal, both still diggable.
    for (let blob = 0; blob < 5; blob += 1) {
      const cx = 6 + Math.floor(random() * (w - 12));
      const cy = state.surface[cx] + 6 + Math.floor(random() * 16);
      const rw = 2 + Math.floor(random() * 4);
      const rh = 1 + Math.floor(random() * 2);
      for (let dy = -rh; dy <= rh; dy += 1) {
        for (let dx = -rw; dx <= rw; dx += 1) {
          if ((dx / rw) ** 2 + (dy / rh) ** 2 > 1) continue;
          if (get(cx + dx, cy + dy) === STONE) set(cx + dx, cy + dy, DIRT);
        }
      }
    }
    for (let vein = 0; vein < 7; vein += 1) {
      let vx = 3 + Math.floor(random() * (w - 6));
      let vy = state.surface[vx] + 4 + Math.floor(random() * 22);
      const len = 3 + Math.floor(random() * 5);
      for (let i = 0; i < len; i += 1) {
        if (inside(vx, vy) && get(vx, vy) === STONE) set(vx, vy, CRYSTAL);
        vx += random() < 0.5 ? 1 : 0;
        vy += random() < 0.5 ? 1 : -1;
      }
    }

    // 3. Chasms: two open shafts straight down past the rock, with nothing at the bottom but void.
    const chasmXs = [
      Math.round(w * 0.17) + Math.floor(random() * 3),
      Math.round(w * 0.83) - Math.floor(random() * 3),
    ];
    for (const cx of chasmXs) {
      const top = Math.min(state.surface[cx], state.surface[cx + 1]);
      for (let y = top; y < h; y += 1) for (let dx = 0; dx <= 1; dx += 1) set(cx + dx, y, AIR);
      state.chasms.push({ x: cx, top });
    }

    // 4. The sky island: a domed rock that floats above the middle of the quarry. Its underside is
    //    the ceiling the digger walks on when the tide is up, so it gets a ragged crystal crust.
    const center = Math.floor(w / 2) + Math.round((random() - 0.5) * 4);
    const half = 12;
    const x0 = center - half;
    const x1 = center + half;
    const underside = state.island.underside;
    state.island.x0 = x0;
    state.island.x1 = x1;
    state.island.center = center;
    for (let x = x0; x <= x1; x += 1) {
      const t = (x - x0) / (x1 - x0);
      const dome = Math.round(6 * Math.sin(Math.PI * t));
      const edge = t < 0.08 || t > 0.92;
      const top = 12 - dome + Math.round((random() - 0.5) * 1.6);
      const thick = (edge ? 3 : 5) + Math.round(6 * Math.sin(Math.PI * t)) + Math.floor(random() * 2.6);
      const bottom = top + thick;
      underside[x] = bottom;
      for (let y = top; y <= bottom; y += 1) {
        let id = STONE;
        if (y <= top + 1) id = DIRT;
        else if (y >= bottom) id = CRYSTAL;
        else if (random() < 0.05) id = CRYSTAL; // crystal veins through the rock
        else if (y >= bottom - 2 && random() < 0.3) id = CRYSTAL;
        set(x, y, id);
      }
      if (x === x0) state.island.top = top;
    }

    // Rock teeth hanging under the island, so it reads as a floating rock from the ground.
    for (const sx of [center - 6, center - 3, center + 3, center + 6]) {
      const len = 2 + Math.floor(random() * 4);
      for (let i = 1; i <= len; i += 1) set(sx, underside[sx] + i, i === len ? CRYSTAL : STONE);
      underside[sx] += len;
    }

    // 5. Three sky gems buried just inside the island, a short dig up through its underside.
    for (const [i, gx] of [center - 8, center, center + 8].entries()) {
      const y = underside[gx] - (2 + (i === 1 ? 2 : 1));
      set(gx, y, GEM);
      state.gems.push([gx, y, 'sky']);
    }

    // 6. Spike crystals along the island's underside and a couple adrift in the gap.
    for (const sx of [center - 10, center - 4, center + 4, center + 10]) set(sx, underside[sx] + 1, SPIKE);
    set(center - 2, underside[center - 2] + 3, SPIKE);
    set(center + 7, underside[center + 7] + 2, SPIKE);

    // 7. Vines hanging off the island's edges, so the silhouette reads at a glance.
    for (const vx of [x0 + 1, x0 + 4, x1 - 4, x1 - 1]) {
      const len = 3 + Math.floor(random() * 5);
      for (let y = underside[vx] + 1; y <= underside[vx] + len; y += 1) if (get(vx, y) === AIR) set(vx, y, VINE);
    }

    // 8. Cloud banks: footholds for a rising digger, kept clear of the island's middle.
    addCloud(12, 24, 6);
    addCloud(24, 17, 4);
    addCloud(84, 24, 6);
    addCloud(72, 17, 4);
    addCloud(10, 7, 4);
    addCloud(86, 6, 4);
    addCloud(58, 4, 3);
    addCloud(center, 2, 5);
    addCloud(center - 17, 24, 2);
    addCloud(center + 17, 24, 2);

    // 9. Three gem seams buried deep under the quarry, spread across its width.
    for (const gx of [Math.round(w * 0.26), Math.floor(w * 0.5) + 5, Math.round(w * 0.74)]) {
      buryGem(gx, state.surface[gx] + 12 + Math.floor(random() * 10), 'deep');
    }

    // 10. Hollow pockets of cave, some of them studded with spike crystals.
    addCave(Math.round(w * 0.34), state.surface[Math.round(w * 0.34)] + 9, 3);
    addCave(Math.round(w * 0.66), state.surface[Math.round(w * 0.66)] + 15, 3);
    addCave(Math.round(w * 0.4), state.surface[Math.round(w * 0.4)] + 23, 2);
    addCave(Math.round(w * 0.78), state.surface[Math.round(w * 0.78)] + 6, 2);

    // 11. A vine tangle in one cave, for the look of it (and two free blocks).
    const vx = Math.round(w * 0.66);
    for (let y = state.surface[vx] + 9; y < state.surface[vx] + 12; y += 1) if (get(vx, y) === AIR) set(vx, y, VINE);

    // 12. The spawn: a clear patch of crust near the middle, so the first frame is never a wall.
    const sx = Math.floor(w / 2) - 14;
    const sy = state.surface[sx];
    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dy = -4; dy <= 0; dy += 1) if (get(sx + dx, sy + dy) !== AIR && dy < 0) set(sx + dx, sy + dy, AIR);
    }
    state.spawn = { x: sx, y: sy - 1 };
  }

  /** Dig the cell; returns the block that was there, or AIR when it cannot be dug. */
  function dig(x, y) {
    const id = get(x, y);
    if (!inside(x, y) || id === AIR || !BLOCKS[id].diggable) return AIR;
    set(x, y, AIR);
    return id;
  }

  /** Place block `id` in an empty cell; false when the cell is taken or outside the world. */
  function place(x, y, id) {
    if (!inside(x, y) || get(x, y) !== AIR) return false;
    set(x, y, id);
    return true;
  }

  /**
   * The tide: every loose block with nothing under it (in the tide's direction) drops one tile.
   * Returns the cells that moved, so the caller can puff dust where the ground gave way.
   */
  function settle(dt, dir) {
    state.settleClock += dt;
    if (state.settleClock < FALL_EVERY) return [];
    state.settleClock -= FALL_EVERY;
    const moved = [];
    if (dir > 0) {
      for (let y = h - 2; y >= 0; y -= 1) {
        for (let x = 0; x < w; x += 1) {
          if (!BLOCKS[get(x, y)].falls) continue;
          if (get(x, y + 1) !== AIR) continue;
          set(x, y + 1, get(x, y));
          set(x, y, AIR);
          moved.push([x, y + 1, get(x, y + 1)]);
        }
      }
    } else {
      for (let y = 1; y < h; y += 1) {
        for (let x = 0; x < w; x += 1) {
          if (!BLOCKS[get(x, y)].falls) continue;
          if (get(x, y - 1) !== AIR) continue;
          set(x, y - 1, get(x, y));
          set(x, y, AIR);
          moved.push([x, y - 1, get(x, y - 1)]);
        }
      }
    }
    return moved;
  }

  /** The first solid cell from the top of column x. */
  function topAt(x) {
    for (let y = 0; y < h; y += 1) if (solid(x, y)) return y;
    return h - 1;
  }

  /** The ground's surface row of column x, in tiles. */
  function surfaceAt(x) {
    const cx = Math.max(0, Math.min(w - 1, Math.floor(x)));
    return state.surface[cx];
  }

  /** The nearest gem still in the grid, for the HUD's compass. */
  function nearestGem(x, y) {
    let best = null;
    let bestDist = Infinity;
    for (let gy = 0; gy < h; gy += 1) {
      for (let gx = 0; gx < w; gx += 1) {
        if (cells[index(gx, gy)] !== GEM) continue;
        const d = Math.hypot(gx + 0.5 - x, gy + 0.5 - y);
        if (d < bestDist) {
          bestDist = d;
          best = { x: gx, y: gy, dist: d };
        }
      }
    }
    return best;
  }

  generate();
  return {
    state,
    get,
    set,
    solid,
    hazard,
    dig,
    place,
    settle,
    topAt,
    surfaceAt,
    nearestGem,
    generate,
    width: w,
    height: h,
  };
}
