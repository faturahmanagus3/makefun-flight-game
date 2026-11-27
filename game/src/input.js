// Keyboard input: one clear primary scheme, shown on the title screen.
export class Input {
  constructor() {
    this.keys = new Set();
    this.pressed = new Set();
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.code);
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
  }
  down(...codes) { return codes.some((c) => this.keys.has(c)); }
  takePressed(...codes) {
    for (const c of codes) if (this.pressed.has(c)) { this.pressed.delete(c); return true; }
    return false;
  }
  endFrame() { this.pressed.clear(); }
  get pitchInput() { // Up arrow = push nose down, Down arrow = pull nose up (stick convention)
    let v = 0; if (this.down('ArrowDown','KeyI')) v += 1; if (this.down('ArrowUp','KeyK')) v -= 1; return v;
  }
  get bankInput() {
    let v = 0; if (this.down('ArrowRight','KeyD')) v += 1; if (this.down('ArrowLeft','KeyA')) v -= 1; return v;
  }
  get throttleInput() {
    let v = 0; if (this.down('KeyW')) v += 1; if (this.down('KeyS')) v -= 1; return v;
  }
  get brake() { return this.down('KeyB'); }
}
