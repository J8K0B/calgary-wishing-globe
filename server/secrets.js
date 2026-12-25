// Tokens and hat checks. The files hold only their hashes, made with a salt that lies beside them in salt.txt.
// A token is 32 random bytes, so a keyed hash is enough. Three words can be guessed by a patient machine, so they get scrypt.
import { createHmac, randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { hatCheck } from '../shared/words.js';

/** The salt of this globe. Made once, unless `make` is false; without it nobody's token or hat check works any more. */
export async function readSalt(dir, make = true) {
  const path = join(dir, 'salt.txt');
  for (let i = 0; ; i++) {
    const salt = await readFile(path, 'utf8').then(
      (t) => t.trim(),
      (e) => {
        if (e.code !== 'ENOENT') throw e;
        return null;
      },
    );
    if (salt?.length >= 32 || !make) return salt ?? '';
    // Empty: another process has made it this very moment and is about to write. What stays empty is left over from a full disk
    if (salt === '' && i < 10) {
      await new Promise((r) => setTimeout(r, 20));
      continue;
    }
    await writeFile(path, `${randomBytes(32).toString('base64url')}\n`, { flag: salt === null ? 'wx' : 'w', mode: 0o600 }).catch((e) => {
      if (e.code !== 'EEXIST') throw e;
    });
  }
}

export const newToken = () => randomBytes(32).toString('base64url');
export const hashToken = (salt, token) => createHmac('sha256', salt).update(token).digest('base64url');
/** The id of something that was deleted, for the list that remembers only that it is gone. */
export const hashId = (salt, id) => hashToken(salt, `erased ${id}`).slice(0, 22);
export const newHatCheck = () => hatCheck((n) => randomInt(n));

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
 * `cost` is 16384 everywhere but in the tests, which have no time to be patient. `guess` is given for words that somebody
 * has typed: it is called when their turn has come, and what it throws is the answer.
 */
export const hashHatCheck = (salt, words, cost = 16384, guess = null) =>
  new Promise((done, fail) => {
    (guess ? guesses : arrivals).push(async () => {
      try {
        guess?.();
        done(
          await new Promise((d, f) =>
            scrypt(words, salt, 32, { N: cost, r: 8, p: 1 }, (e, key) => (e ? f(e) : d(key.toString('base64url')))),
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
/** v_... for a visitor, d_... for a draw. Share ids are bare, for they sit in links. */
export const newId = (kind) => (kind === 'share' ? sign(14) : `${kind[0]}_${sign(16)}`);
