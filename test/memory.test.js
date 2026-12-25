// What the page remembers for its visitors beside the ballots (src/core/memory.js): in several tabs, for several people, and for looks ahead.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Clock } from '../src/core/clock.js';
import { makeStorage } from './helpers.js';

/** A browser with several tabs: what one of them writes down, the others hear, as `storage` events. */
async function tabs(t) {
  const { Memory } = await import('../src/core/memory.js'),
    storage = makeStorage(),
    heard = [],
    real = [
      ['localStorage', storage],
      [
        'addEventListener',
        (type, f) => {
          if (type === 'storage') heard.push(f);
        },
      ],
    ].map(([key, value]) => {
      const was = Object.getOwnPropertyDescriptor(globalThis, key);
      Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
      return [key, was];
    });
  t.after(() => {
    for (const [key, was] of real)
      if (was) Object.defineProperty(globalThis, key, was);
      else delete globalThis[key];
  });
  // the i-th tab does not hear itself
  const tell = (from, key) =>
    heard.forEach((f, i) => {
      if (i !== from) f({ key, newValue: storage.map.get(key) ?? null });
    });
  return { Memory, storage, heard, tell };
}

test('deleting everything takes what other open tabs have stored along, and nothing is written afterwards', async (t) => {
  const { Memory, storage, heard } = await tabs(t);
  storage.map.set('dome:else', 'not ours');
  const one = new Memory(),
    two = new Memory();
  one.set('cards', 5);
  two.set('ballot:draft', { use: 'own', idea: 'I am in love with my boss' });
  one.clear();
  assert.deepEqual([...storage.map.keys()], ['dome:else']);
  assert.equal(one.get('cards', 0), 0);
  one.add('shakes');
  assert.deepEqual([...storage.map.keys()], ['dome:else'], 'a last shake leaves no trace');
  assert.equal(new Memory().get('ballot:draft'), null);
  for (const f of heard) f({ key: 'dome:mem:/ballot:draft', newValue: null });
  assert.equal(two.get('ballot:draft'), null, 'and the other tab forgets it as well');
});

test('what the browser remembers belongs to the visitor, not to whoever sits down next', async (t) => {
  const { Memory, storage } = await tabs(t),
    ana = new Memory();
  ana.once('hint-move');
  ana.set('muted', true);
  assert.equal(ana.belongs('v_ana'), false, 'a new visitor');
  assert.equal(ana.get('hint-move'), true, 'what she did before she had a name is hers');
  ana.set('card:day', '2026-12-23');
  ana.add('cards', 3);
  assert.ok(
    [...storage.map.keys()].every((k) => k === 'dome:mem:muted' || k.startsWith('dome:mem:v_ana/')),
    [...storage.map.keys()].join(),
  );
  const next = new Memory({ id: 'v_ana' });
  assert.equal(next.get('cards'), 3, 'she is known before the store has answered');
  assert.equal(next.belongs('v_dev'), true, 'but it is Dev who has come');
  assert.deepEqual(
    [next.get('card:day'), next.get('cards', 0), next.once('hint-move'), next.get('muted')],
    [null, 0, true, true],
    'he inherits the settings of the device and nothing else',
  );
  next.add('cards');
  assert.equal(new Memory({ id: 'v_ana' }).get('cards'), 3);
  assert.equal(new Memory({ id: 'v_dev' }).get('cards'), 1);
  storage.map.set('dome:mem:v_ana/magpie', '{broken');
  assert.equal(new Memory({ id: 'v_ana' }).get('cards'), 3, 'one unreadable line does not cost the rest');
});

test('a look ahead with ?time= is remembered apart from the real days', async (t) => {
  const { Memory } = await tabs(t),
    id = 'v_ana',
    real = new Memory({ id });
  real.set('cards', 2);
  real.set('ballot:draft', { use: 'music' });
  const ahead = new Memory({ id, ahead: true });
  assert.equal(ahead.get('cards'), 2, 'it begins with what is');
  ahead.set('letter', true);
  ahead.add('cards');
  ahead.remove('ballot:draft');
  ahead.set('captions', true);
  const again = new Memory({ id, ahead: true });
  assert.deepEqual(
    [again.get('letter'), again.get('cards'), again.get('ballot:draft')],
    [true, 3, null],
    'the next look ahead goes on from there',
  );
  const back = new Memory({ id });
  assert.deepEqual(
    [back.get('letter'), back.get('cards'), back.get('ballot:draft'), back.get('captions')],
    [null, 2, { use: 'music' }, true],
    'and on the real day nothing has happened yet',
  );
});

test('two tabs count the same cards', async (t) => {
  const { Memory, storage, tell } = await tabs(t),
    id = 'v_ana',
    one = new Memory({ id }),
    two = new Memory({ id }),
    key = `dome:mem:${id}/cards`;
  one.add('cards', 5);
  tell(0, key);
  two.add('cards');
  tell(1, key);
  assert.deepEqual([one.get('cards'), two.get('cards'), storage.map.get(key)], [6, 6, '6']);
  storage.map.set('dome:mem:v_dev/cards', '99');
  tell(9, 'dome:mem:v_dev/cards');
  assert.equal(one.get('cards'), 6, 'not those of somebody else');
});

test('days in a row are counted by Calgary’s midnight', async (t) => {
  const { Memory } = await tabs(t),
    memory = new Memory({ id: 'v_ana' }),
    at = (time) => memory.visit(new Clock({ time: Date.parse(time) }));
  assert.deepEqual(at('2026-12-30T23:50:00-06:00'), { count: 1, streak: 1, last: '2026-12-30', days: 1, firstToday: true });
  assert.deepEqual(at('2026-12-31T00:10:00-06:00'), { count: 2, streak: 2, last: '2026-12-31', days: 2, firstToday: true });
  assert.equal(at('2026-12-31T23:59:00-06:00').firstToday, false);
  assert.equal(at('2027-01-01T00:00:00-06:00').streak, 3);
  assert.deepEqual(at('2027-01-03T12:00:00-06:00'), { count: 5, streak: 1, last: '2027-01-03', days: 4, firstToday: true });
});
