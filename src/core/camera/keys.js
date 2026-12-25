import { damp } from '../random.js';

// The keyboard on the page. Tab belongs to the browser and letters to whoever wants them; forms and paper slips keep theirs.
//   arrows turn   + - zoom   Space shakes   Enter touches what shimmers: what Tab has chosen, else what stands in the middle   Escape steps back out   Home goes home
const TURN = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] },
  ZOOM = { '+': -1, '=': -1, Add: -1, PageUp: -1, '-': 1, _: 1, Subtract: 1, PageDown: 1 };

export class Keys {
  /** on: { wake(), lead(), turn(az, el), zoom(l, fresh), shake(), use(), back(), home() }. lead: from now on the keyboard is what points; fresh: the key has just gone down. */
  constructor(ctx, on) {
    this.ctx = ctx;
    this.on = on;
    this.held = new Set();
    this.v = { x: 0, y: 0, z: 0 };
    this.down = (e) => this.#down(e);
    this.up = (e) => {
      this.held.delete(e.key);
      if (e.key === 'Shift') this.held.clear();
    };
    this.blur = () => this.held.clear();
    // The ring round the picture is for those who move about with the keyboard. Whoever shakes with Space, types a word or takes the mouse does not need it.
    this.ring = (e) => {
      if (e.type === 'pointerdown') ctx.engine.canvas.classList.remove('keyed');
      else if (e.key === 'Tab' || TURN[e.key]) ctx.engine.canvas.classList.add('keyed');
    };
    addEventListener('keydown', this.ring, true);
    addEventListener('pointerdown', this.ring, true);
    addEventListener('keydown', this.down);
    addEventListener('keyup', this.up);
    addEventListener('blur', this.blur);
  }
  dispose() {
    removeEventListener('keydown', this.ring, true);
    removeEventListener('pointerdown', this.ring, true);
    removeEventListener('keydown', this.down);
    removeEventListener('keyup', this.up);
    removeEventListener('blur', this.blur);
  }
  get turning() {
    return Math.abs(this.v.x) + Math.abs(this.v.y) > 0.02;
  }

  #down(e) {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || !this.ctx.entered) return;
    const { key } = e,
      at = document.activeElement,
      form = at?.matches?.('input,textarea,select,[contenteditable=""],[contenteditable=true]'),
      paper = at?.closest?.('[role=dialog],[role=menu],[role=radiogroup],[role=slider],.slip');
    if (key === 'Escape') {
      if (!form) {
        this.on.back();
        e.preventDefault();
      }
      return;
    }
    if (form || paper) return;
    if (TURN[key] || ZOOM[key]) {
      e.preventDefault();
      this.on.wake();
      this.on.lead();
      if (this.held.has(key)) return;
      this.held.add(key);
      const t = TURN[key];
      if (t) this.on.turn(t[0] * 0.07, t[1] * 0.05);
      else this.on.zoom(ZOOM[key] * 0.1, true); // a tap on the key already moves something
      return;
    }
    if (e.repeat) return;
    if (key === 'Home') {
      e.preventDefault();
      this.on.lead();
      this.on.home();
      return;
    }
    const button = at?.closest?.('button,a,summary,[role=button]');
    if (button) return; // the browser presses it
    if (key === ' ') {
      e.preventDefault();
      this.on.wake();
      this.on.shake();
    } else if (key === 'Enter') {
      this.on.wake();
      this.on.lead();
      this.on.use();
    }
  }
  /** Held keys start softly and coast to a stop. */
  update(dt, inside) {
    const { v, held } = this;
    let x = 0,
      y = 0,
      z = 0;
    for (const k of held) {
      const t = TURN[k];
      if (t) {
        x += t[0];
        y += t[1];
      } else z += ZOOM[k] || 0;
    }
    v.x = damp(v.x, x, 7, dt);
    v.y = damp(v.y, y, 7, dt);
    v.z = damp(v.z, z, 7, dt);
    if (Math.abs(v.x) + Math.abs(v.y) > 0.01) this.on.turn(v.x * (inside ? 1 : 1.25) * dt, v.y * 0.75 * dt);
    if (Math.abs(v.z) > 0.01) this.on.zoom(v.z * 1.5 * dt);
  }
}
