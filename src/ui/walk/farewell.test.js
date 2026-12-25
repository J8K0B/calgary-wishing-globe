import test from 'node:test';
import assert from 'node:assert/strict';
import { byId } from '../../eggs/catalog.js';
import { NEW_YEAR, lasts } from './stops.js';
import { KEY, comeBack, keepWords } from './farewell.js';

test('the music box is a stop without a stamp, and stays long enough to be wound and read', () => {
  assert.equal(byId[KEY.id], undefined);
  const words = comeBack({ later: NEW_YEAR.stops.length }).split(/\s+/).length,
    seconds = lasts(KEY, words, 0);
  assert.ok(seconds >= 15 && seconds <= 20, `${seconds} s`);
});

test('it asks to come back in the New Year, and once that has come, tomorrow', () => {
  assert.equal(
    comeBack({ later: 4 }),
    'Come back in the New Year for more. Then you will learn whether your wish matches with someone else’s, and 4 more stamps are waiting for you.',
  );
  assert.match(comeBack({ later: 1 }), /and 1 more stamp is waiting/);
  assert.doesNotMatch(comeBack({ later: 0 }), /stamp/);
  assert.match(comeBack({ january: true, later: 4 }), /^Come back when the year has turned /);
  assert.equal(
    comeBack({ turned: true, later: 4 }),
    'Come back tomorrow for more. Then you will learn whether your wish matches with someone else’s.',
  );
});

test('the charm: to be written down, or where to look for it, but never made up and never repeated in a sentence', () => {
  const code = 'maple-otter-lantern';
  assert.match(keepWords({ code }), /^Write these three words down\. They bring this globe back on another device/);
  assert.match(keepWords({ code, kind: 'local' }), /back in this browser/);
  assert.match(keepWords({}), /does not hold the three words.*under More, Settings\.$/);
  assert.match(keepWords({ guest: true }), /guest/);
  for (const o of [{ code }, { code, kind: 'local' }, { code, guest: true }, {}]) assert.doesNotMatch(keepWords(o), /maple|otter|lantern/);
});
