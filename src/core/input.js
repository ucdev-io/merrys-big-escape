// Keyboard input (touch controls plug into the same state in a later phase).
export class Input {
  constructor() {
    this.keys = new Set();
    this.pressed = new Set(); // keys pressed this frame
    this.touchMove = { x: 0, y: 0 };
    this.touchButtons = new Set();
    window.addEventListener('keydown', (e) => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      this.keys.add(e.code); // (a held key's repeats too: let go of while it was still down, see letGo(), it's soon back)
      if (!e.repeat) this.pressed.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    // A menu popping up (a right-click, looking around with the mouse) takes the key-ups with it: she'd walk on and on.
    // So no menu over the game (only in a text box, or on a link), and if one comes up after all, everything's let go.
    window.addEventListener('contextmenu', (e) => {
      if (!e.target.closest?.('input, textarea, a[href]')) e.preventDefault();
      if (!e.defaultPrevented) this.letGo();
    });
    window.addEventListener('blur', () => this.letGo());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.letGo(); });
  }
  /** Nothing's held down any more (when the keys' let-gos go somewhere else: a menu, another window). */
  letGo() { this.keys.clear(); this.touchHeld?.clear(); }
  down(...codes) { return codes.some((c) => this.keys.has(c)); }
  hit(...codes) { return codes.some((c) => this.pressed.has(c)); }
  /** Movement intent: x = right, y = forward, length ≤ 1. */
  move() {
    let x = 0, y = 0;
    if (this.down('KeyW', 'ArrowUp')) y += 1;
    if (this.down('KeyS', 'ArrowDown')) y -= 1;
    if (this.down('KeyA', 'ArrowLeft')) x -= 1;
    if (this.down('KeyD', 'ArrowRight')) x += 1;
    x += this.touchMove.x; y += this.touchMove.y;
    const l = Math.hypot(x, y);
    return l > 1 ? { x: x / l, y: y / l } : { x, y };
  }
  get sniff() { return this.down('KeyF') || this.touchButtons.has('sniff'); }
  get jump() { return this.hit('Space') || this.touchButtons.has('jump!'); }
  /** The jump button held down (a kite: float down while it's held). */
  get jumpHeld() { return this.down('Space') || !!this.touchHeld?.has('jump!'); }
  get sprint() { return this.down('ShiftLeft', 'ShiftRight') || this.touchButtons.has('zoom') || this.touchButtons.has('zoom-stick'); }
  get dig() { return this.hit('KeyE') || this.touchButtons.has('dig!'); }
  get bark() { return this.hit('KeyQ') || this.touchButtons.has('bark!'); }
  /** An emote this frame: number keys 1–6, or the 😀 menu (touch button 'emote:<id>!'). */
  get emote() {
    const keys = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6'], ids = ['bow', 'spin', 'sit', 'roll', 'howl', 'dance'];
    const i = keys.findIndex((k) => this.pressed.has(k));
    if (i >= 0) return ids[i];
    for (const b of this.touchButtons) if (b.startsWith('emote:')) return b.slice(6, -1);
    return null;
  }
  endFrame() {
    this.pressed.clear();
    for (const b of [...this.touchButtons]) if (b.endsWith('!')) this.touchButtons.delete(b);
  }
}
