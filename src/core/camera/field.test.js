import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4, Vector3 } from 'three';
import { GROUND } from '../layout.js';
import { Colliders } from '../colliders.js';
import { Field } from './field.js';
import { CAP, H, LOW, N, fill } from './fieldwork.js';

// A booth in the camera's grid: a counter, an awning whose fringe hangs over it, a back wall, two sides and a roof. The opening is as high as that of the prize booth.
const COUNTER = 0.21,
  FRINGE = 0.42,
  EAVE = 0.55,
  FRONT = 0.26,
  BACK = -0.5,
  WIDE = 0.8;

/** Two triangles between four corners, heights above the ground. */
const sheet = (one, ...corners) => ({
  pos: Float32Array.from(corners.flatMap(([x, y, z]) => [x, y + GROUND, z])),
  idx: Uint32Array.of(0, 1, 2, 0, 2, 3),
  count: 1,
  matrices: null,
  one: one.elements,
  top: GROUND + EAVE,
});

async function booth(gaps = [], h = 0) {
  const one = new Matrix4().makeRotationY(h),
    land = new Float32Array((N + 1) ** 2).fill(GROUND),
    across = (y0, y1, z) => sheet(one, [-WIDE, y0, z], [WIDE, y0, z], [WIDE, y1, z], [-WIDE, y1, z]),
    along = (x) => sheet(one, [x, 0, FRONT], [x, 0, BACK], [x, EAVE, BACK], [x, EAVE, FRONT]),
    roof = sheet(one, [-WIDE, EAVE, FRONT], [WIDE, EAVE, FRONT], [WIDE, EAVE, BACK], [-WIDE, EAVE, BACK]),
    soups = [across(0, COUNTER, FRONT), across(FRINGE, EAVE, FRONT), across(0, EAVE, BACK), along(-WIDE), along(WIDE), roof],
    { cells, ny } = await fill({ soups, solids: [], gaps, land }),
    field = Object.assign(new Field({ terrain: { heightAt: () => GROUND } }), { land, cells, ny, top: LOW + ny * H + CAP, ready: true });
  /** How far one gets from before the booth, straight on at the height of the shelf. */
  const reach = (x = 0) =>
    field.march(
      new Vector3(x, GROUND + 0.32, 1.5).applyAxisAngle(new Vector3(0, 1, 0), h),
      new Vector3(0, 0, -1).applyAxisAngle(new Vector3(0, 1, 0), h),
    );
  return { field, reach };
}
const hole = (h = 0) => ({
  at: new Vector3(0, GROUND + COUNTER + 0.02, FRONT).applyAxisAngle(new Vector3(0, 1, 0), h).toArray(),
  size: [0.6, 0.4, 0.16],
  h,
});

const ROOM = 1.5, // so far it is to the middle of the booth
  WALL = ROOM - BACK;

test('a fringe over a counter shuts the way in, until somebody names a gap there', async () => {
  const shut = await booth(),
    open = await booth([hole()]);
  assert.ok(shut.reach() < ROOM, `without a gap the camera stops at the counter, after ${shut.reach().toFixed(2)}`);
  assert.equal(shut.field.clear(0, GROUND + 0.32, 0), 0, 'and the booth counts as solid');
  assert.ok(
    open.reach() > WALL - 0.12 && open.reach() < WALL + 0.02,
    `with one it looks as far as the back wall, ${open.reach().toFixed(2)}`,
  );
  assert.ok(open.field.clear(0, GROUND + 0.32, 0) > 0.2, 'and there is air in the booth');
});

test('beside the gap the fringe is as solid as it was, and so is everything outside', async () => {
  const shut = await booth(),
    open = await booth([hole()]);
  assert.ok(open.field.clear(0.6, GROUND + 0.48, FRONT) < 0.05);
  for (const [x, y, z] of [
    [0.7, 0.3, 0.45],
    [0, 0.1, 0.4],
    [0, 0.7, -0.1],
    [-1, 0.3, 0.2],
  ])
    assert.equal(open.field.clear(x, GROUND + y, z), shut.field.clear(x, GROUND + y, z), `at ${x} ${y} ${z}`);
});

test('a gap turns with its booth', async () => {
  for (const h of [0.7, -1.2, 2.4]) {
    assert.ok((await booth([hole(h)], h)).reach() > WALL - 0.12, `turned by ${h}`);
    assert.ok((await booth([{ ...hole(h), at: hole(-h).at }], h)).reach() < ROOM, `turned by ${h}, with the gap elsewhere`);
  }
});

test('a gap without a size is refused, and the camera goes on working', (t) => {
  const said = t.mock.method(console, 'error', () => {}),
    c = new Colliders();
  c.gap({ at: [0, 0, 0] });
  c.gap({ at: [0, 0, 0], size: [1, NaN, 1] });
  c.gap({ at: [0, 0, 0], size: [1, 1, 1], h: 0 });
  assert.equal(c.gaps.length, 1);
  assert.equal(said.mock.callCount(), 2);
});
