// Every tuning number of Updrift Quarry lives here: the world's shape, the block kinds and what each
// one does and gives back, the digger's body, the tide clock, the light the rock gives off, and the
// palettes the renderer paints with (the sky above the horizon, the island, and the cave below it).
//
// Lengths are in tiles (the HUD calls a tile a metre); time is in seconds.

/** The fixed simulation step, so the tide and the physics never depend on the frame rate. */
export const STEP = 1 / 60;
/** The most steps one frame may catch up on, so a stalled tab cannot fast-forward a run. */
export const MAX_CATCHUP = 5;
/** The drawing surface; the canvas is stretched to the window by CSS. */
export const VIEW = { width: 1280, height: 720 };
/** One tile on screen, in pixels. */
export const TILE = 32;
/** The world grid. The ground's crust sits around `ground`; the sky island floats above it. */
export const WORLD = { width: 96, height: 76, ground: 32 };

/** Seconds of one gravity direction before the tide turns and everything falls the other way. */
export const FLIP_SECONDS = 40;
/** The last seconds of a tide, when the HUD and the clock start warning. */
export const TIDE_WARN = 7;
/**
 * The seconds left at which the countdown ticks. They are not evenly spaced: the last three seconds
 * tick one a second, which is what makes a digger look up from the rock.
 */
export const TIDE_BEATS = [5, 4, 3, 2, 1];
/**
 * Grace seconds after a turn during which the digger cannot be hurt. The flip throws every loose
 * block at once; without this a spike the tide carried into the digger would cost a heart offscreen.
 */
export const FLIP_GRACE = 0.5;
/** How long the digger cannot be hurt again after a hit. */
export const HURT_SECONDS = 1.7;
export const MAX_HEARTS = 3;
export const GEMS_TOTAL = 6;
/**
 * A sky gem mends one heart (up to MAX_HEARTS). It is the run's only way back from a mistake, so a
 * careful digger can trade risk for reach instead of starting over.
 */
export const GEM_HEAL = 1;
/** A block with nothing holding it up falls this often. */
export const FALL_EVERY = 0.1;
/** Seconds between repeats while a mouse button is held. */
export const DIG_DELAY = 0.09;
export const PLACE_DELAY = 0.13;
/** Grace seconds after walking off a ledge during which a jump still fires. */
export const COYOTE = 0.09;
/** How much of the rising speed a released jump key removes, for a short hop instead of a full one. */
export const JUMP_CUT = 0.55;
/** The digger's reach, in tiles, measured from the middle of its body. */
export const REACH = 5.2;

/**
 * Holding S (or Down) in mid-air dives with the tide instead of against it: the digger's fall speeds
 * up by this factor, up to `maxFall`. It turns the four seconds after a turn into a choice — ride the
 * ceiling slowly to mine it, or drop to the quarry floor before the next turn.
 */
export const DIVE = { factor: 1.85, maxFall: 54, drag: 2.2 };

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
 * Floatstone: the sky island's own rock. It is deliberately not the quarry's grey — a cold violet
 * basalt with warm flecks — so the floating island never reads as a chunk of the cave hung in the
 * air. It mines back into stone, which keeps the hotbar small.
 */
export const ROCK = 10;

/**
 * Each block kind: its name, whether it stops the digger, whether it drops when nothing holds it up,
 * whether it can be dug at all, whether it hurts on touch, whether it is laid down softly, what it
 * gives the digger back when it is mined (`drop`, or null for the ones that are worth nothing to the
 * hotbar), the colours its pixel art is painted in (with `bands` and `rim` for the tiles that get
 * extra strata and a lit edge), and `glow`: the colour its light bleeds into a dark cave.
 *
 * Sky crystal crumbles into cloud: mining the island's underside is how a digger stocks the footholds
 * it needs to hang there. A gem is kept for the goal, and a spike is only ever a warning.
 */
export const BLOCKS = [
  { name: 'Air', solid: false, falls: false, diggable: false, hazard: false, drop: null },
  { name: 'Dirt', solid: true, falls: false, diggable: true, hazard: false, soft: true, drop: DIRT, dark: '#4a2c19', base: '#7d5236', light: '#9c6f4b', fleck: '#63401f' },
  { name: 'Stone', solid: true, falls: false, diggable: true, hazard: false, drop: STONE, dark: '#3f4650', base: '#6d7480', light: '#8f97a4', fleck: '#5b616c' },
  { name: 'Sand', solid: true, falls: true, diggable: true, hazard: false, soft: true, drop: SAND, dark: '#a08d5a', base: '#d5c489', light: '#f0e0ab', fleck: '#bdaa70' },
  { name: 'Cloud', solid: true, falls: false, diggable: true, hazard: false, soft: true, drop: CLOUD, dark: '#9dbdcc', base: '#dceef6', light: '#ffffff', fleck: '#c2dde8' },
  { name: 'Sky Crystal', solid: true, falls: false, diggable: true, hazard: false, drop: CLOUD, dark: '#12707f', base: '#3cc3d3', light: '#b6fbff', fleck: '#2ba7b7', glow: '120,235,255' },
  { name: 'Gem Ore', solid: true, falls: false, diggable: true, hazard: false, drop: null, dark: '#3f4650', base: '#6d7480', light: '#8f97a4', fleck: '#5b616c', glow: '255,150,225' },
  { name: 'Vine', solid: true, falls: false, diggable: true, hazard: false, soft: true, drop: VINE, dark: '#17492a', base: '#2f8049', light: '#6dc487', fleck: '#24663b' },
  { name: 'Spike Crystal', solid: false, falls: false, diggable: true, hazard: true, drop: null, dark: '#6d1446', base: '#d94b9b', light: '#ffb7e4', fleck: '#a92a72', glow: '255,95,175' },
  { name: 'Deep Rock', solid: true, falls: false, diggable: false, hazard: false, drop: null, dark: '#14161c', base: '#282b33', light: '#3a3f4a', fleck: '#1e2128' },
  { name: 'Floatstone', solid: true, falls: false, diggable: true, hazard: false, drop: STONE, dark: '#241d39', base: '#3b3159', light: '#615580', fleck: '#2d2748' },
];

/** The blocks the digger can place, in hotbar order (keys 1 to 5). */
export const HOTBAR = [DIRT, STONE, SAND, CLOUD, VINE];
/** The key labels the hotbar shows under each slot. */
export const HOTBAR_KEYS = ['1', '2', '3', '4', '5'];

/** What the digger starts carrying, so a fresh run can build a little before it mines anything. */
export const START_KIT = { [DIRT]: 10, [STONE]: 8, [SAND]: 4, [CLOUD]: 3, [VINE]: 2 };

/** The digger's body and how it moves. `jump` always pushes against the tide. */
export const PLAYER = { width: 0.8, height: 1.8, speed: 5.6, jump: 11.2, gravity: 31, maxFall: 36, reach: REACH };

/**
 * The lamp on the digger's helmet. Its light is what a cave is seen by, so its radius is generous
 * and it falls off in two stages: a warm near pool and a dim far reach.
 */
export const LAMP = { radius: 8.4, near: 3.1, warm: '255,214,150' };

/**
 * The sky's palette, top to horizon. Kept here (not inside render.js) because the sky is part of the
 * game's identity: a violet night falling to a copper dawn, seen from inside a floating rock.
 */
export const SKY = {
  top: '#040512',
  upper: '#141135',
  mid: '#352551',
  low: '#6f3d5e',
  glow: '#c0755c',
  ember: '#e8ad78',
  auroraUp: 'rgba(96,230,214,0.10)',
  auroraDown: 'rgba(214,120,255,0.085)',
  horizon: '#0b1020',
};

/**
 * The sky island's own palette: a cold rim light along its lit edge (the side the tide is falling
 * away from), a warm underglow from the quarry far below, and the haze that hangs under it.
 */
export const ISLAND = {
  rim: 'rgba(168,242,255,0.42)',
  rimWarm: 'rgba(255,190,130,0.22)',
  underglow: 'rgba(120,220,255,0.10)',
  haze: 'rgba(150,205,255,0.07)',
  moss: 'rgba(60,120,90,0.22)',
};

/** The colour of the shadowed rock in a mined-out room: the cave is painted in this, not left blank. */
export const CAVE = {
  deep: '#12111f',
  edge: '#1d1a30',
  strata: ['rgba(95,120,180,0.16)', 'rgba(70,90,150,0.14)', 'rgba(130,110,170,0.10)'],
  band: 'rgba(70,86,130,0.22)',
  fleck: 'rgba(150,180,235,0.16)',
  voidTint: 'rgba(4,5,12,0.55)',
  /** The colour of the air deep underground, laid over everything below the crust. */
  air: '7,9,20',
  /** How dark a room gets far from the lamp: the cave's own night. */
  gloom: 'rgba(4,6,16,0.42)',
};

/** The four colours the HUD is drawn in: the two tides, the warning, and quiet text. */
export const HUD = {
  ink: '#f4f7ff',
  sub: '#9db3c9',
  up: '#8ff2ff',
  down: '#ffcf7b',
  warn: '#ff6f96',
  gold: '#ffd98a',
  mint: '#8dffcf',
};

export const BEST_KEY = 'updrift-quarry-best';
export const MUTE_KEY = 'updrift-quarry-muted';
