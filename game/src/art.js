// All of the game's art is drawn in code: each block kind gets a 16 by 16 pixel-art tile painted
// from a seeded pattern (dirt grit, stone strata, sand dither, cloud puffs, crystal facets, gem ore,
// hanging vine, spike shards). Each kind has three variants, so a wall does not repeat, and the
// variant is picked from the cell's own coordinates by the renderer.
//
// The quarry's two floors get different paint: stone under the crust is cold and banded, while the
// sky island's crystal is bright enough to read as a lit edge from far below. The digger is a small
// suited figure with a lamp on its helmet, drawn from rectangles so it can hang upside-down when the
// tide is up.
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
      paintCloud(g, rng, variant);
      return c;
    }
    if (id === CRYSTAL) {
      paintCrystal(g, b, rng, variant);
      return c;
    }
    if (id === GEM) {
      paintGemOre(g, b, rng, variant);
      return c;
    }
    if (id === VINE) {
      paintVinePattern(g, b, rng, variant);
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
        let cx = 2 + Math.floor(rng() * 9);
        let cy = 3 + Math.floor(rng() * 6);
        for (let i = 0; i < 5; i += 1) {
          px(g, cx, cy, 1, 1, b.dark);
          cx += rng() < 0.5 ? 1 : 0;
          cy += 1;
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

  function paintCloud(g, rng, variant) {
    const b = BLOCKS[CLOUD];
    px(g, 0, 0, ART, ART, b.base);
    // A soft body: a pale top, a cool belly, and a rim that catches the dawn on the lit edge.
    px(g, 0, 0, ART, 3, b.light);
    px(g, 0, ART - 4, ART, 4, b.dark);
    px(g, 0, ART - 1, ART, 1, 'rgba(72,108,130,0.55)');
    for (let i = 0; i < 5; i += 1) {
      const x = 1 + Math.floor(rng() * 10);
      const y = 1 + Math.floor(rng() * 5);
      const r = 2 + Math.floor(rng() * 2);
      px(g, x, y, r + 1, r, b.light);
    }
    for (let i = 0; i < 6; i += 1) px(g, Math.floor(rng() * 14), 7 + Math.floor(rng() * 6), 2, 1, b.fleck);
    // Two wisps trailing off the bottom, so a cloud bank is not a solid crate.
    const wx = 2 + variant * 3;
    px(g, wx, ART - 5, 5, 1, 'rgba(255,255,255,0.5)');
    px(g, wx + 6, ART - 3, 3, 1, 'rgba(194,221,232,0.6)');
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
    // A thin warning glow around the tallest shard's base.
    px(g, 5, 10, 1, 1, 'rgba(255,120,200,0.55)');
    px(g, 11, 11, 1, 1, 'rgba(255,120,200,0.4)');
  }

  /**
   * Sky crystal: a cool glassy face split into vertical facets, brightest at the top edge, with a
   * couple of white glints. It is the island's signature tile, so it carries more contrast than the
   * quarry's stone — from the ground it reads as a lit hem under the floating rock.
   */
  function paintCrystal(g, b, rng, variant) {
    // The rock behind the crystal, so it still reads as a solid block.
    px(g, 0, 0, ART, ART, b.dark);
    const facets = variant === 0 ? [2, 7, 11] : variant === 1 ? [4, 9, 13] : [1, 6, 10, 14];
    for (let i = 0; i < facets.length; i += 1) {
      const fx = facets[i];
      const wdt = 2 + (i % 2);
      const hgt = 5 + Math.floor(rng() * 8);
      px(g, fx, ART - hgt, wdt, hgt, i % 2 ? b.base : b.light);
      px(g, fx, ART - hgt, wdt, 1, '#e9ffff');
      px(g, fx + wdt - 1, ART - hgt + 1, 1, hgt - 1, b.dark);
    }
    // A cold seam along the top and bottom, the way a cut crystal catches the sky.
    px(g, 0, 0, ART, 2, 'rgba(182,251,255,0.5)');
    px(g, 0, ART - 2, ART, 2, 'rgba(18,112,127,0.7)');
    for (let i = 0; i < 5; i += 1) px(g, 1 + Math.floor(rng() * 14), 2 + Math.floor(rng() * 12), 1, 1, '#ffffff');
    if (variant === 2) px(g, 6, 5, 4, 1, 'rgba(233,255,255,0.85)');
  }

  /** Gem ore: plain stone with a cut gem set into it, glowing its own pink. */
  function paintGemOre(g, b, rng, variant) {
    px(g, 0, 0, ART, ART, b.base);
    for (let i = 0; i < 16; i += 1) px(g, 1 + Math.floor(rng() * 14), 1 + Math.floor(rng() * 14), 1, 1, b.fleck);
    px(g, 3, 3, 10, 10, '#2a2c34');
    px(g, 4, 4, 8, 8, '#20222a');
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
    // Glints in the stone around the seam, so a gem is findable at a glance in a dark wall.
    px(g, 2, 5, 1, 1, 'rgba(255,150,225,0.7)');
    px(g, 13, 8, 1, 1, 'rgba(255,150,225,0.5)');
    px(g, 5, 13, 2, 1, 'rgba(255,205,240,0.35)');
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
    // A dark backing root at the top, so a vine tile set against stone does not look pasted on.
    px(g, 0, 0, ART, 2, '#101b14');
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

    // The lamp's halo, drawn first so the suit sits inside it.
    g.globalAlpha = alpha * 0.3;
    g.fillStyle = '#ffe9a0';
    g.beginPath();
    g.arc(1.4 * u, -9.4 * u, 3.1 * u, 0, Math.PI * 2);
    g.fill();
    g.globalAlpha = alpha;

    // Backpack and its strap
    px(g, -4.8 * u, -1.6 * u, 2.2 * u, 5.4 * u, '#a9491f');
    px(g, -4.8 * u, -1.6 * u, 2.2 * u, 1.1 * u, '#c96a33');
    px(g, -4.4 * u, 1.2 * u, 1.4 * u, 1 * u, '#7d3213');

    // Legs and boots (the back leg swings opposite the front one)
    px(g, -2.9 * u, 3.9 * u + swing, 2.5 * u, 3.2 * u, '#225f69');
    px(g, 0.5 * u, 3.9 * u - swing, 2.5 * u, 3.2 * u, '#2b7480');
    px(g, -2.9 * u, 7.1 * u + swing, 2.5 * u, 1.4 * u, '#2a2b38');
    px(g, 0.5 * u, 7.1 * u - swing, 2.5 * u, 1.4 * u, '#2a2b38');
    // Boot caps glint, so the feet read against dark rock.
    px(g, -2.9 * u, 8.5 * u + swing, 2.5 * u, 0.4 * u, '#59617a');
    px(g, 0.5 * u, 8.5 * u - swing, 2.5 * u, 0.4 * u, '#59617a');

    // Torso with a lighter chest plate, a belt and a little gem emblem on the chest.
    px(g, -3.1 * u, -2.6 * u, 6.3 * u, 6.6 * u, '#2f7f8c');
    px(g, -1.7 * u, -1.9 * u, 3.4 * u, 4.6 * u, '#49a3a8');
    px(g, -1.0 * u, -1.1 * u, 1.4 * u, 1.4 * u, '#ffd98a');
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
    px(g, 0.8 * u, -9.9 * u, 1.4 * u, 0.5 * u, '#fff6d2');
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
    for (const [hx, hy, hw, hh] of shape) {
      g.fillStyle = filled ? '#ef476f' : '#2b2338';
      g.fillRect(hx * u, hy * u, hw * u, hh * u);
      if (filled) {
        g.fillStyle = '#ff9fbb';
        g.fillRect(hx * u, hy * u, hw * u, Math.max(1, hh * u * 0.34));
      } else {
        // The empty heart keeps a thin rim, so a lost heart still shows its shape.
        g.fillStyle = 'rgba(255,160,190,0.16)';
        g.fillRect(hx * u, hy * u, hw * u, 1);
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
      g.globalAlpha = 0.24 * glow;
      g.fillStyle = '#ff7bd5';
      g.beginPath();
      g.arc(5 * u, 5 * u, 5.6 * u, 0, Math.PI * 2);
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

  /**
   * A small tick mark for the tide dial: one chevron pointing the way gravity will pull, drawn in
   * the next tide's colour. The HUD uses a row of them so the coming turn is legible at a glance.
   */
  function drawChevron(g, cx, cy, size, up, color, alpha = 1) {
    g.save();
    g.globalAlpha = alpha;
    g.translate(cx, cy);
    g.strokeStyle = color;
    g.lineWidth = Math.max(1, size * 0.28);
    g.lineCap = 'round';
    g.beginPath();
    const s = up ? -1 : 1;
    g.moveTo(-size, s * size * 0.3);
    g.lineTo(0, -s * size * 0.55);
    g.lineTo(size, s * size * 0.3);
    g.stroke();
    g.restore();
  }

  return { tile, drawDigger, drawHeart, drawGem, drawTideArrow, drawChevron, variants: VARIANTS };
}

/** A scaled pixel, for the HUD's icons. */
function pxu(g, x, y, w, h, u, color) {
  g.fillStyle = color;
  g.fillRect(x * u, y * u, w * u, h * u);
}
