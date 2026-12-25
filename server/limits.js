// Rate limits: token buckets, in memory only. Each visitor and each address has a bucket that fills up slowly and gives
// away one token per request. Addresses are kept as salted hashes with a salt that dies with the process.
import { createHmac, randomBytes } from 'node:crypto';
import { isIPv6 } from 'node:net';

export class Buckets {
  constructor({ burst, perMinute, now = Date.now }) {
    Object.assign(this, { burst, rate: perMinute / 60000, now });
    this.map = new Map();
  }

  #level(key) {
    const b = this.map.get(key),
      t = this.now();
    return b ? Math.min(this.burst, b.left + Math.max(0, t - b.at) * this.rate) : this.burst;
  }
  /** Seconds to wait until a token is there; 0 if there is one now. */
  wait(key) {
    const left = this.#level(key);
    return left >= 1 ? 0 : Math.ceil((1 - left) / this.rate / 1000);
  }
  /** Takes a token. Returns 0, or the seconds to wait. */
  take(key) {
    const left = this.#level(key);
    if (left < 1) return this.wait(key);
    this.map.delete(key);
    this.map.set(key, { left: left - 1, at: this.now() }); // the longest unused stand first
    if (this.map.size > 20000) this.#tidy();
    return 0;
  }
  /** Gives a token back. */
  give(key) {
    const b = this.map.get(key);
    if (b) b.left += 1;
  }
  #tidy() {
    for (const key of this.map.keys()) if (this.#level(key) >= this.burst) this.map.delete(key);
    for (const key of this.map.keys()) {
      if (this.map.size <= 20000) break;
      this.map.delete(key);
    }
  }
}

/**
 * What people need, with room to spare: so many at once, and then so many an hour. The first ballot of a visitor has a limit of its
 * own. Nobody has to say who they are here, so whoever signs up again and again could fill the hat with ballots of their own. A
 * school class or an office behind one address still gets through. For a crowd in one hall see docs/KEEPING.md.
 */
export const RATES = {
  address: [600, 36000], //  any request
  signups: [80, 1200], //    new visitors from one address
  codes: [64, 360], //       wrong hat checks from one address
  firstBallots: [64, 12], // first ballots from one address
  visitor: [240, 14400], //  any request of one visitor
};
const FREE = { take: () => 0, wait: () => 0, give: () => {} };
export function createLimits({ scale = 1, now, rates = {} } = {}) {
  return Object.fromEntries(
    Object.entries({ ...RATES, ...rates }).map(([name, r]) => [
      name,
      scale > 0 && r ? new Buckets({ burst: Math.max(1, Math.round(r[0] * scale)), perMinute: (r[1] * scale) / 60, now }) : FREE,
    ]),
  );
}

const salt = randomBytes(32);
/** An unreadable name for an address. One household on IPv6 has a whole /64 of them, and this machine two names for itself. */
export function addressKey(address = '') {
  let a = address
    .replace(/^\[([^\]]+)\](?::\d+)?$|^(\d+(?:\.\d+){3}):\d+$/, '$1$2') // some proxies write the port as well
    .replace(/^::ffff:(?=\d+\.)/i, '')
    .replace(/%.*$/, '')
    .replace(/^::1$/, '127.0.0.1');
  if (isIPv6(a)) {
    const [head, tail] = a.split('::'),
      left = head ? head.split(':') : [],
      right = tail ? tail.split(':') : [];
    a = [...left, ...Array(Math.max(0, tail === undefined ? 0 : 8 - left.length - right.length)).fill('0'), ...right]
      .slice(0, 4)
      .map((x) => parseInt(x, 16) || 0)
      .join(':');
  }
  return createHmac('sha256', salt).update(a).digest('base64url').slice(0, 22);
}
