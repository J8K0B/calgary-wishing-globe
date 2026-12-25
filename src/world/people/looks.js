// What people wear, and who they are. Everybody in the globe comes from here, so that the crowd looks like Calgary: every shade of skin,
// every age, and hats for the weather.
//
//   lookOf(seed, as, { ...anything you want to decide yourself })   the same seed gives the same person on every visit
//   as: 'winter' | 'western' | 'fan' | 'skater' | 'player' | 'chef' | 'band' | 'crew' | 'plain'
//
// A look: { skin, hair, locks, beard, hat, hatColor, band, top, topColor, trim, legs, legColor, feet, footColor, hands, scarf, belt, glasses, size, wide }
//   hat: 'cowboy' | 'toque' | 'cap' | 'helmet' | 'hood' | 'chef' | ''        top: 'coat' | 'parka' | 'shirt' | 'jersey' | 'vest' | 'apron'
//   feet: 'boots' | 'western' | 'skates'                                    locks: 'short' | 'long' | 'bun' | 'braids' | 'curls' | 'bald'
import { rng } from '../../core/random.js';

export const SKINS = [0xf0cdb2, 0xe2b592, 0xd4a07a, 0xbd8460, 0x9a6645, 0x74472e, 0x50301f];
export const HAIRS = [0x15110f, 0x241811, 0x3d281b, 0x6b4629, 0xa67a45, 0xd2b075, 0x8f4522, 0xa8a49d, 0xe4e0d8];
const WARM = ['signal', 'crimson', 'amber', 'turquoise', 'denim', 'riverBlue', 'pineLight', 'wine', 'ember', 'canvasDark', 'slate', 'barn'],
  DENIM = ['denim', 'riverBlue', 'slate', 'ink', 'leatherDark'],
  HATS = ['felt', 'canvasDark', 'leather', 'leatherDark', 'ink', 'weathered'];

export function lookOf(seed, as = 'winter', own = {}) {
  const r = rng(`person:${seed}`),
    one = (list) => list[Math.floor(r() * list.length)],
    grey = r() < 0.16,
    man = r() < 0.5;
  const look = {
    skin: one(SKINS),
    hair: grey ? one(HAIRS.slice(-2)) : one(HAIRS.slice(0, -2)),
    locks: man ? one(['short', 'short', 'short', 'curls', 'bald']) : one(['long', 'long', 'bun', 'braids', 'curls', 'short']),
    beard: man && r() < 0.34 ? one(['full', 'full', 'moustache']) : '',
    hat: '',
    hatColor: one(WARM),
    band: 'leatherDark',
    top: 'coat',
    topColor: one(WARM),
    trim: 'canvas',
    legs: 'trousers',
    legColor: one(DENIM),
    feet: 'boots',
    footColor: one(['leatherDark', 'ink', 'leather']),
    hands: one(WARM),
    scarf: '',
    belt: '',
    glasses: r() < 0.18,
    size: r.range(0.93, 1.06),
    wide: r.range(0.92, 1.12),
  };
  const wear = {
    winter: () => ({
      hat: one(['toque', 'toque', 'toque', 'hood', 'cowboy', '']),
      top: one(['coat', 'parka', 'parka']),
      scarf: r() < 0.55 ? one(WARM) : '',
    }),
    western: () => ({
      hat: 'cowboy',
      hatColor: one(HATS),
      top: one(['shirt', 'vest', 'coat']),
      feet: 'western',
      footColor: one(['leather', 'leatherDark', 'ink']),
      hands: look.skin,
      belt: 'goldLeaf',
      scarf: r() < 0.4 ? 'signal' : '',
    }),
    fan: () => ({
      hat: one(['toque', 'cap', '', '']),
      hatColor: 'signal',
      top: 'jersey',
      topColor: 'signal',
      trim: 'amber',
      scarf: r() < 0.35 ? 'amber' : '',
      hands: look.skin,
    }),
    skater: () => ({
      hat: one(['toque', 'toque', '', 'cap']),
      top: one(['coat', 'shirt', 'jersey']),
      feet: 'skates',
      scarf: r() < 0.6 ? one(WARM) : '',
    }),
    player: () => ({
      hat: 'helmet',
      hatColor: 'signal',
      top: 'jersey',
      topColor: 'signal',
      trim: 'amber',
      legs: 'pads',
      legColor: 'ink',
      feet: 'skates',
      hands: 'ink',
      beard: '',
      wide: 1.22,
    }),
    chef: () => ({ hat: 'chef', hatColor: 'felt', top: 'apron', topColor: 'felt', legColor: 'ink', hands: look.skin }),
    band: () => ({
      hat: r() < 0.4 ? 'cowboy' : '',
      hatColor: 'ink',
      top: one(['shirt', 'vest']),
      topColor: one(['ink', 'crimson', 'denim', 'amber']),
      hands: look.skin,
    }),
    crew: () => ({
      hat: 'helmet',
      hatColor: 'goldLeaf',
      top: 'shirt',
      topColor: 'pineLight',
      trim: 'amber',
      legColor: 'ink',
      hands: 'ink',
    }),
    plain: () => ({ top: one(['shirt', 'coat', 'vest']), hands: look.skin }),
  };
  return { ...look, ...(wear[as] ?? wear.winter)(), ...own };
}
