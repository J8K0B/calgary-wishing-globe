import { press, emboss, write } from './press.js';

// Seals and brushwork take ten to fifty milliseconds each: too long while a page is turning. A worker does them; where
// none may run (an old browser, a strict wrapper around the page) they are done here, one at a time, between frames.
let worker = null,
  dead = false,
  ids = 0,
  idle = 0;
const open = new Map();
const here = (job) => ({ press, emboss, write })[job.kind](job);
let line = Promise.resolve();
const later = (job) =>
  (line = line
    .catch(() => {})
    .then(() => new Promise((ok) => setTimeout(ok, 0)))
    .then(() => here(job)));

function start() {
  try {
    worker = new Worker(new URL('./press.worker.js', import.meta.url), { type: 'module', name: 'seals' });
    worker.onmessage = ({ data: { id, out, error } }) => {
      const p = open.get(id);
      if (!p) return;
      open.delete(id);
      if (error) later(p.job).then(p.ok, p.no);
      else p.ok(out);
      rest();
    };
    worker.onerror = (e) => {
      e.preventDefault?.();
      dead = true;
      worker?.terminate();
      worker = null;
      for (const p of open.values()) later(p.job).then(p.ok, p.no);
      open.clear();
    };
  } catch {
    dead = true;
    worker = null;
  }
}
/** Nothing to do for half a minute: let the thread go. */
function rest() {
  clearTimeout(idle);
  if (!open.size)
    idle = setTimeout(() => {
      if (!open.size) {
        worker?.terminate();
        worker = null;
      }
    }, 30000);
}

/** A job from seal.js -> its pixels. */
export function work(job) {
  if (!worker && !dead) start();
  if (!worker) return later(job);
  return new Promise((ok, no) => {
    const id = ++ids;
    open.set(id, { job, ok, no });
    clearTimeout(idle);
    worker.postMessage({ id, job });
  });
}
