// The questions tools/perf.mjs asks. Each takes a page from open(), so that one browser can answer several of them, or compare two servers.
import { writeFileSync } from 'node:fs';
import { USES } from '../shared/uses.js';

export const LIMIT = { calls: 150, triangles: 500e3 };
const kt = (v) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(Math.round(v))),
  pad = (s, n) => String(s).padStart(n);

/** What a script needs to move time by itself: steps(frames), go(view), small(), full(), memory(), VIEWS. */
export const hands = (page) =>
  page.evaluate(
    (uses) => {
      window.rest = (ms) => new Promise((r) => setTimeout(r, ms));
      window.steps = async (n, dt = 1 / 30) => {
        for (let i = 0; i < n; i++) {
          ctx.engine.tick(dt);
          if (i % 4 === 3) {
            ctx.renderer.getContext().finish();
            await rest(0);
          }
        }
      };
      // null: the view from the desk. use: with the roof clear, and that on the floor
      window.go = async ({ use, ...o } = {}) => {
        if (use) {
          ctx.dome.show(use, { seconds: 600, quick: true });
          for (let i = 0; i < 40 && !(ctx.dome.use === use && ctx.dome.clearness > 0.98); i++) await steps(4, 1 / 15);
        } else if (ctx.dome.clearness > 0) {
          ctx.dome.rest();
          ctx.dome.clear(0, 0.4);
          await steps(24, 1 / 15);
        }
        if (o.at) ctx.rig.flyTo({ seconds: 0.4, ...o });
        else ctx.rig.home({ seconds: 0.4 });
        await steps(16, 1 / 15);
      };
      // the same work on few pixels: calls and triangles do not depend on the size
      window.small = () => {
        ctx.quality.s.dpr = 0.25;
        ctx.engine.resize(true);
      };
      window.full = () => {
        ctx.quality.s.dpr = 1;
        ctx.engine.resize(true);
      };
      window.memory = () => {
        gc();
        gc();
        const m = ctx.renderer.info.memory;
        return {
          geometries: m.geometries,
          textures: m.textures,
          programs: ctx.renderer.info.programs.length,
          heap: performance.memory.usedJSHeapSize / 1048576,
        };
      };
      const [x, y, z] = ctx.dome.floor,
        floor = (use) => ({ use, at: [x, y + 0.25, z], dist: 5.4, az: 0.1, el: 0.52 });
      // everything the Dome can be, one after the other: asked for with --views sets
      window.SETS = Object.fromEntries([...uses, 'hockey'].map((use) => [`in ${use}`, floor(use)]));
      window.VIEWS = {
        desk: {},
        diorama: { at: [0, -2.4, 1.5], dist: 9, az: -0.15, el: 0.2 },
        macro: { at: [...ctx.touch.get('griddle').at], dist: 1.1, az: 0.4, el: 0.15 },
        river: { at: [-1.2, -2.9, 6.6], dist: 3.2, az: 0.1, el: 0.2 },
        midway: { at: [-6.6, -2.2, -0.3], dist: 4.8, az: -0.45, el: 0.16 },
        rodeo: { at: [-7, -2.75, 2.3], dist: 3.6, az: -0.35, el: 0.3 },
        chutes: { at: [-6.5, -2.9, 2.75], dist: 2.4, az: -0.9, el: 0.2 },
        breakfast: { at: [-3.75, -2.85, 3.98], dist: 2.4, az: 0.4, el: 0.2 },
        camp: { at: [-5.35, -2.85, 6.6], dist: 2.6, az: 0.75, el: 0.2 },
        bears: { at: [5, -2.85, 3.38], dist: 2.2, az: -0.28, el: 0.15 },
        plaza: { at: [6.2, -2.6, 2.2], dist: 4.4, az: 0.45, el: 0.22 },
        downtown: { at: [0.6, -0.9, -5.6], dist: 8, az: 0.1, el: 0.12 },
        hockey: floor('hockey'),
        music: floor('music'),
      };
    },
    USES.map((u) => u.id),
  );

/** A page with the globe open and complete, and time in the hands of whoever asks: steps(frames), go(view), small(), full(), memory(), VIEWS. */
export async function open(
  browser,
  base,
  { size: [w, h] = [390, 844], quality = 'medium', time = '2026-12-31T20:00:00', patience = 150, details = 120, print = console.log } = {},
) {
  const page = await browser.newPage({
      viewport: { width: w, height: h },
      deviceScaleFactor: 1,
      hasTouch: w < 600,
      isMobile: w < 600,
      timezoneId: 'America/Edmonton',
    }),
    logs = [];
  page.on('console', (m) => {
    if (['error', 'warning'].includes(m.type()) && !/GPU stall|parallel_shader|CONTEXT_LOST/.test(m.text()))
      logs.push(`${m.type()}: ${m.text().slice(0, 300)}`);
  });
  page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
  await page.addInitScript(() => {
    window.__long = [];
    try {
      new PerformanceObserver((l) => {
        for (const e of l.getEntries()) window.__long.push([Math.round(e.startTime), Math.round(e.duration)]);
      }).observe({ type: 'longtask', buffered: true });
    } catch {
      /* not supported */
    }
  });
  await page.goto(`${base}/?guest=Riley&walk=off&quality=${quality}&debug=1&time=${encodeURIComponent(time)}`, {
    waitUntil: 'load',
    timeout: 90000,
  });
  const entered = await page.evaluate(
    (ms) =>
      new Promise((res) => {
        const go = () => {
          if (!window.ctx) return setTimeout(go, 50);
          if (ctx.entered) res(performance.now());
          else ctx.bus.once('entered', () => res(performance.now()));
        };
        go();
        setTimeout(() => res(null), ms);
      }),
    patience * 1000,
  );
  if (entered == null) throw new Error(`the frost did not melt within ${patience} s`);
  await hands(page);
  // Everything should be there in its finest detail before anything is counted.
  await page.evaluate(
    (ms) =>
      new Promise((res) => {
        if (ctx.detailed) res();
        ctx.bus.once('detailed', res);
        setTimeout(res, ms);
      }),
    details * 1000,
  );
  const boot = await page.evaluate(
    (t) => ({ warmed: Math.round(ctx.engine.warmed || 0), software: ctx.engine.software, long: window.__long.filter(([s]) => s > t) }),
    entered,
  );
  print(
    `entered after ${(entered / 1000).toFixed(1)} s, last warm-up ${boot.warmed} ms${boot.software ? ', this browser draws in software' : ''}`,
  );
  print(`long tasks after that: ${boot.long.length}${boot.long.length ? `, longest ${Math.max(...boot.long.map((x) => x[1]))} ms` : ''}`);
  await page.evaluate(() => ctx.engine.stop()); // from here on the script moves time, and nothing is left out of a picture
  return { page, logs, entered };
}

/** Calls and triangles of every pass in every view. bad(ok) is told whether each stays within the limit. views: names of them, `sets` for all that can stand in the Dome. */
export async function counts(page, { title = '', views = null, bad = () => '', print = console.log } = {}) {
  const table = await page.evaluate(async (views) => {
    small();
    const all = {},
      { stats } = ctx.engine,
      known = { ...VIEWS, ...SETS },
      chosen = views ? views.flatMap((v) => (v === 'sets' ? Object.keys(SETS) : known[v] ? [v] : [])) : Object.keys(VIEWS),
      name = (fn) => Object.entries(ctx.systems).find(([, l]) => l.prepass === fn)?.[0] || 'text';
    for (const k of chosen) {
      await go(known[k]);
      const r = (all[k] = { passes: {}, calls: 0, triangles: 0, worst: 0, worstT: 0, tier: ctx.view.tier, n: 0 });
      for (let i = 0; i < 12; i++) {
        await steps(1);
        r.n++;
        r.calls += stats.calls;
        r.triangles += stats.triangles;
        r.worst = Math.max(r.worst, stats.calls);
        r.worstT = Math.max(r.worstT, stats.triangles);
        const see = (id, p) => {
          const q = (r.passes[id] ??= [0, 0]);
          q[0] = Math.max(q[0], p.calls);
          q[1] = Math.max(q[1], p.triangles);
        };
        for (const p of stats.prepasses) if (p) see(name(p.fn), p);
        for (const id in stats.passes) see(id, stats.passes[id]);
      }
    }
    await go();
    full();
    return all;
  }, views);
  const rows = Object.entries(table),
    ids = [...new Set(rows.flatMap(([, r]) => Object.keys(r.passes)))].filter((id) => rows.some(([, r]) => r.passes[id]?.[0])),
    line = (first, cells) => print(first.padEnd(24) + cells.map((c) => pad(c, 14)).join(''));
  print(`\n${title}Calls / triangles when the pass runs, on average, and in the worst frame`);
  line('', ['average', 'worst frame', ...ids]);
  for (const [k, r] of rows) {
    const ok = r.worst <= LIMIT.calls && r.worstT <= LIMIT.triangles;
    line(`${k} (${r.tier})`, [
      `${(r.calls / r.n).toFixed(0)} / ${kt(r.triangles / r.n)}`,
      `${r.worst} / ${kt(r.worstT)}`,
      ...ids.map((id) => (r.passes[id]?.[0] ? `${r.passes[id][0]} / ${kt(r.passes[id][1])}` : '-')),
    ]);
    const said = bad(ok);
    if (!ok) print(`${k}${said}: the limit is ${LIMIT.calls} calls and ${LIMIT.triangles / 1000}k triangles`);
  }
  const m = await page.evaluate(() => memory());
  print(`programs ${m.programs}, geometries ${m.geometries}, textures ${m.textures}, heap ${m.heap.toFixed(0)} MB`);
  return table;
}

/** Many visits in one: flights, tiers, shakes, photographs, panels and secrets, again and again. What was made on first use may stay; nothing may be added after that. */
export async function growth(
  page,
  { rounds = 4, tier = 'medium', panels = ['vote', 'book', 'share', 'more'], secrets = [], bad = () => '', print = console.log } = {},
) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  const look = async () => {
    const m = await page.evaluate(() => memory()),
      { metrics } = await cdp.send('Performance.getMetrics');
    for (const k of ['JSEventListeners', 'Nodes']) m[k] = metrics.find((x) => x.name === k)?.value ?? 0;
    return m;
  };
  const round = () =>
    page.evaluate(
      async ({ tier, panels, secrets }) => {
        const e = ctx.engine,
          q = ctx.quality;
        small();
        await go(VIEWS.diorama);
        await go(VIEWS.macro);
        await go();
        for (const t of ['low', 'high', tier]) {
          q.set(t);
          small();
          await steps(6);
        }
        for (let i = 1; i <= 6; i++) {
          q.apply(i, 'by hand');
          small();
          await steps(2);
        }
        q.apply(0, 'by hand');
        small();
        for (let i = 0; i < 2; i++) {
          ctx.shake(0.8);
          await steps(12, 1 / 15);
        }
        const c = e.capture(320, 200);
        c.width = 0;
        await steps(3);
        for (const id of panels) {
          document.querySelector(`[data-tool="${id}"]`)?.click();
          await steps(6, 1 / 15);
          await rest(250);
          ctx.ui.close?.();
          await steps(6, 1 / 15);
          await rest(700);
        }
        for (const id of secrets) {
          ctx.eggs.trigger(id).catch(() => {});
          await steps(60, 1 / 15);
          ctx.ui.close?.();
          await go();
        }
      },
      { tier, panels, secrets },
    );
  await round();
  await round();
  const rows = [await look()];
  for (let i = 0; i < rounds; i++) {
    await round();
    rows.push(await look());
  }
  await page.evaluate(async () => {
    full();
    await steps(2);
  });
  print('\nrounds of flights, tiers, governor steps, shakes, a photograph, panels and secrets:');
  rows.forEach((r, i) =>
    print(
      `  ${i}  geometries ${r.geometries}  textures ${r.textures}  programs ${r.programs}  heap ${r.heap.toFixed(1)} MB  listeners ${r.JSEventListeners}  nodes ${r.Nodes}`,
    ),
  );
  const f = rows[0],
    l = rows.at(-1),
    n = rows.length - 1;
  print(
    `  growth: geometries ${l.geometries - f.geometries}${bad(l.geometries <= f.geometries + 2)}, textures ${l.textures - f.textures}${bad(l.textures <= f.textures + 1)}, programs ${l.programs - f.programs}${bad(l.programs <= f.programs + 2)}, heap ${(l.heap - f.heap).toFixed(1)} MB${bad(l.heap - f.heap < 4 + 0.8 * n)}, listeners ${l.JSEventListeners - f.JSEventListeners}${bad(l.JSEventListeners - f.JSEventListeners <= 4 * n)}`,
  );
}

/** The graphics context goes and comes back; the picture has to be the same as before. */
export async function loss(page, { out, views = ['desk', 'diorama'], bad = () => '', print = console.log }) {
  const grab = async () =>
    page.evaluate(async () => {
      await steps(3);
      const p = ctx.engine.post.look,
        old = p.grain,
        flakes = [];
      p.grain = 0;
      // falling snow is never the same twice
      ctx.scene.traverse((o) => {
        if (o.isPoints && o.visible) {
          flakes.push(o);
          o.visible = false;
        }
      });
      const c = ctx.engine.capture(390, 600);
      p.grain = old;
      for (const o of flakes) o.visible = true;
      const x = Object.assign(document.createElement('canvas'), { width: 39, height: 60 }).getContext('2d');
      x.imageSmoothingQuality = 'high';
      x.drawImage(c, 0, 0, 39, 60);
      return { small: [...x.getImageData(0, 0, 39, 60).data], png: c.toDataURL('image/png').split(',')[1] };
    });
  /** Of how much of the picture one can say that it is another one, and how far apart the two are on average. */
  const differ = (a, b) => {
    let sum = 0,
      other = 0;
    for (let i = 0; i < a.small.length; i += 4) {
      const d =
        (Math.abs(a.small[i] - b.small[i]) + Math.abs(a.small[i + 1] - b.small[i + 1]) + Math.abs(a.small[i + 2] - b.small[i + 2])) / 3;
      sum += d;
      if (d > 24) other++;
    }
    return { mean: (sum * 4) / a.small.length, share: (other * 4) / a.small.length };
  };
  const goOn = () => page.evaluate(() => steps(20, 1 / 15).then(() => steps(8)));
  print('\nlost context:');
  for (const v of views) {
    await page.evaluate(async (v) => {
      await go({ ...VIEWS, ...SETS }[v]);
      small();
    }, v);
    const earlier = await grab();
    await goOn();
    const before = await grab(),
      usual = differ(earlier, before); // skaters and a full hall never look the same twice
    await page.evaluate(async () => {
      const x = ctx.renderer.getContext().getExtension('WEBGL_lose_context');
      // the page paints its signs again before it shows itself, and until then it is not to be judged
      const back = new Promise((r) => {
        ctx.bus.once('context:shown', r);
        setTimeout(r, 60000);
      });
      x.loseContext();
      await rest(400);
      x.restoreContext();
      await back;
      await rest(300);
    });
    await goOn();
    await page.evaluate(() => rest(1500));
    const after = await grab(),
      now = differ(before, after),
      ok = now.share - usual.share < 0.05;
    writeFileSync(`${out}-${v}-before.png`, Buffer.from(before.png, 'base64'));
    writeFileSync(`${out}-${v}-after.png`, Buffer.from(after.png, 'base64'));
    print(
      `  ${v}: mean difference ${now.mean.toFixed(1)} of 255, ${(now.share * 100).toFixed(1)} % of the picture changed (as long without a loss: ${(usual.share * 100).toFixed(1)} %)${ok ? '' : '  <-- did not come back complete'}   ${out}-${v}-{before,after}.png`,
    );
    bad(ok);
  }
}

/** A hidden tab has to rest. */
export async function pause(page, { bad = () => '', print = console.log } = {}) {
  const n = await page.evaluate(async () => {
    const e = ctx.engine;
    e.start();
    await rest(1500);
    const f0 = e.frame;
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    await rest(300);
    const f1 = e.frame;
    await rest(1500);
    const f2 = e.frame;
    delete document.hidden;
    const back = performance.now();
    while (e.frame === f2 && performance.now() - back < 20000) await rest(5); // a processor that draws can need a second for a picture
    const woke = performance.now() - back;
    e.stop();
    return [f1 - f0, f2 - f1, Math.round(woke)];
  });
  print(`\nhidden tab: ${n[1]} frames drawn while hidden${bad(n[1] <= 1)}, the next one ${n[2]} ms after coming back${bad(n[2] < 20000)}`);
}

/** From navigation to the first picture, the question, the open globe and the quiet page: once with an empty cache, once with a warm one. */
export async function start(browser, base, { size: [w, h], quality, runs = 2, patience = 200, print = console.log }) {
  const cx = await browser.newContext({
      viewport: { width: w, height: h },
      deviceScaleFactor: 1,
      hasTouch: w < 600,
      isMobile: w < 600,
      timezoneId: 'America/Edmonton',
    }),
    page = await cx.newPage();
  let bytes = {},
    n = 0;
  page.on('requestfinished', async (r) => {
    try {
      const s = await r.sizes(),
        k = r.resourceType();
      bytes[k] = (bytes[k] || 0) + s.responseBodySize + s.responseHeadersSize;
      n++;
    } catch {
      /* gone */
    }
  });
  const lost = [];
  page.on('requestfailed', (r) => lost.push(r.url()));
  page.on('response', (r) => {
    if (r.status() >= 400) lost.push(`${r.status()} ${r.url()}`);
  });
  await page.addInitScript(() => {
    const m = (window.__at = {}),
      long = (window.__tasks = []),
      at = (k) => {
        m[k] ??= Math.round(performance.now());
      };
    try {
      new PerformanceObserver((l) => {
        for (const e of l.getEntries()) long.push([Math.round(e.startTime), Math.round(e.duration)]);
      }).observe({ type: 'longtask', buffered: true });
    } catch {
      /* no long tasks here */
    }
    const look = () => {
      const e = document.documentElement;
      if (!e) return;
      if (e.classList.contains('lit')) at('real picture');
      if (document.querySelector('.gate .asked')) at('words on the glass');
    };
    new MutationObserver(look).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
    const t = setInterval(() => {
      const c = window.ctx;
      if (!c?.bus) return;
      clearInterval(t);
      for (const [k, name] of [
        ['world:built', 'world built'],
        ['ready', 'frost melts'],
        ['entered', 'open'],
        ['detailed', 'complete'],
      ])
        c.bus.once(k, () => at(name));
    }, 20);
  });
  for (let run = 0; run < runs; run++) {
    bytes = {};
    n = 0;
    await page.goto(`${base}/?guest=Riley&walk=off&quality=${quality}&debug=1`, { waitUntil: 'commit' });
    await page.waitForFunction(() => window.__at.complete, null, { timeout: patience * 1000, polling: 500 }).catch(() => {});
    await page.waitForTimeout(1500);
    const r = await page.evaluate(() => ({
      at: window.__at,
      tasks: window.__tasks,
      paint: Math.round(performance.getEntriesByType('paint').find((e) => e.name === 'first-paint')?.startTime ?? -1),
    }));
    const sum = (l) => l.reduce((q, x) => q + x[1], 0),
      top = (l) => Math.max(0, ...l.map((x) => x[1])),
      open = r.at.open ?? Infinity,
      before = r.tasks.filter((x) => x[0] < open),
      after = r.tasks.filter((x) => x[0] >= open);
    print(
      `\nstart, ${w}x${h}, ${run ? 'warm' : 'empty'} cache, ms after the navigation:\n  first paint ${r.paint}, ${Object.entries(r.at)
        .map(([k, v]) => `${k} ${v}`)
        .join(', ')}`,
    );
    print(
      `  long tasks until the globe is open: ${before.length}, longest ${top(before)}, together ${sum(before)}; afterwards ${after.length}, longest ${top(after)}, together ${sum(after)}`,
    );
    print(
      `  loaded ${(sum(Object.entries(bytes)) / 1024).toFixed(0)} KB in ${n} answers: ${Object.entries(bytes)
        .map(([k, v]) => `${k} ${(v / 1024).toFixed(0)}`)
        .join(', ')}${lost.length ? `; failed: ${lost.join(' ')}` : '; none failed'}`,
    );
  }
  await cx.close();
}

/** Script time of Engine.tick() and the functions that take it. Needs the helpers perf.mjs puts into the page. */
export async function frame(page, print = console.log) {
  const cdp = await page.context().newCDPSession(page),
    N = 60;
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 250 });
  const pace = await page.evaluate(() => {
    let best = 1e9;
    for (let k = 0; k < 9; k++) {
      const t = performance.now();
      let x = 1;
      for (let i = 0; i < 2e6; i++) x = Math.sin(x + i);
      window.__x = x;
      best = Math.min(best, performance.now() - t);
    }
    return best;
  });
  print(
    `\nscript per frame, ${N} frames each (this machine needs ${pace.toFixed(0)} ms for two million sines: runs can only be compared when this is alike)`,
  );
  await page.evaluate(() => small());
  for (const v of ['desk', 'diorama', 'macro', 'shake']) {
    await page.evaluate(async (v) => {
      await go(VIEWS[v]);
      if (v === 'shake') {
        ctx.shake(1);
        await steps(8, 1 / 60);
      }
      await steps(12, 1 / 60);
    }, v);
    await cdp.send('Profiler.start');
    const ms = await page.evaluate(async (N) => {
      const all = [],
        gl = ctx.renderer.getContext();
      for (let i = 0; i < N; i++) {
        const t = performance.now();
        ctx.engine.tick(1 / 60);
        all.push(performance.now() - t);
        if (i % 4 === 3) {
          gl.finish();
          await rest(0);
        }
      }
      return all.sort((x, y) => x - y);
    }, N);
    const { profile } = await cdp.send('Profiler.stop'),
      by = new Map(profile.nodes.map((n) => [n.id, n])),
      self = {};
    for (const n of profile.nodes) for (const c of n.children || []) by.get(c).up = n;
    const name = (n) =>
      `${n.callFrame.functionName || '(anonymous)'} ${n.callFrame.url.replace(/.*\//, '').replace(/\?.*/, '')}:${n.callFrame.lineNumber + 1}`;
    let sum = 0;
    for (let i = 0; i < profile.samples.length; i++) {
      let n = by.get(profile.samples[i]),
        q = n;
      while (q && q.callFrame.functionName !== 'tick') q = q.up;
      if (!q) continue;
      const d = (profile.timeDeltas[i + 1] ?? 0) / 1000 / N;
      sum += d;
      self[name(n)] = (self[name(n)] || 0) + d;
    }
    print(
      `${v.padEnd(8)} median ${ms[N >> 1].toFixed(2)} ms, slowest tenth from ${ms[Math.floor(N * 0.9)].toFixed(2)}; sampled ${sum.toFixed(2)}`,
    );
    for (const [k, d] of Object.entries(self)
      .sort((x, y) => y[1] - x[1])
      .slice(0, 10))
      print(`    ${d.toFixed(3)}  ${k}`);
  }
  await page.evaluate(async () => {
    await go();
    full();
  });
}

/** Every program: characters after three.js has put it together, and how long the first question about it waited. */
export async function programs(page, print = console.log) {
  const list = await page.evaluate(() => {
    const gl = ctx.renderer.getContext(),
      log = new Map((ctx.engine.programs?.log || []).map((l) => [l.p, l]));
    return ctx.renderer.info.programs.map((p) => {
      const [v, f] = [p.vertexShader, p.fragmentShader].map((s) => gl.getShaderSource(s)?.length ?? 0),
        l = log.get(p);
      return {
        name: p.name || p.type,
        v,
        f,
        used: p.usedTimes,
        link: l?.link ?? null,
        uniforms: gl.getProgramParameter(p.program, gl.ACTIVE_UNIFORMS),
      };
    });
  });
  print(
    `\nprograms: ${list.length}, ${(list.reduce((s, p) => s + p.v + p.f, 0) / 1000).toFixed(0)} thousand characters\n  vertex  fragment  uniforms  ready after`,
  );
  for (const p of list.sort((x, y) => y.f + y.v - x.f - x.v))
    print(
      `  ${String(p.v).padStart(6)}  ${String(p.f).padStart(8)}  ${String(p.uniforms).padStart(8)}  ${p.link == null ? '          -' : `${p.link.toFixed(0).padStart(8)} ms`}  ${p.name}`,
    );
  const first = await page.evaluate(() =>
    (ctx.engine.rehearsal?.times || []).map(([m, link, draw]) => [m, Math.round(link), Math.round(draw)]),
  );
  if (first.length) {
    print(
      `first draws, where a processor draws: ${first.length} batches, ${(first.reduce((s, x) => s + x[2], 0) / 1000).toFixed(1)} s together, ${(first.reduce((s, x) => s + x[1], 0) / 1000).toFixed(1)} s of waiting before them`,
    );
    for (const [n, l, d] of first.sort((x, y) => y[2] - x[2]).slice(0, 30))
      print(`  ${String(d).padStart(6)} ms  after ${String(l).padStart(5)}  ${n.slice(0, 150)}`);
  }
}

/** Triangles by mesh: what a typical frame (twelve of them, on average) draws in each pass of each view. */
export async function heavy(page, print = console.log, most = 14) {
  await page.evaluate(() => small());
  for (const v of ['desk', 'diorama', 'macro']) {
    const list = await page.evaluate(async (v) => {
      await go(VIEWS[v]);
      await steps(12);
      const { renderer, engine, camera } = ctx,
        draw = renderer.renderBufferDirect,
        sum = {},
        N = 12;
      renderer.renderBufferDirect = function (cam, scene, g, m, o, group) {
        const was = renderer.info.render.triangles;
        draw.apply(this, arguments);
        const n = renderer.info.render.triangles - was,
          up = o.name || o.parent?.name || o.type;
        const key = `${scene === null ? 'shadow' : scene === engine.scene ? (cam === camera ? 'interior' : 'mirror') : scene === engine.room ? 'room' : 'other'}  ${up}`,
          s = (sum[key] ??= [0, 0]);
        s[0] += n / N;
        s[1] += 1 / N;
      };
      await steps(N);
      renderer.renderBufferDirect = draw;
      return Object.entries(sum).sort((a, b) => b[1][0] - a[1][0]);
    }, v);
    const all = {};
    for (const [k, [t, c]] of list) {
      const s = (all[k.split(' ')[0]] ??= [0, 0]);
      s[0] += t;
      s[1] += c;
    }
    print(
      `\n${v}: ${Object.entries(all)
        .map(([k, [t, c]]) => `${k} ${(t / 1000).toFixed(0)}k in ${c.toFixed(0)}`)
        .join(', ')}`,
    );
    for (const [k, [t, c]] of list.slice(0, most))
      print(`  ${(t / 1000).toFixed(1).padStart(6)}k  ${c.toFixed(1).padStart(4)} calls  ${k}`);
  }
  await page.evaluate(async () => {
    await go();
    full();
  });
}
