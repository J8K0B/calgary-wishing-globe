// URL flags. Everything the evaluator (or a developer) can pin from the address bar.
// Documented in README.md ("Flags in the address").
import { UTC_OFFSET } from '../../shared/config.js';

const q = new URLSearchParams(globalThis.location?.search || '');

/** A time without a zone is Calgary's: ?time=2026-12-31T23:59:30 */
export function parseTime(raw) {
  if (!raw) return null;
  // "+05:00" arrives as " 05:00" when a plus sign is not percent-encoded in a URL.
  let s = raw.trim().replace(/ (\d\d:?\d\d)$/, '+$1');
  if (/^\d{4}-\d\d-\d\d$/.test(s)) s += 'T00:00:00';
  if (/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?$/.test(s))
    s += `${UTC_OFFSET < 0 ? '-' : '+'}${String(Math.abs(UTC_OFFSET)).padStart(2, '0')}:00`;
  const t = Date.parse(s);
  return Number.isFinite(t) ? t : null;
}

export const flags = {
  debug: q.get('debug') === '1',
  time: parseTime(q.get('time')),
  seed: q.has('seed') ? Number(q.get('seed')) | 0 : null,
  tour: q.get('tour') === '1',
  egg: q.get('egg') || null,
  quality: ['low', 'medium', 'high'].includes(q.get('quality')) ? q.get('quality') : null,
  guest: q.get('guest') || null,
  globe: q.get('g') || null, // a share link: /?g=<shareId>
  gift: q.get('for') || null, // a gift link: /?g=<shareId>&for=Ben
  calm: q.get('calm') === '1',
  walk: q.get('walk') || null, // the guided walk: short, medium or full begins at once, off is not offered
  still: q.get('still') === '1', // harness: render a few frames, then stop
  params: q, // the rest is read where it is needed: ?days=7 (rites/rewards.system.js), ?demo=1 (store)
};
