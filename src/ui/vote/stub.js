import { h } from '../dom.js';
import { cut } from './cuts.js';

// The stub: the half of the ticket that goes into the hat. On the slip it hangs on the ticket. Torn off, it is a piece of paper that lies on top of
// everything and flies to a place in the globe, where the hat takes over with a stub of its own (ctx.hat.drop).
export const number = (n) => (n == null ? '' : `No. ${n}`);

/** The face of a stub. n: its number, or null for the line where it will stand. */
export function face(use, n = null) {
  return [
    h('span', { class: 'stub-side', 'aria-hidden': 'true', text: 'Admit one idea' }),
    h('span', { class: 'stub-cut' }, use ? cut(use, 48) : null),
    h(
      'span',
      { class: 'stub-no', 'aria-hidden': n == null ? 'true' : null },
      h('span', { text: 'No.' }),
      ' ',
      h('b', n == null ? { class: 'stub-open', text: '\u00a0' } : { text: n }),
    ),
  ];
}

const ease = (x) => (x < 0.5 ? 2 * x * x : 1 - (2 - 2 * x) ** 2 / 2);

/**
 * Takes the stub `el` off its ticket. From now on the copy flies and the ticket shows a torn edge.
 *   tear()                 it comes off with a jerk, and hangs there. Resolves when it is loose
 *   fly([x, y, z], s)      to that place in the world, wherever the camera goes meanwhile. Resolves when it is there
 *   land([x, y, z])        it goes; true if it was where it should be, for all to see
 */
export function loosen(ctx, el) {
  const r = el.getBoundingClientRect(),
    copy = h('div', { class: 'stub loose paper', 'data-edge': 'l r', 'aria-hidden': 'true' });
  copy.append(...[...el.childNodes].map((n) => n.cloneNode(true)));
  for (const [k, v] of Object.entries({ left: r.left, top: r.top, width: r.width, height: r.height })) copy.style.setProperty(k, `${v}px`);
  ctx.ui.root.append(copy);
  let x = 0,
    y = 0,
    turn = 0,
    size = 1, // where the paper is now, from where it was
    t = 0,
    long = 0,
    goal = null,
    from = null,
    done = null,
    there = false,
    gone = false;
  const put = () =>
    copy.style.setProperty(
      'transform',
      `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${turn.toFixed(2)}deg) scale(${size.toFixed(3)})`,
    );
  /** Where that place is on the screen, and how large a stub is there. Behind the camera or out of sight: down and out of the picture. */
  const aim = () => {
    const p = ctx.rig.project(goal),
      w = ctx.engine.cssW,
      high = ctx.engine.cssH,
      far = Math.max(0.6, p.dist || 3),
      k = (0.3 * (high / 2)) / Math.tan((ctx.camera.fov * Math.PI) / 360) / far / r.width;
    return p.visible
      ? { x: p.x, y: p.y, size: Math.min(0.9, Math.max(0.2, k)), seen: true }
      : { x: w / 2, y: high + r.height, size: 0.6, seen: false };
  };
  const wave = (keys, ms) =>
    copy.animate(keys, { duration: ctx.calm ? 1 : ms, easing: 'cubic-bezier(.3,.1,.3,1)' }).finished.catch(() => {});
  return {
    el: copy,
    get flying() {
      return !!goal && t < 1;
    },
    async tear() {
      ctx.audio.play('ticket.tear', { gain: 0.8 });
      // the holes give way in three jerks
      await wave(
        [
          { transform: 'none' },
          { transform: 'translate(-1px, 0) rotate(-0.8deg)', offset: 0.22 },
          { transform: 'translate(-2px, 1px) rotate(-1deg)', offset: 0.4 },
          { transform: 'translate(-5px, 2px) rotate(-2.6deg)', offset: 0.58 },
          { transform: 'translate(-6px, 2px) rotate(-3deg)', offset: 0.7 },
          { transform: 'translate(-14px, 6px) rotate(-6deg)' },
        ],
        460,
      );
      x = -14;
      y = 6;
      turn = -6;
      put();
    },
    fly(to, seconds) {
      if (gone) return Promise.resolve();
      if (ctx.calm) {
        this.remove(0.4);
        return Promise.resolve();
      }
      goal = to;
      long = seconds;
      t = 0;
      from = { x, y, turn };
      copy.classList.add('up');
      ctx.audio.play('paper', { gain: 0.25, caption: ' ' });
      return new Promise((f) => {
        done = f;
      });
    },
    update(dt) {
      if (!goal || gone || t >= 1) return;
      t = Math.min(1, t + dt / long);
      const a = aim(),
        cx = r.left + r.width / 2,
        cy = r.top + r.height / 2,
        k = ease(t),
        // up first, then down into the hat: a sheet of paper takes its time to fall
        lift = Math.min(170, ctx.engine.cssH * 0.2) * Math.sin(Math.PI * Math.min(1, k * 1.08)) * (1 - 0.35 * k);
      x = from.x + (a.x - cx - from.x) * k + Math.sin(t * 7) * 14 * (1 - k);
      y = from.y + (a.y - cy - from.y) * k - lift;
      size = 1 + (a.size - 1) * k ** 1.4;
      turn = from.turn + (14 - from.turn) * k + Math.sin(t * 9) * 9 * (1 - k);
      there = a.seen;
      put();
      if (t >= 1) done?.();
    },
    land(to) {
      const ok = !!to && there && t >= 1 && !gone;
      this.remove(ok ? 0.14 : 0.35);
      return ok;
    },
    remove(seconds = 0) {
      if (gone) return;
      gone = true;
      done?.();
      if (!seconds) return copy.remove();
      copy.animate([{ opacity: 1 }, { opacity: 0 }], { duration: seconds * 1000, fill: 'forwards' }).finished.then(
        () => copy.remove(),
        () => copy.remove(),
      );
    },
  };
}
