// Boot and the one loop. Input is read every frame, the game advances in fixed 1/60 s steps and the
// renderer paints the result. The loop also owns the screens: start, restart, pause and the best time.
//
// ?seed=N fixes the world; ?shot=title|gameplay|descent|updrift (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { createArt } from './art.js';
import { createAudio } from './audio.js';
import { BEST_KEY, HOTBAR, MUTE_KEY, STEP, VIEW } from './config.js';
import { createGame, MODE_LOST, MODE_PAUSED, MODE_PLAY, MODE_TITLE, MODE_WON } from './game.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, ACTION_SAMPLE, createInput } from './input.js';
import { createRandom } from './random.js';
import { createRenderer, hitButton } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const audio = createAudio();
const art = createArt();
const game = createGame(createRandom(seed), audio);
const renderer = createRenderer(canvas, art);
const input = createInput(canvas, VIEW);

function readNumber(key, fallback = 0) {
  try {
    return Number.parseInt(window.localStorage.getItem(key) ?? '', 10) || fallback;
  } catch {
    return fallback;
  }
}

function writeNumber(key, value) {
  try {
    window.localStorage.setItem(key, String(value));
  } catch {
    // Storage can be off; the value then lasts only this visit.
  }
}

function readFlag(key) {
  try {
    return window.localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

// The sound setting survives a reload, so a muted tab stays muted.
if (readFlag(MUTE_KEY)) audio.setMuted(true);

/** Sound is only allowed after a gesture. */
function unlockOnce() {
  audio.unlock();
  audio.setAmbient(game.tide.up());
  window.removeEventListener('pointerdown', unlockOnce);
  window.removeEventListener('keydown', unlockOnce);
}
window.addEventListener('pointerdown', unlockOnce);
window.addEventListener('keydown', unlockOnce);

function runShot(name) {
  const staged = stageShot(name, game);
  // The scene tells the shot where to aim, so the aim box lands on a reachable cell.
  const mouse = staged?.aim ?? { x: VIEW.width / 2, y: VIEW.height / 2 - 40 };
  input.aim(mouse.x, mouse.y);
  let painted = 0;
  function paint() {
    renderer.draw(game, mouse, readNumber(BEST_KEY), 2.2);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let best = readNumber(BEST_KEY);
  let accumulator = 0;
  let last = performance.now();
  let sampleOnce = false;

  function restart() {
    game.reset();
    input.takeActions();
    input.takeClicks();
    audio.ui();
    audio.setAmbient(game.tide.up());
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const { run } = game;
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      writeNumber(MUTE_KEY, muted ? '1' : '0');
      if (run.mode === MODE_PLAY || run.mode === MODE_PAUSED) game.say(muted ? 'Sound off' : 'Sound on', 1.2);
    }
    if (actions & ACTION_SAMPLE) sampleOnce = true;
    if (run.mode === MODE_TITLE || run.mode === MODE_WON || run.mode === MODE_LOST) {
      const press = input.takePress();
      const clicked = press && hitButton(run.mode, press.x, press.y);
      if (actions & (ACTION_CONFIRM | ACTION_RESTART) || clicked) restart();
    } else {
      input.takePress();
      if (actions & ACTION_PAUSE && run.mode === MODE_PLAY) run.mode = MODE_PAUSED;
      else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && run.mode === MODE_PAUSED) run.mode = MODE_PLAY;
      else if (actions & ACTION_RESTART) restart();
    }

    // A wheel notch or Q/E reports a step, not a slot: fold it into the hotbar's own length so the
    // selection wraps and the input never has to know how many blocks there are.
    const slotStep = input.takeSlotStep();
    if (slotStep !== 0 && run.mode === MODE_PLAY) {
      run.slot = (run.slot + slotStep + HOTBAR.length) % HOTBAR.length;
      audio.ui();
    }
    const slot = input.takeSlot();
    const clicks = input.takeClicks();
    const controls = {
      move: input.move(),
      jump: input.jump(),
      dive: input.dive(),
      slot,
      dig: clicks.dig,
      place: clicks.place,
      sample: sampleOnce,
      mouse: input.mouse,
    };
    while (accumulator >= STEP) {
      const before = game.run.mode;
      game.step(STEP, controls);
      // The eyedropper and the slot pick are one-shot: only the first step of a frame sees them.
      controls.sample = false;
      controls.slot = -1;
      sampleOnce = false;
      accumulator -= STEP;
      if (before === MODE_PLAY && game.run.mode === MODE_WON) {
        if (best === 0 || game.run.time < best) {
          best = game.run.time;
          writeNumber(BEST_KEY, Math.round(best));
        }
      }
      if (game.run.mode !== MODE_PLAY) break;
    }
    if (accumulator > MAX_FRAME) accumulator = MAX_FRAME;
    renderer.draw(game, input.mouse, best, now / 1000);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game.run.mode === MODE_PLAY) game.run.mode = MODE_PAUSED;
  });
  requestAnimationFrame(frame);
}

// A handle for play-testing from the console (and the screenshot harness): it only reads the pieces
// the loop already owns, so it cannot change a run except through the same step the loop calls.
window.__updrift = { game, input, renderer, art, seed, restart: () => game.reset() };

if (shot) runShot(shot);
else runGame();
