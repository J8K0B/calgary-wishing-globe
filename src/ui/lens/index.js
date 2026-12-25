import { h, s, ended } from '../dom.js';
import { hotkey } from './hotkey.js';
import './lens.css';

// Name tags. While they are on, the things nearest to the camera carry their names: a loop of cord is thrown over each, as with a lasso,
// and leads to a tag of manila board at the edge of the picture. Up to four at once, never in the middle, never over one another. A tag can
// be pressed: the camera goes there.
//
// Twice a second the things worth naming are chosen; what has been chosen stays until something else is clearly nearer. In between
// only transforms and four short paths change. On wide screens the tags stand in two columns and follow the height of their
// things; on tall ones they lie in the corners, two above and two below.
const LOOK = 420,
  GAP = 14,
  CUT = 22, // the corner cut off a small tag, see lens.css
  LEAST = 5,
  // what one points out first from afar
  FAR = {
    dome: 0.95,
    hat: 0.75,
    tower: 0.7,
    wheel: 0.6,
    rockies: 0.5,
    'peace-bridge': 0.45,
    marquee: 0.4,
    downtown: 0.4,
    station: 0.35,
    turbines: 0.35,
    fortune: 0.35,
    carousel: 0.3,
    tipis: 0.3,
    key: 0.3,
  };
// a hidden thing keeps its secret until that has been found; here the ones whose secret goes by another name
const SECRET = { 'banner-89': 'spring-of-89', 'tower-top': 'tower-flame', seal: 'makers-mark' };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
/** For a small tag: as many sentences as fit, or else as many clauses. Never cut in the middle of a thought. */
export function brief(text = '', most = 62) {
  if (text.length <= most) return text;
  let end = 0;
  for (const m of text.matchAll(/[.!?](?=\s)/g)) if (m.index < most) end = m.index + 1;
  if (end) return text.slice(0, end);
  for (const m of text.matchAll(/[,;:]\s/g)) if (m.index < most) end = m.index;
  return end > 18 ? `${text.slice(0, end)}.` : text;
}

export function installLens(ctx) {
  const { rig, touch, bus, ui } = ctx,
    marks = [];
  let on = false,
    photo = false,
    raf = 0,
    looked = 0,
    last = 0,
    W = 0,
    H = 0,
    wide = true,
    area = null,
    tight = false, // very large type: no room for two tags, one under the other
    empty = -1;
  const svg = s('svg', { class: 'lens-cords', 'aria-hidden': 'true' });
  const box = h('div', { class: 'lens', role: 'group', 'aria-label': 'Name tags: what is near', hidden: true }, svg);

  /** The part of the picture that may be pointed at, and the room the tags have. null: no room for them just now. */
  function room() {
    const { cssW, cssH } = ctx.engine,
      i = ui.inset || {};
    W = cssW || innerWidth;
    H = cssH || innerHeight;
    wide = W > H;
    const css = getComputedStyle(ctx.ui.root),
      px = (k) => parseFloat(css.getPropertyValue(k)) || 0,
      bar = px('--bar') || 60,
      st = px('--st'),
      sb = px('--sb'),
      sl = px('--sl'),
      sr = px('--sr'),
      // the note in the upper corner and a line being said keep their places
      note = ui.root.querySelector('.corner')?.getBoundingClientRect().bottom || st + 60,
      line = ui.root.querySelector('.say .line:not(.going)')?.getBoundingClientRect();
    if (wide) {
      const right = Math.max(i.right || 0, bar + sr) + 16,
        left = 16 + sl,
        free = W - right - left;
      if (free < 560) return null;
      const w = clamp(free * 0.2, 158, 232),
        low = H - (H < 480 ? 16 : 84) - sb;
      return {
        w,
        x0: left + w + 26,
        x1: W - right - w - 26,
        y0: st + 40,
        y1: H - 40,
        top: note + 10,
        bottom: line && (line.left < left + w || line.right > W - right - w) ? Math.min(low, line.top - 10) : low,
        left,
        right: W - right,
        per: H < 330 || tight ? 1 : 2,
      };
    }
    if (ui.panel) return null;
    const w = Math.min(230, (W - sl - sr - 16 - GAP) / 2),
      top = note + 10,
      bottom = (line ? line.top : H - (i.bottom || bar + sb)) - 14;
    return { w, x0: 14, x1: W - 14, y0: top + 108, y1: bottom - 108, top, bottom, left: 8 + sl, right: W - 8 - sr, per: H < 620 ? 1 : 2 };
  }

  // ---- one thing, its loop, its cord, its tag
  function mark(t, slot) {
    const cord = s('path', { class: 'lens-cord', pathLength: 1 }),
      under = s('path', { class: 'lens-cord-under', pathLength: 1 }),
      loop = s(
        'g',
        { class: 'lens-loop' },
        s('ellipse', { class: 'loop-under' }),
        s('ellipse', { class: 'loop' }),
        s('ellipse', { class: 'twist' }),
      ),
      at = s('g', {}, loop),
      knot = s('circle', { class: 'lens-knot', r: 3.4 }),
      g = s('g', { class: 'lens-mark' }, under, cord, at, knot);
    const all = ended(t.meaning),
      large = ui.root.hasAttribute('data-large'),
      what = wide && H > 480 ? all : large && H < 480 ? '' : brief(all, H < 700 ? 60 : 76);
    const el = h(
      'button',
      {
        type: 'button',
        class: 'lens-card',
        'data-slot': slot,
        'aria-label': `${t.name}. ${all} Go there.`,
        onclick: () => {
          retire(marks.find((m) => m.t === t));
          (rig.focusOn || rig.flyTo)(t);
        },
        onpointerenter: () => {
          touch.marked = t;
        },
        onpointerleave: () => {
          if (touch.marked === t) touch.marked = null;
        },
      },
      h(
        'span',
        { class: 'lens-tag' },
        h('span', { class: 'lens-name', text: t.name }),
        what ? h('span', { class: 'lens-meaning', text: what }) : null,
      ),
    );
    el.style.setProperty('width', `${Math.round(area.w)}px`);
    svg.append(g);
    box.append(el);
    const m = {
      t,
      slot,
      el,
      g,
      cord,
      under,
      at,
      knot,
      rims: [...loop.children],
      w: el.offsetWidth,
      h: el.offsetHeight,
      y: null,
      want: 0,
      v: 0,
      r: 0,
      missed: 0,
      px: 0,
      py: 0,
      lx: -1,
      ly: -1,
      age: 0,
      fresh: true,
      seen: false,
      gone: false,
    };
    follow(m);
    m.y = m.want = wish(m);
    marks.push(m);
    return m;
  }
  function retire(m) {
    if (!m || m.gone) return;
    m.gone = true;
    marks.splice(marks.indexOf(m), 1);
    m.el.classList.remove('on');
    if (m.el.contains(document.activeElement)) ctx.engine.canvas.focus({ preventScroll: true });
    m.el.inert = true;
    m.g.classList.remove('on');
    if (touch.marked === m.t) touch.marked = null;
    setTimeout(() => {
      m.el.remove();
      m.g.remove();
    }, 320);
  }
  const clear = () => {
    while (marks.length) retire(marks[0]);
  };

  // ---- what is worth naming
  const sizeOf = (t, dist) => (t.r / Math.max(0.05, dist)) * ctx.camera.projectionMatrix.elements[5] * H * 0.5;
  const known = (t) => !t.hidden || !!ctx.eggs?.found?.has(SECRET[t.id] || t.id);
  /** Just switched on, and nothing to show for it: say why, once. */
  function excuse() {
    if (empty < 0 || ui.panel) return;
    if (marks.length) {
      empty = -1;
      return;
    }
    if (++empty < 4) return;
    empty = -1;
    ctx.say(area ? 'Nothing here has a name of its own. Step back a little.' : 'There is no room for name tags here.', { kind: 'note' });
  }
  function choose() {
    area = room();
    if (rig.pilot?.path || ctx.ceremony?.busy) {
      clear();
      return;
    }
    if (!area) {
      clear();
      excuse();
      return;
    }
    const inside = ctx.view.inside,
      ref = Math.max(0.7, ctx.view.dist),
      cx = (area.x0 + area.x1) / 2,
      cy = (area.y0 + area.y1) / 2,
      hw = (area.x1 - area.x0) / 2,
      hh = (area.y1 - area.y0) / 2,
      list = [];
    for (const t of touch.list) {
      if (!t.name || !t.meaning || !known(t) || !t.enabled()) continue;
      const p = rig.project(t.at);
      if (!p.visible) continue;
      const kept = marks.some((m) => m.t === t),
        slack = kept ? 14 : 0,
        dx = (p.x - cx) / hw,
        dy = (p.y - cy) / hh,
        px = sizeOf(t, p.dist);
      if (p.x < area.x0 - slack || p.x > area.x1 + slack || p.y < area.y0 - slack || p.y > area.y1 + slack || px < 1.5) continue;
      list.push({
        t,
        p,
        kept,
        cost:
          p.dist / ref +
          0.55 * (dx * dx + dy * dy) * (inside ? 1 : 0.3) -
          0.42 * Math.min(1, px / 34) -
          (kept ? 0.2 : 0) -
          (inside ? 0 : FAR[t.id] || 0),
      });
    }
    list.sort((a, b) => a.cost - b.cost);
    const most = !wide && tight ? 2 : area.per * 2,
      picked = [];
    let looks = 14;
    for (const c of list) {
      if (picked.length >= most || !looks) break;
      if (picked.some((q) => q.t.name === c.t.name || Math.hypot(q.p.x - c.p.x, q.p.y - c.p.y) < (c.kept && q.kept ? 34 : 52))) continue;
      looks--;
      if (!rig.sees || rig.sees(c.t.at, c.t.r + 0.12)) picked.push(c);
    }
    // one look away is forgiven
    for (const m of [...marks]) {
      if (picked.some((c) => c.t === m.t)) {
        m.missed = 0;
        continue;
      }
      if (++m.missed > 1 || marks.length >= most) retire(m);
    }
    settle(picked, most);
    excuse();
  }
  /** Which tag goes where: things on the left to the left, two to a side at most. Tags already there stay until they are clearly wrong. */
  function settle(picked, most) {
    const order = [...picked].sort((a, b) => a.p.x - b.p.x),
      n = order.length,
      mid = (area.x0 + area.x1) / 2;
    let left = order.filter((c) => c.p.x < mid).length;
    left = clamp(left, n - most / 2, most / 2);
    const rows = [order.slice(0, left), order.slice(left)];
    for (const [i, side] of ['l', 'r'].entries()) {
      if (wide) for (const c of rows[i]) c.slot = side;
    }
    if (!wide) {
      const down = [...picked].sort((a, b) => a.p.y - b.p.y),
        up = tight ? n : Math.ceil(n / 2);
      for (const [i, v] of ['t', 'b'].entries()) {
        const two = (i ? down.slice(up) : down.slice(0, up)).sort((a, b) => a.p.x - b.p.x);
        two.forEach((c, j) => {
          c.slot = v + (two.length > 1 ? 'lr'[j] : c.p.x < mid ? 'l' : 'r');
        });
      }
    }
    for (const c of picked) {
      const m = marks.find((x) => x.t === c.t);
      if (!m) continue;
      m.wrong = m.slot === c.slot ? 0 : (m.wrong || 0) + 1;
      if (m.wrong > 3) retire(m);
      else c.slot = m.slot;
    }
    // no room yet: at the next look
    const room = (slot) => marks.filter((m) => m.slot === slot).length < (wide ? area.per : 1);
    for (const c of picked) if (marks.length < most && room(c.slot) && !marks.some((m) => m.t === c.t)) mark(c.t, c.slot);
  }

  // ---- where everything stands
  function follow(m) {
    const p = rig.project(m.t.at);
    m.px = p.x;
    m.py = p.y;
    m.r = clamp(sizeOf(m.t, p.dist) * 1.12, 12, wide ? 46 : 34);
  }
  const wish = (m) => (wide ? clamp(m.py - m.h / 2, area.top, area.bottom - m.h) : m.slot[0] === 't' ? area.top : area.bottom - m.h);
  /** Two tags in one column keep clear of each other. */
  function stack(side) {
    const two = marks.filter((m) => m.slot === side);
    if (two.length < 2) return;
    let [a, b] = two;
    if (a.h + b.h + GAP > area.bottom - area.top) {
      tight = true;
      clear();
      return;
    }
    if (a.py > b.py + (a.order === 0 ? 70 : b.order === 0 ? -70 : 0)) [a, b] = [b, a];
    // clearly the other way round now: both come again in their new places, rather than one through the other
    if (a.order === 1 && b.order === 0) {
      retire(a);
      retire(b);
      return;
    }
    a.order = 0;
    b.order = 1;
    const over = a.want + a.h + GAP - b.want;
    if (over > 0) {
      a.want -= over / 2;
      b.want += over / 2;
    }
    if (a.want < area.top) {
      b.want = Math.max(b.want, area.top + a.h + GAP);
      a.want = area.top;
    }
    if (b.want + b.h > area.bottom) {
      b.want = area.bottom - b.h;
      a.want = Math.max(area.top, Math.min(a.want, b.want - a.h - GAP));
    }
  }
  function move(m, dt) {
    const w = 7;
    for (let n = Math.ceil(dt / 0.02), q = dt / n; n > 0; n--) {
      m.v += (w * w * (m.want - m.y) - 2 * w * m.v) * q;
      m.y += m.v * q;
    }
    if (Math.abs(m.want - m.y) < 0.3 && Math.abs(m.v) < 2) {
      m.y = m.want;
      m.v = 0;
    }
  }
  /** Still on their way, two tags of a column push each other along: they never pass over one another. a: the upper one. */
  const meet = (a, b) => a !== b && a.slot === b.slot && a.y < b.y + b.h + LEAST && b.y < a.y + a.h + LEAST;
  function part() {
    for (const a of marks)
      for (const b of marks) {
        if (!(a.y < b.y) || !a.seen || !b.seen || !meet(a, b)) continue;
        const v = (a.v + b.v) / 2;
        let over = a.y + a.h + LEAST - b.y;
        const up = Math.max(0, Math.min(over / 2, a.y - area.top));
        a.y -= up;
        b.y += over - up;
        a.v = Math.min(a.v, v);
        b.v = Math.max(b.v, v);
        over = b.y + b.h - area.bottom;
        if (over > 0) {
          a.y -= over;
          b.y -= over;
        }
      }
  }
  /** A new tag shows itself as soon as its place is free. */
  function reveal(m) {
    if (m.seen || !m.age++) return;
    for (const o of marks) if (o.seen && meet(m, o)) return;
    m.seen = true;
    m.el.classList.add('on');
    m.g.classList.add('on');
  }
  function draw(m) {
    const left = m.slot.includes('l'),
      x = left ? area.left : area.right - m.w,
      y = m.y;
    if (Math.abs(x - m.lx) > 0.2 || Math.abs(y - m.ly) > 0.2) {
      m.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
      m.lx = x;
      m.ly = y;
    }
    // the cord leaves the tag at its eyelet, and arrives at the knot of the loop
    const low = m.slot[0] === 'b',
      ax = left ? x + m.w - (wide ? 0 : CUT / 2) : x + (wide ? 0 : CUT / 2),
      ay = wide ? y + m.h / 2 : low ? y + CUT / 2 : y + m.h - CUT / 2,
      dx = m.px - ax,
      dy = m.py - ay,
      l = Math.hypot(dx, dy) || 1,
      ux = dx / l,
      uy = dy / l,
      r = m.r,
      flat = r * 0.8;
    const k = r / Math.hypot(ux, uy / 0.8), // where the line meets the loop, which is a little flatter than a circle
      ex = m.px - ux * k,
      ey = m.py - uy * k,
      bend = Math.min(l * 0.4, 90),
      cx = ax + (left ? bend : -bend) * (wide ? 1 : 0.14),
      cy = wide ? ay : ay + (low ? -bend : bend) * 0.8,
      sag = Math.min(18, l * 0.06), // it hangs
      d = `M${ax.toFixed(1)} ${ay.toFixed(1)}C${cx.toFixed(1)} ${(cy + sag).toFixed(1)} ${(ex - ux * bend * 0.6).toFixed(1)} ${(ey - uy * bend * 0.6 + sag).toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`;
    m.cord.setAttribute('d', d);
    m.under.setAttribute('d', d);
    m.knot.setAttribute('transform', `translate(${ex.toFixed(1)} ${ey.toFixed(1)})`);
    m.at.setAttribute('transform', `translate(${m.px.toFixed(1)} ${m.py.toFixed(1)})`);
    if (Math.abs(r - (m.shown || 0)) > 0.4) {
      m.shown = r;
      for (const c of m.rims) {
        c.setAttribute('rx', r.toFixed(1));
        c.setAttribute('ry', flat.toFixed(1));
      }
    }
  }
  function frame(t) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.25, Math.max(0.001, (t - last) / 1000));
    last = t;
    if (photo) return;
    // a new tag appears where it is going to stay
    if (t - looked > LOOK) {
      looked = t;
      choose();
      if (area)
        for (const m of marks) {
          const y = wish(m);
          if (!wide || m.raw == null || Math.abs(y - m.raw) > 22) m.raw = y;
          m.want = m.raw;
        }
      if (wide && area) {
        stack('l');
        stack('r');
      } else if (!tight && marks.some((a) => a.slot[0] === 't' && marks.some((b) => b.slot[0] === 'b' && a.want + a.h + GAP > b.want))) {
        tight = true;
        clear();
      }
      for (const m of marks)
        if (m.fresh) {
          m.fresh = false;
          m.y = m.want;
        }
    }
    if (rig.pilot?.path && marks.length) clear();
    if (!area) return;
    for (const m of marks) {
      follow(m);
      move(m, dt);
    }
    if (wide) part();
    for (const m of marks) {
      draw(m);
      reveal(m);
    }
  }

  function toggle(want = !on) {
    if (want === on || photo) return;
    on = want;
    ui.root.toggleAttribute('data-lens', on); // the new visitor's hat check makes room for the tags
    ctx.audio.play('paper', { gain: 0.25, caption: ' ' });
    if (on) {
      if (!box.isConnected) ui.root.append(box);
      box.hidden = false;
      if (innerHeight > innerWidth || innerWidth < 1000) ui.close();
      looked = empty = 0;
      last = performance.now();
      raf = requestAnimationFrame(frame);
      if (ctx.memory.once('hint-lens')) ctx.say('These tags say what is near. Press one to go there.', { kind: 'note' });
    } else {
      cancelAnimationFrame(raf);
      clear();
      setTimeout(() => {
        if (!on) box.hidden = true;
      }, 340);
    }
    ui.announce(on ? 'Name tags on. The things near the camera are named.' : 'Name tags off.');
    ui.tool({ id: 'lens' }); // the menu shows its state
  }
  bus.on('photo', ({ on: p }) => {
    photo = p;
    if (p) clear();
  });
  bus.on('resize', () => {
    clear();
    tight = false;
    looked = 0;
  });
  ui.tool({
    id: 'lens',
    label: 'Name tags',
    icon: 'tag',
    order: 70,
    hint: 'What things are called here, and what there is to know about them.',
    state: () => on,
    act: () => toggle(),
  });
  hotkey(ctx, 'g', () => toggle());
}
