// The four scenes the screenshots are taken from, behind ?shot=title|descent|updrift|lost. Each one
// starts from a fresh world with the seed given on the URL and then moves the real game's pieces into
// place, so a screenshot is a frame of the game itself and the same seed always gives the same frame.
//
// What each scene has to prove at a glance:
//   descent  a shaft the digger dug, a block it placed, sand about to fall, a gem in the wall;
//   updrift  the tide up: the digger hanging upside-down from the sky island's crystal underside,
//            mining up into a gem socket, the quarry floor far below;
//   lost     the run-over screen with its numbers, and the spike that took the last heart;
//   title    the title card over the island, ready to start.
import { AIR, CLOUD, CRYSTAL, DIRT, GEM, PLAYER, SAND, SPIKE, STONE, TILE, VIEW, VINE } from './config.js';
import { MODE_LOST, MODE_PLAY, MODE_TITLE } from './game.js';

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
  return under;
}

/**
 * The gameplay shot: a shaft dug down from the crust into a small chamber, its walls still holding a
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

  standDown(game, cx, top + 12);
  game.player.body.facing = 1;
  game.player.body.walk = 1.4;
  game.player.body.landed = 1;

  game.tide.state.dir = 1;
  game.tide.state.remaining = 17.4;
  game.run.gems = 2;
  game.run.flips = 1;
  game.run.slot = 1;
  game.run.carried = { [DIRT]: 11, [STONE]: 8, [CLOUD]: 2, [VINE]: 3 };
  game.run.dug = 27;
  game.run.placed = 5;
  game.run.time = 63;
  game.run.message = 'Gem 3 of 6';
  game.run.messageTimer = 3;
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

  game.tide.state.dir = -1;
  game.tide.state.remaining = 26.8;
  game.run.gems = 3;
  game.run.flips = 2;
  game.run.slot = 4;
  game.run.carried = { [DIRT]: 9, [STONE]: 12, [CLOUD]: 1, [VINE]: 5 };
  game.run.dug = 41;
  game.run.placed = 9;
  game.run.time = 118;
  game.run.message = 'Sky gem!  3 of 6';
  game.run.messageTimer = 3;
  game.spawnDebris(gx, gy + 1, GEM, 10);
  game.spawnDebris(gx + 1, under, CRYSTAL, 7);
  game.follow(1);
  // Frame the island's crystal underside high on the screen with the quarry's ground below it, so the
  // flip reads immediately: digger on the ceiling, world hanging under it.
  game.camera.x = w.state.island.center * TILE - VIEW.width / 2;
  game.camera.y = 330;
  // Aim at the crystal roof just beside the socket, in reach of the pick.
  return aimAt(game, gx + 2, under);
}

/** The game-over screen, with the run's numbers behind it. */
function sceneLost(game) {
  sceneDescent(game);
  // A spike in the room, so the shot shows what took the last heart.
  const cx = Math.floor(game.world.state.spawn.x) + 6;
  game.world.set(cx, game.world.surfaceAt(cx) + 8, SPIKE);
  game.run.mode = MODE_LOST;
  game.run.hearts = 0;
  game.run.cause = 'Pierced by a spike crystal';
  game.run.gems = 4;
  game.run.time = 214;
  game.run.flips = 3;
  game.run.dug = 63;
  game.run.placed = 14;
  game.run.message = '';
  game.run.messageTimer = 0;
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
  if (name === 'lost') {
    sceneLost(game);
    return null;
  }
  return { aim: sceneDescent(game) };
}
