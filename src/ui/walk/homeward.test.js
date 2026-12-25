import test from 'node:test';
import assert from 'node:assert/strict';
import { byId } from '../../eggs/catalog.js';
import { NEW_YEAR, lasts } from './stops.js';
import { KEY, comeBack, noWords } from './homeward.js';

test('the music box is a stop without a brand, and stays long enough to be wound and read', () => {
  assert.equal(byId[KEY.id], undefined);
  for (const turned of [false, true]) {
    const words = comeBack({ turned, later: NEW_YEAR.stops.length }).split(/\s+/).length,
      seconds = lasts(KEY, words, 0);
    assert.ok(seconds >= 15 && seconds <= 20, `${seconds} s`);
  }
});

test('it asks to come back at New Year, and once that has come, tomorrow', () => {
  assert.match(comeBack({ later: 3 }), /Come back at New Year, when the hat goes round\. Three more brands are waiting for you there\.$/);
  assert.match(comeBack({ later: 1 }), /One more brand is waiting/);
  assert.doesNotMatch(comeBack({ later: 0 }), /brand/);
  assert.match(comeBack({ turned: true, later: 3 }), /Come back tomorrow\./);
  assert.doesNotMatch(comeBack({ turned: true, later: 3 }), /New Year|brand/);
});

test('the hat check: its tag, or where to look for it, but never made up and never repeated in a sentence', () => {
  const code = 'maple-otter-lantern';
  assert.equal(noWords({ code }), '');
  assert.match(noWords({}), /does not hold the three words.*under More, Settings\.$/);
  assert.match(noWords({ guest: true }), /guest/);
  for (const o of [{ code }, { code, guest: true }, {}]) assert.doesNotMatch(noWords(o), /maple|otter|lantern/);
});
