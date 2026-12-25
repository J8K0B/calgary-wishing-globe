import { Color } from 'three';

// The colours of a winter evening in Calgary. sRGB hex. Use these names; do not invent new hues without a reason.
export const P = {
  // blues
  riverBlue: 0x17406b,
  denim: 0x1f2c55,
  night: 0x0b1230,
  sky: 0x8fb6cf,
  ice: 0xcfe2ee,
  turquoise: 0x2f9a96,
  glass: 0x9fbccb,
  // reds
  signal: 0xd2281e, //      the band round the Dome, the C of Red, the Peace Bridge
  crimson: 0xa8181f,
  barn: 0x8c2a20,
  brand: 0x8a2f22, //       burnt into leather
  oxblood: 0x5a1c1b,
  wine: 0xc3274e,
  // light
  amber: 0xffb04f,
  ember: 0xff7a2a,
  lantern: 0xffc06a,
  window: 0xffd597,
  neonRed: 0xff4433,
  neonBlue: 0x4fb4ff,
  neonGreen: 0x7dffb0,
  moon: 0xbcd2ff,
  // snow, paper, cloth
  snow: 0xeef3f9,
  snowShade: 0xa9bfdc,
  canvas: 0xf4ecd9,
  canvasDark: 0xe2d4b6,
  paper: 0xf7f2e6,
  plaster: 0xe9e2d2,
  felt: 0xf5f1e8, //        the white hat
  // metal
  gold: 0xd9a74e,
  goldLeaf: 0xecc062,
  brass: 0xc08f4f,
  bronze: 0x6f5a35,
  verdigris: 0x5f8f7b,
  silver: 0xc4c9ce,
  steel: 0x7f8a94,
  iron: 0x2e3238,
  rust: 0x92492a,
  // the Dome and the city
  concrete: 0xc2bbae,
  concreteDark: 0x8f897e,
  roof: 0xdcdfe0,
  sandstone: 0xc9a77a, //   what old Calgary is built of
  brick: 0x8b4a37,
  slate: 0x4a535c,
  asphalt: 0x3b3e43,
  // leather
  leather: 0x8f5228,
  leatherDark: 0x4d2a16,
  rawhide: 0xd8b98a,
  // woods
  board: 0xc49a6a,
  cedarwood: 0x9a6b45,
  weathered: 0x7d6a58,
  walnut: 0x3e2c22,
  bark: 0x4f382b,
  aspen: 0xcfc8b4,
  // plants
  pine: 0x27452f,
  pineLight: 0x3e6240,
  cedar: 0x2c4430,
  reed: 0x86a04e,
  reedDark: 0x55702f,
  moss: 0x5f6f3a,
  sage: 0x8d9b80,
  hay: 0x947556,
  // earth and stone
  stone: 0x8d8c86,
  stoneDark: 0x63635f,
  limestone: 0x9b9994, //   the Rockies
  rock: 0x3a3436,
  redrock: 0x5b3a33,
  soil: 0x5d4a3b,
  sand: 0xb99b72, //        the floor of a rodeo
  path: 0xa99f90,
  // straw
  straw: 0xdcb47a,
  strawDark: 0xb08a55,
  // ink
  ink: 0x1c1917,
  inkSoft: 0x3b342f,
  black: 0x121014,
  // beasts and people
  wool: 0xf0e9dc,
  polar: 0xf4f0e6, //       Hidy and Howdy
  horse: 0x6d4027,
  mane: 0x1f1613,
  coyote: 0xa8845c,
  coyotePale: 0xe6d8bf,
  skin: 0xd9b193, //        people take theirs from world/people/looks.js, which has many
};

const cache = new Map();
/** Linear working-space THREE.Color for a palette name or sRGB hex. Do not mutate the result. */
export function col(c) {
  const key = typeof c === 'string' && c in P ? P[c] : c;
  if (!cache.has(key)) cache.set(key, new Color(key));
  return cache.get(key);
}
export const css = (c) => '#' + (typeof c === 'string' ? P[c] : c).toString(16).padStart(6, '0');
