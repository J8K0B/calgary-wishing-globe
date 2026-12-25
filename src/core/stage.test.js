import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Vector3 } from 'three';
import { Sight } from './sight.js';
import { Stage } from './stage.js';

/** A stage underway, and an engine that only says what its pictures cost. next(shadows, mirror): one more picture, with these passes or without them. Returns what the stage thinks all but its pieces costs. */
function onTheWay({ rest, shadows, mirror }) {
  const pass = () => ({ calls: 0, triangles: 0, lastTriangles: 0 }),
    passes = { shadow: pass() },
    prepasses = [pass()],
    engine = { stats: { triangles: 0, passes, prepasses } },
    stage = new Stage({ engine });
  stage.rests = () => true; // no pieces, no choice
  stage.aim = { way: {} };
  stage.update(0, 0, null); // before the first picture
  assert.equal(stage.others, 0);
  const run = (p, on, cost) => {
    p.calls = +on;
    p.triangles = on ? cost : 0;
    if (on) p.lastTriangles = cost;
    return p.triangles;
  };
  return (a, b) => {
    engine.pictures = (engine.pictures ?? 0) + 1;
    engine.stats.triangles = rest + run(passes.shadow, a, shadows) + run(prepasses[0], b, mirror);
    stage.update(1 / 30, 0, null);
    return stage.others;
  };
}

test('the pieces leave room for shadows that come only in every twelfth picture', () => {
  const next = onTheWay({ rest: 200e3, shadows: 100e3, mirror: 15e3 });
  for (let i = 0; i < 60; i++) {
    const others = next(i % 12 === 11, i % 2 === 0);
    if (i >= 11) assert.equal(others, 300e3, `picture ${i}`); // the shadows and the mirror are never in the same one
  }
});

test('what runs in every picture is not taken for something that has its turn', () => {
  const next = onTheWay({ rest: 200e3, shadows: 100e3, mirror: 15e3 });
  next(true, true);
  for (let i = 0; i < 20; i++) assert.equal(next(true, i % 2 === 0), 315e3, `picture ${i}`);
});

test('a pass that has stopped is forgotten', () => {
  const next = onTheWay({ rest: 200e3, shadows: 100e3, mirror: 15e3 });
  next(true, true);
  let others = 0;
  for (let i = 0; i < 60; i++) others = next(false, false);
  assert.equal(others, 200e3);
});

/** What the visitor flies to: a piece of 90,000 triangles at its finest, 8,000 in the middle. others: what the rest of the picture costs. Returns the detail it gets. */
function goal({ others, inside, shown = 1 }) {
  const camera = new PerspectiveCamera(40, 1, 0.1, 60);
  camera.position.set(0, 0, 17);
  camera.updateMatrixWorld();
  const form = (n) => ({ index: { count: n * 3 }, drawRange: { start: 0, count: Infinity }, attributes: {}, userData: {} }),
    ball = { center: new Vector3(), radius: 0.5 },
    view = { inside, focus: 17, dist: 17 },
    ctx = { camera, engine: { view, stats: {} }, quality: { s: { triangles: 440e3 } } }, // no more than what the small globe gives to a stage of its own
    stage = new Stage(ctx),
    then = new Sight().look(ctx, camera),
    h = { def: { static: true }, geos: [1e3, 8e3, 90e3].map(form), meshes: [], sphere: ball, parts: [ball], shown };
  stage.pieces.set('hall', h);
  stage.heading = () => ({ piece: h, way: {}, soon: true, then, arrived: 0 });
  stage.others = stage.peak = others;
  stage.choose(camera, 1);
  return h.shown;
}

test('what the visitor flies to has its finest detail before the camera is there, if the frame can bear it', () => {
  assert.equal(goal({ others: 250e3, inside: false }), 2);
});

test('otherwise it waits until the camera is through the glass, and never goes back', () => {
  assert.equal(goal({ others: 340e3, inside: false }), 1);
  assert.equal(goal({ others: 340e3, inside: true }), 2);
  assert.equal(goal({ others: 340e3, inside: false, shown: 2 }), 2);
  assert.equal(goal({ others: 340e3 }), 2); // in the small globe there is nothing to wait for
});
