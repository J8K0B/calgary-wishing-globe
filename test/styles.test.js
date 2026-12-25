import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

// The style sheets share one page, and two of them set their measures and colours on the same element.
const root = new URL('../src/', import.meta.url),
  sheets = readdirSync(root, { recursive: true }).filter((f) => f.endsWith('.css')),
  read = (f) => readFileSync(new URL(f, root), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

test('the painted globe keeps its names out of the way of the interface', () => {
  const own = [...read('core/stand-in.css').matchAll(/:root[^{]*\{([^{}]*)\}/g)].flatMap(([, body]) =>
    [...body.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]),
  );
  assert.ok(own.length > 10);
  for (const name of own) assert.match(name, /^--(globe|room)-/, `${name} would reach into every other style sheet`);
  for (const f of sheets)
    if (f !== 'core/stand-in.css')
      for (const name of new Set(own)) assert.ok(!new RegExp(`${name}(?![\\w-])`).test(read(f)), `${name} is also used in ${f}`);
});

test('every custom property a style sheet asks for is set somewhere, or has something to fall back on', () => {
  const scripts = readdirSync(root, { recursive: true })
      .filter((f) => f.endsWith('.js') && !f.endsWith('.test.js'))
      .map((f) => readFileSync(new URL(f, root), 'utf8'))
      .join('\n'),
    all = sheets.map(read).join('\n');
  const set = new Set([...all.matchAll(/(--[\w-]+)\s*:/g), ...scripts.matchAll(/['"`](--[\w-]+)['"`]/g)].map((m) => m[1]));
  const made = [...scripts.matchAll(/`(--[\w-]+-)\$\{/g)].map((m) => m[1]); // --bite-${side}
  const open = [...all.matchAll(/var\((--[\w-]+)\)/g)]
    .map((m) => m[1])
    .filter((name) => !set.has(name) && !made.some((p) => name.startsWith(p)));
  assert.deepEqual([...new Set(open)], []);
});
