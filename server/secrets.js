// Tokens and charm codes. The files hold only their hashes, made with a salt that lies beside them in salt.txt.
// A token is 32 random bytes, so a keyed hash is enough. Three words can be guessed by a patient machine, so they get scrypt.
import { createHmac, randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { charmCode } from '../shared/words.js';

/** The salt of this globe. Made once; without it nobody's token or charm code works any more. */
export async function readSalt(dir) {
  const path = join(dir, 'salt.txt');
  for (let i = 0; i < 2; i++) {
    const salt = await readFile(path, 'utf8').then(
      (t) => t.trim(),
      (e) => {
        if (e.code !== 'ENOENT') throw e;
        return '';
      },
    );
    if (salt.length >= 32) return salt;
    await writeFile(path, `${randomBytes(32).toString('base64url')}\n`, { flag: salt ? 'w' : 'wx', mode: 0o600 }).catch((e) => {
      if (e.code !== 'EEXIST') throw e;
    });
  }
  return (await readFile(path, 'utf8')).trim();
}

export const newToken = () => randomBytes(32).toString('base64url');
export const hashToken = (salt, token) => createHmac('sha256', salt).update(token).digest('base64url');
/** The id of something that was deleted, for the list that remembers only that it is gone. */
export const hashId = (salt, id) => hashToken(salt, `erased ${id}`).slice(0, 22);
export const newCharm = () => charmCode((n) => randomInt(n));

// A slow hash fills a processor for 50 ms, in one of the four threads that also read files. So only two run at a time, and
// people who sign up go before people who guess: a volley of guesses must not hold up everybody else.
const arrivals = [],
  guesses = [];
let running = 0;
function nextHash() {
  while (running < 2 && (arrivals.length || guesses.length)) {
    running++;
    (arrivals.shift() ?? guesses.shift())().finally(() => {
      running--;
      nextHash();
    });
  }
}
/**
 * `cost` is 16384 everywhere but in the tests, which have no time to be patient. `guess` is given for a code that somebody
 * has typed: it is called when the turn of this code has come, and what it throws is the answer.
 */
export const hashCharm = (salt, code, cost = 16384, guess = null) =>
  new Promise((done, fail) => {
    (guess ? guesses : arrivals).push(async () => {
      try {
        guess?.();
        done(
          await new Promise((d, f) =>
            scrypt(code, salt, 32, { N: cost, r: 8, p: 1 }, (e, key) => (e ? f(e) : d(key.toString('base64url')))),
          ),
        );
      } catch (e) {
        fail(e);
      }
    });
    nextHash();
  });

/** Compares two hashes in constant time. */
export const sameHash = (a, b) => {
  const x = Buffer.from(String(a)),
    y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
};

// No vowels, so no words by accident; no 0 1 l o, so an id can be read aloud from a spreadsheet.
const SIGNS = '23456789bcdfghjkmnpqrstvwxz';
const sign = (n) => Array.from({ length: n }, () => SIGNS[randomInt(SIGNS.length)]).join('');
/** v_... for a visitor, w_... for a wish; share ids are bare, for they sit in links. */
export const newId = (kind) => (kind === 'share' ? sign(14) : `${kind[0]}_${sign(16)}`);
