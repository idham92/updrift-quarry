// The scenes the screenshots are taken from, behind ?shot=title|gameplay|descent|updrift. Each one
// starts from a fresh world with the seed given on the URL and then moves the real game's pieces into
// place, so a screenshot is a frame of the game itself and the same seed always gives the same frame.
//
// What each scene has to prove at a glance:
//   gameplay  the surface: a pit the digger opened, blocks it placed back as steps, sand about to
//             fall, a gem in the cut wall, the island floating above, the full HUD;
//   title     the title card over the island, with the tide dial and the controls;
//   descent   a shaft the digger dug into a lit chamber, a block it placed, a gem in the wall;
//   updrift   the tide up: the digger hanging upside-down from the sky island's crystal underside,
//             mining up into a gem socket, the quarry floor far below.
import { AIR, CLOUD, CRYSTAL, DIRT, GEM, PLAYER, SAND, SPIKE, STONE, TILE, VIEW, VINE } from './config.js';
import { MODE_PLAY, MODE_TITLE } from './game.js';

/** Clear a rectangle of cells. */
function carve(game, x, y, w, h) {
  for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) game.world.set(x + i, y + j, AIR);
}

/** Where a cell's centre sits on screen, for aiming the aim box in a shot. */
function aimAt(game, cx, cy) {
  return { x: (cx + 0.5) * TILE - game.camera.x, y: (cy + 0.5) * TILE - game.camera.y };
}

function standDown(game, cx, feet) {
  game.player.body.x = cx + 0.5 - PLAYER.width / 2;
  game.player.body.y = feet - PLAYER.height - 0.002;
  game.player.body.vx = 0;
  game.player.body.vy = 0;
  game.player.body.onGround = true;
  game.player.body.landed = 1;
  game.player.body.standId = STONE;
}

/** The bottom-most solid cell of the island in column cx (carving can punch a hole, so look). */
function ceilingOf(world, cx) {
  let y = Math.max(0, world.state.island.top - 1);
  while (y < world.height && !world.solid(cx, y)) y += 1;
  while (y + 1 < world.height && world.solid(cx, y + 1)) y += 1;
  return y;
}

function standUnder(game, cx) {
  const under = ceilingOf(game.world, cx);
  game.player.body.x = cx + 0.5 - PLAYER.width / 2;
  game.player.body.y = under + 1.002;
  game.player.body.vx = 0;
  game.player.body.vy = 0;
  game.player.body.onGround = true;
  game.player.body.landed = 1;
  return under;
}

/** Put the clock at a believable point in its cycle, without waiting forty seconds. */
function setTide(game, dir, seconds) {
  game.tide.set(dir, seconds);
  game.tide.state.pulse = 0;
  game.tide.state.grace = 0;
}

/** A common HUD state for the action shots: a run in progress with a stocked hotbar. */
function setRun(game, overrides) {
  Object.assign(game.run, {
    digs: 0,
    message: '',
    messageTimer: 0,
    mended: 0,
    time: 0,
    dug: 0,
    placed: 0,
    hearts: 3,
    gems: 0,
    flips: 0,
    slot: 1,
    carried: { [DIRT]: 11, [STONE]: 8, [SAND]: 4, [CLOUD]: 3, [VINE]: 3 },
  }, overrides);
}

/**
 * The surface shot: a shallow pit opened in the crust, a stair of mined blocks placed back into it,
 * a sand seam that is about to give way, and a gem showing in the cut wall — with the sky island
 * floating above and the whole HUD on screen.
 */
function sceneGameplay(game) {
  const w = game.world;
  const cx = Math.floor(w.state.spawn.x) + 3;
  const top = w.surfaceAt(cx);

  // A pit two wide and five deep, with a shelf left in its far wall.
  carve(game, cx, top, 2, 5);
  carve(game, cx + 2, top + 3, 3, 2);
  // A stair of placed blocks climbing out of the pit: the mine-and-build loop in one picture.
  w.set(cx - 1, top - 1, STONE);
  w.set(cx - 2, top - 2, DIRT);
  w.set(cx - 1, top - 2, DIRT);
  // A gem in the cut wall, and a sand seam that will fall when the tide turns.
  w.set(cx + 3, top + 1, GEM);
  w.set(cx + 1, top + 5, SAND);
  w.set(cx + 2, top + 5, SAND);
  w.set(cx + 1, top + 6, SAND);
  // A short crystal vein on the pit floor, so the pit reads as a working face, not a hole.
  w.set(cx + 3, top + 5, CRYSTAL);

  standDown(game, cx, top + 5);
  game.player.body.facing = 1;
  game.player.body.walk = 1.9;

  setTide(game, 1, 12.4);
  setRun(game, {
    gems: 1,
    flips: 0,
    time: 38,
    dug: 19,
    placed: 4,
    slot: 1,
    message: 'Sky gem! 2 of 6',
    messageTimer: 3,
    carried: { [DIRT]: 12, [STONE]: 7, [SAND]: 4, [CLOUD]: 3, [VINE]: 2 },
  });
  game.spawnDebris(cx + 1, top + 4, STONE, 9);
  game.spawnDebris(cx + 2, top + 4, DIRT, 6);
  game.follow(1);
  // Frame the pit with the island's rim above it, so the twist is in shot even at ground level.
  game.camera.y = top * TILE - 400;
  game.camera.y = Math.max(-220, Math.min(w.height * TILE - VIEW.height, game.camera.y));
  return aimAt(game, cx + 3, top + 2);
}

/**
 * The descent shot: a shaft dug down from the crust into a small chamber, its walls still holding a
 * gem, with blocks the digger brought back and placed, and debris in the air from the last swing.
 */
function sceneDescent(game) {
  const w = game.world;
  const cx = Math.floor(w.state.spawn.x) + 4;
  const top = w.surfaceAt(cx);

  // A two-wide shaft down, then a wider room at the bottom with a step left in it.
  carve(game, cx, top, 2, 12);
  carve(game, cx + 2, top + 8, 5, 4);
  carve(game, cx - 3, top + 5, 3, 2);

  // Gem ore set into the chamber wall, and blocks placed back into the shaft as a stair.
  w.set(cx + 6, top + 9, GEM);
  w.set(cx - 2, top + 7, GEM);
  w.set(cx - 1, top + 11, DIRT);
  w.set(cx + 1, top + 11, STONE);
  w.set(cx + 2, top + 12, STONE);
  // A sand pocket opened at the room's edge, so the falling block reads in the shot.
  w.set(cx + 4, top + 7, SAND);
  w.set(cx + 5, top + 7, SAND);
  w.set(cx + 4, top + 6, SAND);
  // A pillar left standing in the room and a step on its floor: worked rock, not an empty box.
  w.set(cx + 4, top + 8, DIRT);
  w.set(cx + 4, top + 9, DIRT);
  w.set(cx + 6, top + 10, STONE);
  // A vein of sky crystal in the room's roof, catching the lamp.
  w.set(cx + 3, top + 8, CRYSTAL);
  w.set(cx + 5, top + 10, CRYSTAL);

  standDown(game, cx, top + 12);
  game.player.body.facing = 1;
  game.player.body.walk = 1.4;

  setTide(game, 1, 17.4);
  setRun(game, {
    gems: 2,
    flips: 1,
    time: 63,
    dug: 27,
    placed: 5,
    slot: 1,
    message: 'Gem 3 of 6',
    messageTimer: 3,
    carried: { [DIRT]: 11, [STONE]: 8, [CLOUD]: 2, [VINE]: 3 },
  });
  game.spawnDebris(cx + 1, top + 10, STONE, 9);
  game.spawnDebris(cx + 2, top + 10, DIRT, 6);
  game.follow(1);
  // Aim at the room's far wall, in reach: the aim box is part of what the player sees.
  return aimAt(game, cx + 4, top + 12);
}

/**
 * The money shot: the tide up, the digger hanging from the sky island's underside and mining up into
 * it, with the gem socket above its pick and the quarry floor far below.
 */
function sceneUpdrift(game) {
  const w = game.world;
  const skyGems = w.state.gems.filter((g) => g[2] === 'sky');
  const [gx, gy] = skyGems[1] ?? skyGems[0];
  const cx = gx;
  const under = standUnder(game, cx);

  // The socket the digger is cutting: two cells of crystal already gone above its head, the gem
  // still lodged in the roof of that little pocket.
  carve(game, gx, under, 2, 1);
  carve(game, gx, under - 1, 1, 1);
  w.set(gx, gy, GEM);
  // Blocks it carried up and placed along the ceiling, holding a ledge open.
  for (let i = 0; i < 3; i += 1) w.set(cx + 5 + i, w.state.island.underside[cx + 5 + i] + 1, CLOUD);
  w.set(cx - 4, w.state.island.underside[cx - 4] + 1, VINE);
  w.set(cx - 5, w.state.island.underside[cx - 5] + 1, VINE);
  // A sand seam opened on the ceiling: with the tide up it falls away from the island.
  w.set(cx - 7, under - 1, SAND);
  w.set(cx - 7, under - 2, SAND);
  w.set(cx - 8, under - 1, SAND);

  game.player.body.facing = 1;
  game.player.body.walk = 0.6;
  game.player.body.standId = CRYSTAL;

  setTide(game, -1, 26.8);
  setRun(game, {
    gems: 3,
    flips: 2,
    time: 118,
    dug: 41,
    placed: 9,
    slot: 4,
    message: 'Sky gem! 3 of 6',
    messageTimer: 3,
    carried: { [DIRT]: 9, [STONE]: 12, [CLOUD]: 1, [VINE]: 5 },
  });
  game.spawnDebris(gx, gy + 1, GEM, 10);
  game.spawnDebris(gx + 1, under, CRYSTAL, 7);
  game.follow(1);
  // Frame the island's crystal underside high on the screen with the quarry's ground below it, so the
  // flip reads immediately: digger on the ceiling, world hanging under it.
  game.camera.x = w.state.island.center * TILE - VIEW.width / 2;
  game.camera.y = 330;
  game.camera.x = Math.max(0, Math.min(w.width * TILE - VIEW.width, game.camera.x));
  // Aim at the crystal roof just beside the socket, in reach of the pick.
  return aimAt(game, gx + 2, under);
}

export function stageShot(name, game) {
  game.reset();
  if (name === 'title') {
    game.run.mode = MODE_TITLE;
    game.titleView();
    return null;
  }
  game.run.mode = MODE_PLAY;
  if (name === 'updrift') return { aim: sceneUpdrift(game) };
  if (name === 'descent') return { aim: sceneDescent(game) };
  return { aim: sceneGameplay(game) };
}
