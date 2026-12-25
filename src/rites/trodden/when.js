import { sunTimes } from '../../core/astro.js';
import { fromWall, wall } from '../../core/clock.js';
import { clamp, smoothstep } from '../../core/random.js';

// When somebody was up on the roof, and how much is left of it. Pure: instants (ms) in, numbers out.
//
//   writtenAt(ms)        the last time they were up there: a little before sunrise in Calgary, today's or yesterday's
//   nextAfter(ms)        the next time
//   deepAt(ms, worn)     0..1, how much can still be read: all of it in the morning, more than half at night. worn: what shaking has done to it, 0..1
const BEFORE = 0.55, // hours before the sun
  FRESH = 25 * 60e3; // so long before they come again it begins to snow it shut
const HOUR = 3.6e6;

const onDayOf = (ms) => {
  const w = wall(ms),
    noon = fromWall(w.getUTCFullYear(), w.getUTCMonth() + 1, w.getUTCDate(), 12);
  return noon + (sunTimes(new Date(noon)).rise - BEFORE - 12) * HOUR;
};
export function writtenAt(ms) {
  const today = onDayOf(ms);
  return today <= ms ? today : onDayOf(ms - 24 * HOUR);
}
export function nextAfter(ms) {
  const today = onDayOf(ms);
  return today > ms ? today : onDayOf(ms + 24 * HOUR);
}
export function deepAt(ms, worn = 0) {
  const since = (ms - writtenAt(ms)) / HOUR,
    left = nextAfter(ms) - ms;
  return (1 - 0.42 * smoothstep(3, 17, since)) * (1 - clamp(worn)) * smoothstep(0.1, 1, left / FRESH);
}
