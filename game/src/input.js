// input.js — keyboard (and pointer) state for the game.
// Tracks which keys are held, and edge-triggered presses the game consumes once.

export function createInput() {
  const held = new Set();
  const pressed = new Set();
  let pointer = { x: 0, y: 0, clicked: false };
  let anyKey = false;

  const KEY_ALIASES = {
    ArrowUp: 'up',
    ArrowDown: 'down',
    ArrowLeft: 'left',
    ArrowRight: 'right',
    KeyW: 'up',
    KeyS: 'down',
    KeyA: 'left',
    KeyD: 'right',
    ShiftLeft: 'run',
    ShiftRight: 'run',
    Space: 'dash',
    KeyE: 'interact',
    KeyM: 'map',
    Enter: 'confirm',
    Escape: 'close',
  };

  function onKeyDown(event) {
    const action = KEY_ALIASES[event.code];
    if (!action) return;
    if (['up', 'down', 'left', 'right', 'dash'].includes(action)) event.preventDefault();
    if (!held.has(action)) pressed.add(action);
    held.add(action);
    anyKey = true;
  }

  function onKeyUp(event) {
    const action = KEY_ALIASES[event.code];
    if (action) held.delete(action);
  }

  function onPointerDown(event) {
    pointer = { x: event.clientX, y: event.clientY, clicked: true };
    anyKey = true;
  }

  function onPointerMove(event) {
    pointer.x = event.clientX;
    pointer.y = event.clientY;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);

  return {
    /** Is the move action held right now? */
    isHeld(action) {
      return held.has(action);
    },
    /** Was the action pressed since the last frame? Consumes the press. */
    wasPressed(action) {
      if (!pressed.has(action)) return false;
      pressed.delete(action);
      return true;
    },
    /** Movement vector from the held keys, normalised. */
    moveVector() {
      let x = 0;
      let y = 0;
      if (held.has('left')) x -= 1;
      if (held.has('right')) x += 1;
      if (held.has('up')) y -= 1;
      if (held.has('down')) y += 1;
      if (x !== 0 && y !== 0) {
        x *= Math.SQRT1_2;
        y *= Math.SQRT1_2;
      }
      return { x, y };
    },
    /** Pointer click since the last frame, in client pixels. Consumes it. */
    takeClick() {
      if (!pointer.clicked) return null;
      pointer.clicked = false;
      return { x: pointer.x, y: pointer.y };
    },
    pointerPosition() {
      return { x: pointer.x, y: pointer.y };
    },
    /** True once any key or click has happened (used to start audio). */
    get anyKey() {
      return anyKey;
    },
    /** Clear one-frame presses at the end of a frame. */
    endFrame() {
      pressed.clear();
    },
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
    },
  };
}
