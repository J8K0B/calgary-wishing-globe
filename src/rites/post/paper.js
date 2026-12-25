import { h } from '../../ui/dom.js';

// A piece of post on its way out of the globe: it grows from the coyote's mouth to somewhere before the visitor's eyes, turns over once, waits there until it has been
// seen, and lies down on the slip that tells what is written on it.
//
//   const p = sheet(ctx, { front, back, ratio, small });    ratio: width by height. small: how wide it is where it comes from, in the units of the globe
//   await p.rise([x, y, z])      from that place in the world. Resolves when it has been looked at for a moment, or was tapped
//   await p.into(element)        lies down exactly there. Resolves when it does; then the element is shown and the sheet is gone
//   p.gone()                     it fades
const { min, max, sin, PI } = Math;
const soft = (x) => x * x * (3 - 2 * x),
  out = (x) => 1 - (1 - x) ** 3;

export function sheet(ctx, { front, back, ratio = 1.5, small = 0.1 } = {}) {
  const W = ctx.engine.cssW,
    H = ctx.engine.cssH,
    tall = H > W,
    w = Math.round(min(tall ? W - 28 : W * 0.5, H * 0.56 * ratio, 660)),
    high = Math.round(w / ratio),
    el = h(
      'div',
      { class: 'mail', 'aria-hidden': 'true' },
      h('div', { class: 'mail-face' }, front),
      h('div', { class: 'mail-face mail-other' }, back),
    );
  el.style.setProperty('width', `${w}px`);
  el.style.setProperty('height', `${high}px`);
  let x = 0,
    y = 0,
    size = 1,
    spin = 0,
    tilt = 0, // where it is now: its middle on the screen, its size, turned over, leaning
    act = null; // what it does: { t, long, step(u), done }
  const put = () =>
    el.style.setProperty(
      'transform',
      `translate(${(x - w / 2).toFixed(1)}px, ${(y - high / 2).toFixed(1)}px) perspective(1400px) rotateZ(${tilt.toFixed(2)}deg) rotateY(${spin.toFixed(1)}deg) scale(${size.toFixed(4)})`,
    );
  const play = (seconds, step) =>
    new Promise((done) => {
      act?.done();
      act = { t: 0, long: seconds, step, done };
      step(0);
      put();
    });
  const skip = () => {
    if (act?.waits) act.t = act.long;
  };
  el.addEventListener('pointerdown', skip);
  addEventListener('keydown', skip);
  const remove = () => {
    removeEventListener('keydown', skip);
    act?.done();
    act = null;
    el.remove();
  };
  return {
    el,
    width: w,
    async rise(from) {
      const start = () => {
        const p = ctx.rig.project(from),
          k = (small * (H / 2)) / Math.tan((ctx.camera.fov * PI) / 360) / max(0.3, p.dist || 1) / w;
        return p.visible ? { x: p.x, y: p.y, k: min(0.5, max(0.03, k)) } : { x: W / 2, y: H * 0.7, k: 0.08 };
      };
      const goal = { x: W / 2, y: tall ? H * 0.42 : H * 0.46 };
      ctx.ui.root.append(el);
      ctx.audio.play('card', { gain: 0.5, caption: ' ' });
      await play(1.45, (u) => {
        const s = start(),
          k = soft(u);
        x = s.x + (goal.x - s.x) * k;
        y = s.y + (goal.y - s.y) * k - sin(PI * k) * H * 0.07;
        size = s.k + (1 - s.k) * u ** 1.7;
        spin = 180 + 180 * soft(min(1, max(0, (u - 0.18) / 0.82)));
        tilt = -14 * (1 - k) + 5 * sin(PI * k) - 1.2;
      });
      ctx.audio.play('paper', { gain: 0.3, caption: ' ' });
      const seen = play(1.9, (u) => {
        size = 1 + 0.012 * sin(u * PI);
        y = goal.y - 3 * sin(u * PI);
      });
      act.waits = true;
      await seen;
    },
    async into(target) {
      const a = { x, y, size, tilt };
      spin = 360;
      await play(0.55, (u) => {
        const r = target.getBoundingClientRect(),
          k = out(u);
        if (!r.width) return;
        x = a.x + (r.left + r.width / 2 - a.x) * k;
        y = a.y + (r.top + r.height / 2 - a.y) * k - sin(PI * k) * 12;
        size = a.size + (r.width / w - a.size) * k;
        tilt = a.tilt * (1 - k);
      });
      remove();
    },
    gone(seconds = 0.35) {
      if (!el.isConnected) return remove();
      el.classList.add('going');
      setTimeout(remove, seconds * 1000);
    },
    update(dt) {
      if (!act) return;
      act.t = min(act.long, act.t + dt);
      act.step(act.t / act.long);
      put();
      if (act.t >= act.long) {
        const { done } = act;
        act = null;
        done();
      }
    },
  };
}
