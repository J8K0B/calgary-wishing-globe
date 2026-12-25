// The accordion. One long strip of paper, folded back and forth: every two pages make a valley, and valleys meet at ridges.
// Wherever the strip is not held open it lies folded, in the stack on the right (what has been seen) or on the left (what is
// to come), for a Japanese book is read from right to left. `P` says which pair is the first from the right; the openness of
// all pairs always adds up to the number in view, so the strip never tears and never stretches: while one pair folds up, the
// next unfolds, and at speed (`S`) more of them stand half open, as when a concertina is passed from hand to hand.
//
//   fold.size({ face, pairs, total })   go(pair)   jump(pair)   first   moving   destroy()
//   make(pair) -> [right element, left element]     pass(pair)     rest(pair)     edge(side): nothing further there
export function createFold({ stage, make, pass, rest, edge, calm }) {
  let W = 0,
    view = 1,
    now = 1,
    count = 0,
    P = 0,
    V = 0,
    S = 0,
    goal = 0,
    raf = 0,
    last = 0,
    hand = null,
    map = null,
    near = 0,
    still = true,
    fading = 0;
  const up = new Map(); // place on the strip -> { r, l, k }
  const real = (m) => (map ? map(m) : m),
    lim = (m) => Math.max(0, Math.min(Math.max(0, count - view), m));

  const openness = (m) => {
    const r = 1 + S,
      d = Math.abs(m + 0.5 - P - now / 2);
    return Math.max(0, Math.min((now + r) / 2 - d, now, r)) / r;
  };
  function want(m) {
    let q = up.get(m);
    if (q) return q;
    const k = real(m);
    if (k < 0 || k >= count) return null;
    const [r, l] = make(k);
    r.dataset.side = 'r';
    l.dataset.side = 'l';
    stage.append(r, l);
    q = { r, l, k, o: -1 };
    up.set(m, q);
    return q;
  }
  function away(m) {
    const q = up.get(m);
    if (!q) return;
    up.delete(m);
    q.r.remove();
    q.l.remove();
  }

  function place() {
    const a = Math.floor(P - S) - 1,
      b = Math.ceil(P + now + S) + 1,
      T = 2 * W * view;
    let x = 0;
    for (const m of [...up.keys()]) if (m < a || m > b) away(m);
    for (let m = a; m <= b; m++) {
      const o = openness(m);
      if (o < 0.002) {
        const q = up.get(m);
        if (q && q.o !== 0) {
          q.o = 0;
          q.r.classList.add('shut');
          q.l.classList.add('shut');
        }
        continue;
      }
      const q = want(m),
        w = W * o;
      if (q) {
        const flat = o > 0.9995,
          th = flat ? 0 : Math.acos(o),
          k = flat ? 0 : Math.sin(th);
        if (q.o <= 0) {
          q.r.classList.remove('shut');
          q.l.classList.remove('shut');
        }
        q.r.style.transform = flat
          ? `translateX(${(-x).toFixed(1)}px)`
          : `translate3d(${(-x).toFixed(2)}px,0,0) rotateY(${(-th).toFixed(4)}rad)`;
        q.l.style.transform = flat
          ? `translateX(${(T - x - 2 * w).toFixed(1)}px)`
          : `translate3d(${(T - x - 2 * w).toFixed(2)}px,0,0) rotateY(${th.toFixed(4)}rad)`;
        q.r.style.setProperty('--k', k.toFixed(3));
        q.l.style.setProperty('--k', k.toFixed(3));
        q.o = o;
      }
      x += 2 * w;
    }
    const c = Math.round(P);
    if (c !== near) {
      near = c;
      if (!still) pass?.(real(c));
    }
  }
  function tick(t) {
    const dt = Math.min(0.25, Math.max(0.004, (t - last) / 1000));
    last = t; // in small steps, so that a page takes as long on a slow machine as on a fast one
    if (hand?.on) {
      // paper has some give
      V = V * 0.72 + ((hand.at - P) / dt) * 0.28;
      P += (hand.at - P) * (1 - Math.exp(-dt * 38));
    } else {
      const far = Math.abs(goal - P) > 2.5,
        w = far ? 5.2 : 8.6,
        z = 0.94;
      for (let n = Math.ceil(dt / 0.012), h = dt / n; n > 0; n--) {
        V += (-(w * w) * (P - goal) - 2 * z * w * V) * h;
        P += V * h;
      }
    }
    S += (Math.min(1, Math.max(0, Math.abs(V) - 1.2) * 0.17) - S) * (1 - Math.exp(-dt * 9));
    if (!hand?.on && Math.abs(goal - P) < 0.0012 && Math.abs(V) < 0.02 && S < 0.012) {
      settle();
      return;
    }
    place();
    raf = requestAnimationFrame(tick);
  }
  function settle() {
    raf = 0;
    P = goal;
    V = 0;
    S = 0;
    if (map) {
      const all = [...up.entries()],
        end = real(goal);
      up.clear();
      for (const [, q] of all)
        if (up.has(q.k)) {
          q.r.remove();
          q.l.remove();
        } else up.set(q.k, q);
      map = null;
      P = goal = near = end;
    }
    place();
    still = true;
    stage.classList.remove('moving');
    for (const m of [P - 1, P + now]) want(m); // the neighbours are ready before they are asked for
    for (const [m, q] of up) {
      const seen = m >= P && m < P + now;
      q.r.inert = q.l.inert = !seen;
      if (!seen) {
        q.o = 0;
        q.r.classList.add('shut');
        q.l.classList.add('shut');
      }
    }
    rest?.(P);
  }
  function start() {
    if (still) {
      still = false;
      stage.classList.add('moving');
    }
    if (!raf) {
      last = performance.now();
      raf = requestAnimationFrame(tick);
    }
  }

  function jump(m) {
    cancelAnimationFrame(raf);
    raf = 0;
    map = null;
    for (const k of [...up.keys()]) away(k);
    P = goal = near = lim(Math.round(m));
    V = S = 0;
    still = true;
    stage.classList.remove('moving');
    settle();
  }
  function go(m) {
    m = lim(Math.round(m));
    if (!raf && m === P) return;
    if (calm()) {
      clearTimeout(fading);
      stage.classList.add('fading');
      fading = setTimeout(() => {
        jump(m);
        stage.classList.remove('fading');
      }, 150);
      return;
    }
    if (map) settle();
    const from = Math.round(P);
    if (!raf && m === P) return; // still leafing: be there at once, and go on from there
    if (Math.abs(m - from) > 7) {
      // a long way: leaf through the first and the last few, not through all of them
      const dir = Math.sign(m - from),
        by = m - (from + dir * 6);
      map = (k) => (dir * (k - from) > 3 ? k + by : k);
      goal = from + dir * 6;
      for (const k of [...up.keys()]) if (map(k) !== k) away(k);
    } else goal = m;
    start();
  }

  // ---- by hand
  const free = 'button,a,input,summary';
  const down = (e) => {
    if (e.button || hand || (e.pointerType === 'mouse' && e.target.closest(free))) return;
    hand = { id: e.pointerId, x: e.clientX, y: e.clientY, P: raf ? goal : P, on: false, at: P };
  };
  const move = (e) => {
    if (!hand || e.pointerId !== hand.id) return;
    const dx = e.clientX - hand.x,
      dy = e.clientY - hand.y;
    if (!hand.on) {
      if (Math.abs(dy) > 9 && Math.abs(dy) > Math.abs(dx)) {
        hand = null;
        return;
      }
      if (Math.abs(dx) < 9) return;
      // words are being marked, not a page turned
      if (getSelection()?.toString()) {
        hand = null;
        return;
      }
      if (map) settle();
      hand.on = true;
      hand.x = e.clientX;
      hand.P = P;
      hand.at = P;
      try {
        stage.setPointerCapture(e.pointerId);
      } catch {
        /* gone already */
      }
      if (!calm()) start();
      return;
    }
    let at = hand.P + dx / (2 * W);
    const top = Math.max(0, count - view);
    if (at < 0) at = -0.2 * (1 - Math.exp(at * 3));
    if (at > top) at = top + 0.2 * (1 - Math.exp((top - at) * 3));
    hand.at = calm() ? hand.P : at;
    hand.dx = dx;
  };
  const lift = (e) => {
    if (!hand || e.pointerId !== hand.id) return;
    const h = hand;
    hand = null;
    if (!h.on) return;
    const base = Math.round(h.P);
    if (calm()) {
      if (Math.abs(h.dx || 0) > 36) step(Math.sign(h.dx));
      return;
    }
    const to = e.type === 'pointerup' ? Math.max(base - view, Math.min(base + view, Math.round(P + V * 0.17))) : base;
    if ((h.dx || 0) < -30 && base === 0) edge?.(-1);
    if ((h.dx || 0) > 30 && base === lim(1e9)) edge?.(1);
    goal = lim(to);
    start();
  };
  /** One view further (1) or back (-1). */
  function step(d) {
    const base = raf && !map ? goal : map ? real(goal) : P,
      to = lim(base + d * view);
    if (to === base) edge?.(d);
    else go(to);
  }
  stage.addEventListener('pointerdown', down);
  stage.addEventListener('pointermove', move);
  stage.addEventListener('pointerup', lift);
  stage.addEventListener('pointercancel', lift);
  stage.addEventListener('dragstart', (e) => e.preventDefault());

  return {
    size({ face, pairs, total }) {
      W = face;
      view = now = pairs;
      count = total;
    },
    jump,
    go,
    step,
    /** For the opening of the book: how many pairs are spread now (may be a fraction). */
    spread(v) {
      now = v;
      still = false;
      place();
      still = true;
    },
    get first() {
      return map ? real(goal) : raf ? goal : P;
    },
    get moving() {
      return !!raf || !!hand?.on;
    },
    get view() {
      return view;
    },
    get last() {
      return Math.max(0, count - view);
    },
    destroy() {
      cancelAnimationFrame(raf);
      clearTimeout(fading);
      for (const k of [...up.keys()]) away(k);
    },
  };
}
