// The rules of a run, separate from the world's shape and the drawing: the digger, the blocks it
// carries, the six gems, three hearts, and the tide clock. One step turns the tide, drops loose
// blocks, moves the body, settles the digger's heart when a spike or the void catches it, and
// performs whatever dig or place the mouse asked for.
import {
  AIR,
  BLOCKS,
  DIG_DELAY,
  GEM,
  GEMS_TOTAL,
  HOTBAR,
  HURT_SECONDS,
  MAX_HEARTS,
  PLACE_DELAY,
  PLAYER,
  SAND,
  START_KIT,
  TILE,
  VIEW,
} from './config.js';
import { createTide } from './gravity.js';
import { createPlayer } from './player.js';
import { createWorld } from './world.js';

export const MODE_TITLE = 'title';
export const MODE_PLAY = 'play';
export const MODE_PAUSED = 'paused';
export const MODE_WON = 'won';
export const MODE_LOST = 'lost';

export function createGame(random, audio) {
  const world = createWorld(random);
  const player = createPlayer(world);
  const tide = createTide();
  const camera = { x: 0, y: 0, shake: 0 };
  const particles = [];

  const run = {
    mode: MODE_TITLE,
    time: 0,
    hearts: MAX_HEARTS,
    gems: 0,
    flips: 0,
    invuln: 0,
    slot: 0,
    carried: {},
    dug: 0,
    placed: 0,
    message: '',
    messageTimer: 0,
    cause: '',
    hurtFlash: 0,
    safe: { x: 0, y: 0, dir: 1 },
    digClock: 0,
    placeClock: 0,
    tickAt: 0,
    shakeSeed: 0,
    stepClock: 0,
  };

  function say(text, seconds = 2.2) {
    run.message = text;
    run.messageTimer = seconds;
  }

  function reset() {
    world.generate();
    player.spawn(Math.floor(world.state.spawn.x));
    particles.length = 0;
    tide.reset();
    Object.assign(run, {
      mode: MODE_PLAY,
      time: 0,
      hearts: MAX_HEARTS,
      gems: 0,
      flips: 0,
      invuln: 0,
      slot: 0,
      carried: { ...START_KIT },
      dug: 0,
      placed: 0,
      message: '',
      messageTimer: 0,
      cause: '',
      hurtFlash: 0,
      digClock: 0,
      placeClock: 0,
      tickAt: 0,
      stepClock: 0,
    });
    run.safe = { x: player.body.x, y: player.body.y, dir: 1 };
    camera.shake = 0;
    follow(1);
  }

  /** Ease the camera toward the digger, kept inside the world's frame (and a little above it). */
  function follow(rate) {
    const b = player.body;
    const tx = (b.x + PLAYER.width / 2) * TILE - VIEW.width / 2;
    // Ride the digger a little low on the screen, so the sky island above it stays in view.
    const ty = (b.y + PLAYER.height / 2) * TILE - VIEW.height * 0.56;
    camera.x += (tx - camera.x) * rate;
    camera.y += (ty - camera.y) * rate;
    camera.x = Math.max(0, Math.min(world.width * TILE - VIEW.width, camera.x));
    camera.y = Math.max(-200, Math.min(world.height * TILE - VIEW.height, camera.y));
  }

  /** Frame the sky island and the ground below it: the view behind the title screen. */
  function titleView() {
    camera.x = world.state.island.center * TILE - VIEW.width / 2;
    camera.y = 7 * TILE;
    camera.x = Math.max(0, Math.min(world.width * TILE - VIEW.width, camera.x));
  }

  /** The cell under a point of the screen. */
  function cellAt(px, py) {
    return { x: Math.floor((px + camera.x) / TILE), y: Math.floor((py + camera.y) / TILE) };
  }

  /** The digger's depth in metres, negative above the ground's surface. */
  function depth() {
    const b = player.body;
    const x = Math.max(0, Math.min(world.width - 1, Math.floor(b.x + PLAYER.width / 2)));
    return Math.round(b.y + PLAYER.height - world.surfaceAt(x));
  }

  function spawnDebris(cx, cy, id, count = 7) {
    const b = BLOCKS[id];
    const colors = [b.base, b.light, b.dark, b.fleck].filter(Boolean);
    if (!colors.length) return;
    for (let i = 0; i < count; i += 1) {
      particles.push({
        x: (cx + 0.5) * TILE + (random() - 0.5) * TILE * 0.7,
        y: (cy + 0.5) * TILE + (random() - 0.5) * TILE * 0.7,
        vx: (random() - 0.5) * 190,
        vy: (random() - 0.5) * 190,
        life: 0.3 + random() * 0.45,
        max: 0.75,
        size: 2 + random() * 4,
        color: colors[Math.floor(random() * colors.length) % colors.length],
      });
    }
  }

  function burst(x, y, count, color) {
    for (let i = 0; i < count; i += 1) {
      const angle = random() * Math.PI * 2;
      const speed = 60 + random() * 200;
      particles.push({
        x: (x + 0.5) * TILE,
        y: (y + 0.5) * TILE,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.4 + random() * 0.6,
        max: 1,
        size: 2 + random() * 5,
        color,
      });
    }
  }

  function digAt(cx, cy) {
    if (run.mode !== MODE_PLAY || !player.reaches(cx, cy)) return false;
    const id = world.dig(cx, cy);
    if (id === AIR) return false;
    run.dug += 1;
    spawnDebris(cx, cy, id);
    if (id === GEM) {
      run.gems += 1;
      audio.gem();
      burst(cx, cy, 16, '#ff9ada');
      camera.shake = Math.max(camera.shake, 0.35);
      if (run.gems >= GEMS_TOTAL) win();
      else if (run.gems === GEMS_TOTAL - 1) say(`Sky gem!  ${run.gems} of ${GEMS_TOTAL}  - one to go`, 2.6);
      else say(`Sky gem!  ${run.gems} of ${GEMS_TOTAL}`, 2.2);
    } else {
      const drop = BLOCKS[id].drop;
      if (drop && drop !== AIR) run.carried[drop] = (run.carried[drop] ?? 0) + 1;
      audio.mine(id);
    }
    return true;
  }

  function placeAt(cx, cy) {
    if (run.mode !== MODE_PLAY) return false;
    const id = HOTBAR[run.slot];
    if ((run.carried[id] ?? 0) <= 0) {
      say(`No ${BLOCKS[id].name.toLowerCase()} left`, 1.4);
      return false;
    }
    if (!player.reaches(cx, cy) || player.overlaps(cx, cy)) return false;
    if (!world.place(cx, cy, id)) return false;
    run.carried[id] -= 1;
    run.placed += 1;
    audio.place();
    spawnDebris(cx, cy, id, 5);
    return true;
  }

  function win() {
    if (run.mode !== MODE_PLAY) return;
    run.mode = MODE_WON;
    run.message = '';
    run.messageTimer = 0;
    audio.win();
  }

  function lose(cause) {
    if (run.mode !== MODE_PLAY) return;
    run.mode = MODE_LOST;
    run.cause = cause;
    run.message = '';
    run.messageTimer = 0;
    audio.lose();
  }

  /** A safe landing spot near the digger, for when the void claims a heart. */
  function safeSpot() {
    const b = player.body;
    const cx = Math.floor(b.x + PLAYER.width / 2);
    const y = world.topAt(cx) - PLAYER.height - 0.02;
    return { x: cx + 0.5 - PLAYER.width / 2, y };
  }

  /**
   * Lose a heart to a spike or the void; the spike knocks the digger clear, the void sends it back
   * to the last ledge it stood on (or, if that ledge is gone, to the surface above the spawn).
   */
  function hurt(cause) {
    if (run.invuln > 0 || run.mode !== MODE_PLAY) return;
    run.hearts -= 1;
    run.invuln = HURT_SECONDS;
    run.hurtFlash = 1;
    camera.shake = 0.9;
    run.shakeSeed += 1;
    audio.hurt();
    if (cause === 'void') {
      if (run.hearts <= 0) {
        lose('Fell into the void');
        return;
      }
      say('Fell into the void  -1 heart', 2.4);
      if (player.blocked(run.safe.x, run.safe.y)) Object.assign(run.safe, safeSpot());
      player.spawnAt(run.safe.x, run.safe.y);
      run.invuln = 2;
      follow(1);
      return;
    }
    say('Spike crystal  -1 heart', 2.4);
    const away = player.body.x + PLAYER.width / 2 < world.width / 2 ? -1 : 1;
    player.body.vy = -tide.state.dir * 9.5;
    player.body.vx = away * 5;
    if (run.hearts <= 0) lose('Pierced by a spike crystal');
  }

  /** Spike cells overlapping the digger. */
  function touchedSpike() {
    const b = player.body;
    const x0 = Math.floor(b.x);
    const x1 = Math.floor(b.x + PLAYER.width - 1e-4);
    const y0 = Math.floor(b.y);
    const y1 = Math.floor(b.y + PLAYER.height - 1e-4);
    for (let cy = y0; cy <= y1; cy += 1) {
      for (let cx = x0; cx <= x1; cx += 1) if (world.get(cx, cy) !== AIR && world.hazard(cx, cy)) return true;
    }
    return false;
  }

  function checkBounds() {
    const b = player.body;
    if (b.y > world.height + 0.5 || b.y + PLAYER.height < -10) hurt('void');
  }

  let safeClock = 0;
  function trackSafe(dt) {
    safeClock -= dt;
    if (safeClock > 0) return;
    safeClock = 0.4;
    const b = player.body;
    if (!b.onGround || touchedSpike()) return;
    run.safe = { x: b.x, y: b.y, dir: tide.state.dir };
  }

  /** One step of play. `controls` is the input's snapshot for this frame. */
  function step(dt, controls) {
    if (run.mode !== MODE_PLAY) return;
    run.time += dt;
    run.invuln = Math.max(0, run.invuln - dt);
    run.hurtFlash = Math.max(0, run.hurtFlash - dt * 1.6);
    if (run.messageTimer > 0) {
      run.messageTimer -= dt;
      if (run.messageTimer <= 0) run.message = '';
    }

    const turned = tide.update(dt);
    if (turned) {
      run.flips += 1;
      camera.shake = 1;
      run.shakeSeed += 1;
      burst(player.body.x + PLAYER.width / 2, player.body.y + PLAYER.height / 2, 26, '#9df3ff');
      audio.flip(tide.state.dir);
      say(tide.state.dir < 0 ? 'THE TIDE TURNS \u2014 up you go!' : 'THE TIDE TURNS \u2014 down you fall!', 2.6);
    } else {
      const sec = Math.ceil(tide.left());
      if (sec <= 3 && sec > 0 && sec !== run.tickAt) {
        run.tickAt = sec;
        audio.tick();
      }
    }

    const moved = world.settle(dt, tide.state.dir);
    if (moved.length) {
      audio.thud();
      const [mx, my] = moved[0];
      if (moved.length > 3) spawnDebris(mx, my, SAND, 3);
    }

    const wasGround = player.body.onGround;
    player.update(dt, controls.move, controls.jump, tide.state.dir);
    if (!wasGround && player.body.onGround && player.body.landed) {
      // A puff of dust where the digger lands, whichever way the tide was pulling.
      const b = player.body;
      burst(b.x + PLAYER.width / 2, b.y + PLAYER.height / 2, 5, 'rgba(206,226,238,0.75)');
      if (player.body.air > 0.5) camera.shake = Math.max(camera.shake, 0.16);
      audio.step();
    }
    if (touchedSpike()) hurt('spike');
    checkBounds();
    trackSafe(dt);

    // Footfalls while walking on the ground.
    if (player.body.onGround && controls.move !== 0) {
      run.stepClock -= dt;
      if (run.stepClock <= 0) {
        run.stepClock = 0.34;
        audio.step();
      }
    } else {
      run.stepClock = 0;
    }

    if (controls.slot >= 0) run.slot = controls.slot;
    run.digClock = Math.max(0, run.digClock - dt);
    run.placeClock = Math.max(0, run.placeClock - dt);
    const cell = cellAt(controls.mouse.x, controls.mouse.y);
    if (controls.dig && run.digClock <= 0) {
      if (digAt(cell.x, cell.y)) run.digClock = DIG_DELAY;
    }
    if (controls.place && run.placeClock <= 0) {
      if (placeAt(cell.x, cell.y)) run.placeClock = PLACE_DELAY;
    }

    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      p.vy += tide.state.dir * 300 * dt;
      p.vx *= 0.985;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    camera.shake = Math.max(0, camera.shake - dt * 1.8);
    follow(0.13);
  }

  reset();
  run.mode = MODE_TITLE;
  titleView();
  return {
    world,
    player,
    tide,
    run,
    camera,
    particles,
    reset,
    step,
    follow,
    titleView,
    cellAt,
    depth,
    digAt,
    placeAt,
    spawnDebris,
    burst,
    say,
    blockName: (id) => (BLOCKS[id] ? BLOCKS[id].name : ''),
  };
}

