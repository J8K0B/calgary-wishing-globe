// A tiny synchronous event bus. Event names are listed in docs/ARCHITECTURE.md.
export class Bus {
  #m = new Map();
  on(name, fn) {
    if (!this.#m.has(name)) this.#m.set(name, new Set());
    this.#m.get(name).add(fn);
    return () => this.off(name, fn);
  }
  once(name, fn) {
    const off = this.on(name, (d) => {
      off();
      fn(d);
    });
    return off;
  }
  off(name, fn) {
    this.#m.get(name)?.delete(fn);
  }
  emit(name, detail) {
    const set = this.#m.get(name);
    if (!set) return;
    for (const fn of [...set]) {
      try {
        fn(detail);
      } catch (e) {
        console.error(`[bus] listener for "${name}" failed`, e);
      }
    }
  }
}
