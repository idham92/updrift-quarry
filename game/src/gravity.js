// The gravity tide: one direction for FLIP_SECONDS, then a turn. The digger falls up, lands on the
// underside of the sky island, and falls back down at the next turn. The clock is the game's one
// antagonist, so it exposes everything the HUD needs: seconds left, warning strength, how many
// countdown beats the last step crossed, and a short grace window after each turn during which
// nothing can hurt the digger.
//
// A long frame (a stalled tab, a slow first paint) must not skip a turn, so `update` walks the time
// left in the current direction and carries the rest over -- but it never turns more than a couple of
// times in one step, so a suspended tab cannot spend a run's whole tide in one call.
//
// The clock also keeps its own beat ledger: `update` records which countdown seconds it crossed, and
// `takeBeats` hands them to the caller once. That way the last five seconds tick exactly once each,
// even when a frame is longer than a second, and the game never needs its own tick bookkeeping.
import { FLIP_GRACE, FLIP_SECONDS, TIDE_BEATS, TIDE_WARN } from './config.js';

export function createTide() {
  const tide = { dir: 1, remaining: FLIP_SECONDS, flips: 0, warn: false, grace: 0, pulse: 0 };
  let beats = [];

  function reset() {
    tide.dir = 1;
    tide.remaining = FLIP_SECONDS;
    tide.flips = 0;
    tide.warn = false;
    tide.grace = 0;
    tide.pulse = 0;
    beats = [];
  }

  /** Put the clock where a staged scene wants it; `dir` -1 means gravity is already pulling up. */
  function set(dir, seconds) {
    tide.dir = dir < 0 ? -1 : 1;
    tide.remaining = Math.max(0.001, Math.min(FLIP_SECONDS, seconds));
    tide.warn = tide.remaining <= TIDE_WARN;
    beats = [];
  }

  /** How loud a crossed beat should be: 1 warm, 2 near, 3 the last second. */
  function beatLevel(beat) {
    if (beat <= 1) return 3;
    if (beat <= 3) return 2;
    return 1;
  }

  /**
   * Run the clock. Returns how many turns it crossed this step (0, 1 in play, 2 only through a
   * debug jump or a scene). Crossed countdown seconds are queued for `takeBeats`.
   */
  function update(dt) {
    tide.grace = Math.max(0, tide.grace - dt);
    tide.pulse = Math.max(0, tide.pulse - dt * 2.4);
    const before = tide.remaining;
    tide.remaining -= dt;
    tide.warn = tide.remaining <= TIDE_WARN;
    for (const beat of TIDE_BEATS) {
      // A beat counts when the clock passes it on its way down, not when a scene drops below it.
      if (before > beat && tide.remaining <= beat) beats.push(beatLevel(beat));
    }
    let turns = 0;
    while (tide.remaining <= 0 && turns < 2) {
      tide.dir = -tide.dir;
      tide.flips += 1;
      // Carry the overshoot over, so the rhythm never drifts.
      tide.remaining += FLIP_SECONDS;
      turns += 1;
    }
    if (turns === 0) return 0;
    // Fresh turn: a breath of grace, and a pulse the renderer uses for the flash of the shift.
    tide.grace = FLIP_GRACE;
    tide.pulse = 1;
    beats = [];
    return turns;
  }

  /** The countdown ticks crossed since the last call, each 1 (warm) to 3 (the last second). */
  function takeBeats() {
    if (!beats.length) return [];
    const taken = beats;
    beats = [];
    return taken;
  }

  /** Seconds left before the next turn. */
  const left = () => Math.max(0, tide.remaining);

  /** How far through the current direction the clock has run, from 0 (just turned) to 1 (turning). */
  const progress = () => Math.max(0, Math.min(1, 1 - tide.remaining / FLIP_SECONDS));

  /** Whether gravity is pulling up right now (the tide is high). */
  const up = () => tide.dir < 0;

  /** The direction gravity will pull from the next turn on (the one the clock is racing toward). */
  const nextDir = () => -tide.dir;

  /** How close the turn is, 0 far away, 1 at the turn: the HUD's warning strength. */
  const urgency = () => Math.max(0, Math.min(1, 1 - tide.remaining / TIDE_WARN));

  /** 0 quiet, 1 warm, 2 loud, 3 the last second: how hard the warning should press. */
  const warnLevel = () => {
    if (tide.remaining > TIDE_WARN) return 0;
    if (tide.remaining > 3) return 1;
    if (tide.remaining > 1) return 2;
    return 3;
  };

  /** The name the HUD gives the current tide: one word, so the twist has a vocabulary. */
  const label = () => (tide.dir < 0 ? 'UPDRIFT' : 'DOWNPULL');

  /** The digger's newest turn is safe from hazards for this many seconds. */
  const safe = () => tide.grace > 0;

  /** Seconds of grace left after a turn (0 once it has run out). */
  const graceLeft = () => tide.grace;

  return {
    state: tide,
    update,
    reset,
    set,
    left,
    progress,
    up,
    nextDir,
    urgency,
    warnLevel,
    takeBeats,
    label,
    safe,
    graceLeft,
  };
}
