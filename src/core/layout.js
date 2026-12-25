// The map of the diorama. One place for every position, so parallel authors agree.
//
// Units: the glass has radius 10. The globe never moves in world space: when the visitor turns or shakes it, the camera and the
// room move instead. Scale: a grown person is about 0.42 tall.
//
// We look south-west, as somebody does who stands where the Elbow meets the Bow. World axes: +y up, -z south-west (away from the
// default camera), +z north-east, +x north-west (the right of the picture), -x south-east (its left). So downtown and the ski hill
// lie on the right, the Stampede grounds on the left, the Rockies behind everything, and in the middle of it all the Saddledome.
// What lies between them is drawn together, as on a souvenir plate.

export const R = 10; // outer glass radius, centred on the origin
export const R_IN = 9.72; // inner surface of the glass
export const GROUND = -3.2; // nominal ground level
export const WATER = GROUND - 0.07; // surface of the river (ice sits here too)
export const GROUND_R = Math.sqrt(R_IN * R_IN - GROUND * GROUND); // ~9.18: where ground meets glass

/** The Saddledome. Its roof is a saddle: high at both ends of the local x axis, low at both ends of the local z axis.
 *  r: radius of the ring beam in plan. mid, high, low: heights above GROUND of the middle of the roof and of the ring beam at its highest and lowest.
 *  foot: radius of the glass concourse on the ground. floor: height of the event floor, a little below the street, as in life. */
export const DOME = { x: 0, z: -0.6, h: 0.1, r: 4.15, mid: 2.15, high: 3.25, low: 1.55, foot: 3.8, floor: -0.35 };
const ch = Math.cos(DOME.h),
  sh = Math.sin(DOME.h);
/** Height above GROUND of the saddle, the surface the roof lies on, over the point (x, z) of the map. The ring beam runs where this meets r. */
export function saddleAt(x, z) {
  const dx = x - DOME.x,
    dz = z - DOME.z,
    u = (dx * ch - dz * sh) / DOME.r,
    v = (dx * sh + dz * ch) / DOME.r;
  return DOME.mid + (DOME.high - DOME.mid) * u * u - (DOME.mid - DOME.low) * v * v;
}
/** A point of the ring beam, [x, y, z] in the world. a: angle seen from above, 0 the low side that faces the default camera, growing toward +x. */
export function rimAt(a, out = 0) {
  const r = DOME.r + out,
    s = Math.sin(a),
    c = Math.cos(a),
    x = DOME.x + (s * ch + c * sh) * r,
    z = DOME.z + (c * ch - s * sh) * r;
  return [x, GROUND + DOME.mid + (DOME.high - DOME.mid) * s * s - (DOME.mid - DOME.low) * c * c, z];
}

/** The road round the building: chuckwagons race on it and parades follow it. Nothing may stand on it. half: half its width. */
export const RING = { r: 4.58, half: 0.26 };

/** The rivers: centre lines with half widths, [x, z, half]. The Bow comes in from the right, the Elbow from the left; they meet in front of the
 *  Saddledome, which stands in the water there on its head, and leave the glass at the front. Shore: core/heightfield.js riverField(). */
export const BOW = [
  [9.9, 4.25, 0.45],
  [8.3, 5.05, 0.45],
  [6.5, 5.78, 0.5],
  [4.6, 6.24, 0.68],
  [2.6, 6.5, 0.84],
  [0.6, 6.62, 0.92],
  [-1.0, 6.86, 0.85],
  [-2.15, 7.45, 0.72],
  [-2.72, 8.3, 0.66],
  [-3.0, 9.8, 0.7],
];
export const ELBOW = [
  [-9.9, 3.45, 0.33],
  [-8.2, 4.15, 0.33],
  [-6.7, 5.0, 0.35],
  [-5.1, 5.55, 0.38],
  [-3.4, 6.1, 0.46],
  [-1.6, 6.75, 0.6],
];
/** Where the two meet, and the middle of the open water. */
export const CONFLUENCE = { x: 0.3, z: 6.6 };

// Anchors: x, z on the ground (y comes from the terrain), heading in radians.
// Heading 0 faces +z (toward the default camera); positive turns counter-clockwise seen from above, i.e. rotation.y = heading.
// Local +z is each object's FRONT.
export const ANCHORS = {
  dome: { x: DOME.x, z: DOME.z, h: DOME.h },
  doors: { x: 0.38, z: 3.2, h: 0.1 }, // the doors on the low side
  // the plaza before the doors
  hat: { x: -0.7, z: 4.72, h: 0.06 }, // the great white hat that takes the ballots: 1.0 across, 0.52 tall
  marquee: { x: -2.4, z: 4.45, h: 0.18 }, // the sign with the countdown: 1.5 wide, 1.05 tall
  breakfast: { x: -3.75, z: 3.98, h: 0.38 }, // the chuckwagon with the griddle
  horse: { x: -4.85, z: 3.42, h: 0.6 }, // where the horse waits at the hitching rail
  // left: the Stampede grounds
  wheel: { x: -6.75, z: -1.4, h: 0.22 }, // the Ferris wheel: radius 1.2, top 2.75 above the ground
  midway: { x: -7.6, z: 0.85, h: 0.9 }, // booths and a carousel, radius ~0.9
  fortune: { x: -5.85, z: 0.95, h: 0.75 }, // the fortune-teller's cabinet at the entrance of the midway
  rodeo: { x: -6.5, z: 2.75, h: 0.3 }, // the infield with the chutes, radius ~1.0
  barns: { x: -5.47, z: -3.3, h: 0.15 }, // the wagon barns, where a race begins
  // right: the winter of 1988
  plaza88: { x: 6.55, z: 2.3, h: -0.42 }, // Olympic Plaza: arches, rink and the bricks, radius ~1.15
  bears: { x: 5.0, z: 3.38, h: -0.28 }, // Hidy and Howdy, side by side
  jump: { x: 7.45, z: -2.0, h: -0.3 }, // top of the ski jump: the run falls 3.0 toward local +z
  sled: { x: 8.32, z: 0.66, h: -0.5 }, // the last bend of the bobsled track
  // behind the Dome
  tower: { x: -0.1, z: -6.42, h: 0.05 }, // the Calgary Tower: 5.4 tall, seen in the dip of the saddle
  downtown: { x: 3.45, z: -5.35, h: -0.3 }, // the middle of the blocks: see DOWNTOWN
  station: { x: -3.05, z: -4.95, h: 0.5 }, // the CTrain stops behind the Dome
  // in front of the river
  peaceBridge: { x: -2.55, z: 7.95, h: -0.1 }, // crosses the Bow where it leaves the glass; its long side faces the camera; 2.8 long
  camp: { x: -5.35, z: 6.6, h: 0.75 }, // the tipis where the rivers meet, radius ~0.9
  mailbox: { x: 1.15, z: 8.12, h: 0.05 }, // where the coyote leaves the letters
  bench: { x: 2.85, z: 7.9, h: 2.9 }, // looks over the water to the Dome
  boat: { x: 6.0, z: 5.72, h: 1.2 }, // a drift boat frozen in at the bank
};

/** Where the blocks of downtown stand, on both sides of the Tower: between two angles and two distances seen from the middle of the Dome (angle 0 straight behind
 *  it, growing toward +x). */
export const DOWNTOWN = { a0: -0.58, a1: 0.98, d0: 5.5, d1: 6.6 };
/** The CTrain: out of a tunnel in the foothills, round the back of the Dome past the Tower and downtown, and into the ski hill. [x, z] */
export const TRACK = [
  [-6.3, -4.75],
  [-5.0, -4.6],
  [-3.6, -4.95],
  [-1.9, -5.62],
  [0, -5.78],
  [1.85, -5.44],
  [3.5, -4.42],
  [4.7, -2.95],
  [5.5, -2.25],
  [6.9, -1.75],
];

/** Centreline of Olympic Way, the paved walk: from the glass past Olympic Plaza to the doors. */
export const WAY = [
  [8.3, 3.62],
  [7.2, 3.9],
  [5.8, 4.28],
  [4.4, 4.6],
  [2.9, 4.72],
  [1.75, 4.7],
  [0.95, 4.45],
  [0.58, 4.0],
  [0.42, 3.45],
];
/** Trodden snow off the paved walk: [x, z] points and half width. */
export const TRAILS = [
  // from the walk past the hat to the Stampede grounds
  { w: 0.17, pts: [[1.35, 4.95], [0.4, 5.22], [-0.8, 5.36], [-2.2, 5.28], [-3.6, 4.85], [-4.75, 4.2], [-5.45, 3.55]] }, // prettier-ignore
  // up through the grounds to the midway and the wheel
  { w: 0.14, pts: [[-5.45, 3.55], [-5.35, 2.5], [-5.6, 1.6], [-6.35, 0.75], [-6.5, 0.0], [-6.6, -0.45]] }, // prettier-ignore
  // over the little footbridge on the Elbow to the camp and the Peace Bridge
  { w: 0.13, pts: [[-5.45, 3.55], [-5.5, 4.7], [-5.42, 5.6], [-5.0, 6.15], [-4.4, 7.0], [-4.05, 7.72]] }, // prettier-ignore
  // and along the front bank
  { w: 0.15, pts: [[-1.05, 8.12], [0.2, 8.3], [1.6, 8.25], [3.0, 7.72], [4.1, 7.35], [5.1, 7.0]] }, // prettier-ignore
];
/** The footbridge over the Elbow, on the third trail: [x, z] of both ends. */
export const FOOTBRIDGE = { from: [-5.5, 4.75], to: [-5.17, 5.96] };

/** Street lamps along Olympic Way and the river, about 0.95 tall. */
export const LAMPS = [
  { x: -1.1, z: 3.55 }, // these two leave the word on the Dome free
  { x: 1.9, z: 3.25 },
  { x: 1.75, z: 5.4 },
  { x: 3.35, z: 4.0 },
  { x: 4.6, z: 5.28 },
  { x: 6.05, z: 3.6 },
  { x: 7.4, z: 4.52 },
  { x: -1.55, z: 5.1 },
  { x: -3.2, z: 5.35 },
  { x: 1.72, z: 7.88 },
  { x: 3.75, z: 7.6 },
];

/** Trees that stand by themselves. The forest at the foot of the mountains is scattered separately (nature/forest.system.js). */
export const SPRUCES = [
  { x: 5.5, z: -0.75, s: 1.15 },
  { x: 5.8, z: 0.2, s: 0.95 },
  { x: 5.35, z: 1.1, s: 0.75 },
  { x: 6.05, z: -3.45, s: 0.85 }, // at the edge of the forest: by the sled run it would hide the finish
  { x: 5.0, z: 7.35, s: 0.8 },
  { x: -5.95, z: -0.15, s: 0.8 },
  { x: -8.5, z: -0.35, s: 1.05 },
  { x: -7.95, z: 2.55, s: 0.8 },
  { x: -6.85, z: 5.55, s: 0.65 },
  { x: -4.15, z: -5.75, s: 0.9 },
  { x: -6.6, z: -2.45, s: 0.7 },
];
/** Balsam poplars, bare in winter, along the water. The first one has the owl's hollow. */
export const POPLARS = [
  { x: 4.35, z: 7.72, s: 1.1 },
  { x: -3.75, z: 7.0, s: 0.9 },
  { x: -0.75, z: 8.65, s: 0.75 }, // this one and the last but one of the lamps leave the word on the Dome free, seen from the desk
  { x: 7.95, z: 4.18, s: 0.7 },
  { x: -8.3, z: 3.25, s: 0.8 },
];

/** The Rockies: a chain along the back of the glass, lowest behind the Dome, so that the mountains hold it as the saddle holds the sky.
 *  Peaks: a (angle seen from above, 0 straight behind, growing toward +x), r (distance from the middle of the globe), h (height above GROUND), w (width), lean (-1..1: which side is the steep one).
 *  pass: the notch in which the sun goes down at the end of December. */
export const ROCKIES = {
  inner: 6.75,
  crest: 8.3,
  pass: { a: 0.14, h: 2.6 },
  peaks: [
    { a: -1.14, r: 8.5, h: 3.3, w: 0.95, lean: 0.2 },
    { a: -0.9, r: 8.35, h: 4.2, w: 1.0, lean: -0.3 },
    { a: -0.63, r: 8.25, h: 5.2, w: 1.3, lean: 0.75 }, // the long tilted table of Mount Rundle
    { a: -0.36, r: 8.4, h: 4.1, w: 0.9, lean: -0.2 },
    { a: -0.13, r: 8.6, h: 3.4, w: 0.8, lean: 0.1 },
    { a: 0.38, r: 8.6, h: 3.6, w: 0.8, lean: 0 },
    { a: 0.57, r: 8.35, h: 4.4, w: 0.72, lean: 0.35 }, // the Three Sisters: Hope,
    { a: 0.74, r: 8.3, h: 4.75, w: 0.74, lean: 0.35 }, // Charity
    { a: 0.92, r: 8.25, h: 5.1, w: 0.8, lean: 0.35 }, // and Faith
    { a: 1.16, r: 8.5, h: 3.4, w: 0.95, lean: -0.2 },
  ],
};

/** How many lamps the ring beam has. Every vote lights one; when all of them burn, more votes make them brighter (docs/ARCHITECTURE.md). */
export const RIM_LAMPS = 188;

/** Default camera: slightly above the horizon, looking over the water at the low side of the saddle. */
export const VIEW = { azimuth: -0.16, elevation: 0.2, target: [0, -0.6, 0] };
