import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Group, PerspectiveCamera, Vector3 } from 'three';
import { Pilot } from '../../core/camera/pilot.js';
import { Fall } from './fall.js';

// The way through the glass, without a browser: the real pilot in a world without obstacles.
const at = [-7.39586, -2.77843, -0.02275], // on the shelf of the prize booth
  FRONT = 0.12,
  K = 10 / 0.06,
  hub = new Vector3(...at),
  noop = () => {};

function world(aspect) {
  const camera = new PerspectiveCamera(40, aspect, 0.05, 100),
    eye = new PerspectiveCamera(),
    roomFrame = new Group();
  eye.matrixAutoUpdate = false;
  const ctx = {
    camera,
    roomFrame,
    calm: false,
    entered: true,
    wobble: new Vector3(),
    view: { inside: true, focus: 1 },
    engine: { W: aspect * 900, H: 900, post: { look: { ripple: { amount: 0 } } } },
    bus: { emit: noop, on: noop },
    rig: {},
    u: { uTime: { value: 0 }, uNight: { value: 0 } },
    sky: { state: null },
    terrain: { heightAt: () => -3.2 },
    colliders: { push: () => false },
    rabbits: { list: [] },
  };
  const pilot = new Pilot(ctx, { ready: false, ground: () => -3.2, clear: () => 9, march: () => Infinity, way: (p, o) => o.set(0, 1, 0) });
  pilot.resize(aspect);
  ctx.rig.pilot = pilot;
  const fall = new Fall(ctx, at, K, FRONT);
  /** One frame, as camera.system.js and globelet.system.js go about it. True if the visitor has passed through the glass. */
  const frame = (dt, parts = 1) => {
    for (let i = 0; i < parts; i++) {
      ctx.u.uTime.value += dt;
      pilot.update(dt);
      camera.fov = (Math.atan(pilot.tan) * 360) / Math.PI;
      ctx.view.inside = pilot.P.length() < 9.95;
      camera.userData.aperture = 1;
      camera.position.copy(pilot.P);
      camera.lookAt(pilot.T.x);
      camera.near = ctx.view.inside ? 0.012 : 1;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld(true);
      roomFrame.quaternion.setFromAxisAngle(camera.up, pilot.az.x);
      fall.update(dt);
    }
    if (!ctx.view.inside) return false;
    const e = eye.matrixWorld.copy(camera.matrixWorld).elements;
    for (let i = 0; i < 3; i++) e[12 + i] = (e[12 + i] - at[i]) * K;
    eye.position.set(e[12], e[13], e[14]);
    eye.quaternion.copy(camera.quaternion);
    if (!fall.diving || fall.over >= fall.s.x || !fall.fills(eye)) return false;
    fall.through(eye);
    return true;
  };
  pilot.adopt({ T: hub.clone(), az: FRONT, el: 0.16, d: 0.33, tan: pilot.lens.near, side: 'in' });
  pilot.P.copy(hub).addScaledVector(pilot.dir, 0.33);
  pilot.anchor = hub.clone();
  for (let i = 0; i < 5; i++) frame(1 / 60);
  return { ctx, camera, eye, pilot, fall, frame };
}

test('nobody sees the change of place: same view, same speed', () => {
  for (const aspect of [390 / 844, 1.6, 2.3]) {
    const { ctx, camera, eye, pilot, fall, frame } = world(aspect);
    let through = false;
    for (let i = 0; i < 400 && !through; i++) {
      pilot.zoom(-2 / 60);
      through = frame(1 / 60);
    }
    assert.ok(through, 'it is a way through');
    const { fov } = camera,
      before = eye.position.length(),
      last = fall.coast;
    frame(1e-5);
    assert.ok(!ctx.view.inside);
    assert.ok(camera.position.distanceTo(eye.position) < 0.01);
    assert.ok(camera.quaternion.angleTo(eye.quaternion) < 1e-3);
    assert.ok(Math.abs(camera.fov - fov) < 0.02);
    frame(1 / 60);
    const v = Math.log(before / camera.position.length()) * 60;
    assert.ok(v > last * 0.5 && v < last * 2, `it goes on falling: ${v.toFixed(2)} of ${last.toFixed(2)}`);
  }
});

test('one can fall inward for ever, on slow machines too', () => {
  for (const [dt, parts] of [
    [1 / 60, 1],
    [0.067, 1],
    [0.067, 4],
  ]) {
    const { pilot, fall, frame } = world(390 / 844);
    let t = 0;
    while (t < 40 && fall.count < 5) {
      pilot.zoom(-2 * dt * parts);
      frame(dt, parts);
      t += dt * parts;
    }
    assert.equal(fall.count, 5, `${dt.toFixed(3)} x ${parts}`);
  }
});

test('whoever turns back is let go', () => {
  const { camera, pilot, fall, frame } = world(1.6);
  for (let i = 0; i < 20; i++) {
    pilot.zoom(-0.02);
    frame(1 / 60);
  }
  assert.ok(fall.diving);
  const near = camera.position.distanceTo(hub);
  for (let i = 0; i < 90; i++) {
    pilot.zoom(0.03);
    frame(1 / 60);
  }
  assert.ok(!fall.diving && fall.count === 0);
  assert.ok(camera.position.distanceTo(hub) > near * 2);
});
