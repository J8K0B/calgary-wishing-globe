import { Vector3, Matrix3 } from 'three';
import { UTC_OFFSET } from '../../shared/config.js';
import { DEG, TAU, clamp } from './random.js';

// Low-precision astronomy: the sun to 0.01 degrees, the moon to about 0.3, the planets to a few minutes of arc.
// The globe always stands in Calgary, and its sun, moon and stars are Calgary's at that instant.
//
// We look south-west, over the Saddledome to the Rockies. World axes: -z south-west (behind the Dome), +z north-east (toward the default camera),
// +x north-west, -x south-east, +y up. So a winter sun comes up behind the left shoulder, crosses the sky on the left, and at the end of December
// goes down in the pass between the mountains, right behind the middle of the picture.
//
// Two skies: the TRUE sky (altitude and azimuth, as an astronomer has it) and the DOME, the painted inside of the
// glass (not the Saddledome). skyState() is true. domeOf() and bodyDome() say where on the dome a true direction is painted.

export const LAT = 51.0374 * DEG,
  LON = -114.0519; //                 where the Saddledome stands; longitude in degrees
export const FACING = 225 * DEG; //   the azimuth of -z
const J2000 = Date.UTC(2000, 0, 1, 12);
const days = (date) => (date.getTime() - J2000) / 86400000;
const mod = (x, m) => ((x % m) + m) % m;
const sin = (deg) => Math.sin(deg * DEG);
const OBLIQUITY = 23.4367 * DEG;

function sunEcliptic(d) {
  const g = 357.5291 + 0.98560028 * d,
    q = 280.4665 + 0.98564736 * d;
  return mod(q + 1.9147 * sin(g) + 0.02 * sin(2 * g), 360) * DEG;
}
/** The largest terms of the lunar theory. */
function moonEcliptic(d, out) {
  const L = 218.3164 + 13.17639648 * d,
    M = 134.9634 + 13.06499295 * d,
    F = 93.2721 + 13.22935024 * d,
    D = 297.8502 + 12.19074912 * d,
    S = 357.5291 + 0.98560028 * d;
  const lon =
    L +
    6.2888 * sin(M) +
    1.274 * sin(2 * D - M) +
    0.6583 * sin(2 * D) +
    0.2136 * sin(2 * M) -
    0.1851 * sin(S) -
    0.1143 * sin(2 * F) +
    0.0588 * sin(2 * D - 2 * M) +
    0.0571 * sin(2 * D - S - M) +
    0.0533 * sin(2 * D + M) +
    0.0458 * sin(2 * D - S) -
    0.0409 * sin(S - M) -
    0.0347 * sin(D) -
    0.0304 * sin(S + M);
  const lat =
    5.1281 * sin(F) +
    0.2806 * sin(M + F) +
    0.2777 * sin(M - F) +
    0.1732 * sin(2 * D - F) +
    0.0554 * sin(2 * D - M + F) +
    0.0463 * sin(2 * D - M - F);
  out.lon = mod(lon, 360) * DEG;
  out.lat = lat * DEG;
  return out;
}
function toEquatorial(lon, lat, out) {
  const ce = Math.cos(OBLIQUITY),
    se = Math.sin(OBLIQUITY);
  out.ra = mod(Math.atan2(Math.sin(lon) * ce - Math.tan(lat) * se, Math.cos(lon)), TAU);
  out.dec = Math.asin(Math.sin(lat) * ce + Math.cos(lat) * se * Math.sin(lon));
  return out;
}

/** Altitude/azimuth (radians, azimuth clockwise from north) from hour angle and declination. */
function altAz(ha, dec, out = {}) {
  out.alt = Math.asin(Math.sin(LAT) * Math.sin(dec) + Math.cos(LAT) * Math.cos(dec) * Math.cos(ha));
  out.az = mod(
    Math.atan2(-Math.sin(ha) * Math.cos(dec), Math.sin(dec) * Math.cos(LAT) - Math.cos(dec) * Math.sin(LAT) * Math.cos(ha)),
    TAU,
  );
  return out;
}
/** Unit direction in world axes. */
export function dirFromAltAz(alt, az, out = new Vector3()) {
  const f = az - FACING;
  return out.set(Math.sin(f) * Math.cos(alt), Math.sin(alt), -Math.cos(f) * Math.cos(alt));
}
/** Local sidereal angle, 0..TAU. */
const sidereal = (d) => mod(280.46061837 + 360.98564736629 * d + LON, 360) * DEG;

const _e = { lon: 0, lat: 0 },
  _q = { ra: 0, dec: 0 },
  _u = new Vector3(),
  _r = new Vector3();
const POLE = dirFromAltAz(LAT, 0); // celestial north pole

/** Everything the sky needs for an instant (a Date). Pass `out` to reuse a former result. */
export function skyState(date, out = null) {
  const o = out || { sun: { dir: new Vector3() }, moon: { dir: new Vector3() } };
  const d = days(date),
    lst = sidereal(d),
    sunLon = sunEcliptic(d);
  toEquatorial(sunLon, 0, _q);
  altAz(lst - _q.ra, _q.dec, o.sun);
  const m = moonEcliptic(d, _e),
    moonLon = m.lon;
  toEquatorial(m.lon, m.lat, _q);
  altAz(lst - _q.ra, _q.dec, o.moon);
  dirFromAltAz(o.sun.alt, o.sun.az, o.sun.dir);
  dirFromAltAz(o.moon.alt, o.moon.az, o.moon.dir);
  const elong = mod(moonLon - sunLon, TAU); // 0 new, PI full
  o.hours = mod(date.getTime() / 3.6e6 + UTC_OFFSET, 24); // what clocks in Calgary show
  o.sidereal = lst;
  o.moon.phase = elong / TAU;
  o.moon.elongation = elong;
  const sep = Math.acos(clamp(o.sun.dir.dot(o.moon.dir), -1, 1));
  o.moon.separation = sep; //                         true angle between sun and moon
  o.moon.illuminated = (1 - Math.cos(sep)) / 2;
  // Which way the lit side points, and which way the moon's own north points, as [right, up] for someone looking at it.
  const f = o.moon.dir;
  _u.set(0, 1, 0).addScaledVector(f, -f.y).normalize();
  _r.crossVectors(f, _u);
  const lit = (o.moon.lit ??= [1, 0]),
    north = (o.moon.north ??= [0, 1]);
  let a = o.sun.dir.dot(_r),
    b = o.sun.dir.dot(_u),
    l = Math.hypot(a, b) || 1;
  lit[0] = a / l;
  lit[1] = b / l;
  a = POLE.dot(_r);
  b = POLE.dot(_u);
  l = Math.hypot(a, b) || 1;
  north[0] = a / l;
  north[1] = b / l;
  /** True within about a day and a half of the exact full moon. */
  o.fullMoon = Math.abs(elong - Math.PI) < 0.33;
  return o;
}

export function moonPhaseName(phase) {
  const names = [
    'new moon',
    'waxing crescent',
    'first quarter',
    'waxing gibbous',
    'full moon',
    'waning gibbous',
    'last quarter',
    'waning crescent',
  ];
  return names[Math.round(mod(phase, 1) * 8) % 8];
}

/** Sunrise, noon and sunset on that day in Calgary, as hours on Calgary's clocks (upper limb, with refraction). */
export function sunTimes(date) {
  const noon = (Math.floor((date.getTime() / 3.6e6 + UTC_OFFSET) / 24) * 24 + 12 - UTC_OFFSET) * 3.6e6, // twelve on the clock
    d = (noon - J2000) / 86400000;
  toEquatorial(sunEcliptic(d), 0, _q);
  const past = mod(sidereal(d) - _q.ra + Math.PI, TAU) - Math.PI, // how far the sun has come by then
    top = 12 - past / (15 * DEG);
  const c = (Math.sin(-0.833 * DEG) - Math.sin(LAT) * Math.sin(_q.dec)) / (Math.cos(LAT) * Math.cos(_q.dec));
  const h = Math.acos(clamp(c, -1, 1)) / (15 * DEG);
  return { rise: top - h, noon: top, set: top + h };
}

/** Star direction in world axes for right ascension (hours) and declination (degrees) at a sidereal angle. */
export function starDir(raHours, decDeg, sidereal, out = new Vector3()) {
  const { alt, az } = altAz(sidereal - raHours * 15 * DEG, decDeg * DEG);
  return dirFromAltAz(alt, az, out);
}
/** Unit vector in the fixed frame of the stars: x toward RA 0h, y toward the north pole, z toward RA 6h. */
export function starVector(raHours, decDeg, out = new Vector3()) {
  const a = raHours * 15 * DEG,
    d = decDeg * DEG;
  return out.set(Math.cos(d) * Math.cos(a), Math.sin(d), Math.cos(d) * Math.sin(a));
}
/** Rotation from the frame of the stars to world axes at a sidereal angle. */
export function starMatrix(angle, out = new Matrix3()) {
  const s = Math.sin(angle),
    c = Math.cos(angle),
    sl = Math.sin(LAT),
    cl = Math.cos(LAT),
    sf = Math.sin(FACING),
    cf = Math.cos(FACING);
  // seen from the ground, for hour angle H = angle - ra: west (s, 0, -c), up (cl c, sl, cl s), north (-sl c, cl, -sl s); then turned to face south-west
  return out.set(
    sf * sl * c - cf * s,
    -sf * cl,
    sf * sl * s + cf * c,
    cl * c,
    sl,
    cl * s,
    cf * sl * c + sf * s,
    -cf * cl,
    cf * sl * s - sf * c,
  );
}

// ---- planets: Keplerian elements (Standish, valid 1800 to 2050) ------------------------------
// a, e, inclination, mean longitude, longitude of perihelion, node; then the change per century of the last four
const EL = {
  venus: [
    0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255, 58517.81538729, 0.00268329, -0.27769418, -4.4, 0xfff4d8,
  ],
  mars: [1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891, 19140.30268499, 0.44441088, -0.29257343, 0.2, 0xffa070],
  jupiter: [
    5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909, 3034.74612775, 0.21252668, 0.20469106, -2.4, 0xffe9c4,
  ],
  saturn: [
    9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448, 1222.49362201, -0.41897216, -0.28867794, 0.7, 0xf6dfa8,
  ],
};
const EARTH = [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0, 35999.37244981, 0.32327364, 0];
function helio(el, T, out) {
  const [a, e, i, L0, w0, n0, dL, dw, dn] = el,
    w = w0 + dw * T,
    n = (n0 + dn * T) * DEG,
    M = mod(L0 + dL * T - w, 360) * DEG;
  let E = M;
  for (let k = 0; k < 6; k++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  const x = a * (Math.cos(E) - e),
    y = a * Math.sqrt(1 - e * e) * Math.sin(E),
    p = w * DEG - n,
    cp = Math.cos(p),
    sp = Math.sin(p),
    cn = Math.cos(n),
    sn = Math.sin(n),
    ci = Math.cos(i * DEG),
    si = Math.sin(i * DEG);
  return out.set(
    (cp * cn - sp * sn * ci) * x + (-sp * cn - cp * sn * ci) * y,
    (cp * sn + sp * cn * ci) * x + (-sp * sn + cp * cn * ci) * y,
    sp * si * x + cp * si * y,
  );
}
/** The four bright planets: [{ id, ra (hours), dec (degrees), mag, color }]. Venus is the morning star of New Year 2027. */
export function planets(date) {
  const T = days(date) / 36525,
    earth = helio(EARTH, T, new Vector3()),
    v = new Vector3();
  return Object.entries(EL).map(([id, el]) => {
    helio(el, T, v).sub(earth);
    toEquatorial(Math.atan2(v.y, v.x), Math.atan2(v.z, Math.hypot(v.x, v.y)), _q);
    return { id, ra: _q.ra / (15 * DEG), dec: _q.dec / DEG, mag: el[9], color: el[10] };
  });
}

// ---- from the true sky to the painted dome ----------------------------------------------------
// The dome is a spherical cap larger than a hemisphere (the ground cuts the glass below its middle), and the default
// camera sees the south-western half of it from outside. Real altitudes would hang Orion and the winter moon at the very
// crown of the glass. So the stars go through a conformal (Moebius) map: figures keep their shapes, the horizon stays the
// horizon, and everything is drawn toward the south-west, down to where it stands over the Dome and the mountains.
export const DOME_R = 9.71;
export const HORIZON_Y = -2.98; // where the land meets the sky on the dome
export const CAP = Math.tan((Math.PI / 2 - Math.asin(HORIZON_Y / DOME_R)) / 2); // stretches the hemisphere to the cap
/** How strongly the stars are drawn toward the south-western horizon: 1 not at all. */
export const PULL = 0.72;
/** Conformal squeeze of the unit sphere toward the axis +y (axis 1) or -z (axis 2): tan(angle/2) is multiplied by s. */
function squeeze(v, axis, s) {
  const c = axis === 1 ? v.y : -v.z,
    p = 1 + c,
    q = s * s * (1 - c),
    D = p + q,
    k = (2 * s) / D,
    m = (p - q) / D;
  v.multiplyScalar(k);
  if (axis === 1) v.y = m;
  else v.z = -m;
  return v;
}
/** Unit vector (from the centre of the globe) to the place on the dome where the star direction `dir` is painted. */
export function domeOf(dir, out = new Vector3()) {
  return squeeze(squeeze(out.copy(dir), 2, PULL), 1, CAP);
}
/** The same for the sun and the moon, single discs whose shape no map can spoil. The Rockies in the glass are far taller than the real ones seen from the
 *  city, so low altitudes are stretched: the sun of late December, 16 degrees high at noon, clears the peaks, and goes down in the pass behind the Dome. */
export function bodyDome(alt, az, out = new Vector3()) {
  const a = alt / DEG,
    A = a >= 0 ? 70 * (1 - Math.exp(-a / 24)) : a * 2.9;
  let th = mod(az - FACING + Math.PI, TAU) - Math.PI;
  th += 0.1 * (1 + Math.cos(th)) - 0.3 * Math.sin(th);
  return squeeze(dirFromAltAz(Math.max(-89, A) * DEG, th + FACING, out), 1, CAP);
}
export const GLSL_DOME = /* glsl */ `
vec3 squeezeY(vec3 v, float s){ float p = 1.+v.y, q = s*s*(1.-v.y), D = p+q; vec3 o = v*(2.*s/D); o.y = (p-q)/D; return o; }
vec3 squeezeS(vec3 v, float s){ float p = 1.-v.z, q = s*s*(1.+v.z), D = p+q; vec3 o = v*(2.*s/D); o.z = -(p-q)/D; return o; }
vec3 domeOf(vec3 d){ return squeezeY(squeezeS(d, ${PULL.toFixed(4)}), ${CAP.toFixed(5)}); }
vec3 skyOf(vec3 n){ return squeezeS(squeezeY(n, ${(1 / CAP).toFixed(5)}), ${(1 / PULL).toFixed(5)}); }
`;
