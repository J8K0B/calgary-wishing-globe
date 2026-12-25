// What the environment says. Everything has a default; `npm start` runs without any of it.
import { CHANGEOVER_AT, HELPLINE_URL, UTC_OFFSET } from '../shared/config.js';

const ZONE = `${UTC_OFFSET < 0 ? '-' : '+'}${String(Math.abs(UTC_OFFSET)).padStart(2, '0')}:00`;
/** An instant, as milliseconds. A time without a zone is Calgary's, here as in the page (?time=), and a day alone is its first moment. */
export function readInstant(value, name = 'CHANGEOVER_AT') {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const [, day, time = '00:00', zone = ZONE] =
      /^\s*(\d{4}-\d\d-\d\d)(?:[T ](\d\d:\d\d(?::\d\d(?:\.\d+)?)?)\s*(Z|[+-]\d\d:?\d\d)?)?\s*$/i.exec(value) ?? [],
    ms = Date.parse(`${day}T${time}${zone.toUpperCase().replace(/^(...)(\d\d)$/, '$1:$2')}`);
  if (!Number.isFinite(ms)) throw new Error(`${name} is not a time: "${value}". Write it like ${CHANGEOVER_AT}.`);
  return ms;
}

/** A link that may stand in the page. */
function readLink(value, name) {
  const url = URL.canParse(value) ? new URL(value) : null;
  if (!url || !/^(https?|tel):$/.test(url.protocol)) throw new Error(`${name} is not a link: "${value}".`);
  return url.href;
}
/** One line of text, or nothing. */
const line = (value) =>
  String(value ?? '')
    .replace(/[\s\p{Cc}]+/gu, ' ')
    .trim()
    .slice(0, 200);

/** A limit is written as "64, 12": so many at once, and then so many an hour. "off" takes it away. Undefined if nothing is said. */
function readLimit(value, name) {
  if (value === undefined || value === '') return undefined;
  if (/^\s*(off|none|0)\s*$/i.test(value)) return null;
  const m = /^\s*(\d+)\s*[,;/ ]\s*(\d+(?:\.\d+)?)\s*$/.exec(value);
  if (!m || !(m[1] > 0 && m[2] > 0))
    throw new Error(`${name} is not a limit: "${value}". Write it like "64, 12": so many at once, and then so many an hour. Or "off".`);
  return [Number(m[1]), Number(m[2])];
}

/** `given` wins over the environment, the environment over the defaults. */
export function readSettings(given = {}, env = process.env) {
  const pick = (name, variable, fallback) => given[name] ?? (env[variable] || fallback);
  const number = (name, variable, fallback, most = Infinity) => {
    const n = Number(pick(name, variable, fallback));
    if (!Number.isFinite(n) || n < 0) throw new Error(`${variable} is not a number.`);
    if (n > most) throw new Error(`${variable} is ${n}, and there is nothing above ${most}.`);
    return n;
  };
  return {
    port: number('port', 'PORT', 3000, 65535),
    host: pick('host', 'HOST', undefined),
    dataDir: pick('dataDir', 'DATA_DIR', './data'),
    changeover: readInstant(pick('changeoverAt', 'CHANGEOVER_AT', CHANGEOVER_AT)),
    helplineUrl: readLink(pick('helplineUrl', 'HELPLINE_URL', HELPLINE_URL), 'HELPLINE_URL'),
    /** Who holds the draw, how to write to them, and where the full rules are: for the page /draw. */
    sponsor: line(pick('sponsor', 'SPONSOR_NAME', '')),
    contact: line(pick('contact', 'SPONSOR_CONTACT', '')),
    rulesUrl: pick('rulesUrl', 'RULES_URL', '') && readLink(pick('rulesUrl', 'RULES_URL', ''), 'RULES_URL'),
    /** How many proxies stand in front of this server. Only then is X-Forwarded-For believed. */
    proxies: /^(true|yes)$/i.test(pick('trustProxy', 'TRUST_PROXY', '')) ? 1 : number('trustProxy', 'TRUST_PROXY', 0),
    /** 1 is made for people, 0 switches the rate limits off. Three of them can be set one by one: see RATES in limits.js. */
    limitScale: number('limitScale', 'RATE_LIMIT_SCALE', 1),
    limits: Object.fromEntries(
      Object.entries({ signups: 'LIMIT_SIGNUPS', codes: 'LIMIT_CODES', firstBallots: 'LIMIT_FIRST_BALLOTS' })
        .map(([key, variable]) => [key, readLimit(given[key] ?? env[variable], variable)])
        .filter(([, rate]) => rate !== undefined),
    ),
  };
}
