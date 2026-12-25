import { CHANGEOVER_AT, UTC_OFFSET } from '../../shared/config.js';
import { hashString, makeRng } from './random.js';

// One clock for everything on the client. Inside the glass it is always Calgary time, wherever the visitor is: the light, the days of the calendar and
// the stroke of midnight are Calgary's. Alberta has kept UTC-6 all year since November 2026, and browsers with older tables do not know that yet, so the
// offset is written in shared/config.js and the browser's time zone is never asked.
//
// ?time= shifts the clock; photo mode can scrub the scene's time of day without touching calendar logic (letters, changeover, brands).
// A shifted clock stands still until the globe is open: whoever asks for thirty seconds
// before the turn of the year gets thirty seconds, however long this machine takes to load.

export const DEFAULT_CHANGEOVER = CHANGEOVER_AT;
const SHIFT = UTC_OFFSET * 3.6e6;

/** What a clock on a wall in Calgary shows at an instant (ms or Date): a Date to be read with the getUTC... methods, and with no others. */
export const wall = (ms) => new Date(+ms + SHIFT);
/** The instant (ms) at which clocks in Calgary show this. month counts from 1. */
export const fromWall = (year, month, day, hour = 0, minute = 0, second = 0) =>
  Date.UTC(year, month - 1, day, hour, minute, second) - SHIFT;
/** The hour of day in Calgary, 0..24 as a fraction. */
export const wallHours = (ms) => {
  const t = (((+ms + SHIFT) % 864e5) + 864e5) % 864e5;
  return t / 3.6e6;
};

export class Clock {
  constructor({ time = null, seed = null, changeoverAt = DEFAULT_CHANGEOVER } = {}) {
    this.held = time == null ? null : Date.now(); // real time at which a shifted clock was stopped
    this.offset = time == null ? 0 : time - this.held;
    this.overridden = time != null;
    this.seedOverride = seed;
    this.changeover = Date.parse(changeoverAt);
    this.scrubHours = null; // photo mode: 0..24 replaces the scene's hour of day
  }
  /** Epoch milliseconds, honouring ?time=. Use this, never Date.now(), for anything visitors can see. */
  now() {
    return (this.held ?? Date.now()) + this.offset;
  }
  /** The globe is open: a shifted clock begins to run. */
  start() {
    if (this.held != null) {
      this.offset -= Date.now() - this.held;
      this.held = null;
    }
  }
  /** What a clock says that everybody goes by, the server's. On a device that runs fast or slow the year would turn before or after its turn, and the
   *  letters would not be there yet. Some are off by a whole hour: they have not heard that Alberta keeps its summer time, and somebody has put them
   *  right by hand. One that is wrong by a day or more was set so on purpose, and is believed. */
  agree(ms) {
    const off = ms - Date.now();
    if (!this.overridden && Math.abs(off) > 3000 && Math.abs(off) < 864e5) this.offset = off;
  }
  date() {
    return new Date(this.now());
  }
  /** The instant used for light, sun, moon and stars (photo mode can scrub it). A true instant: read it with wall() for Calgary's clock. */
  sceneDate() {
    if (this.scrubHours == null) return this.date();
    const midnight = Math.floor((this.now() + SHIFT) / 864e5) * 864e5 - SHIFT;
    return new Date(midnight + this.scrubHours * 3.6e6); // the scrubbed hour may be more than 24
  }
  /** Hour of day in Calgary as a float, 0..24, for the scene. */
  hours() {
    return wallHours(this.sceneDate());
  }
  /** Calgary's clock now: read it with getUTCHours() and the like. */
  wall() {
    return wall(this.now());
  }
  /** Calendar day in Calgary, e.g. "2026-12-31". */
  dayKey(ms = this.now()) {
    return wall(ms).toISOString().slice(0, 10);
  }
  /** Month 1..12 and day of month, and the year and weekday (0 Sunday), in Calgary. */
  monthDay() {
    const d = this.wall();
    return { month: d.getUTCMonth() + 1, day: d.getUTCDate(), year: d.getUTCFullYear(), weekday: d.getUTCDay() };
  }
  /** Randomness that changes once per day in Calgary. ?seed= pins it. */
  daily(name) {
    const base = this.seedOverride != null ? `seed:${this.seedOverride}` : `day:${this.dayKey()}`;
    return makeRng(hashString(`${base}|${name}`));
  }
  msToChangeover() {
    return this.changeover - this.now();
  }
  get turned() {
    return this.now() >= this.changeover;
  }
  /** "9d 4h", "4h 12m", "12m 05s" */
  countdown() {
    let s = Math.max(0, Math.floor(this.msToChangeover() / 1000));
    const d = Math.floor(s / 86400);
    s -= d * 86400;
    const h = Math.floor(s / 3600);
    s -= h * 3600;
    const m = Math.floor(s / 60);
    s -= m * 60;
    if (d > 0) return `${d}d ${h}h`;
    if (h > 0) return `${h}h ${m}m`;
    return `${m}m ${String(s).padStart(2, '0')}s`;
  }
}
