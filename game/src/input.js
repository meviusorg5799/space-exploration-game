// Keyboard + mouse input. One job: turn keys and clicks into a per-frame input
// struct ({ thrust, left, right, brake, scan, dock, waypoint }) and edge actions
// (confirm / pause) the main loop consumes.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;

export function createInput(canvas, toWorld) {
  const keys = new Set();
  let actions = 0;
  let waypoint = null;
  let scanQueued = false;
  let dockQueued = false;

  function keyDown(event) {
    if (event.repeat) return;
    keys.add(event.code);
    if (event.code === 'Space' || event.code === 'Enter') {
      actions |= ACTION_CONFIRM;
      scanQueued = true; // in play, Space is the scan pulse (edge, not hold)
      event.preventDefault();
    }
    if (event.code === 'KeyP' || event.code === 'Escape') actions |= ACTION_PAUSE;
    if (event.code === 'KeyE') scanQueued = true;
    if (event.code === 'KeyF') dockQueued = true;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
  }

  function keyUp(event) {
    keys.delete(event.code);
  }

  function click(event) {
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) * (canvas.width / rect.width);
    const y = (event.clientY - rect.top) * (canvas.height / rect.height);
    waypoint = toWorld(x, y);
  }

  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);
  canvas.addEventListener('mousedown', click);

  return {
    /** The held-keys state for this frame; scan/dock are consumed on read. */
    read() {
      const held = (code) => keys.has(code);
      const input = {
        thrust: held('KeyW') || held('ArrowUp'),
        left: held('KeyA') || held('ArrowLeft'),
        right: held('KeyD') || held('ArrowRight'),
        brake: held('KeyS') || held('ArrowDown'),
        scan: scanQueued,
        dock: dockQueued,
        waypoint,
      };
      scanQueued = false;
      dockQueued = false;
      return input;
    },
    clearWaypoint() {
      waypoint = null;
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** True while any thrust key is held — used for the engine sound. */
    get thrusting() {
      return keys.has('KeyW') || keys.has('ArrowUp');
    },
  };
}
