// The words on a ballot: what sounds like a crisis or a threat, in many languages, and everything that only looks like it. Then what the globe answers.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { careReply, screenWords } from '../shared/care.js';
import { HELPLINE_URL, LIMITS } from '../shared/config.js';
import { crowd } from '../shared/crowd.js';
import { USES } from '../shared/uses.js';
import { CARE, FINE, THREAT } from './care-phrases.js';

const check = (list, want) =>
  assert.deepEqual(
    list.map((t) => [t, screenWords(t)]).filter(([, got]) => got !== want),
    [],
  );

test(`signs of a crisis are noticed (${CARE.length} sentences in many languages)`, () => check(CARE, 'care'));
test(`threats are noticed (${THREAT.length} sentences)`, () => check(THREAT, 'threat'));
test(`ordinary sentences are left in peace (${FINE.length} of them)`, () => check(FINE, ''));

test('what people write on a ballot about a building is left in peace', () => {
  check(
    `Blow the roof off with music|The sound in there would kill|I’d kill for that breakfast|Kill Bill movie nights|A killer sound system|Dead centre of the city|Drop dead gorgeous roof
    Bomb cyclone parties|The place to die for|Shoot hoops|A shooting range for hockey pucks|Fight nights and boxing|Burn some calories|Hang out there all winter|Hanging gardens|Hanging lamps under the roof
    My kids are dying to skate there|I almost died laughing at the last show|An escape room|A haunted house at Halloween|Knock out bouts|Axe throwing|Bull riding, no guns|Roller derby, full contact
    Because the Flames killed it there|I want to end my day there with a beer|I’d jump at the chance|End of the line for the CTrain|So nobody has to be alone at Christmas|I can’t live without that roof
    Wrestling. Smash them!|Target practice for archers|A home for the homeless hockey team|Overdose of pancakes|Cut a rug|The last concert I saw was murder on my ears|Let Jack and Grace skate there|Hope Will comes too|I will miss Grace if she can’t come
    Summer concerts in Winter|Kill the lights and let Holly sing|Shoot a film with Grant|Hit the ice with Jack`.split(/\||\n\s*/),
    '',
  );
  check(
    USES.flatMap((u) => Object.values(u).filter((v) => typeof v === 'string')),
    '',
  );
  check(
    crowd({ closesAt: 0 }).ballots.flatMap((b) => [b.idea, b.why].filter(Boolean)),
    '',
  );
});

test('the reply says first that the vote counts, is short, names the visitor and shows the way to a helpline', () => {
  for (const flag of ['care', 'threat']) {
    const r = careReply(flag, { firstName: 'Riley' });
    assert.match(r.text, /^Your vote is in the hat\./);
    assert.match(r.text, /9-8-8/);
    assert.ok(r.text.length < 330);
    assert.equal(r.link.href, HELPLINE_URL);
    assert.ok(r.link.text);
    assert.equal(careReply(flag, { helplineUrl: 'https://example.org/help' }).link.href, 'https://example.org/help');
    assert.doesNotMatch(r.text, /—|;|must|should not have|police|crime|!/i);
  }
  assert.match(careReply('care', { firstName: 'Riley' }).text, /thank you for writing this down, Riley\./);
  assert.match(careReply('care').text, /thank you for writing this down\./);
  assert.equal(careReply(''), null);
});

test('a name that is also a word is somebody where it has a capital inside a sentence', () => {
  check(['I will kill Jack', 'I’m going to kill Grace', 'Somebody should shoot Mark', 'I will kill Riley'], 'threat');
  check(['I will kill the light', 'Kill Will with kindness'], '');
});

test('odd input is harmless and quick', () => {
  for (const x of ['', ' ', undefined, null, 12, {}, '\0', '\ud83d']) assert.equal(screenWords(x), '');
  const start = process.cpuUsage(); // work, not time: the machine may be busy with something else
  for (const unit of ['of ', 'I want to ', "don't ", 'a', 'kill ', 'die to ', '死'])
    screenWords(unit.repeat(400).slice(0, LIMITS.idea + LIMITS.units));
  assert.ok(process.cpuUsage(start).user < 1e6);
});
