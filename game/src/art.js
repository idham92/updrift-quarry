// All of the game's art is drawn in code: each block kind gets a 16 by 16 pixel-art tile painted
// from a seeded pattern (dirt grit, stone strata, sand dither, cloud puffs, crystal facets, gem ore,
// hanging vine, spike shards). Each kind has three variants, so a wall does not repeat, and the
// variant is picked from the cell's own coordinates by the renderer.
//
// The digger is a little suited figure with a lamp on its helmet, drawn from rectangles so it can be
// mirrored upside-down when the tide is up.
import { AIR, BLOCKS, CLOUD, CRYSTAL, DIRT, GEM, SAND, SPIKE, STONE, VINE, BEDROCK } from './config.js';
import { createRandom } from './random.js';

const ART = 16; // logical pixels per tile
const VARIANTS = 3;

export function createArt() {
  const tiles = new Map();

  function canvas() {
    const c = document.createElement('canvas');
    c.width = ART;
    c.height = ART;
    return c;
  }

  /** Fill a rectangle of logical pixels. */
  function px(g, x, y, w, h, color) {
    g.fillStyle = color;
    g.fillRect(x, y, w, h);
  }

  function paintBlock(id, variant) {
    const c = canvas();
    const g = c.getContext('2d');
    const b = BLOCKS[id];
    const rng = createRandom(id * 7919 + variant * 104729 + 13);
    g.clearRect(0, 0, ART, ART);

    if (id === SPIKE) {
      paintSpike(g, rng, variant);
      return c;
    }
    if (id === CLOUD) {
      paintCloud(g, rng);
      return c;
    }

    px(g, 0, 0, ART, ART, b.base);
    // Soft seams, not hard lines: a whisper of light on the top edge and shadow on the bottom and
    // right, so a wall reads as blocks without turning into graph paper.
    g.fillStyle = 'rgba(255,255,255,0.09)';
    g.fillRect(0, 0, ART, 1);
    g.fillStyle = 'rgba(0,0,0,0.2)';
    g.fillRect(0, ART - 1, ART, 1);
    g.fillRect(ART - 1, 0, 1, ART);

    // Grit: scattered one-pixel flecks, denser on dirt and sand.
    const flecks = id === DIRT ? 30 : id === SAND ? 26 : id === STONE ? 18 : 12;
    for (let i = 0; i < flecks; i += 1) {
      const x = 1 + Math.floor(rng() * (ART - 2));
      const y = 1 + Math.floor(rng() * (ART - 2));
      px(g, x, y, 1, 1, rng() < 0.5 ? b.fleck : b.light);
    }

    if (id === STONE) {
      // Strata: a couple of broken horizontal bands, nudged by the variant.
      for (let i = 0; i < 3; i += 1) {
        const y = 2 + ((i * 4 + variant) % 12);
        let x = Math.floor(rng() * 4);
        while (x < ART - 1) {
          const len = 2 + Math.floor(rng() * 4);
          px(g, x, y, len, 1, i % 2 ? b.light : b.dark);
          x += len + 1 + Math.floor(rng() * 2);
        }
      }
      if (variant === 2) px(g, 5, 8, 2, 2, b.dark);
      // A hairline crack, so two stone tiles side by side never look stamped.
      if (variant !== 0) {
        let cxp = 2 + Math.floor(rng() * 9);
        let cyp = 3 + Math.floor(rng() * 6);
        for (let i = 0; i < 5; i += 1) {
          px(g, cxp, cyp, 1, 1, b.dark);
          cxp += rng() < 0.5 ? 1 : 0;
          cyp += 1;
        }
      }
    } else if (id === SAND) {
      for (let i = 0; i < 10; i += 1) {
        const x = Math.floor(rng() * (ART - 2));
        const y = Math.floor(rng() * (ART - 2));
        px(g, x, y, 2, 1, rng() < 0.5 ? b.fleck : b.light);
      }
      px(g, 2 + variant * 3, 11, 4, 1, b.light);
    } else if (id === DIRT) {
      for (let i = 0; i < 3; i += 1) {
        const x = 2 + Math.floor(rng() * 10);
        const y = 2 + Math.floor(rng() * 11);
        px(g, x, y, 2, 1, b.dark);
        px(g, x, y + 1, 1, 1, b.fleck);
      }
      if (variant === 0) px(g, 3, 5, 2, 2, '#6f4a2c');
      if (variant === 2) px(g, 10, 9, 2, 2, '#4f3018');
      // A little embedded grit stone, the mark of a crust that has been walked on.
      for (let i = 0; i < 4; i += 1) {
        const x = 2 + Math.floor(rng() * 11);
        const y = 2 + Math.floor(rng() * 11);
        px(g, x, y, 2, 1, '#b09070');
        px(g, x, y + 1, 1, 1, '#5b3a20');
      }
    } else if (id === CRYSTAL) {
      // Facets: two triangular highlights and a bright tip.
      for (let i = 0; i < 4; i += 1) {
        const x = 1 + Math.floor(rng() * 11);
        const y = 1 + Math.floor(rng() * 9);
        px(g, x, y, 2, 1, b.light);
        px(g, x + 1, y + 1, 1, 1, b.dark);
      }
      px(g, 3 + variant, 3, 1, 1, '#ffffff');
      px(g, 11 - variant, 9, 1, 1, '#e8ffff');
    } else if (id === GEM) {
      paintGem(g, b, variant);
    } else if (id === VINE) {
      paintVinePattern(g, b, rng, variant);
    } else if (id === BEDROCK) {
      for (let i = 0; i < 5; i += 1) {
        const x = Math.floor(rng() * 12);
        const y = Math.floor(rng() * 12);
        px(g, x, y, 3, 2, b.light);
        px(g, x + 1, y + 1, 2, 1, b.dark);
      }
    }
    return c;
  }

  function paintCloud(g, rng) {
    const b = BLOCKS[CLOUD];
    px(g, 0, 0, ART, ART, b.base);
    px(g, 0, ART - 2, ART, 2, b.dark);
    px(g, 0, 0, ART, 1, b.light);
    // Puffs: a row of rounded lobes along the top half.
    for (let i = 0; i < 5; i += 1) {
      const x = 1 + Math.floor(rng() * 10);
      const y = 1 + Math.floor(rng() * 5);
      const r = 2 + Math.floor(rng() * 2);
      px(g, x, y, r + 1, r, b.light);
    }
    for (let i = 0; i < 6; i += 1) px(g, Math.floor(rng() * 14), 6 + Math.floor(rng() * 8), 2, 1, b.fleck);
  }

  function paintSpike(g, rng, variant) {
    const b = BLOCKS[SPIKE];
    // Shards on a transparent ground, so a spike reads as a hazard and not as a block.
    const shard = (cx, cy, len, w, lean) => {
      for (let i = 0; i < len; i += 1) {
        const x = cx + Math.round((i / len) * lean * 4);
        const y = cy + i;
        px(g, x - w, y, w * 2 + 1, 1, i < len * 0.5 ? b.light : b.base);
        px(g, x - w, y, 1, 1, b.base);
        px(g, x + w, y, 1, 1, b.dark);
      }
    };
    shard(8, 1, 7, 1, 0.4 + variant * 0.15);
    shard(3, 7, 4 + variant, 1, -0.3);
    shard(12, 6, 5 + (variant % 2), 1, -0.6);
    px(g, 6, 12, 4, 2, b.dark);
    px(g, 7, 13, 2, 1, b.base);
    px(g, 8, 4, 1, 1, '#ffffff');
  }

  function paintGem(g, b, variant) {
    // Stone ground with a cut gem set into it.
    px(g, 4, 4, 8, 8, '#2a2c34');
    const shift = variant - 1;
    const facets = [
      [7, 3, 2, 1, '#f4f8ff'],
      [5, 4, 6, 1, '#ffd9f3'],
      [6, 5, 4, 3, '#ff7bd5'],
      [7 + shift, 5, 2, 3, '#ffe08a'],
      [6, 8, 4, 1, '#b7419a'],
      [8, 4, 1, 1, '#ffffff'],
    ];
    for (const [x, y, w, h, c] of facets) px(g, x, y, w, h, c);
    px(g, 3, 6, 1, 2, b.light);
    px(g, 3, 9, 9, 1, b.dark);
  }

  function paintVinePattern(g, b, rng, variant) {
    // Two or three trailing strands with leaves: the block hangs when it is placed in open air.
    px(g, 0, 0, ART, ART, '#16241c');
    const strands = variant === 0 ? [3, 10] : variant === 1 ? [5, 11] : [2, 7, 13];
    for (const cx of strands) {
      for (let y = 0; y < ART; y += 1) {
        px(g, cx + Math.round(Math.sin(y * 0.7 + cx) * 1.2), y, 2, 1, y % 5 === 0 ? b.light : b.base);
      }
      for (let i = 0; i < 3; i += 1) {
        const y = 2 + i * 5 + Math.floor(rng() * 2);
        const dir = rng() < 0.5 ? -1 : 1;
        px(g, cx + dir * 2, y, 2, 1, b.light);
        px(g, cx + dir * 3, y + 1, 1, 2, b.light);
      }
    }
  }

  /** A tile image for a block kind: `variant` 0 to 2 picks one of the three paint jobs. */
  function tile(id, variant = 0) {
    if (id === AIR) return null;
    const v = ((variant % VARIANTS) + VARIANTS) % VARIANTS;
    const key = id * VARIANTS + v;
    let painted = tiles.get(key);
    if (!painted) {
      painted = paintBlock(id, v);
      tiles.set(key, painted);
    }
    return painted;
  }

  /**
   * The digger, centred in a box. `flip` mirrors it vertically so it hangs from a ceiling when the
   * tide is up; `walk` swings the legs; `facing` mirrors it left or right.
   */
  function drawDigger(g, x, y, w, h, { facing = 1, flip = false, walk = 0, alpha = 1 } = {}) {
    const u = w / 10;
    const swing = Math.sin(walk) * 1.2 * u;
    g.save();
    g.globalAlpha = alpha;
    g.translate(x + w / 2, y + h / 2);
    g.scale(facing, flip ? -1 : 1);

    // Backpack and its strap
    px(g, -4.8 * u, -1.6 * u, 2.2 * u, 5.4 * u, '#a9491f');
    px(g, -4.8 * u, -1.6 * u, 2.2 * u, 1.1 * u, '#c96a33');
    px(g, -4.4 * u, 1.2 * u, 1.4 * u, 1 * u, '#7d3213');

    // Legs and boots (the back leg swings opposite the front one)
    px(g, -2.9 * u, 3.9 * u + swing, 2.5 * u, 3.2 * u, '#225f69');
    px(g, 0.5 * u, 3.9 * u - swing, 2.5 * u, 3.2 * u, '#2b7480');
    px(g, -2.9 * u, 7.1 * u + swing, 2.5 * u, 1.4 * u, '#2a2b38');
    px(g, 0.5 * u, 7.1 * u - swing, 2.5 * u, 1.4 * u, '#2a2b38');

    // Torso with a lighter chest plate and a belt
    px(g, -3.1 * u, -2.6 * u, 6.3 * u, 6.6 * u, '#2f7f8c');
    px(g, -1.7 * u, -1.9 * u, 3.4 * u, 4.6 * u, '#49a3a8');
    px(g, -3.1 * u, 2.9 * u, 6.3 * u, 1.1 * u, '#d9b25a');
    px(g, -0.7 * u, 3.0 * u, 1.5 * u, 0.9 * u, '#f0d38a');

    // Arm and the pick
    px(g, 1.9 * u, -1.6 * u, 1.9 * u, 4.4 * u, '#2b7480');
    px(g, 2.0 * u, 2.7 * u, 1.7 * u, 1.3 * u, '#d9b25a');
    px(g, 3.2 * u, 1.6 * u, 0.9 * u, 5.2 * u, '#8a6132');
    px(g, 2.5 * u, 1.0 * u, 2.6 * u, 1.0 * u, '#c9d4e0');
    px(g, 2.5 * u, 0.7 * u, 1.0 * u, 1.3 * u, '#eef4fb');

    // Helmet, visor and the lamp on top
    px(g, -3.7 * u, -8.4 * u, 7.4 * u, 5.6 * u, '#d9b25a');
    px(g, -3.7 * u, -8.4 * u, 7.4 * u, 1.0 * u, '#f0d38a');
    px(g, -3.7 * u, -3.4 * u, 7.4 * u, 0.7 * u, '#b8903f');
    px(g, -2.3 * u, -7.3 * u, 4.8 * u, 3.1 * u, '#8fe8ff');
    px(g, -2.3 * u, -7.3 * u, 4.8 * u, 1.0 * u, '#d6fbff');
    px(g, -1.4 * u, -6.6 * u, 1.2 * u, 1.2 * u, '#3a3f5c');
    px(g, 0.6 * u, -9.6 * u, 1.8 * u, 1.4 * u, '#ffe9a0');
    g.globalAlpha = alpha * 0.35;
    g.fillStyle = '#ffe9a0';
    g.beginPath();
    g.arc(1.5 * u, -9.0 * u, 2.4 * u, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }

  /** A heart for the HUD: filled with `color`, or an empty outline. */
  function drawHeart(g, x, y, size, filled) {
    const u = size / 9;
    g.save();
    g.translate(x, y);
    const shape = [
      [1, 0, 3, 2], [5, 0, 3, 2],
      [0, 1, 9, 3],
      [1, 4, 7, 2],
      [2, 6, 5, 1],
      [3, 7, 3, 1],
      [4, 8, 1, 1],
    ];
    for (const [px0, py0, pw, ph] of shape) {
      g.fillStyle = filled ? '#ef476f' : '#2b2338';
      g.fillRect(px0 * u, py0 * u, pw * u, ph * u);
      if (filled) {
        g.fillStyle = '#ff9fbb';
        g.fillRect(px0 * u, py0 * u, pw * u, Math.max(1, ph * u * 0.34));
      }
    }
    g.restore();
  }

  /** A cut gem for the gem counter and the pickups. */
  function drawGem(g, x, y, size, glow = 1) {
    const u = size / 10;
    g.save();
    g.translate(x, y);
    if (glow > 0) {
      g.globalAlpha = 0.22 * glow;
      g.fillStyle = '#ff7bd5';
      g.beginPath();
      g.arc(5 * u, 5 * u, 5.4 * u, 0, Math.PI * 2);
      g.fill();
      g.globalAlpha = 1;
    }
    pxu(g, 3, 1, 4, 1, u, '#b8f9ff');
    pxu(g, 2, 2, 6, 2, u, '#6ee7f2');
    pxu(g, 1, 4, 8, 2, u, '#ff7bd5');
    pxu(g, 2, 6, 6, 2, u, '#c9459f');
    pxu(g, 3, 8, 4, 1, u, '#8c2f72');
    pxu(g, 3, 2, 1, 2, u, '#ffffff');
    pxu(g, 6, 5, 2, 1, u, '#ffe08a');
    g.restore();
  }

  /** The tide arrow the HUD shows: up when gravity pulls up, down when it pulls down. */
  function drawTideArrow(g, cx, cy, size, up, color) {
    g.save();
    g.translate(cx, cy);
    g.fillStyle = color;
    g.beginPath();
    if (up) {
      g.moveTo(0, -size);
      g.lineTo(size * 0.85, size * 0.62);
      g.lineTo(-size * 0.85, size * 0.62);
    } else {
      g.moveTo(0, size);
      g.lineTo(size * 0.85, -size * 0.62);
      g.lineTo(-size * 0.85, -size * 0.62);
    }
    g.closePath();
    g.fill();
    g.restore();
  }

  return { tile, drawDigger, drawHeart, drawGem, drawTideArrow, variants: VARIANTS };
}

/** A scaled pixel, for the gem icon. */
function pxu(g, x, y, w, h, u, color) {
  g.fillStyle = color;
  g.fillRect(x * u, y * u, w * u, h * u);
}
