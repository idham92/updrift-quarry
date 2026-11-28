// The gravity tide: one direction for FLIP_SECONDS, then a turn. The digger falls up, lands on the
// underside of the sky island, and falls back down at the next turn. The clock is the game's one
// antagonist, so it exposes everything the HUD needs to warn about it.
import { FLIP_SECONDS, TIDE_WARN } from './config.js';

export function createTide() {
  const tide = { dir: 1, remaining: FLIP_SECONDS, flips: 0, warn: false };

  function reset() {
    tide.dir = 1;
    tide.remaining = FLIP_SECONDS;
    tide.flips = 0;
    tide.warn = false;
  }

  /** Run the clock; returns true on the step the tide turns (at most once a call). */
  function update(dt) {
    tide.remaining -= dt;
    tide.warn = tide.remaining <= TIDE_WARN;
    if (tide.remaining > 0) return false;
    tide.dir = -tide.dir;
    tide.flips += 1;
    // Carry the overshoot over, so the rhythm never drifts.
    tide.remaining += FLIP_SECONDS;
    return true;
  }

  /** Seconds left before the next turn. */
  const left = () => Math.max(0, tide.remaining);

  /** How far through the current direction the clock has run, from 0 (just turned) to 1 (turning). */
  const progress = () => Math.max(0, Math.min(1, 1 - tide.remaining / FLIP_SECONDS));

  /** Whether gravity is pulling up right now (the tide is high). */
  const up = () => tide.dir < 0;

  /** The name the HUD gives the current tide: one word, so the twist has a vocabulary. */
  const label = () => (tide.dir < 0 ? 'UPDRIFT' : 'DOWNPULL');

  return { state: tide, update, reset, left, progress, up, label };
}
