// Keyboard and mouse. Held keys walk and jump; the mouse aims at a cell; a held left button digs and
// a held right button places; 1 to 5 (or the wheel) pick the block. One-shot presses, screen clicks
// and restart requests are queued so the loop can read each exactly once.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_MUTE = 8;

export function createInput(canvas, view) {
  const held = new Set();
  const mouse = { x: view.width / 2, y: view.height / 2 };
  let digHeld = false;
  let placeHeld = false;
  let press = null;
  let actions = 0;
  let slot = -1;

  function toCanvas(event) {
    const box = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - box.left) / box.width) * view.width,
      y: ((event.clientY - box.top) / box.height) * view.height,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (!event.repeat) {
      if (event.code === 'Space' || event.code === 'Enter') actions |= ACTION_CONFIRM;
      if (event.code === 'KeyP' || event.code === 'Escape') actions |= ACTION_PAUSE;
      if (event.code === 'KeyR') actions |= ACTION_RESTART;
      if (event.code === 'KeyM') actions |= ACTION_MUTE;
      if (/^Digit[1-5]$/.test(event.code)) slot = Number(event.code.slice(5)) - 1;
    }
    held.add(event.code);
    if (event.code.startsWith('Arrow') || event.code === 'Space') event.preventDefault();
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => {
    held.clear();
    digHeld = false;
    placeHeld = false;
  });

  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  canvas.addEventListener('pointermove', (event) => {
    const p = toCanvas(event);
    mouse.x = p.x;
    mouse.y = p.y;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const p = toCanvas(event);
    mouse.x = p.x;
    mouse.y = p.y;
    press = p;
    if (event.button === 0) digHeld = true;
    if (event.button === 2) placeHeld = true;
    canvas.setPointerCapture?.(event.pointerId);
  });
  window.addEventListener('pointerup', (event) => {
    if (event.button === 0) digHeld = false;
    if (event.button === 2) placeHeld = false;
  });
  canvas.addEventListener('pointerleave', () => {
    digHeld = false;
    placeHeld = false;
  });
  canvas.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      const step = event.deltaY > 0 ? 1 : -1;
      slot = (((slot < 0 ? 0 : slot) + step) % 5 + 5) % 5;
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
    takeSlot() {
      const taken = slot;
      slot = -1;
      return taken;
    },
    takeClicks() {
      return { dig: digHeld, place: placeHeld };
    },
    takePress() {
      const taken = press;
      press = null;
      return taken;
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** Used by the screenshot harness: aim without a pointer. */
    aim(x, y) {
      mouse.x = x;
      mouse.y = y;
    },
  };
}
