// The digger: a small box that walks, jumps and falls through the block grid under whichever way the
// tide pulls. Solid cells stop it on each axis in turn, so with the tide up it walks along the
// underside of the sky island, and a jump always pushes it away from whatever it is standing on.
//
// Holding down dives with the tide: the fall quickens, which is the difference between riding a
// ceiling slowly to mine it and reaching the quarry floor before the next turn. The dive is not a
// separate mode, just a heavier pull and a little air drag, so it can be tapped out of at any time.
import { COYOTE, DIVE, JUMP_CUT, PLAYER } from './config.js';

export function createPlayer(world) {
  const body = {
    x: 0, y: 0, vx: 0, vy: 0,
    onGround: false, facing: 1, walk: 0, landed: 0, air: 0,
    diving: false, standId: 0, landForce: 0,
  };
  let coyote = 0;
  let jumpBuffer = 0;
  let jumpHeld = false;
  let diveHeld = false;

  /** Put the digger in the middle of column `cx`, standing on the first solid cell below. */
  function spawn(cx) {
    body.x = cx + 0.5 - PLAYER.width / 2;
    body.y = world.topAt(cx) - PLAYER.height - 0.02;
    body.vx = 0;
    body.vy = 0;
    body.onGround = true;
    body.landed = 0;
    body.air = 0;
    body.diving = false;
    body.landForce = 0;
    coyote = 0;
    jumpBuffer = 0;
    jumpHeld = false;
    diveHeld = false;
  }

  /** Drop the digger at a body position it already had (a safe spot), clearing its momentum. */
  function spawnAt(x, y) {
    body.x = x;
    body.y = y;
    body.vx = 0;
    body.vy = 0;
    body.onGround = false;
    body.landed = 0;
    body.air = 0;
    body.diving = false;
    body.landForce = 0;
    coyote = 0;
    jumpBuffer = 0;
  }

  /** Whether any cell overlapping this box is solid. */
  function blocked(x, y) {
    const x0 = Math.floor(x);
    const x1 = Math.floor(x + PLAYER.width - 1e-4);
    const y0 = Math.floor(y);
    const y1 = Math.floor(y + PLAYER.height - 1e-4);
    for (let cy = y0; cy <= y1; cy += 1) for (let cx = x0; cx <= x1; cx += 1) if (world.solid(cx, cy)) return true;
    return false;
  }

  /**
   * Nudge the digger out of a block it has ended up inside (a fall it did not dig, or sand that fell
   * onto it). It tries lifting toward the tide's far side first, then the near side, then sideways,
   * so a body is never left stuck inside a wall.
   */
  function unstick() {
    const probes = [body.x, body.x - 0.18, body.x + 0.18];
    for (let step = 1; step <= 16; step += 1) {
      for (const px of probes) {
        if (!blocked(px, body.y)) { body.x = px; return; }
      }
      if (!blocked(body.x, body.y - step * 0.16)) { body.y -= step * 0.16; return; }
      if (!blocked(body.x, body.y + step * 0.16)) { body.y += step * 0.16; return; }
    }
  }

  /**
   * Advance one step. `dir` is the tide's direction (+1 down, -1 up); `move` is -1, 0 or 1;
   * `jump` and `dive` are held. Returns whether the digger is standing on something.
   */
  function update(dt, move, jump, dir, dive = false) {
    const wasX = body.x;
    const wasGround = body.onGround;
    body.vx = move * PLAYER.speed;
    if (move !== 0) body.facing = move;

    // A jump always pushes away from the surface under the digger's feet (the tide's opposite). The
    // press is remembered for a moment, so a jump tapped just before landing still fires; releasing
    // it early cuts the rise short, for a hop rather than a leap.
    if (jump) jumpBuffer = 0.12;
    else jumpBuffer = Math.max(0, jumpBuffer - dt);
    if (!jump && jumpHeld && body.vy * dir < 0) body.vy *= 1 - JUMP_CUT;
    jumpHeld = jump;
    if (jumpBuffer > 0 && (body.onGround || coyote > 0)) {
      body.vy = -dir * PLAYER.jump;
      coyote = 0;
      jumpBuffer = 0;
      body.onGround = false;
    }

    // The dive: pressing with the tide in mid-air pulls harder, and air drag keeps it from running
    // away. It cannot fire while the digger stands on a surface, so it never fights a walk.
    const diving = dive && !body.onGround;
    body.diving = diving;
    const gravity = PLAYER.gravity * (diving ? DIVE.factor : 1);
    const cap = diving ? DIVE.maxFall : PLAYER.maxFall;
    body.vy += dir * gravity * dt;
    if (diving) body.vy -= dir * body.vy * DIVE.drag * dt;
    body.vy = Math.max(-cap, Math.min(cap, body.vy));
    diveHeld = dive;

    const nx = body.x + body.vx * dt;
    if (!blocked(nx, body.y)) body.x = nx;
    else body.vx = 0;

    const ny = body.y + body.vy * dt;
    const fallSpeed = Math.abs(body.vy);
    body.onGround = false;
    body.landForce = 0;
    if (!blocked(body.x, ny)) {
      body.y = ny;
    } else if (body.vy > 0) {
      // Falling: land on top of the cell that stopped us.
      body.y = Math.floor(ny + PLAYER.height) - PLAYER.height - 0.001;
      body.vy = 0;
      if (dir > 0) {
        body.onGround = true;
        body.landForce = Math.min(1, fallSpeed / PLAYER.maxFall);
      }
    } else {
      // Rising: come to rest against the cell above, which is a floor only when the tide is up.
      body.y = Math.ceil(ny) + 0.001;
      body.vy = 0;
      if (dir < 0) {
        body.onGround = true;
        body.landForce = Math.min(1, fallSpeed / PLAYER.maxFall);
      }
    }

    if (blocked(body.x, body.y)) unstick();

    if (body.onGround) {
      coyote = COYOTE;
      body.air = 0;
      body.landed = wasGround ? 0 : 1;
    } else {
      coyote = Math.max(0, coyote - dt);
      body.air += dt;
    }

    body.walk += Math.abs(body.x - wasX) * 6;
    // Which block the boots are on, for the footfall and landing voices.
    body.standId = world.get(Math.floor(body.x + PLAYER.width / 2), Math.floor(body.y + (dir > 0 ? PLAYER.height + 0.2 : -0.2)));
    return body.onGround;
  }

  /** Whether a cell is within the digger's reach. */
  function reaches(cx, cy) {
    const mx = body.x + PLAYER.width / 2;
    const my = body.y + PLAYER.height / 2;
    return Math.hypot(cx + 0.5 - mx, cy + 0.5 - my) <= PLAYER.reach;
  }

  /** Whether a cell overlaps the digger (so a block cannot be placed inside it). */
  function overlaps(cx, cy) {
    return cx + 1 > body.x && cx < body.x + PLAYER.width && cy + 1 > body.y && cy < body.y + PLAYER.height;
  }

  return { body, spawn, spawnAt, update, reaches, overlaps, blocked };
}
