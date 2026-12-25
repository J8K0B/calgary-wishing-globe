// The numbers of the last night. Time is counted in seconds from the instant the year turns: before it minus, after it plus.
//
// The last hour belongs to the lamps on the rim. One after the other goes out, until in the last ten seconds there is one left for each of them. On the
// stroke the light runs round the whole ring, and everybody's lamp burns again.
export const HOUR = 3600, // seconds before midnight at which the first lamp goes out
  TEN = 10,
  RING = 188; //             lamps there are (RIM_LAMPS in core/layout.js, checked by the test)

/** What happens when. All of it hangs on the stroke, so nothing here drifts, however slow the machine is. */
export const START = -45, // everybody gathers
  STIR = -30, //             the hat begins to turn
  COUNT = -17, //            the wheel and the Dome in one picture
  LATE = -14, //             here it begins for those who missed it, and for a rehearsal
  GREET = 1.8,
  MUSIC = 4,
  YEAR = 7.2, //             2027, written in the sky when the first rockets have burnt out
  MORE = 9.6, //             and the second half of them
  HAT = 13, //               to the hat once more
  TOSS = 18, //              all ballots fly up
  GOLD = 22.6, //            one of them turns to gold, and hangs in the air for a breath
  AWAY = 27, //              it climbs away over the mountains
  HOWL = 33, //              somebody howls down at the mailbox
  POST = 37.4, //            the coyote has it
  SNOW = 43, //              golden snow, and home
  END = 61,
  SHORT = 51; //             the end for those who come when the holidays are long over
/** What the golden one does in that time, for ctx.hat.toss (see TOSS in world/plaza/hat.piece.js): the words, the camera and the paper have to keep together. */
export const GOLDEN = {
  gold: 2.6, //              it leaves the hat,
  turn: GOLD - TOSS - 2.6, // turns to gold,
  rise: 3.2, //              goes on to its place above the roof, beside the flame of the Tower,
  hang: [1, 0.55, 3.3], //   (a tall picture has less room beside it: see show.js)
  hold: AWAY - TOSS - 5.8, // hangs there,
  leave: HOWL - AWAY - 0.8, // and is gone just before the howl
};
export const LIVE = 120; //  seconds during which a tab that slept may still call it live

/** After this day only the short version is told. */
export const isShort = (now, changeover) => now > changeover + 31 * 864e5;

const clamp = (x) => Math.min(1, Math.max(0, x)),
  soft = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));

/** How many of `total` lamps burn when `left` seconds are left. from: when the first one went out. */
export function lampsAt(left, total, from = HOUR) {
  if (left <= 0 || left >= from) return total;
  if (left <= TEN || total <= TEN) return Math.min(total, Math.ceil(left));
  const full = Math.min(total, RING), // the second round only makes the first one brighter, and is over within the first minute
    more = (total - full) * clamp(1 - ((from - left) / from) * 60);
  return Math.round(TEN + (full - TEN) * ((left - TEN) / (from - TEN)) + more);
}
/** And `s` seconds after the stroke: once round the ring, whoever they belong to, and after a while only those that somebody has lit. */
export function lampsAfter(s, total, round = 1.8) {
  const all = Math.max(total, RING);
  if (s < round) return Math.round(all * soft(s / round));
  return Math.round(total + (all - total) * (1 - soft((s - HAT) / 6)));
}

/** What the wheel writes when this whole number of seconds is left: [text, seconds], or null. The minutes of the last hour, then tens, then every second. */
export function wheelAt(left) {
  if (left < 1 || left > HOUR) return null;
  if (left <= TEN) return [String(left), 1.7];
  if (left < 60) return left % 10 ? null : [String(left), 5];
  return left % 60 ? null : [String(left / 60), 10];
}
