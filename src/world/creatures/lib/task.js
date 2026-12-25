// Promises that keep step with the frames. A Task tells its listeners in the same frame it finishes, so what an animal does next begins
// exactly when the last thing ended, however time is being run (slow machine, photo mode, tests). It can be awaited like a promise.
export class Task {
  constructor() {
    this.done = false;
    this.value = undefined;
    this.fns = [];
  }
  finish(value) {
    if (this.done) return;
    this.done = true;
    this.value = value;
    for (const f of this.fns.splice(0)) f(value);
  }
  then(ok) {
    const t = new Task(),
      go = (v) => {
        const r = ok ? ok(v) : v;
        if (r && typeof r.then === 'function') r.then((q) => t.finish(q));
        else t.finish(r);
      };
    if (this.done) go(this.value);
    else this.fns.push(go);
    return t;
  }
  catch() {
    return this;
  }
  finally(fn) {
    return this.then((v) => {
      fn();
      return v;
    });
  }
}
export const done = (value) => {
  const t = new Task();
  t.finish(value);
  return t;
};
/** Run a generator whose yields are Tasks (or promises): a script for an animal. */
export function play(fn) {
  const out = new Task(),
    it = fn();
  const step = (v) => {
    const r = it.next(v);
    if (r.done) out.finish(r.value);
    else if (r.value && typeof r.value.then === 'function') r.value.then(step);
    else step(r.value);
  };
  step();
  return out;
}
/** The first of several to finish. */
export const first = (...tasks) => {
  const t = new Task();
  for (const q of tasks) q.then((v) => t.finish(v));
  return t;
};
export const all = (tasks) => {
  const t = new Task();
  let n = tasks.length;
  if (!n) t.finish();
  for (const q of tasks)
    if (q?.then)
      q.then(() => {
        if (!--n) t.finish();
      });
    else if (!--n) t.finish();
  return t;
};
