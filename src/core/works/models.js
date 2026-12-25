// The figures the workshop can make: the name of the rig (core/rig.js), the system that asks for it, and who sculpts it. Every folder of the world
// keeps its own list in a file *.models.js, which must be small: it only says what to load.
//
//   export default (at) => ({ horse: at(() => import('./beasts/horse.js'), (m, k, B, t) => m.buildHorse(k), { of: 'horse' }) });
//
//   k: the Kit to build into, B: the numbers of the bones, t: the twin of ctx (bench.js)
//   of     the system that asks for it (its id)
//   early  made unasked while the page is still laying out the land, in the details the rig asks for at its birth
//   group  things that share a sculpture are made by the same hands
// A name that is missing here is built on the page, as ever.
const at = (load, make, o = {}) => ({ load, make, early: true, details: [1, 0], ...o });
const lists = import.meta.glob('../../world/**/*.models.js', { eager: true, import: 'default' });
export const MODELS = Object.assign({}, ...Object.values(lists).map((list) => list(at)));
