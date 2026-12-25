import { Matrix4, Vector3 } from 'three';
import { compose } from '../../core/kit.js';
import { ANCHORS } from '../../core/layout.js';
import * as midway from '../../world/stampede/midway.js';

// Where the little globe stands: on the shelf of the prize booth, in the middle, between the bears and the other globes. The booth leaves that place
// free and says where it is (stampede/midway.piece.js, api.prize).
const {
  PRIZE = { w: 0.58, d: 0.36, shelf: 0.292, r: 0.07, at: [0.045, 0.3775, -0.088] },
  COUNTER = 0.2,
  EAVE = 0.505,
  RIDGE = 0.655,
} = midway;

/** Its glass has this radius. The foot of the big globe is a little wider than the glass, and all of it has to find room on the shelf. */
export const SIZE = 0.06;
/** How high the middle of the glass stands above whatever the globe stands on, in radii: as on the desk. */
export const TALL = 0.8095;
/** The little stand of felt and wood that lifts it out of the row: radius and height. */
export const STAND = { r: 0.073, h: 0.011 };

/** The room in the booth, in its own measure: half its width, half its depth, how far its canvas reaches to the front, the edge of the counter, the eaves, and the ridge of the roof. */
export const ROOM = {
  wide: PRIZE.w / 2 - 0.006,
  deep: PRIZE.d / 2,
  cloth: PRIZE.d * 0.17,
  sill: COUNTER + 0.01,
  eave: EAVE,
  ridge: RIDGE - 0.02,
};

/** { id: the piece it belongs to, at: the middle of the glass, r, h: the heading from which the shelf can be seen, shelf: its height, frame: the booth in the world }. */
export function prizeOf(ctx) {
  const prize = ctx.stage.get('midway')?.api.prize;
  if (prize) {
    const { at, h, shelf } = prize,
      frame = compose([0, 0, 0], [0, h, 0], 1, new Matrix4()),
      from = new Vector3(PRIZE.at[0], PRIZE.shelf, PRIZE.at[2]).applyMatrix4(frame);
    frame.setPosition(at[0] - from.x, shelf - from.y, at[2] - from.z);
    return { id: 'midway', at: [at[0], shelf + STAND.h + SIZE * TALL, at[2]], r: SIZE, h, shelf, frame };
  }
  // no booth: then it stands in the snow where the booth would be
  const { x, z, h } = ANCHORS.midway,
    y = ctx.terrain.heightAt(x, z);
  return {
    id: 'midway',
    at: [x, y + STAND.h + SIZE * TALL, z],
    r: SIZE,
    h,
    shelf: y,
    frame: compose([x, y - PRIZE.shelf, z], [0, h, 0], 1, new Matrix4()),
  };
}
