import { atHat, isTall } from '../vote/views.js';
import { seat } from './seats.js';
import {
  AWAY,
  COUNT,
  END,
  GOLD,
  GOLDEN,
  GREET,
  HAT,
  HOWL,
  LATE,
  LIVE,
  MORE,
  MUSIC,
  POST,
  SHORT,
  SNOW,
  STIR,
  TEN,
  TOSS,
  YEAR,
  lampsAfter,
  lampsAt,
  wheelAt,
} from './when.js';
import { WORDS } from './words.js';

// Midnight. One script for every way of coming to it:
//   live     by the clock in Calgary, so that two globes side by side do the same thing in the same second
//   again    by its own time, from the last seconds on: the tab was asleep, or the page still loading, when the year turned less than two minutes ago
//   late     by its own time, for a visitor who comes hours or days later
//   egg      a rehearsal on request, after which everything is as it was
// `s` is the time in seconds from the instant the year turns. The script waits for values of s and never for numbers of frames, and a scene that has been
// slept through is left out. The visitor may turn the globe, read or write at any time: then all of this happens without the camera.
const PEACE = 14, // seconds the camera stays away from somebody who has just used it
  TOLD = 200; //     the longest it can take, for the stage

export class Show {
  constructor(ctx) {
    Object.assign(this, {
      ctx,
      on: false,
      s: 0,
      cut: false,
      struck: null,
      began: 0,
      waits: [],
      touched: -99,
      flying: 0,
      last: 0,
      told: 0,
      whole: null,
      live: false,
      real: true,
      byClock: false,
    });
    this.off = ctx.bus.on('photo', (e) => (this.photo = !!e.on));
  }

  // ---- time ----------------------------------------------------------------------------------------------------------------------
  until(s) {
    if (this.cut || this.s >= s) return Promise.resolve();
    return new Promise((done) => this.waits.push([s, done]));
  }
  /** A scene that begins at second s. Whoever wakes up more than `grace` seconds later has missed it. Nobody waits for its end: the next one has its own time. */
  async at(s, scene, grace = 3) {
    await this.until(s);
    if (!this.cut && this.s < s + grace) scene();
  }
  update(dt) {
    const { ctx } = this;
    this.watch(ctx.engine.time);
    if (!this.on) return;
    const now = ctx.clock.now(),
      gap = (now - this.last) / 1000;
    this.last = now;
    if (!this.byClock) this.s += dt;
    else {
      const s = -ctx.clock.msToChangeover() / 1000;
      if (gap > 3) this.woke(s);
      else this.s = s;
    }
    this.tick();
    for (let i = 0; i < this.waits.length; i++) if (this.cut || this.waits[i][0] <= this.s) this.waits.splice(i--, 1)[0][1]();
  }
  /** The tab slept, or the machine did. Before midnight the clock is still right; whoever slept through the stroke gets it now. */
  woke(now) {
    if (this.struck == null && now < -3) {
      this.s = now;
      return;
    }
    this.byClock = false;
    if (this.struck != null) return; // it goes on where it stopped
    this.live = now < LIVE;
    this.s = -4;
  }
  /** Once a second before the stroke: the wheel, the clapping, the board. */
  tick() {
    const { ctx } = this;
    if (this.struck != null || this.cut) return;
    if (this.s >= 0) return this.strike();
    const left = Math.ceil(-this.s);
    if (left === this.told) return;
    this.told = left;
    const w = wheelAt(left);
    if (w) ctx.wheel.write(...w);
    if (left > TEN) return;
    ctx.audio.play('clap', { at: ctx.dome.at, gain: 0.45 + 0.05 * (TEN - left), rate: 0.96 + 0.01 * (left % 3), caption: '' });
    ctx.dome.board([String(left)], 1.7);
    if (!this.byClock) ctx.marquee.say([String(left)], 1.7); // on the night itself it counts by itself
    const i = [10, 7, 4].indexOf(left);
    if (i >= 0) ctx.say(WORDS.count[i], { who: 'crowd', seconds: i === 2 ? 3.4 : 2.45, fresh: 1.5 });
  }
  /** How many of the lamps burn just now. */
  burning(total) {
    if (this.struck != null) return this.cut ? total : lampsAfter(this.s - this.struck, total, this.ctx.calm ? 3.6 : 1.8);
    return this.byClock ? lampsAt(-this.s, total) : lampsAt(-this.s, total, -this.began);
  }

  // ---- the camera ------------------------------------------------------------------------------------------------------------------
  /** Between two flights a hand on the glass counts. (A mouse that only passes over it leaves `idle` at 1.) */
  watch(t) {
    const now = this.ctx.rig.idle ?? 9;
    if (!this.flying && now < this.idle && now < 0.9) this.touched = t;
    this.idle = now;
  }
  /** Nobody is reading, writing, taking a photograph or turning the globe. The hand that wiped the frost away does not count. */
  get free() {
    const { ctx, touched } = this;
    return (
      !this.cut &&
      !ctx.ui.panel &&
      !this.photo &&
      !ctx.flags.still &&
      (touched < (this.entered ?? -99) + 1.5 || ctx.engine.time > touched + PEACE)
    );
  }
  async fly(move) {
    if (!this.free) return false;
    this.flying++;
    try {
      return await move();
    } finally {
      this.flying--;
      this.idle = 0;
    }
  }
  /** To one of the places in seats.js. Calm: a long way is a short fade. */
  seat(name, seconds) {
    const { ctx } = this,
      to = name === 'hat' ? atHat(ctx) : seat(name, ctx),
      time = ctx.calm ? undefined : ctx.view.inside ? seconds : Math.max(4, seconds);
    return this.fly(() => (to.focus ? ctx.rig.focusOn(to, { seconds: time }) : ctx.rig.flyTo({ ...to, seconds: time })));
  }
  tell(text, o) {
    if (!this.cut) this.ctx.say(text, { fresh: 5, ...o });
  }
  get name() {
    const { visitor, owner } = this.ctx;
    return visitor?.firstName || (owner?.mine !== false && owner?.firstName) || '';
  }

  // ---- the script --------------------------------------------------------------------------------------------------------------------
  /** kind: live | again | late | egg. real: it counts, and is remembered. short: without the last part. line: what is said first. */
  run({ kind, real = true, short = false, line = '' }) {
    if (this.on) return this.whole;
    const { ctx } = this,
      byClock = kind === 'live';
    Object.assign(this, { on: true, cut: false, struck: null, told: 0, waits: [], real, short, byClock, last: ctx.clock.now() });
    this.live = byClock || kind === 'again';
    this.s = this.began = byClock ? -ctx.clock.msToChangeover() / 1000 : kind === 'again' ? -4 : LATE;
    return (this.whole = this.play(line)
      .catch((e) => console.error('[changeover]', e))
      .then(() => this.finish()));
  }
  async play(line) {
    const { ctx } = this,
      { audio, dome, hat, snow, sky } = ctx;
    await this.take();
    this.before = { weather: ctx.weather.kind, day: !this.byClock && sky.night < 0.75, crowd: dome.crowd.level };
    ctx.ui.quiet();
    if (this.byClock && ctx.walk.playing) ctx.walk.roam?.(); // the walk waits: this happens only once
    ctx.bus.emit('changeover', { live: this.live, rehearsal: !this.real });
    audio.prepare(
      'musicbox.auld',
      'goal.horn',
      'crowd.cheer',
      'train.bell',
      'coyote.howl',
      'firework.launch',
      'firework.burst',
      'firework.crackle',
    );
    ctx.weather.set('clear', 6);
    if (this.before.day) sky.shift(24, ctx.calm ? 5 : 3.5); // midnight is dark

    // ---- before
    if (this.s < STIR - 4) {
      this.seat('wide', 8);
      this.tell(WORDS.gather);
      await this.at(STIR, () => {
        this.seat('hat', 5);
        hat.stir(COUNT + 6 - this.s);
        this.tell(WORDS.hat);
      });
      await this.at(COUNT, () => this.seat('count', 5));
    } else if (this.s < -5) {
      this.seat('count', 4.5);
      if (line) this.tell(line, { seconds: 3.4 });
    } else this.seat('count', 2.5);
    await this.at(-TEN - 0.15, () => ctx.ui.quiet(), 9); // the strip is the crowd's now

    // ---- the stroke: see strike()
    await this.until(0);
    await this.at(0.5, () => this.seat('sky', 5), 6);
    await this.at(GREET, () => this.tell((this.short ? WORDS.belated : WORDS.greet)(this.name), { seconds: 7 }), 9); // the one line nobody may miss
    await this.at(MUSIC, () => audio.play('musicbox.auld'), 12);
    await this.at(YEAR - 2.2, () => {
      const tall = isTall(ctx);
      ctx.fireworks.launch({
        at: [0, tall ? 4.4 : 4.15, -0.8],
        shape: '2027',
        size: tall ? 1.5 : 2.2,
        color: ['lantern', 'amber'],
        delay: 2.2,
      });
    });
    await this.at(MORE, () => ctx.fireworks.show(6.5));

    // ---- the hat
    await this.at(HAT, () => {
      this.seat('hat', 3.6);
      hat.stir(TOSS - HAT + 1);
      this.tell(WORDS.chance);
      ctx.coyote.sit(); // he had better be at his mailbox in time
    });
    await this.at(TOSS - 1.6, () => this.seat('toss', 2.2));
    await this.at(TOSS, () => {
      const [x, , z] = ctx.hat.at,
        [side, ...rest] = GOLDEN.hang;
      hat.toss({ ...GOLDEN, hang: [isTall(ctx) ? 0.6 * side : side, ...rest], name: null });
      if (!ctx.calm) snow.whirl({ at: [x, 0, z], seconds: 6, power: 0.7, radius: 0.5, height: 4 });
      this.tell(WORDS.toss, { seconds: 3 });
    });
    await this.at(GOLD, () => this.tell(WORDS.gold));
    await this.at(AWAY, () => this.seat('far', 4));
    await this.at(HOWL, () => {
      this.seat('coyote', 4.2);
      ctx.coyote.howl(3.2);
    });
    await this.at(POST, () => {
      ctx.coyote.note(true, { to: '?' });
      this.tell(WORDS.howl);
    });

    // ---- one thing at a time: first what has happened, then the brand for it
    await this.at(SNOW, () => {
      if (!document.hidden) ctx.discover('names-in-the-hat');
      ctx.coyote.leave();
      if (this.short) return this.home(5);
      snow.gold(this.real ? 40 : 20);
      ctx.fireworks.show(this.real ? 12 : 8);
      this.home(5.5);
    });
    if (this.short) return this.until(SHORT);
    if (this.real) await this.at(SNOW + 8, () => this.tell(ctx.owner?.mine === false ? '' : WORDS.post), 8);
    await this.until(END);
  }
  /** It lets whatever has the stage finish its step, and then takes over. At midnight itself it can wait for a ballot that is still on its way into the hat. */
  async take() {
    const { ceremony } = this.ctx,
      last = this.byClock ? Math.max(this.s + 1, COUNT) : this.s + 0.6;
    while (ceremony.busy && ceremony.id !== 'changeover' && this.s < last && !this.cut) await this.until(this.s + 0.2);
    if (ceremony.busy && ceremony.id !== 'changeover') ceremony.end(ceremony.id);
    ceremony.begin('changeover', TOLD);
  }
  /** The year has turned. All of it in one frame, and the lamps run round the ring (see burning). */
  strike() {
    const { ctx } = this,
      { audio, dome, fireworks, train } = ctx;
    this.struck = this.s = Math.max(0, this.s);
    ctx.bus.emit('changeover:stroke', { live: this.live, rehearsal: !this.real });
    ctx.ui.quiet();
    ctx.ui.announce(WORDS.aloud);
    dome.horn();
    dome.glow(1);
    dome.crowd.fill(1, 1);
    dome.crowd.cheer(1);
    dome.board(['HAPPY', 'NEW YEAR'], END);
    ctx.wheel.write('2027', HAT + 5);
    if (!this.byClock) ctx.marquee.say(['HAPPY', 'NEW YEAR'], END); // on the night itself it does so by itself
    fireworks.show(5.4);
    ctx.tower.flame(true, END);
    train.pass();
    for (let i = 0; i < 4; i++)
      audio.play('train.bell', { at: ctx.tower.at, gain: 0.8, delay: 0.5 + i * 0.75, ...(i ? { caption: '' } : {}) });
    audio.play('crowd.cheer', { at: dome.at, delay: 0.15 });
    ctx.snow.flash({ at: [0, 0.5, 0.5], r: 3.4, color: 'lantern', seconds: 1.6 });
  }
  home(seconds) {
    return this.fly(() => this.ctx.rig.home(this.ctx.calm ? {} : { seconds }));
  }
  /** Seen enough: what is left happens at once and without words. */
  skip() {
    if (!this.on || this.cut) return;
    if (this.free) this.ctx.rig.home({ seconds: 2.4 });
    this.cut = true;
    this.ctx.ui.quiet();
  }
  /** Everything goes back to how it was. */
  finish() {
    const { ctx, real, live, struck, before } = this,
      { turned } = ctx.clock;
    if (this.cut && (struck != null || this.s > -TEN)) ctx.discover('names-in-the-hat');
    if (before?.day) ctx.sky.shift(null, 7);
    if (before && (!real || !turned)) ctx.weather.set(before.weather, 12);
    ctx.dome.glow(null);
    if (before) ctx.dome.crowd.fill(before.crowd, 6);
    if (!turned || this.cut) {
      ctx.marquee.say(null);
      ctx.wheel.write(null);
      ctx.dome.board(null);
      ctx.tower.flame(false); // on New Year's Eve it burns anyway, and lights itself again
      ctx.hat.stir(0);
    }
    ctx.coyote.note(false); // whoever is the one gets a letter with a name on it
    this.on = false;
    ctx.ceremony.end('changeover');
    ctx.bus.emit('changeover:done', { live, rehearsal: !real });
    if (!real && !turned && !this.cut) ctx.say(WORDS.back(ctx.clock), { kind: 'note' });
  }
  dispose() {
    this.off?.();
    this.cut = true;
  }
}
