// Keyboard and mouse. Held keys walk, jump and dive; the mouse aims at a cell; a held left button
// digs and a held right button places; 1 to 5 (or the wheel, or Q and E) pick the block, and a middle
// click samples the block under the cursor so a digger can carry on with the wall it just cut.
// One-shot presses, screen clicks and restart requests are queued so the loop can read each exactly
// once.
//
// The wheel and Q/E report a *step* (-1 or +1) rather than an absolute slot, so the input never has to
// guess which block the game last had selected; the loop folds the step into the hotbar's length.
// Both mouse buttons are tracked separately, so holding both is legal and a release of one never
// cancels the other.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_MUTE = 8;
export const ACTION_SAMPLE = 16;

/** Keys the browser would otherwise scroll or tab away with, while the game has focus. */
const SWALLOWED = new Set(['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

export function createInput(canvas, view) {
  const held = new Set();
  const mouse = { x: view.width / 2, y: view.height / 2, inside: false };
  let buttons = 0; // bit 1: left, bit 2: right
  let press = null;
  let actions = 0;
  let slot = -1;
  let slotStep = 0;
  let wheelDelta = 0;

  function toCanvas(event) {
    const box = canvas.getBoundingClientRect();
    if (!box.width || !box.height) return { x: mouse.x, y: mouse.y };
    return {
      x: ((event.clientX - box.left) / box.width) * view.width,
      y: ((event.clientY - box.top) / box.height) * view.height,
    };
  }

  function queueSlot(index) {
    slot = index;
    slotStep = 0;
    wheelDelta = 0;
  }

  function releaseAll() {
    held.clear();
    buttons = 0;
    press = null;
  }

  window.addEventListener('keydown', (event) => {
    // A shortcut belongs to the browser (a reload, a devtools panel), not to the digger.
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const code = event.code;
    if (!event.repeat) {
      if (code === 'Space' || code === 'Enter' || code === 'NumpadEnter') actions |= ACTION_CONFIRM;
      if (code === 'KeyP' || code === 'Escape') actions |= ACTION_PAUSE;
      if (code === 'KeyR') actions |= ACTION_RESTART;
      if (code === 'KeyM') actions |= ACTION_MUTE;
      if (code === 'KeyX') actions |= ACTION_SAMPLE;
      if (/^Digit[1-5]$/.test(code)) queueSlot(Number(code.slice(5)) - 1);
      else if (/^Numpad[1-5]$/.test(code)) queueSlot(Number(code.slice(6)) - 1);
      if (code === 'KeyQ') slotStep = -1;
      if (code === 'KeyE') slotStep = 1;
    }
    held.add(code);
    if (SWALLOWED.has(code)) event.preventDefault();
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', releaseAll);
  // A drag that ends outside the canvas still ends the dig, and a lost window cannot leave a button
  // stuck down (a right-click menu, an alt-tab mid-swing).
  window.addEventListener('pointerup', (event) => {
    if (event.button === 0) buttons &= ~1;
    if (event.button === 2) buttons &= ~2;
  });

  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  canvas.addEventListener('pointermove', (event) => {
    const p = toCanvas(event);
    mouse.x = p.x;
    mouse.y = p.y;
    mouse.inside = true;
  });
  canvas.addEventListener('pointerdown', (event) => {
    canvas.focus?.({ preventScroll: true });
    const p = toCanvas(event);
    mouse.x = p.x;
    mouse.y = p.y;
    mouse.inside = true;
    press = p;
    if (event.button === 0) buttons |= 1;
    if (event.button === 2) buttons |= 2;
    if (event.button === 1) actions |= ACTION_SAMPLE;
    event.preventDefault();
    canvas.setPointerCapture?.(event.pointerId);
  });
  // Only the pointer leaving ends the aim highlight: a release over a HUD corner still counts.
  canvas.addEventListener('pointerleave', () => {
    mouse.inside = false;
  });
  window.addEventListener('pointercancel', releaseAll);
  canvas.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      // One notch, one slot: a trackpad's pixel deltas are folded so it never races the hotbar.
      wheelDelta += event.deltaY;
      if (Math.abs(wheelDelta) < 18) return;
      slotStep = wheelDelta > 0 ? 1 : -1;
      wheelDelta = 0;
    },
    { passive: false },
  );

  return {
    mouse,
    move() {
      const left = held.has('KeyA') || held.has('ArrowLeft');
      const right = held.has('KeyD') || held.has('ArrowRight');
      return (right ? 1 : 0) - (left ? 1 : 0);
    },
    jump() {
      return held.has('KeyW') || held.has('ArrowUp') || held.has('Space');
    },
    /** Held S (or Down) dives with the tide while the digger is in the air. */
    dive() {
      return held.has('KeyS') || held.has('ArrowDown');
    },
    takeSlot() {
      const taken = slot;
      slot = -1;
      return taken;
    },
    takeSlotStep() {
      const taken = slotStep;
      slotStep = 0;
      return taken;
    },
    takeClicks() {
      return { dig: (buttons & 1) !== 0, place: (buttons & 2) !== 0 };
    },
    /** Read and clear the one-shot actions (confirm, pause, restart, mute, sample). */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    takePress() {
      const taken = press;
      press = null;
      return taken;
    },
    /** Used by the screenshot harness: aim without a pointer. */
    aim(x, y) {
      mouse.x = x;
      mouse.y = y;
      mouse.inside = true;
    },
    releaseAll,
  };
}
