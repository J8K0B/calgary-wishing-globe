import './debug.css';
import { h } from '../ui/dom.js';
import { STEPS } from './quality.js';

// The overlay behind ?debug=1. Loaded only then, together with its styles. Numbers are refreshed four times a second.
//   W  wireframe    the title folds the panel    tier buttons pin a tier, "auto" gives it back to the governor
const n = (v) => (v >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : v >= 1e4 ? `${(v / 1e3).toFixed(0)}k` : String(Math.round(v)));

export function install(ctx) {
  const {
      engine,
      quality,
      renderer: { domElement },
    } = ctx,
    { stats, times } = engine;
  const fps = h('b'),
    rest = h('span', { class: 'rest' }),
    few = h('span', { class: 'few' }),
    top = h('button', { class: 'dbg-top', type: 'button', 'aria-expanded': 'true', title: 'Fold or open' }, fps, rest, few); // few: what matters most, in one line, while the panel is folded
  const graph = h('canvas', { width: 432, height: 60, 'aria-hidden': 'true' }),
    g = graph.getContext('2d');
  const cells = {},
    line = (k) => [h('dt', { text: k }), (cells[k] = h('dd'))];
  const list = h(
    'dl',
    {},
    ['calls', 'triangles', 'flakes', 'quality', 'picture', 'programs', 'memory', 'heap', 'camera', 'looks at'].map(line),
  );
  const rows = new Map(),
    table = h('table', { 'aria-label': 'Draw calls and triangles per pass' });
  const tiers = ['low', 'medium', 'high', 'auto'].map((t) =>
    h('button', {
      type: 'button',
      text: t,
      onclick: () => {
        quality.pinned = t !== 'auto';
        quality.set(t === 'auto' ? quality.guess() : t);
      },
    }),
  );
  const step = h('button', {
    type: 'button',
    text: 'step',
    title: 'One step down the ladder; after the last, back to the top',
    onclick: () => quality.apply((quality.step + 1) % (STEPS + 1), 'by hand'),
  });
  const wire = h('button', { type: 'button', text: 'wireframe', title: 'Key W', 'aria-pressed': 'false', onclick: () => frame(!wired) });
  const time = h('input', {
    type: 'range',
    min: 0,
    max: 24,
    step: 0.05,
    'aria-label': 'Time of day',
    oninput: () => {
      ctx.clock.scrubHours = Math.min(23.99, Number(time.value));
      ctx.sky.refresh?.();
    },
  });
  const clock = h('button', {
    type: 'button',
    text: 'now',
    title: 'Back to the real time',
    onclick: () => {
      ctx.clock.scrubHours = null;
      ctx.sky.refresh?.();
    },
  });
  const note = h('p', { class: 'note' });
  const box = h(
    'section',
    { class: 'dbg', 'aria-label': 'Debug overlay' },
    top,
    graph,
    list,
    table,
    h('div', { class: 'dbg-row' }, tiers),
    h('div', { class: 'dbg-row' }, step, wire),
    h('label', {}, 'time', time, clock),
    note,
  );
  top.addEventListener('click', () => top.setAttribute('aria-expanded', String(!box.classList.toggle('shut'))));
  document.body.append(box);
  // the panel must not turn the globe
  for (const e of ['pointerdown', 'wheel', 'keydown'])
    box.addEventListener(
      e,
      (x) => {
        if (e !== 'keydown' || x.key !== 'Escape') x.stopPropagation();
      },
      { passive: true },
    );

  // ---- wireframe: every mesh of both scenes except the glass, which would only hide what is inside
  let wired = false;
  const touched = new Set();
  const weave = () => {
    for (const s of [ctx.scene, ctx.room])
      s.traverse((o) => {
        if (!o.isMesh || o === ctx.glass.mesh) return;
        for (const m of [o.material].flat())
          if (m && 'wireframe' in m && !m.wireframe) {
            m.wireframe = true;
            touched.add(m);
          }
      });
  };
  function frame(on) {
    wired = on;
    wire.setAttribute('aria-pressed', String(on));
    if (on) weave();
    else {
      for (const m of touched) m.wireframe = false;
      touched.clear();
    }
  }
  addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() === 'w' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.target.closest?.('input, textarea, [contenteditable]'))
      frame(!wired);
  });

  const name = new Map(); // which system a prepass belongs to
  const nameOf = (fn) => {
    if (!name.has(fn)) {
      const at = Object.entries(ctx.systems || {}).find(([, live]) => live.prepass === fn);
      if (!at) return 'text';
      name.set(fn, at[0]);
    }
    return name.get(fn);
  };
  const row = (k, p, was) => {
    if (!was && !rows.has(k)) return;
    let r = rows.get(k);
    if (!r) {
      r = [h('td', { text: k }), h('td'), h('td')];
      rows.set(k, r);
      table.append(h('tr', {}, r));
    }
    r[1].textContent = p.calls ? String(p.calls) : '-';
    r[2].textContent = p.calls ? n(p.triangles) : `(${n(p.lastTriangles)})`; // in brackets: skipped in this frame
  };
  let under = 0; // on a tall screen the panel hangs below the plates in the corner, of which there are one or two
  function draw() {
    const low = Math.round(document.querySelector('.corner')?.getBoundingClientRect().bottom || 0);
    if (low && low !== under) box.style.setProperty('--under', `${(under = low)}px`);
    const now = engine.frame,
      N = times.length,
      w = graph.width / N;
    let sum = 0,
      worst = 0,
      count = 0;
    g.clearRect(0, 0, graph.width, graph.height);
    g.fillStyle = 'rgba(223,230,238,.28)';
    g.fillRect(0, 60 - 16.7 * 1.2, graph.width, 1);
    g.fillRect(0, 60 - 33.3 * 1.2, graph.width, 1);
    for (let i = 0; i < N; i++) {
      const ms = times[(now + 1 + i) % N];
      if (!ms) continue;
      count++;
      sum += ms;
      worst = Math.max(worst, ms);
      g.fillStyle = ms > 34 ? '#ff7d5a' : ms > 18.5 ? '#ffb95e' : '#8fc6a4';
      const hh = Math.min(60, ms * 1.2);
      g.fillRect(i * w, 60 - hh, w - 1, hh);
    }
    const avg = count ? sum / count : 0,
      r = engine.renderer,
      c = ctx.camera,
      v = ctx.view,
      i = r.info,
      s = quality.s,
      q = c.position,
      D = 180 / Math.PI;
    fps.textContent = `${avg ? Math.round(1000 / avg) : 0} fps`;
    rest.textContent = `${avg.toFixed(1)} ms, worst ${worst.toFixed(0)}`;
    rest.classList.toggle('bad', worst > 50);
    if (box.classList.contains('shut')) {
      few.textContent = `${n(stats.calls)} calls, ${n(stats.triangles)} tris, ${n(ctx.snow.count ?? s.flakes)} flakes, ${quality.tier}`;
      return;
    }
    const put = (k, t) => {
      if (cells[k].textContent !== t) cells[k].textContent = t;
    };
    put('calls', n(stats.calls));
    put('triangles', n(stats.triangles));
    put('flakes', n(ctx.snow.count ?? s.flakes));
    put('quality', `${quality.tier}${quality.step ? `, step ${quality.step} of ${STEPS}` : ''}${quality.pinned ? ', pinned' : ''}`);
    put('picture', `${engine.W}x${engine.H} aa${engine.samples} dof${s.dof}`);
    put('programs', String(i.programs?.length ?? 0));
    put('memory', `${i.memory.geometries} geo, ${i.memory.textures} tex`);
    put('heap', performance.memory ? `${(performance.memory.usedJSHeapSize / 1048576).toFixed(0)} MB` : 'unknown');
    const dx = q.x - v.target.x,
      dy = q.y - v.target.y,
      dz = q.z - v.target.z,
      d = Math.hypot(dx, dy, dz) || 1;
    put('camera', `${(Math.atan2(dx, dz) * D).toFixed(0)}° ${(Math.asin(dy / d) * D).toFixed(0)}° d ${d.toFixed(2)}`);
    put('looks at', `${v.target.x.toFixed(1)} ${v.target.y.toFixed(1)} ${v.target.z.toFixed(1)}`);
    for (const p of stats.prepasses) if (p?.fn) row(nameOf(p.fn), p, p.last);
    for (const k in stats.passes) row(k, stats.passes[k], stats.passes[k].last);
    tiers.forEach((b) =>
      b.setAttribute('aria-pressed', String(b.textContent === 'auto' ? !quality.pinned : quality.pinned && b.textContent === quality.tier)),
    );
    if (document.activeElement !== time) time.value = ctx.clock.hours().toFixed(2);
    const hh = ctx.clock.hours();
    clock.textContent = `${String(Math.floor(hh)).padStart(2, '0')}:${String(Math.floor((hh % 1) * 60)).padStart(2, '0')}`;
    const last = quality.log.at(-1) || (engine.warmed ? `warmed up in ${Math.round(engine.warmed)} ms` : '');
    if (note.textContent !== last) note.textContent = last;
  }
  if (domElement.clientWidth < 500) top.click(); // folded on a phone
  const timer = setInterval(() => {
    if (document.hidden) return;
    if (wired) weave();
    draw();
  }, 250);
  draw();
  ctx.debug = {
    wireframe: frame,
    draw,
    close() {
      clearInterval(timer);
      frame(false);
      box.remove();
    },
  };
  return ctx.debug;
}
