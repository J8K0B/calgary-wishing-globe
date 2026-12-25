#!/usr/bin/env node
// Will every shader fit into a phone? WebGL 2 promises certain resources on every device. This opens the globe, waits until all its
// programs exist and counts what each one really uses, so that nothing depends on the generosity of one graphics card.
//
//   node tools/limits.mjs                          the whole app at quality=high
//   node tools/limits.mjs --quality medium --all 1 list every program, not only the hungriest
//   --base http://localhost:5210   --now 1 (does not queue for a browser place)
// Exit code 1 if a program needs more than the standard guarantees.
import { createRequire } from 'node:module';
import { place } from './place.mjs';
let chromium;
try {
  ({ chromium } = createRequire(import.meta.url)('playwright'));
} catch {
  console.error('Playwright is missing: npm i --no-save playwright && npx playwright install chromium');
  process.exit(1);
}

const a = {};
for (let i = 2; i < process.argv.length; i++)
  if (process.argv[i].startsWith('--')) {
    const k = process.argv[i].slice(2);
    a[k] = process.argv[i + 1]?.startsWith('--') || process.argv[i + 1] == null ? '1' : process.argv[++i];
  }
/** What the WebGL 2 standard guarantees (OpenGL ES 3.0, tables 6.31 to 6.35). */
const MIN = {
  attributes: 16,
  vertexUniforms: 256,
  fragmentUniforms: 224,
  varyings: 15,
  fragmentSamplers: 16,
  vertexSamplers: 16,
  allSamplers: 32,
  blocks: 24,
};

/** The lines of a shader that survive its own #if and #define. Enough of the preprocessor for what three.js writes. */
export function preprocess(source) {
  const defs = new Map(),
    out = [],
    stack = []; // stack: [taken now, taken once]
  const expand = (s) => {
    for (let i = 0; i < 20; i++) {
      const n = s
        .replace(/\bdefined\s*\(\s*(\w+)\s*\)|\bdefined\s+(\w+)/g, (_, x, y) => (defs.has(x || y) ? '1' : '0'))
        .replace(/\b[A-Za-z_]\w*\b/g, (w) => (defs.has(w) ? `(${defs.get(w) || 1})` : w));
      if (n === s) break;
      s = n;
    }
    return s;
  };
  const test = (s) => {
    const e = expand(s).replace(/\b[A-Za-z_]\w*\b/g, '0');
    try {
      return !!Function(`return (${e})`)();
    } catch {
      return false;
    }
  };
  const on = () => stack.every((s) => s[0]);
  for (const line of source
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\\\n/g, ' ')
    .split('\n')
    .map((l) => l.replace(/\/\/.*$/, ''))) {
    const m = line.match(/^\s*#\s*(\w+)\s*(.*)$/);
    if (!m) {
      if (on()) out.push(line);
      continue;
    }
    const [, d, rest] = m;
    if (d === 'ifdef' || d === 'ifndef' || d === 'if') {
      const t = d === 'if' ? on() && test(rest) : defs.has(rest.trim()) === (d === 'ifdef');
      stack.push([t, t]);
    } else if (d === 'elif') {
      const s = stack.at(-1);
      s[0] = !s[1] && test(rest);
      s[1] ||= s[0];
    } else if (d === 'else') {
      const s = stack.at(-1);
      s[0] = !s[1];
      s[1] = true;
    } else if (d === 'endif') stack.pop();
    else if (d === 'define' && on()) {
      const k = rest.match(/^(\w+)(\([^)]*\))?\s*(.*)$/);
      if (k && !k[2]) defs.set(k[1], k[3].trim());
    } else if (d === 'undef' && on()) defs.delete(rest.trim());
  }
  const text = out.join('\n'),
    alias = defs.get('varying');
  return { text: alias ? text.replace(/\bvarying\b/g, alias) : text, defs, expand };
}

/** Vectors of four that the varyings of a vertex shader fill, packed as the standard packs them (GLSL ES 3.00, 11). */
export function varyings(source) {
  const { text, expand } = preprocess(source),
    sizes = {
      float: [1, 1],
      int: [1, 1],
      uint: [1, 1],
      vec2: [2, 1],
      vec3: [3, 1],
      vec4: [4, 1],
      ivec2: [2, 1],
      ivec3: [3, 1],
      ivec4: [4, 1],
      uvec4: [4, 1],
      mat2: [2, 2],
      mat3: [3, 3],
      mat4: [4, 4],
    },
    list = [];
  for (const m of text.matchAll(
    /^\s*(?:flat\s+|smooth\s+|centroid\s+)*(?:out|varying)\s+(?:highp\s+|mediump\s+|lowp\s+)?(\w+)\s+([^;]+);/gm,
  )) {
    const size = sizes[m[1]];
    if (!size) continue;
    for (const part of m[2].split(',')) {
      const n = part.match(/(\w+)\s*(?:\[([^\]]+)\])?/);
      if (n) list.push({ name: n[1], w: size[0], h: size[1] * (n[2] ? Number(Function(`return ${expand(n[2])}`)()) : 1) });
    }
  }
  list.sort((x, y) => y.w - x.w || y.h - x.h);
  const rows = []; // free columns in every row
  for (const v of list) {
    let at = rows.findIndex((_, i) => {
      for (let k = 0; k < v.h; k++) if ((rows[i + k] ?? 4) < v.w) return false;
      return true;
    });
    if (at < 0) at = rows.length;
    for (let k = 0; k < v.h; k++) rows[at + k] = (rows[at + k] ?? 4) - v.w;
  }
  return { rows: rows.length, alone: list.reduce((n, v) => n + v.h, 0), names: list.map((v) => v.name) };
}

if (process.argv[1]?.endsWith('limits.mjs')) {
  const free = a.now ? () => {} : await place(),
    browser = await chromium.launch();
  let bad = 0;
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 500 }, deviceScaleFactor: 0.3 });
    await page.goto(
      `${a.base || process.env.HARNESS || 'http://localhost:5210'}/?guest=Aiko&walk=off&debug=1&quality=${a.quality || 'high'}&time=2026-12-31T20:00:00-05:00`,
      { waitUntil: 'load', timeout: 120000 },
    );
    await page.evaluate(
      () =>
        new Promise((res) => {
          const go = () => (window.ctx?.entered ? res() : setTimeout(go, 200));
          go();
          setTimeout(res, 170000);
        }),
    );
    await page.waitForTimeout(4000);
    const found = await page.evaluate(() => {
      const r = window.ctx.engine.renderer,
        gl = r.getContext(),
        cells = {
          [gl.FLOAT]: 1,
          [gl.FLOAT_VEC2]: 1,
          [gl.FLOAT_VEC3]: 1,
          [gl.FLOAT_VEC4]: 1,
          [gl.INT]: 1,
          [gl.BOOL]: 1,
          [gl.FLOAT_MAT2]: 2,
          [gl.FLOAT_MAT3]: 3,
          [gl.FLOAT_MAT4]: 4,
        };
      const samplers = new Set([
        gl.SAMPLER_2D,
        gl.SAMPLER_3D,
        gl.SAMPLER_CUBE,
        gl.SAMPLER_2D_SHADOW,
        gl.SAMPLER_2D_ARRAY,
        gl.SAMPLER_2D_ARRAY_SHADOW,
        gl.SAMPLER_CUBE_SHADOW,
        gl.INT_SAMPLER_2D,
        gl.UNSIGNED_INT_SAMPLER_2D,
      ]);
      return r.info.programs.map((p) => {
        const g = p.program,
          shaders = gl.getAttachedShaders(g) ?? [],
          src = (t) => gl.getShaderSource(shaders.find((s) => gl.getShaderParameter(s, gl.SHADER_TYPE) === t) ?? null) ?? '',
          vs = src(gl.VERTEX_SHADER),
          fs = src(gl.FRAGMENT_SHADER),
          uniforms = [];
        for (let i = 0; i < gl.getProgramParameter(g, gl.ACTIVE_UNIFORMS); i++) {
          const u = gl.getActiveUniform(g, i);
          uniforms.push({
            name: u.name.replace(/\[0\]$/, ''),
            size: u.size,
            cells: samplers.has(u.type) ? 0 : (cells[u.type] ?? 1),
            sampler: samplers.has(u.type),
          });
        }
        let attributes = 0;
        for (let i = 0; i < gl.getProgramParameter(g, gl.ACTIVE_ATTRIBUTES); i++) attributes += cells[gl.getActiveAttrib(g, i).type] ?? 1;
        return {
          name: p.name,
          type: p.type,
          key: String(p.cacheKey).slice(0, 60),
          vs,
          fs,
          uniforms,
          attributes,
          linked: gl.getProgramParameter(g, gl.LINK_STATUS),
        };
      });
    });
    const broken = found.filter((p) => !p.linked);
    for (const p of broken) console.log(`does not link: ${p.name || p.type || p.key}`);
    const rows = found
      .filter((p) => p.vs)
      .map((p) => {
        const vs = preprocess(p.vs).text,
          fs = preprocess(p.fs).text,
          used = (text, u) => new RegExp(`\\b${u.name.split(/[.[]/)[0]}\\b`, 'g').exec(text.replace(/^\s*uniform[^;]*;/gm, '')) !== null,
          v = varyings(p.vs);
        const sum = (text) => p.uniforms.filter((u) => !u.sampler && used(text, u)).reduce((n, u) => n + u.cells * u.size, 0),
          sam = (text) => p.uniforms.filter((u) => u.sampler && used(text, u)).reduce((n, u) => n + u.size, 0);
        return {
          name: p.name || p.type || p.key,
          attributes: p.attributes,
          vertexUniforms: sum(vs),
          fragmentUniforms: sum(fs),
          varyings: v.rows,
          alone: v.alone,
          fragmentSamplers: sam(fs),
          vertexSamplers: sam(vs),
          allSamplers: sam(fs) + sam(vs),
          lines: fs.split('\n').filter((l) => l.trim()).length,
        };
      });
    const show = (r) =>
      `${String(r.name).slice(0, 30).padEnd(31)}${[r.attributes, r.vertexUniforms, r.fragmentUniforms, r.varyings, r.alone, r.vertexSamplers, r.fragmentSamplers, r.allSamplers, r.lines].map((n) => String(n).padStart(8)).join('')}`;
    console.log(
      `${rows.length} programs. Guaranteed: ${Object.entries(MIN)
        .map(([k, n]) => `${k} ${n}`)
        .join(
          ', ',
        )}\n${'program'.padEnd(31)}${['attrib', 'v.unif', 'f.unif', 'varying', '(alone)', 'v.samp', 'f.samp', 'samplers', 'lines'].map((s) => s.padStart(8)).join('')}`,
    );
    const over = (r) => Object.keys(MIN).filter((k) => r[k] > MIN[k]);
    rows.sort((x, y) => over(y).length - over(x).length || y.fragmentSamplers - x.fragmentSamplers || y.varyings - x.varyings);
    bad += broken.length;
    for (const r of a.all ? rows : rows.slice(0, 16)) {
      const o = over(r);
      if (o.length) bad++;
      console.log(show(r) + (o.length ? `  <-- too much: ${o.join(', ')}` : ''));
    }
    for (const k of Object.keys(MIN))
      if (rows[0]?.[k] != null) {
        const top = rows.reduce((m, r) => (r[k] > m[k] ? r : m));
        console.log(`most ${k}: ${top[k]} of ${MIN[k]} (${top.name})`);
      }
  } finally {
    await browser.close();
    free();
  }
  if (bad) {
    console.log(`${bad} programs do not link, or need more than the standard guarantees.`);
    process.exit(1);
  }
}
