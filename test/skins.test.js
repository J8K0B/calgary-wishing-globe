// A puppet's program holds only the substances its maker lists (`wears`, src/world/creatures/lib/skin.js). One that is forgotten there would be drawn as plain
// paper, and nobody would be told. So whatever a creature's file and its models mention as a `kind` has to stand in one of the lists of that file.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const src = new URL('../src/', import.meta.url),
  read = (url) => readFileSync(url, 'utf8'),
  LIB = new URL('world/creatures/lib/', src).href;
/** Substances that something in these files wears under a coat of its own, and not from the family of skin.js: { 'world/creatures/trout.system.js': ['earth'] } */
const ELSEWHERE = {};

/** The names skin.js knows. `paint` is what everything else is drawn as, so nobody has to list it. */
const COATS = new Set(
  [.../^const COATS = \{$([\s\S]*?)^\};$/m.exec(read(new URL('skin.js', LIB)))[1].matchAll(/^ {2}(\w+): \[/gm)].map((m) => m[1]),
);
const isTailor = (code) => /\bpuppetSkin\(/.test(code) && !/export function puppetSkin/.test(code);
/** This file and what it takes from beside it: its models. What makes a skin of its own answers for itself, and lib/ belongs to everybody. */
function family(url, seen = new Map()) {
  if (seen.has(url.href)) return seen;
  const code = read(url);
  if (seen.size && isTailor(code)) return seen;
  seen.set(url.href, code);
  for (const [, from] of code.matchAll(/(?:^|\n)(?:import|export)\b[^'"]*from '(\.[^']+)'/g)) {
    const next = new URL(from, url);
    if (next.href.includes('/world/creatures/') && !next.href.startsWith(LIB) && existsSync(next)) family(next, seen);
  }
  return seen;
}
/** Lists of nothing but substances, whatever they are called. */
const listsIn = (code) =>
  [...code.matchAll(/\[((?:\s*'\w+'\s*,?)+)\]/g)]
    .map((m) => [...m[1].matchAll(/'(\w+)'/g)].map((x) => x[1]))
    .filter((list) => list.every((n) => COATS.has(n)))
    .flat();
const kindsIn = (code) => [...code.matchAll(/\bkind: '(\w+)'/g)].map((m) => m[1]);
/** What a creature needs and does not list. */
const forgotten = (codes, own, but = []) => {
  const wears = new Set(listsIn(own));
  return [...new Set(codes.flatMap(kindsIn))].filter((k) => k !== 'paint' && !wears.has(k) && !but.includes(k));
};

test('every puppet lists what it is made of', () => {
  assert.ok(COATS.has('fur') && COATS.has('ice') && COATS.size > 8, 'the family of substances was found');
  const files = readdirSync(src, { recursive: true })
    .map((f) => f.replaceAll('\\', '/'))
    .filter((f) => /\.js$/.test(f) && isTailor(read(new URL(f, src))));
  for (const f of files) {
    const url = new URL(f, src),
      codes = [...family(url).values()];
    assert.ok(listsIn(codes[0]).length, `${f}: a list was found`);
    assert.deepEqual(forgotten(codes, codes[0], ELSEWHERE[f]), [], `${f} forgets what it is made of (${fileURLToPath(url)})`);
  }
});

test('and this would be noticed', () => {
  const own = "puppetSkin(ctx, looks, { wears: ['fur', 'ice'] })",
    model = "k.ball(1, { kind: 'fur' }); k.ball(.1, { kind: 'ice' }); k.box(1, 1, 1, { kind: 'cloth' })";
  assert.deepEqual(forgotten([own, model], own), ['cloth']);
  assert.deepEqual(forgotten([own, model], own.replace("'ice'", "'ice', 'cloth'")), []);
});
