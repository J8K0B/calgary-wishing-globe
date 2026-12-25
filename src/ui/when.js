// The one instant that matters, in words, for New York and for the visitor's own place. Shared by the corner line and the fallback page.
const NY = 'America/New_York';

function local(ms, timeZone) {
  const f = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour12: true,
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
  const p = Object.fromEntries(f.formatToParts(ms).map((x) => [x.type, x.value])),
    half = (p.dayPeriod || '').toLowerCase();
  const time = p.minute === '00' && p.hour === '12' ? (half === 'am' ? 'midnight' : 'noon') : `${p.hour}:${p.minute} ${half}`;
  return { time, date: `${p.day} ${p.month}`, year: p.year };
}
/** { ny, here: { time, date, year }, same: the two clocks agree, place: 'Tokyo' } */
export function moment(clock) {
  const at = clock.changeover,
    ny = local(at, NY),
    here = local(at);
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || '',
    place = /\//.test(zone) && !/^Etc/.test(zone) ? zone.split('/').pop().replaceAll('_', ' ') : 'Your time';
  return { ny, here, same: ny.time === here.time && ny.date === here.date, place, zone };
}
/** "At midnight in New York (2:00 pm on 1 January for you)", or once only for visitors who share New York's clock. */
export function whenText(clock) {
  const { ny, here, same } = moment(clock),
    midnight = ny.time === 'midnight';
  if (same)
    return midnight
      ? `At midnight, as ${ny.date} begins in New York and where you are,`
      : `At ${ny.time} on ${ny.date} in New York, the same time as yours,`;
  return `At ${ny.time}${midnight ? '' : ` on ${ny.date}`} in New York (${here.time} on ${here.date} for you)`;
}
/** The same inside a sentence, before the turn and after it: "at midnight in New York, 2:00 pm on 1 January for you" */
export function atText(clock) {
  const { ny, here, same } = moment(clock),
    midnight = ny.time === 'midnight';
  if (same)
    return midnight
      ? `at midnight, as ${ny.date} ${clock.turned ? 'began' : 'begins'} in New York and where you are`
      : `at ${ny.time} on ${ny.date}, in New York and where you are`;
  return `at ${ny.time}${midnight ? '' : ` on ${ny.date}`} in New York, ${here.time} on ${here.date} for you`;
}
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
/** A calendar file for the changeover: the instant in UTC, an alarm, the page's address. */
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
      'PRODID:-//Fuji Wishing Globe//Changeover//EN',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'BEGIN:VEVENT',
      `UID:${clock.changeover}@fuji-wishing-globe`,
      `DTSTAMP:${utc(clock.now())}`,
      `DTSTART:${utc(clock.changeover)}`,
      `DTEND:${utc(clock.changeover + 15 * 60000)}`,
      `SUMMARY:${esc('The horse hands the year to the sheep')}`,
      `DESCRIPTION:${esc(`The year turns inside the Fuji Wishing Globe. Come back to see the handover, and to learn who shares your wish.\n${url}`)}`,
      `URL:${url}`,
      'TRANSP:TRANSPARENT',
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${esc('The year is about to turn in the Fuji Wishing Globe')}`,
      'TRIGGER:-PT10M',
      'END:VALARM',
      'END:VEVENT',
      'END:VCALENDAR',
    ]
      .map(fold)
      .join('\r\n') + '\r\n'
  );
}
