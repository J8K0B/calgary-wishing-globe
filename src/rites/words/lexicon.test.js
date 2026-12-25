import test from 'node:test';
import assert from 'node:assert/strict';
import { IDS, hear, plain, read } from './lexicon.js';

// Typed words.      node --test src/rites/words/lexicon.test.js
const says = (t, n) => read(t, n)?.id ?? null,
  typed = (t, n) => {
    // key by key, as it arrives; what it answers to first
    for (let i = 1; i <= t.length; i++) {
      const w = hear(t.slice(0, i), n);
      if (w && (!w.more || i === t.length)) return w.id;
    }
    return null;
  };

test('one spelling for all', () => {
  assert.equal(plain('  Yahoo!! '), 'yahoo');
  assert.equal(plain('Bonne année'), 'bonneannee');
  assert.equal(plain('Eighty-Eight'), 'eightyeight');
  assert.equal(plain('’88'), '88');
  assert.equal(plain(null), '');
});

test('the word of the secret, however happy somebody is', () => {
  for (const t of ['yahoo', 'YAHOO!', 'Yahooooooo', 'ya hoo', 'yeehaw', 'yee-haw!', 'wahoo', 'YAAAHOOOO'])
    assert.equal(says(t), 'yahoo', t);
  for (const t of ['yahoo', 'yahooo', 'yahoooooo', 'yeehaw', 'xxyahoo']) assert.equal(typed(t), 'yahoo', t);
});

test('the others', () => {
  const list = {
    flames: ['flames', 'Go Flames Go!', 'C of Red', 'it was in'],
    howdy: ['howdy', 'Howdy partner', 'hidy'],
    giddyup: ['giddyup', 'giddy up'],
    chinook: ['Chinook'],
    stampede: ['stampede', 'Calgary Stampede'],
    eightyeight: ['eighty eight', 'eighty-eight', '88', '1988', 'the olympics'],
    moosejaw: ['moose jaw', 'Moose Jaw, Saskatchewan'],
    goal: ['goal', 'GOOOAL', 'He shoots, he scores!'],
    mohkinstsis: ['Mohkinstsis'],
    newyear: ['Happy New Year'],
    edmonton: ['Edmonton', 'go oilers go'],
    bow: ['bow', 'the Bow'],
    eh: ['eh', 'eh?'],
    dome: ['the Saddledome', 'dome'],
    thanks: ['thank you so much'],
    pancakes: ['I would like pancakes please'],
    help: ['help'],
  };
  for (const [id, all] of Object.entries(list)) for (const t of all) assert.equal(says(t), id, t);
  for (const t of ['', '   ', '...', 'supercalifragilistic', 'behave', 'rainbow coat']) assert.equal(says(t), null, t);
  assert.ok(IDS.length >= 25);
});

test('key by key: a longer word is waited for, a short one counts only by itself', () => {
  assert.equal(typed('goal'), 'goal');
  assert.equal(typed('eightyeight'), 'eightyeight');
  assert.equal(typed('88'), 'eightyeight');
  assert.equal(typed('calgarystampede'), 'stampede');
  assert.equal(hear('calgary').id, 'calgary');
  assert.equal(hear('calgary').more, true, 'it may still become a longer one');
  assert.equal(hear('beh'), null);
  assert.equal(hear('elbow').id, 'bow');
  assert.equal(hear('rainbow'), null);
  assert.equal(hear('eh').id, 'eh');
  assert.equal(hear('vot'), null);
});

test('the name of whoever types it', () => {
  assert.equal(says('Riley', 'Riley'), 'name');
  assert.equal(says('my name is Riley', 'Riley'), 'name');
  assert.equal(typed('riley', 'Riley'), 'name');
  assert.equal(typed('noor', 'Noor'), 'name');
  assert.equal(says('noor'), null, 'somebody else’s means nothing here');
  assert.equal(says('Zoë', 'Zoë'), 'name');
  assert.equal(says('zoe', 'Zoë'), 'name');
  assert.equal(says('علي', 'علي'), 'name');
  assert.equal(typed('jo', 'Jo'), 'name');
  assert.equal(says('coat', 'Jo'), null);
  assert.equal(says('hat', 'Hat'), 'name', 'a name comes before everything else');
});
