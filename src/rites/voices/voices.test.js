import test from 'node:test';
import assert from 'node:assert/strict';
import { Clock, fromWall } from '../../core/clock.js';
import { CATALOG } from '../../eggs/catalog.js';
import rotaSystem from '../rota.system.js';
import voicesSystem from '../voices.system.js';
import * as lines from './lines.js';

// The manners of the globe, without a browser: who speaks, and when.      node --test src/rites/voices/voices.test.js
const DAY = 864e5;
const bus = () => {
  const on = {};
  return {
    on: (e, f) => {
      (on[e] ||= new Set()).add(f);
      return () => on[e].delete(f);
    },
    emit: (e, o) => {
      for (const f of on[e] || []) f(o);
    },
  };
};
const book = () => {
  const map = new Map();
  return { map, get: (k, f = null) => map.get(k) ?? f, set: (k, v) => map.set(k, structuredClone(v)) };
};

/** One visit, a quarter of a second at a time. Returns what was said: [seconds, text, who]. */
function visit(memory, at, o = {}) {
  const {
    minutes = 10,
    streak = 1,
    count = 2,
    firstToday = true,
    name = 'Riley',
    mine = true,
    ballot = null,
    shakes = [],
    ceremony = [1e9, 0],
    walk = [-1, -1],
    slip = [-1, -1],
    rewards = { fresh: [], left: 9 },
  } = o;
  let s = 0;
  const keep = [globalThis.performance, globalThis.document],
    b = bus(),
    said = [],
    clock = new Clock({ time: at });
  clock.now = () => at + s * 1000;
  Object.defineProperty(globalThis, 'performance', { value: { now: () => s * 1000 }, configurable: true, writable: true });
  globalThis.document = { activeElement: null, hidden: false };
  const within = ([from, to]) => s >= from && s < to,
    hour = () => clock.hours();
  const ctx = {
    bus: b,
    clock,
    memory,
    rewards,
    flags: { params: new URLSearchParams() },
    sky: {
      get sunAlt() {
        return hour() < 8 || hour() > 18 ? -20 : 15;
      },
      state: { fullMoon: false, moon: { alt: 0 } },
    },
    weather: { kind: 'calm' },
    dome: { use: 'hockey' },
    eggs: { catalog: CATALOG, found: new Set() },
    owner: { firstName: mine ? name : 'Sam', mine },
    visitor: { firstName: name },
    me: { visitor: { friends: 0 }, ballot },
    visits: mine ? { count, streak, firstToday } : undefined,
    rig: {},
    systems: { vote: { voters: 41 } },
    ui: {
      get panel() {
        return within(slip) ? 'vote' : null;
      },
    },
    shaker: { total: 3 },
    ceremony: {
      get busy() {
        return within(ceremony);
      },
    },
    walk: {
      get busy() {
        return within(walk);
      },
    },
    rota: {
      is(id) {
        return this.tonight === id;
      },
    },
    say(text, { who }) {
      said.push([s, text, who]);
      assert.ok(!this.ceremony.busy && !this.walk.busy && !this.ui.panel, `during a ceremony, a walk or over a slip: ${text}`);
      b.emit('say', { text, kind: 'say', who });
    },
  };
  try {
    const rota = rotaSystem.init(ctx),
      live = voicesSystem.init(ctx);
    ctx.entered = true;
    b.emit('entered');
    for (; s < minutes * 60; s += 0.25) {
      if (shakes.includes(s)) b.emit('shake', { strength: 1 });
      rota.update(0.25);
      live.update(0.25);
    }
    live.dispose();
  } finally {
    Object.defineProperty(globalThis, 'performance', { value: keep[0], configurable: true, writable: true });
    globalThis.document = keep[1];
  }
  return said;
}

test('never more than one line in forty seconds, never the same twice in a week, never over a ceremony', () => {
  const memory = book(),
    told = new Map();
  for (let d = 0; d < 45; d++) {
    const said = visit(memory, fromWall(2026, 12, 10, 9) + d * DAY + ((d * 5) % 14) * 36e5, {
      minutes: 14,
      streak: (d % 9) + 1,
      count: d + 1,
      shakes: [90, 300],
      ceremony: [200, 260],
      walk: [400, 520],
      slip: [560, 600],
    });
    assert.ok(said.length >= 2, 'somebody says something');
    assert.ok(said.length <= 9, `${said.length} lines in fourteen minutes`);
    said.forEach(([s, text], i) => {
      if (i) assert.ok(s - said[i - 1][0] >= 40, `${text} came ${s - said[i - 1][0]} s after the last`);
      assert.ok(!/[{}]|undefined|null|NaN/.test(text), text);
      const last = told.get(text);
      assert.ok(last == null || d - last >= 6, `heard ${d - last} days ago: ${text}`);
      told.set(text, d);
    });
  }
  assert.ok([...told.keys()].filter((t) => t.includes('Riley')).length > told.size / 3, 'often enough by name');
});

test('the days that are left to vote are counted, and nobody who has voted is asked again', () => {
  const asks = (y, m, d, h, o) =>
    visit(book(), fromWall(y, m, d, h), { minutes: 20, ...o }).filter(([, t]) =>
      /left to vote|room in here|for the ballots|Yours would fit/.test(t),
    );
  assert.match(asks(2026, 12, 20, 10)[0][1], /^Eleven days left to vote/);
  assert.match(asks(2026, 12, 25, 10)[0][1], /Six days/);
  assert.match(asks(2026, 12, 28, 10)[0][1], /^Three more days/);
  assert.match(asks(2026, 12, 30, 10)[0][1], /^Tomorrow at midnight/);
  assert.match(asks(2026, 12, 31, 10)[0][1], /^Today is the last day/);
  assert.equal(asks(2027, 1, 2, 10).length, 0);
  assert.equal(asks(2026, 12, 28, 10, { ballot: { number: 42 } }).length, 0);
});

test('a word about whoever is out tonight, once a night and only after dark', () => {
  const memory = book(),
    hints = ['very large skates', 'ice on the plaza for weight', 'let the dog out', 'size of a pancake', 'practising with a rope', 'rope is going round', 'our lights on tonight', 'on a ladder', 'cousins of mine', 'Choir practice', 'large and round', 'basket and no wings'], // prettier-ignore
    heard = (d, h, o) => visit(memory, fromWall(2026, 12, d, h), o).filter(([, t]) => hints.some((x) => t.includes(x)));
  assert.equal(heard(22, 14).length, 0, 'nothing by day');
  let was = '';
  for (let d = 22; d < 30; d++) {
    const now = heard(d, 21);
    assert.equal(now.length, 1, `December ${d}`);
    assert.notEqual(now[0][1], was);
    was = now[0][1];
    assert.equal(heard(d, 23, { firstToday: false }).length, 0, 'not twice');
  }
});

test('the first word: a name, a friend, a gift that speaks for itself', () => {
  const first = (o, t = fromWall(2026, 11, 20, 9)) => visit(book(), t, { minutes: 1, ...o })[0]?.[1] ?? '';
  assert.match(first({ count: 1 }), /^Welcome to Calgary, Riley\./);
  assert.match(first({ mine: false }), /^This is Sam’s globe, Riley\./);
  assert.match(first({ mine: false, name: '' }), /^This is Sam’s globe\. /);
  assert.match(first({ streak: 4 }), /Fourth day in a row, Riley\./);
  assert.match(first({}, fromWall(2027, 1, 1, 9)), /Happy New Year, Riley\./);
  assert.equal(first({ rewards: { fresh: ['pin'], left: 1 } }), '', 'the gift is announced by whoever brings it');
});

test('one riddle a visit, and only about what can be found now', () => {
  const memory = book(),
    riddles = CATALOG.map((e) => e.riddle);
  for (let d = 0; d < 20; d++) {
    const said = visit(memory, fromWall(2026, 11, 3 + d, 10), { minutes: 25, ballot: { number: 7 } }),
      told = said.filter(([, t]) => riddles.some((r) => t.includes(r)));
    assert.ok(told.length <= 1);
    for (const [, t] of told)
      assert.doesNotMatch(t, /after dark|two in the morning|last eighty-eight|At midnight the hat|first sunrise/i, t);
  }
});

test('numbers are spoken, and every line fits on the strip', () => {
  assert.equal(lines.inWords(1), 'one');
  assert.equal(lines.inWords(20), 'twenty');
  assert.equal(lines.inWords(42), 'forty-two');
  assert.equal(lines.inWords(1200), '1,200');
  const all = [...lines.GREETINGS.flat(), ...lines.IDLE, ...Object.values(lines.REPLIES).flat()],
    ids = all.map((l) => l[0]);
  assert.equal(new Set(ids).size, ids.length, 'every line has an id of its own');
  assert.ok(all.length >= 80, `${all.length} lines`);
  for (const [, , text] of all) assert.ok(text.length <= 130, `${text.length}: ${text}`);
});
