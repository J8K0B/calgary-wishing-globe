// The page opens with the library, the core and the paper. The world, the book and the cards are files of their own that come later (vite.config.js). If
// anything that is needed at once lies in one of those, the browser has to fetch all of it before the first picture, and nothing else looks wrong.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import config from '../vite.config.js';

const root = fileURLToPath(new URL('..', import.meta.url)),
  LATE = config.build.rolldownOptions.output.codeSplitting.groups.filter((g) => g.name !== 'three'),
  chunkOf = (file) => LATE.find((g) => g.test.test(file))?.name;
const everything = readdirSync(join(root, 'src'), { recursive: true }).map((f) => join(root, 'src', f));

/** What a file takes in without waiting: its static imports, and the lists it gathers with import.meta.glob(…, { eager: true }). */
function takesIn(file) {
  const code = readFileSync(file, 'utf8').replace(/^\s*\/\/.*$/gm, ''),
    found = [...code.matchAll(/(?:^|\n)\s*(?:import|export)\b(?:[^'"`;()]*?from\s*)?['"](\.[^'"?]+)/g)].map((m) =>
      resolve(dirname(file), m[1]),
    );
  for (const [, pattern] of code.matchAll(/import\.meta\.glob\(\s*'([^']+)'\s*,\s*\{[^}]*eager: true/g)) {
    const [folder, name] = resolve(dirname(file), pattern).split(/[\\/]\*\*[\\/]\*/);
    found.push(...everything.filter((f) => f.startsWith(folder) && f.endsWith(name)));
  }
  return found.filter((f) => f.endsWith('.js') && existsSync(f));
}
/** Everything the page needs before it can begin, and through whom: Map file -> who asked for it. */
function atOnce(entry) {
  const via = new Map([[entry, null]]);
  for (const file of via.keys()) for (const next of takesIn(file)) if (!via.has(next)) via.set(next, file);
  return via;
}

test('the first load does not wait for the world, the book or the cards', () => {
  const via = atOnce(join(root, 'src/main.js'));
  assert.ok(via.size > 40, 'the way through the imports was found');
  const wrong = [...via]
    .filter(([f]) => chunkOf(f))
    .map(([f, by]) => `${relative(root, f)} (chunk "${chunkOf(f)}"), asked for by ${relative(root, by)}`);
  assert.deepEqual(wrong, []);
});

test('the chunks hold what they are named after', () => {
  const at = (f) => chunkOf(join(root, f));
  for (const f of [
    'world/dome/dome.system.js',
    'world/city/train/car.js',
    'eggs/anything.system.js',
    'audio/index.js',
    'rites/vote.system.js',
    'share/image.system.js',
  ])
    assert.equal(at(`src/${f}`), 'world', f);
  for (const f of [
    'world/index.js',
    'world/globe/glass.system.js',
    'world/sky/sky.system.js',
    'world/city/train.models.js',
    'eggs/catalog.js',
    'core/kit.js',
    'ui/gate.js',
  ])
    assert.equal(at(`src/${f}`), undefined, `${f} is there from the beginning, or comes by itself`);
  assert.equal(at('src/ui/book/index.js'), 'book');
  assert.equal(at('src/share/card.js'), 'share');
  assert.equal(at('src\\world\\dome\\dome.system.js'), 'world', 'on Windows too');
});
