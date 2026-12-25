import { Matrix3, Matrix4, Vector3 } from 'three';
import { LAT, HORIZON_Y } from '../../core/astro.js';
import { clamp, DEG } from '../../core/random.js';

// Where the moon is painted on the dome.
//
// The moon rises, culminates and sets when it really does, and stands as high as it really does, but the painter bends its road.
// A winter full moon rises in the north-east and goes over the top of the sky: on the real compass it would spend the evening behind
// the viewer and the rest of the night on the rim of the glass, squeezed to an egg. So its road is drawn as a poster painter would draw
// it, an even arch over the Dome: up over the Stampede grounds on the left, highest above the saddle, down behind the towers of downtown
// on the right. Every hour of the night it can be seen from the desk, and the window's reflection never lies on it.
const SL = Math.sin(LAT),
  CL = Math.cos(LAT);
const HALF = 5.6,
  MID = 1.2,
  FOOT = -1.35,
  RING = 9.03; // half width of the arch, its middle, the height at which it leaves the hills; the radius on which these are measured

/** Height of the crown of the arch for a true culmination in degrees: low moons as they are, high ones ever less so. */
const crown = (a) => {
  const A = a <= 24 ? a : 24 + 9 * (1 - Math.exp(-(a - 24) / 16));
  return Math.sin(A * DEG) * 9.5 - 0.35;
};

/** Direction from the centre of the globe to the place of the moon, for its true altitude and azimuth (radians, azimuth from north over east). */
export function moonDome(alt, az, out = new Vector3()) {
  const sa = Math.sin(alt),
    ca = Math.cos(alt),
    sd = clamp(sa * SL + ca * CL * Math.cos(az), -0.999, 0.999),
    cd = Math.sqrt(1 - sd * sd);
  const H = Math.atan2((-Math.sin(az) * ca) / cd, (sa - SL * sd) / (CL * cd)),
    H0 = Math.acos(clamp((-SL * sd) / (CL * cd), -1, 1)); // hour angle, and what it is at the horizon
  const u = clamp(H / H0, -1.35, 1.35),
    top = crown((Math.PI / 2 - Math.abs(LAT - Math.asin(sd))) / DEG),
    c = Math.cos(u * 90 * DEG);
  const x = MID + HALF * Math.sin(clamp(u, -1, 1) * 90 * DEG),
    y = FOOT + (top - FOOT) * (c > 0 ? c ** 1.35 : c * 1.2);
  return out
    .set(x, Math.max(y, HORIZON_Y - 2), 0)
    .setZ(-Math.sqrt(Math.max(4, RING * RING - out.x * out.x - out.y * out.y)))
    .normalize();
}

/** The stars go round as they do in life, but the whole sky is turned a little to the west: at the hours when people sit up, Orion then stands over the Dome. */
export const STAR_TURN = -35 * DEG;
export const TURN = new Matrix3().setFromMatrix4(new Matrix4().makeRotationY(STAR_TURN));
