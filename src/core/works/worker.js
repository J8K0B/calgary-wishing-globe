// The door of the workshop, and both sides of it: open(url) on the page starts a worker that runs this very file; inside, it sets up the
// little of a page that some modules look for while they load, and then lets the bench in, whose address it was given.
// (A worker made from new URL('./x.js', import.meta.url) would carry the whole world a second time. This way it shares the files the page has
// loaded already. This file must not import anything: whatever it imported would be running before the room is ready.)
export const open = (bench) => {
  const w = new Worker(import.meta.url, { type: 'module', name: 'workshop' });
  w.postMessage({ bench });
  return w;
};

if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  const element = () => ({
    style: {},
    dataset: {},
    relList: { supports: () => true },
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    setAttribute() {},
    append() {},
    appendChild() {},
    remove() {},
    addEventListener(type, f) {
      if (type === 'load') queueMicrotask(() => f({ type }));
    },
    removeEventListener() {},
    getContext: () => null,
  });
  self.window = self;
  self.document = {
    hidden: false,
    documentElement: element(),
    head: element(),
    body: element(),
    createElement: element,
    createElementNS: element,
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    getElementsByTagName: () => [],
    addEventListener() {},
    removeEventListener() {},
  };
  self.matchMedia ??= () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  // some files put a worker of their own to work while they load. The page has done that already: the Rockies would be carved once more in every workshop
  self.Worker = class {
    postMessage() {}
    terminate() {}
  };
  const early = []; // what the page says before the bench stands
  self.onmessage = (e) => {
    if (!e.data.bench) {
      early.push(e);
      return;
    }
    import(/* @vite-ignore */ e.data.bench)
      .then(({ work }) => work(self, early))
      .catch((x) => self.postMessage({ closed: String(x?.stack || x) }));
  };
}
