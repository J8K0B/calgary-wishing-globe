import { clamp } from '../core/random.js';

export const dB = (x) => 10 ** (x / 20);
/** A number between two others, whatever comes in: the audio nodes throw at the first NaN, and then the night would be silent. */
export const within = (x, low, high, other) => (Number.isFinite(x) ? Math.min(high, Math.max(low, x)) : other);

// Where a sound is, for an ear that sits in the camera. Plain arithmetic, no nodes.
//
// Real distances would be of no use here: from the desk to the shrine is 46 units, and by the law of the inverse square the bell would be
// gone. So the world is heard as it is seen, through a lens that brings it near: the level falls by about 3 dB for every doubling.
export const ear = { x: 0, y: 0, z: 46, rx: 1, ry: 0, rz: 0, bx: 0, by: 0, bz: 1, r: 46, out: 1 };
/** Read the camera. out: 1 outside the glass, 0 inside, moving between the two while the camera passes through. */
export function listen(camera) {
  const e = camera.matrixWorld.elements;
  if (!Number.isFinite(e[0] + e[8] + e[12] + e[13] + e[14])) return ear; // a camera that is nowhere: listen from where it was
  ear.x = e[12];
  ear.y = e[13];
  ear.z = e[14];
  ear.rx = e[0];
  ear.ry = e[1];
  ear.rz = e[2];
  ear.bx = e[8];
  ear.by = e[9];
  ear.bz = e[10];
  ear.r = Math.hypot(ear.x, ear.y, ear.z);
  const f = clamp((ear.r - 9.2) / 1.7);
  ear.out = f * f * (3 - 2 * f);
  return ear;
}
/** Fills out: { level, cut, pan, far }. at null: in the visitor's hands. cut is the frequency above which the air and the snow have taken the sound away. */
export function place(out, at, carry = 1.5) {
  if (!at) {
    out.level = 1;
    out.cut = 20000;
    out.pan = 0;
    out.far = 0;
    return out;
  }
  const x = at[0] - ear.x,
    y = at[1] - ear.y,
    z = at[2] - ear.z,
    d = Math.hypot(x, y, z),
    side = x * ear.rx + y * ear.ry + z * ear.rz,
    back = x * ear.bx + y * ear.by + z * ear.bz;
  out.level = (1 + d / carry) ** -0.5;
  out.far = 1 - out.level;
  out.pan = clamp((side / Math.hypot(d, 0.35)) * 0.92, -0.92, 0.92); // even a sound at one's ear is heard by the other one
  out.cut = clamp(21000 / (1 + d / (4 + carry * 2)) / (1 + 0.6 * clamp(back / (d + 0.3))), 900, 20000); // what lies behind is a little darker
  return out;
}
/** Which side of the glass: 'globe' (heard through it from outside), 'room' (muffled from inside), 'near' (never muffled, like the glass itself). */
export function sideOf(at) {
  const r = Math.hypot(at[0], at[1], at[2]);
  return r < 9.6 ? 'globe' : r < 10.3 && at[1] > -4.5 ? 'near' : 'room';
}
