import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

// Everything that is said here in one voice: the post, the cards, the gifts, the voices, the words, the name on the roof. Whatever reads like a sentence in
// these files is held against the few rules of that voice.
const SRC = fileURLToPath(new URL('..', import.meta.url)),
  NOT_OURS = /^(vote|changeover)/;
const files = (dir, skip = /^$/) =>
  readdirSync(join(SRC, dir))
    .filter((f) => !skip.test(f) && !f.endsWith('.test.js'))
    .flatMap((f) => (statSync(join(SRC, dir, f)).isDirectory() ? files(join(dir, f)) : f.endsWith('.js') ? [join(dir, f)] : []));
const ALL = [...files('rites', NOT_OURS), ...files('ui/fortune'), ...files('ui/postcard')];

/** The strings of a program, without its comments and without its shaders. Templates count piece by piece. */
function strings(code) {
  const out = [];
  let i = 0,
    last = '';
  const until = (q) => {
    let s = '';
    for (i++; i < code.length && code[i] !== q; i++) {
      if (code[i] === '\\') s += code[++i];
      else s += code[i];
    }
    i++;
    return s;
  };
  const template = () => {
    const glsl = /glsl\s*\*\/\s*$/.test(code.slice(0, i));
    let s = '';
    for (i++; i < code.length && code[i] !== '`'; i++) {
      if (code[i] === '\\') s += code[++i];
      else if (code[i] === '$' && code[i + 1] === '{') {
        let deep = 1;
        i += 2;
        const from = i;
        for (; deep; i++) deep += code[i] === '{' ? 1 : code[i] === '}' ? -1 : 0;
        if (!glsl) out.push(...strings(code.slice(from, i - 1)));
        s += '…';
        i--;
      } else s += code[i];
    }
    i++;
    if (!glsl) out.push(s);
  };
  while (i < code.length) {
    const c = code[i],
      two = code.slice(i, i + 2);
    if (two === '//') i = code.indexOf('\n', i) < 0 ? code.length : code.indexOf('\n', i);
    else if (two === '/*') i = code.indexOf('*/', i) + 2;
    else if (c === "'" || c === '"') out.push(until(c));
    else if (c === '`') template();
    else if (c === '/' && /[(,=:[!&|?{};+\n]/.test(last)) {
      // a regular expression
      for (i++; code[i] !== '/'; i++) {
        if (code[i] === '\\') i++;
        else if (code[i] === '[') while (code[i] !== ']') i += code[i] === '\\' ? 2 : 1;
      }
      i++;
    } else {
      if (!/\s/.test(c) || c === '\n') last = c;
      i++;
    }
  }
  return out;
}
/** Two words in a row that begin like language, and no code in it. */
const language = (s) =>
  /\p{L}{2,}[,.]? \p{L}+/u.test(s) &&
  !/[{}=<>]|^\w+\.\w+|\bsolid\b|\bvec[234]\b|var\(--|rgba?\(|Zilla|^M[\d. ]/.test(s.replace(/\{\w\}/g, ''));
const TEXTS = ALL.flatMap((f) =>
  strings(readFileSync(join(SRC, f), 'utf8'))
    .filter(language)
    .map((s) => [f, s]),
);
const none = (rx, why) => {
  const bad = TEXTS.filter(([, s]) => rx.test(s)).map(([f, s]) => `${f}: ${s}`);
  assert.deepEqual(bad, [], why);
};

test('the test reads what it should read', () => {
  const said = TEXTS.map(([, s]) => s);
  assert.ok(said.length > 330, `${said.length} texts`);
  for (const s of ['Small boots. Good handwriting. No witnesses.', 'A hat for every guest', 'Say a word']) assert.ok(said.includes(s), s);
  assert.deepEqual(strings("a('x y') // it's nothing\n/* 'no' */ b(`one ${c ? 'two' : \"three\"} four`) + /it's/.test(d)"), [
    'x y',
    'two',
    'three',
    'one … four',
  ]);
});

test('short plain sentences', () => {
  none(/—|--|;/, 'no long dashes and no semicolons');
  none(/\p{L}'\p{L}|"/u, 'round quotation marks and apostrophes');
  none(
    /\b(quietly|honestly|leverage|delve|circle back|load-bearing|seamless|elevate|unlock|journey|vibrant|bustling|testament|tapestry)\b/i,
    'words nobody says',
  );
  none(/!.*!.*!/, 'one shout is plenty');
  none(/\bnot (just|only|merely)\b.*\bbut\b/i, 'not this, but that');
});

test('the Dome stands, and it is loved', () => {
  none(
    /demoli|tear(ing)? (it )?down|torn down|farewell|good ?bye|last (season|chance|look|game)\b|before it.s gone|save the dome|(old|aging|ageing|tired|crumbling) (dome|saddledome|arena|barn|building|roof)|(new|replacement|next) (arena|building|dome|home of the flames)|event cent(re|er)|will be missed|while it (still )?stands|\bcloses? (its|the) doors\b/i,
    'no end in sight',
  );
});

test('nothing that belongs to somebody else, and nobody’s machine', () => {
  none(/smithbilt|scotiabank|tim hortons|\bNHL\b|\bIOC\b|coca.?cola|westjet|petro.?canada|molson/i, 'no names of companies');
  none(/\bA\.?I\.?\b|language model|chatbot|benchmark/i, 'nothing about how it was made');
  none(/fuji|shrine|kanji|omikuji|torii|[\u3040-\u30ff\u4e00-\u9fff]/i, 'nothing left over from the other globe');
  none(/snow.?eater|chief(s)?\b|squaw|papoose|war ?paint|peace pipe|regalia/i, 'neighbours, not decoration');
});

test('one coyote, and they do not say more', () => {
  none(/\bcoyote\b[^.]*\b(he|she|his|her|him)\b/i, 'they and them for the coyote');
});
