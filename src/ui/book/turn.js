import { h } from '../dom.js';

// The leaves of a bound book. The spine is the middle of the stage; a spread is what lies open: a left page and a right one. Leaf i has the right page of
// spread i on its front and the left page of spread i + 1 on its back. t says how far it has gone over: 0 it lies on the right, 1 on the left.
//
//   make(spread, side)   -> the element of a page, side 'l' or 'r'        blank() -> a page nobody has time to look at
//   pass()  a leaf stands upright and falls over      rest(spread)  everything lies still      edge(d)  there is no further page that way
//   { size({ w, spreads }), jump(i), go(i), step(d), at, last, moving, destroy() }
const { min, max, abs, sin, cos, acos, PI, round, sign } = Math;
const sat = (x) => max(0, min(1, x));
const FAN = 6; // leaves at most when it is a long way

export function createTurner({ stage, make, blank, calm, pass, rest, edge }) {
  const under = { l: h('div', { class: 'book-side', 'data-side': 'l' }), r: h('div', { class: 'book-side', 'data-side': 'r' }) },
    cast = { l: h('i', { class: 'book-cast', 'data-side': 'l' }), r: h('i', { class: 'book-cast', 'data-side': 'r' }) },
    up = new Map(), // the leaves that are in the air: i -> { el, t, v, goal, wait, held }
    pages = new Map(); // `${spread}${side}` -> element
  stage.append(under.l, under.r, cast.l, cast.r);
  let W = 300,
    count = 1,
    G = 0, //           the spread that lies open, or will
    raf = 0,
    last = 0,
    hand = null,
    fading = 0;
  const lim = (i) => max(0, min(count - 1, round(i)));

  function page(i, side) {
    if (i < 0 || i >= count) return blank(side);
    const key = `${i}${side}`;
    let el = pages.get(key);
    if (!el) pages.set(key, (el = make(i, side)));
    return el;
  }
  const lay = (side, el) => {
    if (under[side].firstChild !== el) under[side].replaceChildren(el);
  };
  function settle() {
    for (const f of up.values()) f.el.remove();
    up.clear();
    lay('l', page(G, 'l'));
    lay('r', page(G, 'r'));
    cast.l.style.setProperty('opacity', 0);
    cast.r.style.setProperty('opacity', 0);
    for (const key of [...pages.keys()]) if (abs(parseInt(key, 10) - G) > 1) pages.delete(key);
    stage.classList.remove('moving');
  }
  /** Take leaf i up from where it lies. */
  function lift(i, t, real = true) {
    let f = up.get(i);
    if (f) return f;
    const front = real || i === G ? page(i, 'r') : blank('r'),
      back = real || i + 1 === G ? page(i + 1, 'l') : blank('l');
    const el = h(
      'div',
      { class: 'book-leaf' },
      h('div', { class: 'leaf-face', 'data-side': 'r' }, front, h('i', { class: 'leaf-shade' })),
      h('div', { class: 'leaf-face', 'data-side': 'l' }, back, h('i', { class: 'leaf-shade' })),
    );
    f = { i, el, t, v: 0, goal: t, wait: 0, held: false };
    up.set(i, f);
    stage.append(el);
    stage.classList.add('moving');
    return f;
  }
  function beneath() {
    if (!up.size) return;
    const all = [...up.keys()];
    lay('l', page(min(...all), 'l'));
    lay('r', page(max(...all) + 1, 'r'));
  }
  function draw() {
    let L = 0,
      R = 0,
      lx = 0,
      rx = 0;
    for (const f of up.values()) {
      const a = f.t * PI,
        s = sin(a),
        x = cos(a),
        z = 3 + (2 * f.t - 1) * (f.i - G) * 0.35;
      // a heavy sheet: the corner by which it is held runs a little ahead
      f.el.style.setProperty(
        'transform',
        `translateZ(${z.toFixed(2)}px) rotateY(${(-180 * f.t).toFixed(3)}deg) skewY(${(-1.5 * s * f.lead).toFixed(3)}deg)`,
      );
      f.el.style.setProperty('--s', s.toFixed(3));
      if (x > 0 && s > R) {
        R = s;
        rx = x;
      }
      if (x < 0 && s > L) {
        L = s;
        lx = x;
      }
    }
    cast.r.style.setProperty('opacity', (0.85 * R).toFixed(3));
    cast.r.style.setProperty('transform', `translateX(${(rx * W).toFixed(1)}px)`);
    cast.l.style.setProperty('opacity', (0.85 * L).toFixed(3));
    cast.l.style.setProperty('transform', `translateX(${(lx * W).toFixed(1)}px)`);
  }
  function tick(now) {
    raf = 0;
    const dt = min(0.034, max(0.001, (now - last) / 1000));
    last = now;
    let busy = false;
    for (const f of up.values()) {
      const was = f.t;
      f.lead = f.goal > f.t || f.held ? 1 : -1;
      if (f.held) f.t += (f.at - f.t) * (1 - Math.exp(-dt * 26));
      else if (f.wait > 0) {
        f.wait -= dt;
        busy = true;
        continue;
      } else {
        // a spring, a little lazy at first: paper has to be lifted before it falls
        const pull = f.fast ? 150 : 74;
        f.v += ((f.goal - f.t) * pull - f.v * 2 * Math.sqrt(pull) * 0.94) * dt;
        f.t += f.v * dt;
        if (abs(f.goal - f.t) < 0.0016 && abs(f.v) < 0.02) f.t = f.goal;
        else busy = true;
      }
      f.t = sat(f.t);
      if (was < 0.5 !== f.t < 0.5) pass?.();
      if (f.held) busy = true;
    }
    draw();
    if (busy) raf = requestAnimationFrame(tick);
    else {
      settle();
      rest?.(G);
    }
  }
  function start() {
    if (raf) return;
    last = performance.now();
    raf = requestAnimationFrame(tick);
  }

  function jump(i) {
    cancelAnimationFrame(raf);
    raf = 0;
    hand = null;
    pages.clear();
    G = lim(i);
    settle();
    rest?.(G);
  }
  function go(i) {
    const to = lim(i);
    if (to === G) return;
    if (calm()) {
      clearTimeout(fading);
      stage.classList.add('fading');
      fading = setTimeout(() => {
        G = to;
        cancelAnimationFrame(raf);
        raf = 0;
        settle();
        stage.classList.remove('fading');
        rest?.(G);
      }, 150);
      return;
    }
    const from = G,
      d = sign(to - from),
      n = abs(to - from),
      fast = n > 1;
    G = to;
    // which leaves go over: all of them, or the first few and the last few
    const list = Array.from({ length: n }, (_, k) => (d > 0 ? from + k : from - 1 - k)).filter(
      (_, k) => n <= FAN || k < FAN / 2 || k >= n - FAN / 2,
    );
    let wait = 0;
    for (const k of list) {
      const known = up.has(k),
        f = lift(k, d > 0 ? 0 : 1, n < 3);
      if (!known && n >= 3) {
        // the page one comes from and the one one goes to are real, what flies by in between is not
        if (d > 0 && k === from) f.el.firstChild.firstChild.replaceWith(page(k, 'r'));
        if (d < 0 && k === from - 1) f.el.childNodes[1].firstChild.replaceWith(page(k + 1, 'l'));
      }
      f.goal = d > 0 ? 1 : 0;
      f.fast = fast;
      if (!known) f.wait = wait;
      wait += 0.085;
    }
    beneath();
    start();
  }
  function step(d) {
    if (G + d < 0 || G + d >= count) edge?.(d);
    else go(G + d);
  }

  // ---- by hand
  const down = (e) => {
    if (e.button || hand || (e.pointerType === 'mouse' && e.target.closest('button,a,input,summary'))) return;
    hand = { id: e.pointerId, x: e.clientX, y: e.clientY, on: false };
  };
  const spine = () => {
    const b = stage.getBoundingClientRect();
    return b.left + b.width / 2;
  };
  const move = (e) => {
    if (!hand || e.pointerId !== hand.id) return;
    const dx = e.clientX - hand.x,
      dy = e.clientY - hand.y;
    if (!hand.on) {
      if (abs(dy) > 9 && abs(dy) > abs(dx)) return void (hand = null);
      if (abs(dx) < 9) return;
      if (getSelection()?.toString()) return void (hand = null); // words are being marked, not a page turned
      const d = dx < 0 ? 1 : -1;
      hand.on = true;
      hand.d = d;
      try {
        stage.setPointerCapture(e.pointerId);
      } catch {
        /* gone already */
      }
      if (calm()) return;
      if (G + d < 0 || G + d >= count) return;
      const i = d > 0 ? G : G - 1;
      hand.leaf = lift(i, d > 0 ? 0 : 1);
      hand.leaf.held = true;
      hand.reach = max(W * 0.4, min(W, abs(hand.x - spine())));
      hand.from = hand.x;
      // taken in the middle of the page, it follows the finger all the same
      hand.side = d;
      beneath();
    }
    hand.dx = dx;
    if (!hand.leaf) return;
    const c = hand.side > 0 ? 1 + (e.clientX - hand.from) / hand.reach : -1 + (e.clientX - hand.from) / hand.reach;
    hand.leaf.at = acos(max(-1, min(1, c))) / PI;
    const now = performance.now();
    if (hand.t) hand.v = 0.6 * (hand.v || 0) + 0.4 * ((hand.leaf.at - hand.was) / max(0.004, (now - hand.t) / 1000));
    hand.t = now;
    hand.was = hand.leaf.at;
    start();
  };
  const up_ = (e) => {
    if (!hand || e.pointerId !== hand.id) return;
    const q = hand;
    hand = null;
    if (!q.on) return;
    if (!q.leaf) {
      if (abs(q.dx || 0) > 34) step(q.d);
      return;
    }
    const f = q.leaf,
      over = e.type === 'pointerup' ? (f.at ?? f.t) + (q.v || 0) * 0.16 : q.side > 0 ? 0 : 1;
    // a short swipe turns the page as well
    const goal =
      e.type === 'pointerup' && abs(q.dx) > 46 && sign(q.dx) === -q.side && abs(q.v || 0) > 0.5 ? (q.side > 0 ? 1 : 0) : over > 0.5 ? 1 : 0;
    f.held = false;
    f.goal = goal;
    f.v = max(-3, min(3, q.v || 0));
    G = goal ? f.i + 1 : f.i;
    start();
  };
  stage.addEventListener('pointerdown', down);
  stage.addEventListener('pointermove', move);
  stage.addEventListener('pointerup', up_);
  stage.addEventListener('pointercancel', up_);
  stage.addEventListener('dragstart', (e) => e.preventDefault());

  return {
    size({ w, spreads }) {
      W = w;
      count = max(1, spreads);
    },
    jump,
    go,
    step,
    /** The elements that lie open, left and right. */
    open: () => [under.l.firstChild, under.r.firstChild],
    /** A page has changed: make it again. */
    renew(i) {
      for (const side of ['l', 'r']) pages.delete(`${i}${side}`);
      if (!up.size && i === G) settle();
    },
    get at() {
      return G;
    },
    get moving() {
      return !!raf || !!up.size;
    },
    get last() {
      return count - 1;
    },
    destroy() {
      cancelAnimationFrame(raf);
      clearTimeout(fading);
      up.clear();
      pages.clear();
    },
  };
}
