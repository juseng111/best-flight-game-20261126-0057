// input.js — SkyCourier's controls: keyboard stick and throttle, mouse
// look-around, and the keys that start, pause and restart a sortie.
// It only reports what the pilot is doing; the flight model decides what
// that does.

export function makeInput() {
  const keys = new Set();
  const input = {
    keys,
    roll: 0, // -1 left, +1 right, from A/D or arrow keys
    pitch: 0, // +1 pull up, -1 push down, from W/S or arrow keys
    throttleDelta: 0, // per second, from Shift/Ctrl
    lookX: 0, // mouse drag: camera orbit around the plane
    lookY: 0,
    mouseSteer: 0, // gentle bank from the mouse position, -1..1
    mouseActive: false,
    pressed: (code) => keys.has(code),
    attach,
    update,
    consumeLook,
  };

  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  let mouseX = 0;
  let mouseY = 0;
  let hasMouse = false;

  function attach(element) {
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      keys.add(e.code);
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
    });
    window.addEventListener('keyup', (e) => keys.delete(e.code));
    window.addEventListener('blur', () => keys.clear());
    element.addEventListener('mousedown', (e) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
    });
    window.addEventListener('mouseup', () => { dragging = false; });
    window.addEventListener('mousemove', (e) => {
      mouseX = e.clientX;
      mouseY = e.clientY;
      hasMouse = true;
      if (dragging) {
        input.lookX += (e.clientX - lastX) * 0.005;
        input.lookY += (e.clientY - lastY) * 0.005;
        input.lookY = Math.max(-0.9, Math.min(0.9, input.lookY));
        lastX = e.clientX;
        lastY = e.clientY;
      }
    });
  }

  function update() {
    // Roll: A / Left banks left, D / Right banks right.
    let roll = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) roll -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) roll += 1;
    // Pitch: W / Up pulls up, S / Down pushes down.
    let pitch = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) pitch += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) pitch -= 1;
    // Throttle: Shift up, Control down. (Also = / - as a spare.)
    let throttleDelta = 0;
    if (keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('Equal')) throttleDelta += 0.55;
    if (keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('Minus')) throttleDelta -= 0.55;
    // Mouse steer assist: holding the mouse off-centre banks gently, so
    // the mouse helps fly as well as look. Only while the pointer is
    // inside the window and the pilot is actually flying.
    let mouseSteer = 0;
    if (hasMouse && !dragging) {
      const nx = (mouseX / window.innerWidth) * 2 - 1;
      const ny = (mouseY / window.innerHeight) * 2 - 1;
      if (Math.abs(nx) > 0.35) mouseSteer = Math.max(-1, Math.min(1, (Math.abs(nx) - 0.35) * 1.6)) * Math.sign(nx);
      input.mousePitch = Math.abs(ny) > 0.4 ? -Math.max(-1, Math.min(1, (Math.abs(ny) - 0.4) * 1.4)) * Math.sign(ny) : 0;
    } else {
      input.mousePitch = 0;
    }
    input.roll = roll;
    input.pitch = pitch;
    input.throttleDelta = throttleDelta;
    input.mouseSteer = mouseSteer;
    input.mouseActive = hasMouse;
  }

  function consumeLook() {
    const look = { x: input.lookX, y: input.lookY };
    input.lookX *= 0.85;
    input.lookY *= 0.85;
    return look;
  }

  return input;
}
