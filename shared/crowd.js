// A made-up crowd that has voted already, to look at a full hat, the count and the draw before anybody real has come:
// ?demo= in the browser (src/store/local.js) and "npm run seed:demo" for a folder of the server (server/tools/seed-demo.js).
import { USES } from './uses.js';

const NAMES =
  'Amara Ben Chantal Devon Elena Farid Grace Hassan Ivy Jamal Kaya Liam Mei Noor Omar Priya Quinn Rosa Sam Tara Uma Viktor Wren Xavier Yara Zane Ada Beau Cleo Dakota Emeka Freya Gus Hana Imran June Kofi Lena Mateo Nina'.split(
    ' ',
  );
const LIKED = {
  music: 9,
  spectacle: 6,
  sports: 8,
  esports: 3,
  health: 3,
  studios: 5,
  songs: 2,
  community: 7,
  breakfast: 6,
  barbecue: 4,
  dining: 3,
  own: 2,
};

/** The same numbers from 0 to 1 every time. */
function dice(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

/**
 * Rows for Ledger.load, { visitors, ballots }: `many` voters who came one after the other until an hour before `closesAt` (ms), or until `now`.
 * newId(kind) as for the ledger; without it the ids only have to be different.
 */
export function crowd({ closesAt, now = closesAt, many = 141, newId = null }) {
  const r = dice(1988),
    bag = USES.flatMap((u) => Array(LIKED[u.id] ?? 1).fill(u.id)),
    end = Math.min(now, closesAt - 36e5),
    visitors = [],
    ballots = [];
  for (let i = 0; i < many; i++) {
    const at = new Date(end - (many - i) * 0.2 * 864e5 - r() * 36e5).toISOString(),
      id = newId?.('visitor') ?? `v_demo${i}`,
      first_name = NAMES[Math.floor(r() * NAMES.length)],
      use = bag[Math.floor(r() * bag.length)];
    visitors.push({
      id,
      created_at: at,
      first_name,
      tz: 'America/Edmonton',
      share_id: newId?.('share') ?? `demo${i}`,
      hat_check: '',
      letter_at: '',
    });
    ballots.push({
      number: i + 1,
      cast_at: at,
      changed_at: at,
      visitor_id: id,
      first_name,
      use,
      idea: use === 'own' ? 'A roller rink with a disco ball' : '',
      why: '',
      status: 'active',
      flag: '',
    });
  }
  return { visitors, ballots };
}
