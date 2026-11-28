// Drawing. The sky is a painted gradient with a slow field of stars, aurora bands and a pale moon;
// the world is the pixel-art tiles; on top sit the digger, its debris, the aim box, and a HUD of
// hearts, gems, the tide clock and the depth. Title, pause, win and game-over screens are drawn over
// the same world, so the game never leaves it.
//
// Below the ground line the sky is painted over with an opaque rock layer, one column at a time,
// following each column's own surface row and fading into darkness above it: a mined room reads as a
// cave lit only by the digger's lamp, never as a hole cut out of the sky. Two passes finish it — a
// depth gradient and a set of world-aligned strata seams — so a deep shaft has a floor to stand on
// visually, not just a flat dark rectangle.
//
// The tiles get a rim light where they meet open air: a warm dawn edge on a top face, a cold crystal
// edge on an underside. That is what makes the sky island read as a lit floating rock from the
// quarry floor, and it costs one extra line per exposed face.
import {
  AIR,
  BLOCKS,
  CAVE,
  CRYSTAL,
  FLIP_SECONDS,
  GEM,
  GEMS_TOTAL,
  HUD,
  HOTBAR,
  ISLAND,
  LAMP,
  MAX_HEARTS,
  PLAYER,
  SKY,
  SPIKE,
  TILE,
  VIEW,
  WORLD,
} from './config.js';
import { MODE_LOST, MODE_PAUSED, MODE_PLAY, MODE_TITLE, MODE_WON } from './game.js';
import { createRandom, hash2 } from './random.js';

const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';
const MONO = '"Consolas", "Lucida Console", monospace';
const BUTTON = { w: 310, h: 68 };

/** The one button a title, win or game-over screen shows. */
export function screenButton(mode) {
  const x = (VIEW.width - BUTTON.w) / 2;
  if (mode === MODE_TITLE) return { x, y: 486, w: BUTTON.w, h: BUTTON.h, label: 'START DIGGING' };
  if (mode === MODE_WON) return { x, y: 486, w: BUTTON.w, h: BUTTON.h, label: 'DIG AGAIN' };
  if (mode === MODE_LOST) return { x, y: 486, w: BUTTON.w, h: BUTTON.h, label: 'RESTART' };
  return null;
}

/** Whether a screen point is on the screen's button. */
export function hitButton(mode, x, y) {
  const b = screenButton(mode);
  return !!b && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
}

export function formatTime(seconds) {
  const s = Math.floor(seconds);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function createRenderer(canvas, art) {
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  const g = canvas.getContext('2d');
  g.imageSmoothingEnabled = false;

  // The cave: an opaque, speckled rock tile. Being a pattern, it repeats seamlessly and is anchored
  // to the world, so the cave floor slides past naturally as the camera moves.
  const rockTex = document.createElement('canvas');
  rockTex.width = 64;
  rockTex.height = 64;
  const rockG = rockTex.getContext('2d');
  rockG.fillStyle = CAVE.deep;
  rockG.fillRect(0, 0, 64, 64);
  const rockRandom = createRandom(4242);
  for (let i = 0; i < 380; i += 1) {
    rockG.fillStyle = rockRandom() < 0.5 ? CAVE.fleck : 'rgba(0,0,0,0.45)';
    rockG.fillRect(Math.floor(rockRandom() * 64), Math.floor(rockRandom() * 64), 1 + Math.floor(rockRandom() * 2), 1);
  }
  // A few embedded stones, so a mined room has something for the eye to hold on to.
  for (let i = 0; i < 9; i += 1) {
    const rx = Math.floor(rockRandom() * 58);
    const ry = Math.floor(rockRandom() * 58);
    rockG.fillStyle = 'rgba(120,140,190,0.18)';
    rockG.fillRect(rx, ry, 3 + Math.floor(rockRandom() * 3), 2);
    rockG.fillStyle = 'rgba(0,0,0,0.3)';
    rockG.fillRect(rx, ry + 2, 3, 1);
  }
  // A handful of faint strata lines, a tile or two apart.
  for (let i = 0; i < 5; i += 1) {
    rockG.fillStyle = CAVE.strata[i % CAVE.strata.length];
    rockG.fillRect(0, 6 + i * 13, 64, 1);
  }
  const rockPattern = g.createPattern(rockTex, 'repeat');

  // The blend at the boundary: an opaque-at-the-bottom, clear-at-the-top strip the width of the
  // world, drawn once across the horizon (not per column, which would show a vertical seam at every
  // step in the terrain).
  const FADE_H = 160;
  const fadeStrip = document.createElement('canvas');
  fadeStrip.width = 8;
  fadeStrip.height = FADE_H;
  const fadeG = fadeStrip.getContext('2d');
  const fade = fadeG.createLinearGradient(0, 0, 0, FADE_H);
  fade.addColorStop(0, 'rgba(9,8,18,0)');
  fade.addColorStop(0.35, 'rgba(11,12,26,0.55)');
  fade.addColorStop(0.72, 'rgba(13,13,30,0.92)');
  fade.addColorStop(1, 'rgba(14,13,32,1)');
  fadeG.fillStyle = fade;
  fadeG.fillRect(0, 0, 8, FADE_H);

  // A little shading strip reused on every block edge that meets open air, so a mined room has
  // corners instead of a flat hole. Drawn as one cached swatch and stretched.
  const SHADE = 12;
  const shadeStrip = document.createElement('canvas');
  shadeStrip.width = 4;
  shadeStrip.height = SHADE;
  const shadeG = shadeStrip.getContext('2d');
  const shade = shadeG.createLinearGradient(0, 0, 0, SHADE);
  shade.addColorStop(0, 'rgba(3,4,10,0.62)');
  shade.addColorStop(1, 'rgba(3,4,10,0)');
  shadeG.fillStyle = shade;
  shadeG.fillRect(0, 0, 4, SHADE);

  // The light a block face catches: a warm line for a top face in the sky, a cold one undersurface.
  const rimWarm = document.createElement('canvas');
  rimWarm.width = TILE;
  rimWarm.height = 4;
  const rimWarmG = rimWarm.getContext('2d');
  const warm = rimWarmG.createLinearGradient(0, 0, 0, 4);
  warm.addColorStop(0, 'rgba(255,214,164,0.30)');
  warm.addColorStop(1, 'rgba(255,214,164,0)');
  rimWarmG.fillStyle = warm;
  rimWarmG.fillRect(0, 0, TILE, 4);

  const rimCold = document.createElement('canvas');
  rimCold.width = TILE;
  rimCold.height = 5;
  const rimColdG = rimCold.getContext('2d');
  const cold = rimColdG.createLinearGradient(0, 0, 0, 5);
  cold.addColorStop(0, 'rgba(150,240,255,0.34)');
  cold.addColorStop(1, 'rgba(150,240,255,0)');
  rimColdG.fillStyle = cold;
  rimColdG.fillRect(0, 0, TILE, 5);

  const starRandom = createRandom(90210);
  const stars = [];
  for (let i = 0; i < 240; i += 1) {
    stars.push({
      x: starRandom() * (VIEW.width + 40),
      y: starRandom() * (VIEW.height + 40),
      r: starRandom() < 0.84 ? 1 : 2,
      a: 0.15 + starRandom() * 0.65,
      tw: starRandom() * Math.PI * 2,
    });
  }

  function box(x, y, w, h, r, fill, stroke, lineWidth = 2) {
    g.beginPath();
    g.roundRect(x, y, w, h, r);
    if (fill) {
      g.fillStyle = fill;
      g.fill();
    }
    if (stroke) {
      g.strokeStyle = stroke;
      g.lineWidth = lineWidth;
      g.stroke();
    }
  }

  function text(str, x, y, opts = {}) {
    const {
      size = 20,
      weight = 'bold',
      color = '#f4f7ff',
      align = 'left',
      font = FONT,
      alpha = 1,
      spacing = '0px',
      shadow = 0,
      baseline = 'alphabetic',
    } = opts;
    g.save();
    g.globalAlpha = alpha;
    g.font = `${weight} ${size}px ${font}`;
    g.textAlign = align;
    g.textBaseline = baseline;
    g.letterSpacing = spacing;
    if (shadow) {
      g.shadowColor = 'rgba(2,3,10,0.65)';
      g.shadowBlur = shadow;
      g.shadowOffsetY = 3;
    }
    g.fillStyle = color;
    g.fillText(str, x, y);
    g.restore();
  }

  function fitSize(str, maxWidth, size, weight = 'bold') {
    let s = size;
    g.font = `${weight} ${s}px ${FONT}`;
    while (s > 10 && g.measureText(str).width > maxWidth) {
      s -= 2;
      g.font = `${weight} ${s}px ${FONT}`;
    }
    return s;
  }

  function pill(x, y, w, h, fill, stroke) {
    box(x, y, w, h, h / 2, fill, stroke);
  }

  function plaque(x, y, w, h, tint = 'rgba(8,10,22,0.58)') {
    box(x, y, w, h, 14, tint, 'rgba(150,210,235,0.18)');
  }

  function drawSky(game, time) {
    const { camera } = game;
    const horizon = WORLD.ground * TILE - camera.y;
    const grad = g.createLinearGradient(0, horizon - 1600, 0, horizon + 80);
    grad.addColorStop(0, SKY.top);
    grad.addColorStop(0.28, SKY.upper);
    grad.addColorStop(0.56, SKY.mid);
    grad.addColorStop(0.78, SKY.low);
    grad.addColorStop(0.92, SKY.glow);
    grad.addColorStop(1, SKY.ember);
    g.fillStyle = grad;
    g.fillRect(0, 0, VIEW.width, VIEW.height);

    // Stars, wrapped so the field never runs out, drifting with the camera.
    const spanX = VIEW.width + 40;
    const spanY = VIEW.height + 40;
    for (const s of stars) {
      const sx = (((s.x - camera.x * 0.32) % spanX) + spanX) % spanX - 20;
      const sy = (((s.y - camera.y * 0.32) % spanY) + spanY) % spanY - 20;
      const twinkle = 0.55 + 0.45 * Math.sin(s.tw + time * 1.4);
      g.fillStyle = `rgba(220,235,255,${(s.a * twinkle).toFixed(3)})`;
      g.fillRect(Math.round(sx), Math.round(sy), s.r, s.r);
    }

    // Two slow aurora ribbons, so the high sky has some movement of its own.
    for (let band = 0; band < 2; band += 1) {
      const y0 = 120 + band * 150 - camera.y * 0.18;
      const drift = Math.sin(time * 0.24 + band * 2.1) * 60;
      const wave = g.createLinearGradient(0, y0 - 90, 0, y0 + 90);
      wave.addColorStop(0, 'rgba(90,230,210,0)');
      wave.addColorStop(0.5, band === 0 ? SKY.auroraUp : SKY.auroraDown);
      wave.addColorStop(1, 'rgba(90,230,210,0)');
      g.fillStyle = wave;
      g.beginPath();
      g.moveTo(-40, y0 + 70);
      for (let x = -40; x <= VIEW.width + 40; x += 40) {
        g.lineTo(x, y0 + Math.sin((x + drift) * 0.006 + band) * 46);
      }
      g.lineTo(VIEW.width + 40, y0 - 90);
      g.lineTo(-40, y0 - 90);
      g.closePath();
      g.fill();
    }

    // A pale moon, high and far away.
    const mx = 250 - camera.x * 0.04;
    const my = 300 - camera.y * 0.04;
    const halo = g.createRadialGradient(mx, my, 10, mx, my, 150);
    halo.addColorStop(0, 'rgba(255,242,214,0.32)');
    halo.addColorStop(0.55, 'rgba(255,236,206,0.10)');
    halo.addColorStop(1, 'rgba(255,242,214,0)');
    g.fillStyle = halo;
    g.fillRect(mx - 160, my - 160, 320, 320);
    g.fillStyle = '#f6ecd6';
    g.beginPath();
    g.arc(mx, my, 44, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(198,182,152,0.55)';
    for (const [dx, dy, r] of [[-13, -9, 9], [12, 6, 7], [-4, 16, 5], [18, -16, 4]]) {
      g.beginPath();
      g.arc(mx + dx, my + dy, r, 0, Math.PI * 2);
      g.fill();
    }

    // The dawn lying along the horizon, under everything: a warm band that only shows where the
    // ground's silhouette has not covered it yet.
    if (horizon > 0) {
      const dawn = g.createLinearGradient(0, horizon - 260, 0, horizon + 20);
      dawn.addColorStop(0, 'rgba(255,168,120,0)');
      dawn.addColorStop(0.72, 'rgba(255,170,120,0.16)');
      dawn.addColorStop(1, 'rgba(255,196,140,0.34)');
      g.fillStyle = dawn;
      g.fillRect(0, horizon - 260, VIEW.width, 290);
    }
  }

  /**
   * Paint the rock under each visible column, opaque, then blend the sky into it along the landscape's
   * highest surface. The pattern is anchored to the world (drawn in world coordinates), so the rock
   * slides past the camera instead of sticking to the screen.
   */
  function drawCave(game) {
    const { world, camera } = game;
    const camX = Math.round(camera.x);
    const camY = Math.round(camera.y);
    const first = Math.max(0, Math.floor(camX / TILE) - 1);
    const last = Math.min(world.width - 1, Math.ceil((camX + VIEW.width) / TILE) + 1);
    const bottom = camY + VIEW.height + TILE;
    let highest = WORLD.ground;

    g.save();
    g.translate(-camX, -camY);
    g.fillStyle = rockPattern ?? CAVE.deep;
    for (let x = first; x <= last; x += 1) {
      const surface = world.state.surface[x] || WORLD.ground;
      const top = surface * TILE;
      if (surface < highest) highest = surface;
      if (top - camY > VIEW.height) continue;
      g.fillRect(x * TILE, top, TILE, bottom - top);
    }

    // Strata seams: a handful of rows across the whole width, world-aligned and broken by hash, so
    // the underground reads as bedded rock rather than a repeating texture. Only rows below the
    // horizon are drawn, and only where the pattern would show.
    const rowTop = Math.max(Math.floor(highest / 1), Math.floor(camY / TILE) - 1);
    for (let y = rowTop; y <= Math.floor(bottom / TILE); y += 1) {
      if (y < highest + 1) continue;
      const offset = Math.floor(hash2(y, 17) * 3);
      for (const dy of [0, 2]) {
        const alpha = dy === 0 ? 0.55 : 0.3;
        g.fillStyle = `rgba(96,120,175,${alpha * 0.22})`;
        g.fillRect(first * TILE, y * TILE + dy + offset, (last - first + 1) * TILE, 1);
      }
    }
    // A single darker seam under every fifth row, like a fault line in the bed.
    for (let y = rowTop; y <= Math.floor(bottom / TILE); y += 5) {
      g.fillStyle = 'rgba(6,8,18,0.22)';
      g.fillRect(first * TILE, y * TILE + 9, (last - first + 1) * TILE, 2);
    }
    g.restore();

    // The deep dark: a gradient down the whole screen from the horizon, so a shaft fades into the
    // cave's night the further it runs from the crust. Drawn once, over the rock, under the tiles.
    const horizon = highest * TILE - camY;
    if (horizon < VIEW.height) {
      const gloom = g.createLinearGradient(0, horizon, 0, VIEW.height + 120);
      gloom.addColorStop(0, 'rgba(8,9,22,0)');
      gloom.addColorStop(0.42, 'rgba(8,9,22,0.18)');
      gloom.addColorStop(1, 'rgba(3,4,12,0.52)');
      g.fillStyle = gloom;
      g.fillRect(0, Math.max(0, horizon), VIEW.width, VIEW.height - Math.max(0, horizon) + 2);
    }

    // One continuous blend band at the highest surface in view: the sky sinks into the rock, and no
    // step in the terrain leaves a vertical seam.
    if (horizon > -FADE_H && horizon - FADE_H < VIEW.height) {
      g.drawImage(fadeStrip, 0, horizon - FADE_H, VIEW.width, FADE_H + TILE);
    }
  }

  /** A soft pool of lamplight around the digger, so a cave is not pitch black. */
  function drawLamp(game) {
    const b = game.player.body;
    const cx = (b.x + PLAYER.width / 2) * TILE;
    const cy = (b.y + PLAYER.height / 2) * TILE;
    const r = TILE * LAMP.radius;
    const near = TILE * LAMP.near;
    const lamp = g.createRadialGradient(cx, cy, TILE * 0.4, cx, cy, r);
    lamp.addColorStop(0, `rgba(${LAMP.warm},0.30)`);
    lamp.addColorStop(0.34, `rgba(${LAMP.warm},0.14)`);
    lamp.addColorStop(0.62, 'rgba(255,206,140,0.05)');
    lamp.addColorStop(1, `rgba(${LAMP.warm},0)`);
    g.fillStyle = lamp;
    g.fillRect(cx - r, cy - r, r * 2, r * 2);
    // A small bright core, so the suit has light falling on it even against a bright wall.
    const core = g.createRadialGradient(cx, cy, 0, cx, cy, near);
    core.addColorStop(0, 'rgba(255,238,196,0.16)');
    core.addColorStop(1, 'rgba(255,238,196,0)');
    g.fillStyle = core;
    g.fillRect(cx - near, cy - near, near * 2, near * 2);
  }

  /**
   * The glow pass: the light crystal, gem ore and spikes throw into the dark. Each is a small radial
   * gradient in the block's own colour, multiplied onto what is already drawn, so a crystal hem under
   * the island lights the rock around it instead of sitting on it.
   */
  function drawGlow(game, time) {
    const { world, camera } = game;
    const x0 = Math.floor(camera.x / TILE) - 1;
    const y0 = Math.floor(camera.y / TILE) - 1;
    const x1 = x0 + Math.ceil(VIEW.width / TILE) + 2;
    const y1 = y0 + Math.ceil(VIEW.height / TILE) + 2;
    let drawn = 0;
    for (let y = y0; y <= y1 && drawn < 70; y += 1) {
      for (let x = x0; x <= x1 && drawn < 70; x += 1) {
        const id = world.get(x, y);
        if (id !== CRYSTAL && id !== GEM && id !== SPIKE) continue;
        const glow = BLOCKS[id].glow;
        if (!glow) continue;
        const cx = (x + 0.5) * TILE;
        const cy = (y + 0.5) * TILE;
        const pulse = id === SPIKE
          ? 0.5 + 0.5 * Math.sin(time * 4 + x)
          : 0.55 + 0.45 * Math.sin(time * 1.8 + x * 0.5 + y * 0.7);
        const r = id === CRYSTAL ? TILE * 2.4 : id === GEM ? TILE * 2.0 : TILE * 1.6;
        const grad = g.createRadialGradient(cx, cy, 0, cx, cy, r);
        grad.addColorStop(0, `rgba(${glow},${(0.13 + pulse * 0.07).toFixed(3)})`);
        grad.addColorStop(1, `rgba(${glow},0)`);
        g.fillStyle = grad;
        g.fillRect(cx - r, cy - r, r * 2, r * 2);
        drawn += 1;
      }
    }
  }

  function drawTiles(game, time) {
    const { world, camera } = game;
    const x0 = Math.floor(camera.x / TILE) - 1;
    const y0 = Math.floor(camera.y / TILE) - 1;
    const x1 = x0 + Math.ceil(VIEW.width / TILE) + 2;
    const y1 = y0 + Math.ceil(VIEW.height / TILE) + 2;
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const id = world.get(x, y);
        if (id === AIR) continue;
        const variant = Math.floor(hash2(x, y) * 3);
        const img = art.tile(id, variant);
        const sx = x * TILE;
        const sy = y * TILE;
        // Deeper tiles are drawn darker and cooler against their own column's surface, so the far
        // floor of a shaft reads as depth, not wallpaper; the surface row keeps a touch of skylight.
        const surface = world.state.surface[x] ?? WORLD.ground;
        const depthShade = Math.min(0.36, Math.max(0, (y - surface + 1) * 0.011));
        if (img) g.drawImage(img, sx, sy, TILE, TILE);
        if (depthShade > 0.01) {
          g.fillStyle = `rgba(5,8,24,${depthShade.toFixed(3)})`;
          g.fillRect(sx, sy, TILE, TILE);
        }
        // Corners: where this block meets open air above or below, sink that edge into shadow, and
        // lay the rim light on the face that catches the sky.
        if (!world.solid(x, y - 1)) {
          g.drawImage(shadeStrip, sx, sy, TILE, SHADE);
          if (y < WORLD.ground + 2) g.drawImage(rimWarm, sx, sy, TILE, 4);
        } else if (id !== CRYSTAL) {
          g.fillStyle = 'rgba(255,255,255,0.05)';
          g.fillRect(sx, sy, TILE, 1);
        }
        if (!world.solid(x, y + 1)) {
          g.save();
          g.translate(sx, sy + TILE);
          g.scale(1, -1);
          g.drawImage(shadeStrip, 0, 0, TILE, SHADE);
          g.restore();
          // The underside catches the cold light of the sky island, and so does a crystal hem.
          g.fillStyle = id === CRYSTAL ? ISLAND.rim : 'rgba(150,220,255,0.18)';
          g.fillRect(sx, sy + TILE - 2, TILE, 2);
        }
        if (id === SPIKE) {
          const pulse = 0.1 + 0.16 * (0.5 + 0.5 * Math.sin(time * 4 + x));
          g.fillStyle = `rgba(255,90,180,${pulse.toFixed(3)})`;
          g.fillRect(sx, sy, TILE, TILE);
        } else if (id === GEM) {
          const glow = 0.10 + 0.12 * (0.5 + 0.5 * Math.sin(time * 3 + x));
          g.fillStyle = `rgba(255,140,220,${glow.toFixed(3)})`;
          g.fillRect(sx, sy, TILE, TILE);
          const r = 2 + Math.sin(time * 4 + x + y) * 1.2;
          g.fillStyle = 'rgba(255,240,255,0.9)';
          g.fillRect(sx + TILE / 2 - r / 2, sy + TILE / 2 - 9, r, 2);
          g.fillRect(sx + TILE / 2 - 1, sy + TILE / 2 - 8 - r, 2, r * 2);
        }
      }
    }
  }

  function drawParticles(game) {
    for (const p of game.particles) {
      const a = Math.max(0, Math.min(1, p.life / (p.max || 0.8)));
      g.globalAlpha = a;
      g.fillStyle = p.color;
      g.fillRect(Math.round(p.x), Math.round(p.y), Math.round(p.size), Math.round(p.size));
    }
    g.globalAlpha = 1;
  }

  function drawDigger(game, time) {
    const b = game.player.body;
    let alpha = 1;
    if (game.run.invuln > 0 && Math.sin(time * 26) > 0) alpha = 0.42;
    art.drawDigger(g, b.x * TILE, b.y * TILE, PLAYER.width * TILE, PLAYER.height * TILE, {
      facing: b.facing,
      flip: game.tide.state.dir < 0,
      walk: b.walk,
      alpha,
    });
    // A dive streak behind the boots, so holding S reads as speed rather than a camera jump.
    if (b.diving && Math.abs(b.vy) > 12) {
      const dir = game.tide.state.dir;
      g.save();
      g.globalAlpha = Math.min(0.5, Math.abs(b.vy) / 90);
      g.fillStyle = '#bfe9f5';
      for (let i = 0; i < 3; i += 1) {
        const off = (i + 1) * TILE * 0.28;
        const yy = (b.y + PLAYER.height / 2) * TILE - dir * off;
        g.fillRect((b.x + PLAYER.width / 2) * TILE - 7 + i * 6, yy, 2, TILE * 0.42);
      }
      g.restore();
    }
  }

  /** A faded chevron over the digger's head, pointing at the nearest gem still in the rock. */
  function drawGemCompass(game, time) {
    if (game.run.mode !== MODE_PLAY) return;
    const b = game.player.body;
    const nearest = game.world.nearestGem(b.x + PLAYER.width / 2, b.y + PLAYER.height / 2);
    if (!nearest) return;
    const angle = Math.atan2(nearest.y + 0.5 - (b.y + PLAYER.height / 2), nearest.x + 0.5 - (b.x + PLAYER.width / 2));
    const bob = Math.sin(time * 2.6) * 3;
    const cx = (b.x + PLAYER.width / 2) * TILE;
    const cy = (b.y - 1.35) * TILE + bob;
    g.save();
    g.translate(cx, cy);
    g.rotate(angle);
    g.globalAlpha = 0.62;
    g.fillStyle = '#ff9ada';
    g.beginPath();
    g.moveTo(13, 0);
    g.lineTo(-6, 8);
    g.lineTo(-2, 0);
    g.lineTo(-6, -8);
    g.closePath();
    g.fill();
    g.restore();
    text(`${Math.round(nearest.dist)} m`, cx, cy - 14, {
      size: 11,
      align: 'center',
      color: 'rgba(255,217,243,0.7)',
      font: MONO,
    });
  }

  function drawAim(game, mouse) {
    const cell = game.cellAt(mouse.x, mouse.y);
    const reachable = game.player.reaches(cell.x, cell.y);
    const sx = cell.x * TILE;
    const sy = cell.y * TILE;
    g.lineWidth = 2;
    g.strokeStyle = reachable ? 'rgba(255,255,255,0.92)' : 'rgba(255,120,160,0.5)';
    g.strokeRect(sx + 1, sy + 1, TILE - 2, TILE - 2);
    if (reachable) {
      g.strokeStyle = 'rgba(120,240,255,0.45)';
      g.strokeRect(sx + 4, sy + 4, TILE - 8, TILE - 8);
    }
    // The corner ticks turn the aim box into a surveyor's frame, not just a rectangle.
    g.strokeStyle = reachable ? 'rgba(160,250,255,0.9)' : 'rgba(255,150,180,0.7)';
    const t = 7;
    for (const [cx, cy, dx, dy] of [
      [sx + 1, sy + 1, 1, 1],
      [sx + TILE - 1, sy + 1, -1, 1],
      [sx + 1, sy + TILE - 1, 1, -1],
      [sx + TILE - 1, sy + TILE - 1, -1, -1],
    ]) {
      g.beginPath();
      g.moveTo(cx + dx * t, cy);
      g.lineTo(cx, cy);
      g.lineTo(cx, cy + dy * t);
      g.stroke();
    }
  }

  /** Draw the world: sky, cave, tiles, the digger, debris and the aim box. */
  function drawWorld(game, mouse, time) {
    drawSky(game, time);
    drawCave(game);
    const { camera } = game;
    const shake = camera.shake;
    const ox = shake > 0 ? Math.sin(time * 55) * 12 * shake : 0;
    const oy = shake > 0 ? Math.cos(time * 71) * 12 * shake : 0;
    g.save();
    g.translate(-Math.round(camera.x) + ox, -Math.round(camera.y) + oy);
    drawLamp(game);
    drawGlow(game, time);
    drawTiles(game, time);
    drawParticles(game);
    drawDigger(game, time);
    drawGemCompass(game, time);
    if (game.run.mode === MODE_PLAY) drawAim(game, mouse);
    g.restore();
  }

  function drawHurtFlash(game) {
    if (game.run.hurtFlash <= 0) return;
    const a = game.run.hurtFlash;
    const vign = g.createRadialGradient(VIEW.width / 2, VIEW.height / 2, 160, VIEW.width / 2, VIEW.height / 2, 720);
    vign.addColorStop(0, 'rgba(255,40,90,0)');
    vign.addColorStop(1, `rgba(255,40,90,${(a * 0.55).toFixed(3)})`);
    g.fillStyle = vign;
    g.fillRect(0, 0, VIEW.width, VIEW.height);
  }

  /** The tide flash: a single pane of the new tide's colour, fading out over half a second. */
  function drawTideFlash(game) {
    if (game.tide.state.pulse <= 0) return;
    const p = game.tide.state.pulse;
    const up = game.tide.state.dir < 0;
    g.fillStyle = up ? `rgba(120,240,255,${(p * 0.12).toFixed(3)})` : `rgba(255,200,120,${(p * 0.1).toFixed(3)})`;
    g.fillRect(0, 0, VIEW.width, VIEW.height);
  }

  function drawHeartsHud(game) {
    plaque(18, 16, 330, 104);
    for (let i = 0; i < MAX_HEARTS; i += 1) art.drawHeart(g, 34 + i * 34, 28, 28, i < game.run.hearts);
    text('HEARTS', 34, 74, { size: 10, color: HUD.sub, spacing: '2px' });
    for (let i = 0; i < GEMS_TOTAL; i += 1) {
      const filled = i < game.run.gems;
      g.globalAlpha = filled ? 1 : 0.2;
      art.drawGem(g, 40 + i * 30, 88, 20, filled ? 0.8 : 0);
      g.globalAlpha = 1;
    }
    text(`${game.run.gems} / ${GEMS_TOTAL}`, 330, 103, { size: 19, color: '#ffd9f3', align: 'right' });
    text('GEMS', 330, 74, { size: 10, color: HUD.sub, align: 'right', spacing: '2px' });
  }

  function drawTideHud(game, time) {
    const x = VIEW.width - 344;
    const tide = game.tide.state;
    const up = tide.dir < 0;
    const warn = tide.warn;
    const accent = up ? HUD.up : HUD.down;
    const nextAccent = tide.dir < 0 ? HUD.down : HUD.up;
    const border = warn ? 'rgba(255,110,150,0.8)' : 'rgba(150,210,235,0.18)';
    plaque(x, 16, 326, 104, warn ? 'rgba(30,10,24,0.62)' : 'rgba(8,10,22,0.58)');
    box(x, 16, 326, 104, 14, null, border, warn ? 2 : 1);
    const pulse = warn ? 0.55 + 0.45 * Math.sin(time * 8) : 1;
    g.globalAlpha = pulse;
    art.drawTideArrow(g, x + 42, 62, 22, up, accent);
    g.globalAlpha = 1;
    text('TIDE TURNS IN', x + 78, 38, { size: 11, color: HUD.sub, spacing: '2px' });
    text(`${Math.ceil(game.tide.left())}s`, x + 78, 78, { size: 34, color: warn ? '#ffc2d4' : '#ffffff', font: MONO });
    pill(x + 210, 26, 100, 28, up ? 'rgba(60,200,225,0.18)' : 'rgba(230,170,80,0.18)', 'rgba(255,255,255,0.14)');
    text(game.tide.label(), x + 260, 45, { size: 13, color: accent, align: 'center' });

    // The next turn, spelled out: the direction gravity will pull, and a row of chevrons that fills
    // as the clock runs down. It answers "where do I want to be standing when this ends?".
    text('NEXT', x + 214, 66, { size: 9, color: 'rgba(157,179,201,0.8)', spacing: '1px' });
    g.globalAlpha = 0.5;
    art.drawTideArrow(g, x + 250, 66, 8, !up, nextAccent);
    g.globalAlpha = 1;
    for (let i = 0; i < 3; i += 1) {
      art.drawChevron(g, x + 268 + i * 12, 64, 5, !up, nextAccent, 0.25 + (1 - i) * 0.22);
    }

    const pct = Math.max(0, Math.min(1, game.tide.left() / FLIP_SECONDS));
    box(x + 78, 94, 232, 9, 4.5, 'rgba(255,255,255,0.10)');
    box(x + 78, 94, Math.max(6, 232 * pct), 9, 4.5, warn ? HUD.warn : accent);
    // The warning band sits at the end of the bar, so the last seven seconds are a place on the dial.
    g.fillStyle = 'rgba(255,111,150,0.35)';
    g.fillRect(x + 78 + 232 * (1 - 7 / FLIP_SECONDS), 94, 2, 9);
  }

  function drawDepthHud(game) {
    const d = game.depth();
    const below = d >= 0;
    const y = VIEW.height - 96;
    plaque(18, y, 228, 66);
    text(below ? 'DEPTH' : 'HEIGHT', 36, y + 24, { size: 11, color: HUD.sub, spacing: '2px' });
    text(`${Math.abs(d)} m`, 36, y + 52, { size: 26, color: below ? '#bfe9f5' : '#ffd9a0', font: MONO });
    const gy = y + 34;
    g.fillStyle = 'rgba(150,210,235,0.25)';
    g.fillRect(154, gy, 62, 2);
    const markY = Math.max(gy - 18, Math.min(gy + 24, gy + Math.max(-18, Math.min(24, d * 0.7))));
    g.fillStyle = below ? '#bfe9f5' : '#ffd9a0';
    g.fillRect(152, markY - 1, 10, 4);
    text(below ? 'quarry' : 'sky island', 226, y + 26, { size: 10, color: 'rgba(200,220,235,0.5)', align: 'right' });
    // The tide's direction is repeated beside the depth, because it decides which way "down" is.
    text(game.tide.up() ? 'pull: up' : 'pull: down', 226, y + 50, {
      size: 10,
      color: game.tide.up() ? 'rgba(143,242,255,0.72)' : 'rgba(255,207,123,0.72)',
      align: 'right',
    });
  }

  function drawHotbar(game) {
    const slotW = 62;
    const gap = 8;
    const total = HOTBAR.length * slotW + (HOTBAR.length - 1) * gap;
    const x0 = (VIEW.width - total) / 2;
    const y = VIEW.height - 84;
    const current = HOTBAR[game.run.slot];
    const count = game.run.carried[current] ?? 0;
    text(`${BLOCKS[current].name.toUpperCase()}  ${count}`, VIEW.width / 2, y - 12, {
      size: 13,
      color: count > 0 ? '#cfe6f2' : '#ff9fb5',
      align: 'center',
      spacing: '2px',
    });
    HOTBAR.forEach((id, i) => {
      const x = x0 + i * (slotW + gap);
      const active = i === game.run.slot;
      const n = game.run.carried[id] ?? 0;
      box(x, y - (active ? 4 : 0), slotW, slotW, 12, active ? 'rgba(24,30,52,0.9)' : 'rgba(8,10,22,0.66)', active ? HUD.gold : 'rgba(150,210,235,0.22)', active ? 3 : 2);
      const img = art.tile(id, i % 3);
      g.globalAlpha = n > 0 ? 1 : 0.3;
      if (img) g.drawImage(img, x + 13, y + 13 - (active ? 4 : 0), 36, 36);
      g.globalAlpha = 1;
      text(String(i + 1), x + 8, y + 16 - (active ? 4 : 0), { size: 11, color: HUD.sub, font: MONO });
      text(String(n), x + slotW - 8, y + slotW - 8 - (active ? 4 : 0), {
        size: 14,
        color: n > 0 ? '#ffffff' : '#7c8ba0',
        align: 'right',
        font: MONO,
      });
    });
    // The one key a new digger forgets: the dive, shown in the air where it matters.
    if (!game.player.body.onGround) {
      pill(VIEW.width / 2 - 74, y + 74, 148, 24, 'rgba(8,12,24,0.6)', 'rgba(143,242,255,0.22)');
      text('S  dive with the tide', VIEW.width / 2, y + 91, {
        size: 11,
        color: 'rgba(190,230,240,0.85)',
        align: 'center',
        font: MONO,
      });
    }
  }

  function drawHud(game, time) {
    drawHeartsHud(game);
    drawTideHud(game, time);
    drawDepthHud(game);
    drawHotbar(game);
    if (game.run.message) {
      g.font = `bold 22px ${FONT}`;
      const w = g.measureText(game.run.message).width + 56;
      pill(VIEW.width / 2 - w / 2, 132, w, 46, 'rgba(6,9,20,0.8)', 'rgba(160,240,255,0.35)');
      text(game.run.message, VIEW.width / 2, 163, { size: 22, align: 'center', color: '#eafcff' });
    }
  }

  function drawButton(btn, mouse) {
    const hover = mouse && mouse.x >= btn.x && mouse.x <= btn.x + btn.w && mouse.y >= btn.y && mouse.y <= btn.y + btn.h;
    g.save();
    g.shadowColor = 'rgba(0,0,0,0.5)';
    g.shadowBlur = 20;
    g.shadowOffsetY = 6;
    box(btn.x, btn.y, btn.w, btn.h, 16, hover ? '#ffe7ab' : '#f2c66d', 'rgba(255,255,255,0.55)', 2);
    g.restore();
    text(btn.label, btn.x + btn.w / 2, btn.y + btn.h / 2 + 9, {
      size: 24,
      color: '#231a34',
      align: 'center',
      spacing: '1px',
    });
  }

  /**
   * A small tide dial for the title card: the two directions, the bar between them, and a bead that
   * walks across it. It is the twist in one picture, before any text explains it.
   */
  function drawTitleDial(time) {
    const cx = VIEW.width / 2;
    const y = 316;
    const w = 560;
    const x = cx - w / 2;
    const swing = Math.sin(time * 0.6);
    box(x, y - 12, w, 24, 12, 'rgba(255,255,255,0.06)', 'rgba(150,210,235,0.18)', 1);
    const mid = x + w / 2;
    g.fillStyle = 'rgba(255,255,255,0.16)';
    g.fillRect(mid - 1, y - 8, 2, 16);
    art.drawTideArrow(g, x - 24, y, 13, true, HUD.up);
    art.drawTideArrow(g, x + w + 24, y, 13, false, HUD.down);
    text('UPDRIFT', x + 12, y + 5, { size: 10, color: HUD.up, spacing: '2px' });
    text('DOWNPULL', x + w - 12, y + 5, { size: 10, color: HUD.down, align: 'right', spacing: '2px' });
    const t = (swing + 1) / 2;
    // The bead glows in the colour of the end it is nearest: cyan on the updrift side, amber on
    // the downpull side.
    const up = t < 0.5;
    // Keep it between the two labels: it must never paint over their letters.
    const beadX = x + 96 + (w - 192) * t;
    g.save();
    g.shadowColor = up ? HUD.up : HUD.down;
    g.shadowBlur = 12;
    g.fillStyle = up ? HUD.up : HUD.down;
    g.beginPath();
    g.arc(beadX, y, 5, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }

  function drawTitle(game, best, mouse, time) {
    // A vignette over the island, then one card that holds every line of the title, so the text is
    // legible over whatever the generated world happens to put behind it.
    const vig = g.createRadialGradient(VIEW.width / 2, VIEW.height * 0.45, 180, VIEW.width / 2, VIEW.height * 0.5, 880);
    vig.addColorStop(0, 'rgba(5,7,17,0.34)');
    vig.addColorStop(1, 'rgba(5,7,17,0.84)');
    g.fillStyle = vig;
    g.fillRect(0, 0, VIEW.width, VIEW.height);

    g.save();
    g.shadowColor = 'rgba(0,0,0,0.55)';
    g.shadowBlur = 34;
    g.shadowOffsetY = 10;
    box(214, 30, 852, 652, 30, 'rgba(6,8,18,0.72)', 'rgba(143,242,255,0.16)', 1.5);
    g.restore();
    // A thin tide-coloured rule across the card's top edge.
    const rule = g.createLinearGradient(214, 0, 1066, 0);
    rule.addColorStop(0, 'rgba(143,242,255,0)');
    rule.addColorStop(0.5, 'rgba(143,242,255,0.55)');
    rule.addColorStop(1, 'rgba(255,207,123,0)');
    g.fillStyle = rule;
    g.fillRect(264, 31, 752, 2);

    text('A VOXEL SANDBOX WITH A TIDE', VIEW.width / 2, 82, {
      size: 12,
      color: '#8fd8e6',
      align: 'center',
      spacing: '7px',
    });

    const title = 'UPDRIFT QUARRY';
    const size = fitSize(title, 740, 76);
    const grad = g.createLinearGradient(0, 106, 0, 172);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.5, '#a9f6ff');
    grad.addColorStop(1, '#ffd98a');
    g.save();
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    g.font = `900 ${size}px ${FONT}`;
    g.letterSpacing = '4px';
    g.shadowColor = 'rgba(0,0,0,0.62)';
    g.shadowBlur = 26;
    g.shadowOffsetY = 6;
    g.fillStyle = grad;
    g.fillText(title, VIEW.width / 2, 170);
    g.restore();

    // A row of the game's own block art under the logo, as a title rule.
    const iconIds = [1, 2, 5, 6, 7, 4];
    iconIds.forEach((id, i) => {
      const img = art.tile(id, i % 3);
      if (!img) return;
      const x = VIEW.width / 2 - (iconIds.length * 34) / 2 + i * 34;
      g.globalAlpha = 0.92;
      g.drawImage(img, x + 8, 188, 18, 18);
      g.globalAlpha = 1;
    });

    text('Dig six sky gems out of a world that keeps turning over.', VIEW.width / 2, 238, {
      size: 20,
      color: '#dfeaf7',
      align: 'center',
    });

    // The twist, in its own panel with the dial.
    box(254, 258, 772, 96, 16, 'rgba(10,14,30,0.78)', 'rgba(143,242,255,0.3)');
    drawTitleDial(time);
    text('Every 40 seconds the tide turns and gravity flips.', VIEW.width / 2, 352, {
      size: 18,
      color: '#ffffff',
      align: 'center',
    });

    text('Ride it up to walk the island\u2019s ceiling and mine its underside, then fall back down.', VIEW.width / 2, 384, {
      size: 15,
      color: '#bfe4ef',
      align: 'center',
    });

    // Controls, in a row of little key caps, centred as a whole.
    const rows = [
      ['A / D', 'walk'], ['W / SPACE', 'jump'], ['S', 'dive'], ['LEFT CLICK', 'dig'], ['RIGHT CLICK', 'place'], ['1 \u2013 5', 'blocks'],
    ];
    const caps = rows.map(([key, what]) => {
      g.font = `bold 12px ${MONO}`;
      const kw = g.measureText(key).width + 18;
      g.font = `bold 13px ${FONT}`;
      return { key, what, kw, total: kw + 8 + g.measureText(what).width };
    });
    const rowWidth = caps.reduce((sum, c) => sum + c.total, 0) + (caps.length - 1) * 14;
    let cx = VIEW.width / 2 - rowWidth / 2;
    for (const cap of caps) {
      box(cx, 412, cap.kw, 28, 8, 'rgba(255,255,255,0.10)', 'rgba(255,255,255,0.22)');
      text(cap.key, cx + cap.kw / 2, 431, { size: 12, color: '#ffffff', align: 'center', font: MONO });
      text(cap.what, cx + cap.kw + 8, 431, { size: 13, color: '#a9bccd' });
      cx += cap.total + 14;
    }

    text('Three hearts. Spike crystals and the void each cost one; a gem mends one.', VIEW.width / 2, 466, {
      size: 14,
      color: '#ffb6c9',
      align: 'center',
    });

    drawButton(screenButton(MODE_TITLE), mouse);
    if (best > 0) {
      text(`Best run  ${formatTime(best)}`, VIEW.width / 2, 588, { size: 15, color: '#a9bccd', align: 'center' });
    }
    text('or press SPACE', VIEW.width / 2, 616, { size: 13, color: '#7f93a8', align: 'center' });
    text('R restarts a run at any time  \u00b7  M mutes the sound  \u00b7  middle click picks a block', VIEW.width / 2, 644, {
      size: 12,
      color: 'rgba(127,147,168,0.7)',
      align: 'center',
    });
  }

  function statRow(entries, y) {
    const gap = 168;
    const start = VIEW.width / 2 - ((entries.length - 1) * gap) / 2;
    entries.forEach(([label, value], i) => {
      text(label, start + i * gap, y, { size: 11, color: HUD.sub, align: 'center', spacing: '2px' });
      text(value, start + i * gap, y + 30, { size: 24, color: '#ffffff', align: 'center', font: MONO });
    });
  }

  function drawEnd(game, mode, best, mouse) {
    const vig = g.createRadialGradient(VIEW.width / 2, VIEW.height / 2, 200, VIEW.width / 2, VIEW.height / 2, 820);
    vig.addColorStop(0, 'rgba(5,7,17,0.66)');
    vig.addColorStop(1, 'rgba(5,7,17,0.9)');
    g.fillStyle = vig;
    g.fillRect(0, 0, VIEW.width, VIEW.height);
    const over = mode === MODE_LOST;
    const accent = over ? '#ff8fae' : '#a9f6ff';

    text(over ? 'RUN OVER' : 'ALL SIX GEMS', VIEW.width / 2, 206, {
      size: 62,
      color: accent,
      align: 'center',
      spacing: '3px',
      shadow: 20,
    });
    text(over ? game.run.cause : 'The quarry gives up its sky.', VIEW.width / 2, 252, {
      size: 22,
      color: '#dfeaf7',
      align: 'center',
    });
    statRow(
      [
        ['GEMS', `${game.run.gems} / ${GEMS_TOTAL}`],
        ['TIME', formatTime(game.run.time)],
        ['TIDES', String(game.run.flips)],
        ['DUG', String(game.run.dug)],
      ],
      326,
    );
    statRow(
      [
        ['PLACED', String(game.run.placed)],
        ['MENDED', String(game.run.mended)],
      ],
      402,
    );
    if (over) {
      text('Spike crystals and the void cost a heart. Three gone and the run is done.', VIEW.width / 2, 456, {
        size: 16,
        color: '#ffb6c9',
        align: 'center',
      });
    } else if (best > 0) {
      text(`Best run  ${formatTime(best)}`, VIEW.width / 2, 456, { size: 16, color: '#a9bccd', align: 'center' });
    }
    drawButton(screenButton(mode), mouse);
    text('or press SPACE', VIEW.width / 2, 606, { size: 14, color: '#7f93a8', align: 'center' });
  }

  function drawPaused(game) {
    g.fillStyle = 'rgba(5,7,17,0.66)';
    g.fillRect(0, 0, VIEW.width, VIEW.height);
    text('PAUSED', VIEW.width / 2, 320, { size: 56, color: '#ffffff', align: 'center', spacing: '4px' });
    text('Press P or Space to go on', VIEW.width / 2, 372, { size: 20, color: '#a9bccd', align: 'center' });
    drawHud(game, 0);
  }

  /** Paint one whole frame. */
  function draw(game, mouse, best, time) {
    const mode = game.run.mode;
    drawWorld(game, mouse, time);
    if (mode === MODE_PLAY || mode === MODE_PAUSED) {
      drawHurtFlash(game);
      drawTideFlash(game);
    }
    if (mode === MODE_PLAY) drawHud(game, time);
    else if (mode === MODE_TITLE) drawTitle(game, best, mouse, time);
    else if (mode === MODE_WON || mode === MODE_LOST) drawEnd(game, mode, best, mouse);
    else if (mode === MODE_PAUSED) drawPaused(game);
  }

  return { draw };
}
