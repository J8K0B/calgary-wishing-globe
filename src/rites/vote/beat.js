// Seconds that only pass while the picture moves: a ceremony told with them waits for a sleeping tab instead of running on behind it. And a guide that
// leads the camera from one sight to the next for as long as the visitor lets it.
export class Beat {
  constructor(ctx) {
    this.ctx = ctx;
    this.list = [];
    this.guides = new Set();
    this.rushed = false;
  }
  wait(seconds) {
    if (this.rushed) return Promise.resolve();
    return new Promise((done) => {
      this.list.push({ left: seconds, done });
    });
  }
  /** `promise`, or `seconds`, whichever comes first: a step that belongs to somebody else must never hold up the rest for ever. */
  within(seconds, promise) {
    return Promise.race([Promise.resolve(promise).catch((e) => console.error('[vote]', e)), this.wait(seconds)]);
  }
  /** At least `least` seconds, and then until `promise` is done, but no longer than `most`. */
  async between(least, most, promise) {
    const early = this.wait(least);
    await this.within(most, promise);
    await early;
  }
  /** Whoever waits goes on at once, and nobody waits again until calm() is called: the visitor has seen enough. */
  rush() {
    this.rushed = true;
    for (const w of this.list.splice(0)) w.done();
  }
  calm() {
    this.rushed = false;
  }
  update(dt) {
    for (let i = 0; i < this.list.length; i++) {
      const w = this.list[i];
      w.left -= dt;
      if (w.left <= 0) {
        this.list.splice(i--, 1);
        w.done();
      }
    }
    for (const g of this.guides) g.tick();
  }
  /** stopped(): somebody else has the stage. asked: the visitor has just touched something in order to see this. */
  guide(stopped = () => false, asked = false) {
    const { ctx } = this,
      guides = this.guides;
    let led = true,
      was = ctx.rig.idle ?? 9,
      flying = false,
      leg = 0;
    const g = {
      get led() {
        return led && !stopped() && !ctx.ui.panel;
      },
      /** A hand on the glass between two flights counts as well. (A mouse that only passes over it leaves `idle` at 1.) */
      tick() {
        const now = ctx.rig.idle ?? 9;
        if (!flying && now < was && now < 0.9) led = false;
        was = now;
      },
      async to(move) {
        if (!g.led || (!asked && (ctx.rig.idle ?? 9) < 0.6)) {
          led = false;
          return false;
        }
        asked = false;
        flying = true;
        const mine = ++leg,
          came = await move();
        if (mine !== leg) return false; // cut short by the next flight of this same guide, and not by the visitor
        flying = false;
        was = 0;
        if (came === false) led = false;
        return led;
      },
      free() {
        guides.delete(g);
      },
    };
    guides.add(g);
    return g;
  }
}
