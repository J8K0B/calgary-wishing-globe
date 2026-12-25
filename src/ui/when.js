// The one instant that matters, in words: what the clocks in Calgary show then, and what the visitor's own clock shows. And days and hours in general.
// Shared by the corner, the gate, the cards, the photographs and the page without a picture.
import { wall } from '../core/clock.js';

const MONTHS = 'January February March April May June July August September October November December'.split(' ');
/** Whoever lives here reads Calgary's clock, also on a phone whose tables still turn it back in winter. */
const HERE = /^(America\/Edmonton|Canada\/Mountain)$/;

/** "9:05 p.m.", "8 a.m.", "noon", "midnight" */
const hour = (h, m) =>
  !m && h % 12 === 0
    ? h
      ? 'noon'
      : 'midnight'
    : `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'a.m.' : 'p.m.'}`;

/** Of a day in Calgary: "December 25, 2026", or short: "Dec 25, 2026" */
export const dateText = (ms, short = false) => {
  const d = wall(ms),
    month = MONTHS[d.getUTCMonth()];
  return `${short && month.length > 4 ? (month === 'September' ? 'Sept' : month.slice(0, 3)) : month} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
};
/** Of an hour of the day: 17.17 is "5:10 p.m." */
export const hourText = (x) => {
  const m = Math.round((((x % 24) + 24) % 24) * 60) % 1440;
  return hour(Math.floor(m / 60), m % 60);
};

/** { calgary, here: { time, date, year }, same: the two clocks agree } */
export function moment(clock) {
  const at = clock.changeover,
    c = wall(at),
    l = new Date(at), // read with the visitor's own time zone, for once
    calgary = {
      time: hour(c.getUTCHours(), c.getUTCMinutes()),
      date: `${MONTHS[c.getUTCMonth()]} ${c.getUTCDate()}`,
      year: c.getUTCFullYear(),
    },
    here = { time: hour(l.getHours(), l.getMinutes()), date: `${MONTHS[l.getMonth()]} ${l.getDate()}`, year: l.getFullYear() };
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  return { calgary, here, same: HERE.test(zone) || (calgary.time === here.time && calgary.date === here.date) };
}
/** To begin a sentence with: "At midnight in Calgary (2 a.m. on January 1 for you)" */
export const whenText = (clock) => {
  const { calgary, here, same } = moment(clock),
    at = calgary.time === 'midnight' ? 'At midnight in Calgary' : `At ${calgary.time} on ${calgary.date} in Calgary`;
  return same ? at : `${at} (${here.time} on ${here.date} for you)`;
};
/** The same in the middle of one: "at midnight in Calgary, 2 a.m. on January 1 for you" */
export const atText = (clock) => {
  const t = whenText(clock);
  return `a${t.slice(1).replace(' (', ', ').replace(/\)$/, '')}`;
};
/** The countdown spelled out for ears: "9 days and 4 hours" */
export function spokenCountdown(clock) {
  const s = Math.max(0, Math.floor(clock.msToChangeover() / 1000)),
    n = (v, w) => `${v} ${w}${v === 1 ? '' : 's'}`;
  const d = Math.floor(s / 86400),
    hh = Math.floor((s % 86400) / 3600),
    m = Math.floor((s % 3600) / 60);
  const two = (a, x, b, y) => (b ? `${n(a, x)} and ${n(b, y)}` : n(a, x));
  return d ? two(d, 'day', hh, 'hour') : hh ? two(hh, 'hour', m, 'minute') : m ? two(m, 'minute', s % 60, 'second') : n(s, 'second');
}
/** A calendar file for New Year at the hat: the instant in UTC, an alarm, the page's address. */
export function calendarFile(clock, url) {
  const utc = (ms) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, ''),
    esc = (t) => t.replace(/([\\;,])/g, '\\$1').replace(/\n/g, '\\n');
  // lines end in CRLF and are folded after 75 octets, as RFC 5545 asks
  const fold = (line) => {
    const enc = new TextEncoder();
    let out = '',
      n = 0;
    for (const c of line) {
      const b = enc.encode(c).length;
      if (n + b > 74) {
        out += '\r\n ';
        n = 1;
      }
      out += c;
      n += b;
    }
    return out;
  };
  return (
    [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Calgary Wishing Globe//New Year//EN',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'BEGIN:VEVENT',
      `UID:${clock.changeover}@calgary-wishing-globe`,
      `DTSTAMP:${utc(clock.now())}`,
      `DTSTART:${utc(clock.changeover)}`,
      `DTEND:${utc(clock.changeover + 15 * 60000)}`,
      `SUMMARY:${esc('New Year at the Saddledome: a name comes out of the hat')}`,
      `DESCRIPTION:${esc(`Midnight in Calgary, inside your snow globe. The ballots go up over the Dome, one name is drawn, and the count is opened.\n${url}`)}`,
      `URL:${url}`,
      'TRANSP:TRANSPARENT',
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${esc('Ten minutes to midnight in the Calgary Wishing Globe')}`,
      'TRIGGER:-PT10M',
      'END:VALARM',
      'END:VEVENT',
      'END:VCALENDAR',
    ]
      .map(fold)
      .join('\r\n') + '\r\n'
  );
}
