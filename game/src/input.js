import { clamp } from './random.js';

export function createInput(canvas) {
  const keys = new Set(), pressed = new Set();
  const mouse = { x: 0, y: 0, active: false };
  let clicked = false;
  window.addEventListener('keydown', e => {
    if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)) e.preventDefault();
    if (!keys.has(e.code)) pressed.add(e.code);
    keys.add(e.code);
  });
  window.addEventListener('keyup', e => keys.delete(e.code));
  window.addEventListener('blur', () => { keys.clear(); pressed.clear(); mouse.active = false; });
  canvas.addEventListener('pointermove', e => {
    const r = canvas.getBoundingClientRect();
    mouse.x = clamp((e.clientX-r.left)/r.width*2-1,-1,1);
    mouse.y = clamp((e.clientY-r.top)/r.height*2-1,-1,1);
    mouse.active = true;
  });
  canvas.addEventListener('pointerleave', () => { mouse.active = false; });
  canvas.addEventListener('pointerdown', () => { clicked = true; canvas.focus(); });
  return {
    keys, mouse,
    axes() {
      const rollKeys = Number(keys.has('ArrowRight') || keys.has('KeyD')) - Number(keys.has('ArrowLeft') || keys.has('KeyA'));
      const pitchKeys = Number(keys.has('ArrowDown')) - Number(keys.has('ArrowUp'));
      return {
        roll: rollKeys || (mouse.active ? mouse.x : 0),
        pitch: pitchKeys || (mouse.active ? mouse.y : 0),
        throttle: Number(keys.has('KeyW')) - Number(keys.has('KeyS')),
      };
    },
    take(code) { const has = pressed.has(code); pressed.delete(code); return has; },
    takeClick() { const has = clicked; clicked = false; return has; },
    reset() { keys.clear(); pressed.clear(); clicked = false; mouse.active = false; },
  };
}
