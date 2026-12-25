import { Tape } from './dsp.js';
import bells from './bells.js';
import comb from './comb.js';
import wood from './wood.js';
import paper from './paper.js';
import crowd from './crowd.js';
import arena from './arena.js';
import city from './city.js';
import stampede from './stampede.js';
import weather from './weather.js';
import beasts from './beasts.js';
import wonders from './wonders.js';
import rooms from './rooms.js';

// The kitchen: every sound of the globe as a recipe that fills a Tape. A name that starts with ~ is an ingredient, not a sound.
//   seconds   length     slow   made at 1/2 or 1/4 of the rate, for what has no high notes: half the work, half the memory     stereo   two channels
export const RECIPES = {
  ...bells,
  ...comb,
  ...wood,
  ...paper,
  ...crowd,
  ...arena,
  ...city,
  ...stampede,
  ...weather,
  ...beasts,
  ...wonders,
  ...rooms,
};
export const NAMES = Object.keys(RECIPES);

/** Make one take. The same seed gives the same take, on every machine. */
export function cook(name, seed, rate) {
  const { seconds, slow = 1, stereo = false, make } = RECIPES[name];
  // 96 kHz devices get what everyone gets. Only a convolver insists on the rate of the device
  if (!name.startsWith('~ir')) {
    while (rate > 50000) rate /= 2;
    rate /= slow;
  }
  const T = new Tape(seconds, rate, stereo, seed);
  make(T);
  return { channels: T.channels, rate };
}
