// Skyfall Isles — keyboard and pointer-lock mouse input.
// Keyboard and mouse: pointer-lock look, WASD flags, one-shot key presses for the hotbar
// and restart, and left/right click actions for mining and building.
// Key export: class Input — held(), tapped(), movement(), takeLook()/takeMine()/takePlace().
// Mining and placing fire once per click: the frame that consumes the flag clears it, so a
// held mouse button never streams blocks into the world. Window blur clears held keys, so a
// movement does not stick after tabbing away.

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pressed = new Set();
    this.lookX = 0;
    this.lookY = 0;
    this.locked = false;
    this.mineRequested = false;
    this.placeRequested = false;
    this.onLockChange = null;

    window.addEventListener('keydown', (event) => {
      if (event.repeat) return;
      this.keys.add(event.code);
      this.pressed.add(event.code);
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
    });
    window.addEventListener('keyup', (event) => this.keys.delete(event.code));
    window.addEventListener('blur', () => this.keys.clear());

    canvas.addEventListener('mousedown', (event) => {
      if (!this.locked) return;
      if (event.button === 0) this.mineRequested = true;
      if (event.button === 2) this.placeRequested = true;
    });
    canvas.addEventListener('contextmenu', (event) => event.preventDefault());

    document.addEventListener('mousemove', (event) => {
      if (!this.locked) return;
      this.lookX += event.movementX;
      this.lookY += event.movementY;
    });

    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === canvas;
      if (this.onLockChange) this.onLockChange(this.locked);
    });
  }

  requestLock() {
    if (this.locked) return;
    const result = this.canvas.requestPointerLock?.();
    if (result && typeof result.catch === 'function') result.catch(() => {});
  }

  exitLock() {
    if (document.pointerLockElement) document.exitPointerLock();
  }

  held(code) {
    return this.keys.has(code);
  }

  tapped(code) {
    return this.pressed.has(code);
  }

  // Movement flags for the player, read fresh every frame.
  movement() {
    return {
      forward: this.held('KeyW') || this.held('ArrowUp'),
      back: this.held('KeyS') || this.held('ArrowDown'),
      left: this.held('KeyA') || this.held('ArrowLeft'),
      right: this.held('KeyD') || this.held('ArrowRight'),
      jump: this.held('Space'),
      sprint: this.held('ShiftLeft') || this.held('ShiftRight'),
    };
  }

  takeLook() {
    const delta = { x: this.lookX, y: this.lookY };
    this.lookX = 0;
    this.lookY = 0;
    return delta;
  }

  takeMine() {
    const value = this.mineRequested;
    this.mineRequested = false;
    return value;
  }

  takePlace() {
    const value = this.placeRequested;
    this.placeRequested = false;
    return value;
  }

  endFrame() {
    this.pressed.clear();
  }
}
