// ?demo=1: made-up people who have voted already, so that the count, the lamps on the rim and the New Year draw can be seen without a server.
import { USES } from '../../shared/uses.js';
import { rng } from '../core/random.js';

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

/** Tables for Ledger.load: `many` voters who came in the weeks before `changeover` (ms). */
export function voters(changeover, many = 141) {
  const r = rng('demo voters'),
    bag = USES.flatMap((u) => Array(LIKED[u.id] ?? 1).fill(u.id)),
    visitors = [],
    ballots = [];
  for (let i = 0; i < many; i++) {
    const at = new Date(changeover - (many - i) * 0.2 * 86.4e6 - r() * 3.6e6).toISOString(),
      id = `v_demo${i}`,
      first_name = NAMES[Math.floor(r() * NAMES.length)],
      use = bag[Math.floor(r() * bag.length)];
    visitors.push({ id, created_at: at, first_name, tz: 'America/Edmonton', share_id: `demo${i}`, hat_check: '', letter_at: '' });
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
