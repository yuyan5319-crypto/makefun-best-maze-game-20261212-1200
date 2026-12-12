// Keyboard, mouse and touch input. Held keys repeat through the world's input buffer,
// clicks/taps ask the world to walk there, swipes step once in the swipe direction.
const KEY_DIRS = {
  ArrowUp: 'north', KeyW: 'north', ArrowDown: 'south', KeyS: 'south',
  ArrowRight: 'east', KeyD: 'east', ArrowLeft: 'west', KeyA: 'west',
};

export function bindInput(canvas, handlers) {
  const held = new Set();
  window.addEventListener('keydown', (e) => {
    const dir = KEY_DIRS[e.code];
    if (dir) {
      e.preventDefault();
      if (!held.has(dir)) { held.add(dir); handlers.onMove(dir); }
      return;
    }
    if (e.code === 'Space') { e.preventDefault(); handlers.onCompass(); }
    else if (e.code === 'KeyC' || e.code === 'KeyX') handlers.onChalk();
    else if (e.code === 'KeyM') handlers.onMute();
    else if (e.code === 'KeyR') handlers.onRestart();
    else if (e.code === 'Enter' || e.code === 'NumpadEnter') handlers.onConfirm();
    else if (e.code === 'KeyP' || e.code === 'Escape') handlers.onPause();
  });
  window.addEventListener('keyup', (e) => {
    const dir = KEY_DIRS[e.code];
    if (dir) held.delete(dir);
  });
  // Re-issue the most recent held direction each frame tick the caller drives.
  const repeatHeld = () => {
    const last = [...held].pop();
    if (last) handlers.onMove(last, true);
  };

  let touchStart = null;
  canvas.addEventListener('pointerdown', (e) => {
    touchStart = { x: e.clientX, y: e.clientY, t: performance.now() };
  });
  canvas.addEventListener('pointerup', (e) => {
    if (!touchStart) return;
    const dx = e.clientX - touchStart.x;
    const dy = e.clientY - touchStart.y;
    touchStart = null;
    if (Math.hypot(dx, dy) > 28) {
      handlers.onMove(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'east' : 'west') : (dy > 0 ? 'south' : 'north'));
    } else {
      handlers.onTap(e.clientX, e.clientY);
    }
  });
  return { repeatHeld };
}
