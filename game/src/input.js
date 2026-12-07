// input.js — one job: read the keyboard and mouse and present one clean
// snapshot per frame: a move vector, an aim point, and edge-triggered
// pass / shoot / sprint / restart actions.

export function createInput(canvas) {
  const keys = new Set();
  const mouse = { x: 640, y: 360, inside: false };
  let passQueued = false;
  let shootQueued = false;
  let shootHeld = false;
  let restartQueued = false;

  function keyName(e) {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    return k;
  }

  window.addEventListener('keydown', (e) => {
    const k = keyName(e);
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    if (k === ' ') shootQueued = true;
    if (k === 'r') restartQueued = true;
    keys.add(k);
  });
  window.addEventListener('keyup', (e) => keys.delete(keyName(e)));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    mouse.y = ((e.clientY - rect.top) / rect.height) * canvas.height;
    mouse.inside = true;
  });
  canvas.addEventListener('mousedown', (e) => {
    if (e.button === 0) passQueued = true;
    if (e.button === 2) { shootQueued = true; shootHeld = true; }
  });
  window.addEventListener('mouseup', (e) => {
    if (e.button === 2) shootHeld = false;
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  return {
    snapshot() {
      let x = 0;
      let y = 0;
      if (keys.has('a') || keys.has('arrowleft')) x -= 1;
      if (keys.has('d') || keys.has('arrowright')) x += 1;
      if (keys.has('w') || keys.has('arrowup')) y -= 1;
      if (keys.has('s') || keys.has('arrowdown')) y += 1;
      const len = Math.hypot(x, y);
      if (len > 0) { x /= len; y /= len; }
      const snap = {
        moveX: x,
        moveY: y,
        aimX: mouse.x,
        aimY: mouse.y,
        sprint: keys.has('shift'),
        pass: passQueued,
        shoot: shootQueued,
        shootHeld,
        restart: restartQueued,
      };
      passQueued = false;
      shootQueued = false;
      restartQueued = false;
      return snap;
    },
  };
}
