// What every answer carries, and what the server believes about a request.
import { addressKey } from './limits.js';

/** Nothing from elsewhere, nothing inline. Pictures and films the page makes itself are blobs. */
const PAGE_POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "font-src 'self'",
  "connect-src 'self'",
  "worker-src 'self'",
  "manifest-src 'self'",
  "img-src 'self' blob: data:",
  "media-src 'self' blob:",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ');
const NEVER = ['camera', 'microphone', 'geolocation', 'display-capture', 'payment', 'usb', 'serial', 'hid', 'midi']; // names a browser does not know end up as warnings in its console

const COMMON = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer', // share ids stand in the address
  'permissions-policy': `accelerometer=(self), gyroscope=(self), ${NEVER.map((n) => `${n}=()`).join(', ')}`, // the snow follows the way a phone is held
  'cross-origin-opener-policy': 'same-origin',
  'cross-origin-embedder-policy': 'require-corp',
  'cross-origin-resource-policy': 'same-origin',
  'x-frame-options': 'DENY',
};
const PAGE_HEADERS = { ...COMMON, 'content-security-policy': PAGE_POLICY };
export const API_HEADERS = {
  ...COMMON,
  'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
  'cache-control': 'no-store',
  'content-type': 'application/json; charset=utf-8',
};

const last = (list, n) => {
  const parts = String(list || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return parts[Math.max(0, parts.length - n)] || '';
};

/** The host the visitor sees. Proxies in front of us are believed only as far as TRUST_PROXY says. */
export const hostOf = (req, proxies = 0) =>
  ((proxies && last(req.headers['x-forwarded-host'], proxies)) || req.headers.host || '').toLowerCase();
/** https://globe.example, for links that must be absolute; '' if the host makes no sense. */
export function originOf(req, proxies = 0) {
  const host = hostOf(req, proxies),
    proto = (proxies && last(req.headers['x-forwarded-proto'], proxies)) || (req.socket.encrypted ? 'https' : 'http');
  return /^(?:[a-z\d](?:[a-z\d.-]*[a-z\d])?|\[[\da-f:.]+\])(?::\d{1,5})?$/.test(host) && /^https?$/.test(proto) ? `${proto}://${host}` : '';
}
/** True where browsers trust the address: https (a proxy may say so even if nobody told us about it) and this very machine. */
const isTrusted = (req) =>
  req.socket.encrypted ||
  last(req.headers['x-forwarded-proto'], 1) === 'https' ||
  /^(?:localhost|127(?:\.\d+){3}|\[::1\])(?::\d+)?$/i.test(req.headers.host ?? '');
/** What a page carries. A phone that opens the globe over plain http at home would only complain about the opener policy in its console. */
export function pageHeaders(req) {
  const { 'cross-origin-opener-policy': opener, ...rest } = PAGE_HEADERS;
  return isTrusted(req) ? { ...rest, 'cross-origin-opener-policy': opener } : rest;
}
/** A salted name for the address a request comes from. */
export const addressOf = (req, proxies = 0) =>
  addressKey((proxies && last(req.headers['x-forwarded-for'], proxies)) || req.socket.remoteAddress);

const NEAR =
  /^(?:::ffff:)?(?:127\.|10\.|192\.168\.|169\.254\.|172\.(?:1[6-9]|2\d|3[01])\.|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)|^(?:::1$|f[cd]|fe[89ab])/i;
/** True if the address of this request belongs to a proxy nobody has told us about: then all visitors share it, and nothing that is meant for one of them may hang on it. */
export const isShared = (req, proxies = 0) => !proxies && !!req.headers['x-forwarded-for'] && NEAR.test(req.socket.remoteAddress ?? '');
/**
 * Whoever casts a ballot, for the limit on first ballots alone. Behind a proxy nobody has told us about, that is the address the proxy has added at the end of
 * its list. It is believed for nothing else, but the proxy's own address would stop everybody as soon as one person fills the hat.
 */
export const handOf = (req, proxies = 0) =>
  isShared(req, proxies) ? addressKey(last(req.headers['x-forwarded-for'], 1)) : addressOf(req, proxies);

/** True for a request that another site has sent. Programs without an Origin are fine: they carry nobody's session. */
export function isForeign(req, proxies = 0) {
  const site = req.headers['sec-fetch-site'],
    { origin } = req.headers;
  if (site && site !== 'same-origin' && site !== 'none') return true;
  if (site === 'same-origin' || origin === undefined) return false; // the browser has compared; no script can write this header
  const url = URL.canParse(origin) ? new URL(origin) : null,
    plain = (h) => h.replace(/:(80|443)$/, '');
  return !url || plain(url.host.toLowerCase()) !== plain(hostOf(req, proxies));
}
