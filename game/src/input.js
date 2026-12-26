// Keyboard and mouse state. Movement keys are polled each frame; discrete
// presses (interact, map, pause) are queued as one-frame "taps".

export const input = {
  keys: new Set(),
  taps: new Set(),
  mouse: { x: 0, y: 0, down: false, clicked: false, wheel: 0 },
};

const GAME_KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'ShiftLeft', 'ShiftRight', 'KeyE', 'KeyM', 'KeyP', 'Space', 'Enter', 'Escape', 'KeyR',
  'KeyJ', 'KeyK', 'KeyL', 'KeyF', 'KeyG', 'KeyB', 'Equal', 'Minus', 'NumpadAdd', 'NumpadSubtract',
]);

export function attachInput(canvas) {
  window.addEventListener('keydown', e => {
    if (GAME_KEYS.has(e.code)) e.preventDefault();
    if (!e.repeat) input.taps.add(e.code);
    input.keys.add(e.code);
  });
  window.addEventListener('keyup', e => input.keys.delete(e.code));
  window.addEventListener('blur', () => input.keys.clear());
  canvas.addEventListener('mousemove', e => {
    input.mouse.x = e.clientX; input.mouse.y = e.clientY;
  });
  canvas.addEventListener('mousedown', e => {
    input.mouse.x = e.clientX; input.mouse.y = e.clientY;
    input.mouse.down = true; input.mouse.clicked = true;
  });
  window.addEventListener('mouseup', () => { input.mouse.down = false; });
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    input.mouse.wheel += Math.sign(e.deltaY);
  }, { passive: false });
}

// -1..1 movement axes from WASD / arrows.
export function moveAxes() {
  const k = input.keys;
  const x = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
  const y = (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0);
  const len = Math.hypot(x, y) || 1;
  return { x: x / len, y: y / len, active: x !== 0 || y !== 0 };
}

export const sprintHeld = () => input.keys.has('ShiftLeft') || input.keys.has('ShiftRight');
export const tapped = code => input.taps.has(code);

// Called at the end of every frame to clear one-frame events.
export function endInputFrame() {
  input.taps.clear();
  input.mouse.clicked = false;
  input.mouse.wheel = 0;
}
