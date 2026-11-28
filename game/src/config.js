// Every tuning number of Updrift Quarry, in one place: the world's shape, the block kinds and what
// each one does, the digger's body, the tide clock, and the colours the cave floor is painted in.
//
// Lengths are in tiles (shown as metres on the HUD); time is in seconds.

/** The fixed simulation step, so the tide and the physics never depend on the frame rate. */
export const STEP = 1 / 60;
/** The drawing surface; the canvas is stretched to the window by CSS. */
export const VIEW = { width: 1280, height: 720 };
/** One tile on screen, in pixels. */
export const TILE = 32;
/** The world grid. The ground's crust sits around `ground`; the sky island floats above it. */
export const WORLD = { width: 96, height: 76, ground: 32 };

/** Seconds of one gravity direction before the tide turns and everything falls the other way. */
export const FLIP_SECONDS = 40;
/** The last seconds of a tide, when the HUD and the clock start warning. */
export const TIDE_WARN = 6;
/** How long the digger cannot be hurt again after a hit. */
export const HURT_SECONDS = 1.7;
export const MAX_HEARTS = 3;
export const GEMS_TOTAL = 6;
/** A block with nothing holding it up falls this often. */
export const FALL_EVERY = 0.1;
/** Seconds between repeats while a mouse button is held. */
export const DIG_DELAY = 0.09;
export const PLACE_DELAY = 0.13;
/** Grace seconds after walking off a ledge during which a jump still fires. */
export const COYOTE = 0.09;
/** The digger's reach, in tiles, measured from the middle of its body. */
export const REACH = 5.2;

export const AIR = 0;
export const DIRT = 1;
export const STONE = 2;
export const SAND = 3;
export const CLOUD = 4;
export const CRYSTAL = 5;
export const GEM = 6;
export const VINE = 7;
export const SPIKE = 8;
export const BEDROCK = 9;

/**
 * Each block kind: its name, whether it stops the digger, whether it drops when nothing holds it up,
 * whether it can be dug at all, whether it hurts on touch, and the colours its pixel art is painted
 * in. `bands` adds a second stone colour, so a wall of one kind does not read as wallpaper.
 */
export const BLOCKS = [
  { name: 'Air', solid: false, falls: false, diggable: false, hazard: false },
  { name: 'Dirt', solid: true, falls: false, diggable: true, hazard: false, drop: DIRT, dark: '#4a2c19', base: '#7d5236', light: '#9c6f4b', fleck: '#63401f' },
  { name: 'Stone', solid: true, falls: false, diggable: true, hazard: false, drop: STONE, dark: '#3f4650', base: '#6d7480', light: '#8f97a4', fleck: '#5b616c' },
  { name: 'Sand', solid: true, falls: true, diggable: true, hazard: false, drop: SAND, dark: '#a08d5a', base: '#d5c489', light: '#f0e0ab', fleck: '#bdaa70' },
  { name: 'Cloud', solid: true, falls: false, diggable: true, hazard: false, drop: CLOUD, dark: '#9dbdcc', base: '#dceef6', light: '#ffffff', fleck: '#c2dde8' },
  { name: 'Sky Crystal', solid: true, falls: false, diggable: true, hazard: false, drop: CRYSTAL, dark: '#12707f', base: '#3cc3d3', light: '#b6fbff', fleck: '#2ba7b7' },
  { name: 'Gem Ore', solid: true, falls: false, diggable: true, hazard: false, drop: GEM, dark: '#3f4650', base: '#6d7480', light: '#8f97a4', fleck: '#5b616c' },
  { name: 'Vine', solid: true, falls: false, diggable: true, hazard: false, drop: VINE, dark: '#17492a', base: '#2f8049', light: '#6dc487', fleck: '#24663b' },
  { name: 'Spike Crystal', solid: false, falls: false, diggable: true, hazard: true, drop: AIR, dark: '#6d1446', base: '#d94b9b', light: '#ffb7e4', fleck: '#a92a72' },
  { name: 'Deep Rock', solid: true, falls: false, diggable: false, hazard: false, dark: '#14161c', base: '#282b33', light: '#3a3f4a', fleck: '#1e2128' },
];

/** The blocks the digger can place, in hotbar order (keys 1 to 5). */
export const HOTBAR = [DIRT, STONE, SAND, CLOUD, VINE];

/** What the digger starts carrying, so a fresh run can build a little before it mines anything. */
export const START_KIT = { [DIRT]: 10, [STONE]: 8, [SAND]: 4, [CLOUD]: 3, [VINE]: 2 };

/** The digger's body and how it moves. `jump` always pushes against the tide. */
export const PLAYER = { width: 0.8, height: 1.8, speed: 5.4, jump: 10.8, gravity: 30, maxFall: 34, reach: REACH };

/** The colour of the shadowed rock in a mined-out room: the cave is painted in this, not left blank. */
export const CAVE = { deep: '#12111f', edge: '#1d1a30' };

export const BEST_KEY = 'updrift-quarry-best';
export const RUNS_KEY = 'updrift-quarry-runs';
