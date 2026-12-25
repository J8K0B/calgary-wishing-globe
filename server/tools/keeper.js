// What the keeper's tools have in common. They may run while the globe is open: every writing is done under a lock, and the globe looks at its files before
// every answer.
import { stat } from 'node:fs/promises';
import { calgaryTime } from '../../shared/draw.js';
import { Problem } from '../../shared/ledger.js';
import { readSettings } from '../settings.js';
import { Store } from '../store.js';

export const say = (...lines) => console.log(lines.join('\n'));
export function stop(...lines) {
  console.error(lines.join('\n'));
  process.exit(1);
}
/** What visitors have written, on its way to a terminal: without characters that could steer it. */
export const plain = (text) => String(text ?? '').replace(/[\p{Cc}\p{Cf}]+/gu, ' ');
export const some = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
/** "January 1, 2027 at 12:00 a.m." */
export const when = (time) => calgaryTime(typeof time === 'number' ? time : Date.parse(time));

/** Opens the folder of the globe. role: 'reader' or 'tool', see store.js. `fresh`: it need not be there yet. */
export async function openFolder(role, { now, fresh = false } = {}) {
  let settings;
  try {
    settings = readSettings();
  } catch (e) {
    stop(e.message);
  }
  const { dataDir, changeover } = settings;
  if (!fresh && !(await stat(dataDir).catch(() => null))?.isDirectory())
    stop(`There is no folder ${dataDir}. Say where the globe keeps its files: DATA_DIR=/path/to/data`);
  const store = new Store({ dataDir, now, changeover: () => changeover, warn: (text) => console.error(`! ${text}`), role });
  await store
    .open()
    .catch((e) => stop(e instanceof Problem ? 'A file has to be mended first.' : `The folder cannot be used: ${e.message}`));
  return { store, settings };
}
