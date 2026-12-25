// The words on a ballot: tidied, counted as a reader counts, and never changed otherwise.
import { LIMITS } from './config.js';
import { characters } from './names.js';

/** What we store: the visitor's words exactly, less the white space around them and the characters that steer a terminal and say nothing. */
export const tidyText = (raw) =>
  (typeof raw === 'string' ? raw : '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\0-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f\ufeff\ufffe\uffff]/g, '')
    .replace(/\p{Cs}/gu, '') // halves of a character
    .trim();

/** Nothing one could read: only blanks, marks and invisible characters. */
const blank = (text) => !/[^\s\p{Cf}\p{M}]/u.test(text);

/** Up to `most` characters, or none. Returns { ok, value, code, reason }, like checkFirstName. `what` opens the sentence that says no. */
export function checkText(raw, most, what) {
  const value = tidyText(raw),
    n = characters(value);
  if (blank(value)) return { ok: true, value: '', code: '', reason: '' };
  if (n > most || value.length > LIMITS.units)
    return { ok: false, value, code: 'long', reason: `${what} ${most} characters. This is ${n}.` };
  return { ok: true, value, code: '', reason: '' };
}

/** One line: a line break or a run of blanks becomes one space. */
export const oneLine = (raw) => (typeof raw === 'string' ? raw : '').replace(/\s+/g, ' ');

/** The line that says why. It may stay empty. */
export const checkWhy = (raw) => checkText(oneLine(raw), LIMITS.why, 'There is room for');

/** An idea of one's own for the Dome. It may not stay empty. */
export function checkIdea(raw) {
  const idea = checkText(oneLine(raw), LIMITS.idea, 'The line on the ballot holds');
  return idea.ok && !idea.value
    ? { ok: false, value: '', code: 'empty', reason: 'The line is still empty. What would you do with the Dome?' }
    : idea;
}
