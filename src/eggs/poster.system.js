import { h } from '../ui/dom.js';
import { glyphs } from '../core/fonts.js';
import { read } from './poster/gesture.js';
import './poster/poster.css';

// What can be drawn into the breath on the glass, besides names and hearts.
//
// The roof of the Saddledome in one line: a sheet of poster stock comes up, a cylinder rolls over it four times, and what one has been looking at hangs there
// as a show poster for half a minute. It goes on living meanwhile, ten sheets a second. A tap, Escape or another stroke brings the globe back.
// A moustache, in one line or in two: it stays where it was drawn, as a real one.
//
//   poster/gesture.js   reads the strokes      poster/press.js   prints      poster/type.js   sets the letters      poster/moustache.js   the moustache
//
// event  poster { on }    nothing should be written over it: lines wait until it is gone
const ID = 'one-line',
  LIP = 'moustache',
  IN = 3.3,
  OUT = 0.95,
  STAY = 30;
const PASS = (i) => 0.24 + i * 0.185; // when the cylinder starts on plate i, see press.js

export default {
  id: 'poster',
  order: 80,
  init(ctx) {
    const { engine, bus, quality, flags, ui } = ctx,
      { post } = engine,
      { look } = post;
    let press = null,
      making = null,
      state = 'off', // 'in', 'on', 'out'
      w = 0,
      stay = 0,
      pass = 0,
      turn = 0,
      photo = false,
      walked = false,
      shown = false,
      strip = null, // the two buttons below it
      kept = null; //  the print of it that lies on the table

    /** Fetch and compile the press. Done in idle time once everything else is there, so the secret answers at once. */
    const prepare = () =>
      (making ??= import('./poster/press.js')
        .then(async ({ Press }) => {
          const p = new Press(post);
          await engine.compile(post.programs(p.mats));
          return (press = p);
        })
        .catch((e) => {
          making = null;
          throw e;
        }));
    bus.once('detailed', () =>
      setTimeout(
        () =>
          prepare()
            .then(ready)
            .catch(() => {}),
        5000,
      ),
    );

    /** The interface steps aside. In a guided walk its strip stays, and the sheet is set above it. */
    function aside(on) {
      ui.root?.toggleAttribute('data-poster', on);
      if (!walked && !photo) ui.hide(on);
      bus.emit('poster', { on });
    }

    async function on() {
      if (state !== 'off') return;
      state = 'in';
      const mine = ++turn; // whoever turns back while the press is still being set up is not overruled
      walked = !!ctx.walk.playing;
      try {
        const name = ctx.owner?.firstName || ctx.visitor?.firstName || 'Tonight',
          p = await prepare();
        await glyphs(`${p.words} ${name.toLocaleUpperCase()}`, ['Sancreek', 'Zilla Slab']);
        if (mine !== turn) return;
        aside(true);
        if (!walked && !flags.still) offer();
        p.job({ name, below: (walked ? (ui.inset?.bottom ?? 0) : (strip?.offsetHeight ?? 0)) / (engine.cssH || innerHeight) }); // the sheet stands above them
        p.open();
        p.leaving = false;
        p.steady = ctx.calm || flags.still;
      } catch (e) {
        console.error('[poster]', e);
        if (mine === turn) state = 'off';
        return;
      }
      w = 1e-3;
      pass = 0;
      quality.paused = true;
      if (flags.still) {
        w = 1;
        arrive();
      } else ctx.audio.play('paper', { gain: 0.8, caption: 'a sheet of paper goes into the press' });
      look.woodblock = w;
    }
    function arrive() {
      state = 'on';
      stay = STAY;
      ctx.discover(ID);
      const { firstName } = ctx.owner ?? {};
      ui.announce?.(
        `The globe is a show poster now: The Saddledome, ${firstName ? `${firstName}, ` : ''}Calgary, Alberta. Escape brings the globe back.`,
      );
      if (!strip) return;
      strip.inert = false;
      strip.classList.add('here');
    }
    function off() {
      if (state !== 'on' && state !== 'in') return;
      turn++;
      kept?.close();
      put();
      if (!w) {
        state = 'off'; // nothing to be seen yet
        return;
      }
      state = 'out';
      press.leaving = true;
      aside(false);
      ctx.audio.play('paper', { gain: 0.6, rate: 1.12, caption: ' ' });
    }
    function end() {
      state = 'off';
      w = look.woodblock = 0;
      press?.close();
      quality.paused = false;
      quality.settle();
    }

    // ---- keep it, or go back
    /** There from the beginning, below the edge of the window: its height says how much room the sheet has to leave. */
    function offer() {
      strip = h(
        'div',
        { class: 'poster-keys paper', 'data-edge': 't', role: 'group', 'aria-label': 'The poster' },
        h('button', { class: 'btn red', type: 'button', onclick: keep }, 'Keep the poster'),
        h('button', { class: 'btn', type: 'button', onclick: off }, 'Back to the globe'),
      );
      strip.inert = true;
      ui.root.append(strip);
    }
    function put() {
      const s = strip;
      strip = null;
      if (!s) return;
      if (s.contains(document.activeElement)) engine.canvas.focus({ preventScroll: true });
      s.classList.remove('here');
      s.inert = true;
      setTimeout(() => s.remove(), 500);
    }
    /** The sheet once more, larger than the screen and with nothing left free for the strip. */
    async function keep(e) {
      const button = e?.currentTarget;
      if (!button || button.disabled) return;
      button.disabled = true;
      stay = Math.max(stay, STAY);
      try {
        const [{ showPrint }] = await Promise.all([import('../ui/photo/print.js'), import('../ui/photo/photo.css')]);
        await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 60))); // the button answers first: a large picture takes a moment
        if (state !== 'on') return;
        const W = engine.cssW,
          H = engine.cssH,
          most = engine.software ? W * H : { high: 6e6, medium: 4.2e6, low: 2.6e6 }[quality.tier] || 2.6e6,
          k = Math.max(1, Math.min(3, Math.sqrt(most / (W * H)), (ctx.renderer.capabilities.maxTextureSize || 4096) / Math.max(W, H))),
          { name, below } = press;
        press.job({ name, below: 0 });
        const cv = engine.capture(Math.round(W * k), Math.round(H * k));
        press.job({ name, below });
        const blob = await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.94)),
          pic = { blob, w: cv.width, h: cv.height, name: 'the-saddledome.jpg' };
        cv.width = 0;
        if (!blob) throw new Error('no picture');
        if (state !== 'on') return;
        kept = showPrint(ctx, pic, {
          onclose() {
            const had = kept?.el.contains(document.activeElement);
            kept = null;
            button.disabled = false;
            if (had && strip) button.focus();
          },
        });
        kept.el.classList.add('poster-print');
        kept.el.querySelector('img').alt = 'The poster';
        ui.root.append(kept.el);
        kept.el.querySelector('.btn').focus({ preventScroll: true });
        ui.announce?.('Here is your poster. Save or share it.');
      } catch (err) {
        console.error('[poster] keep', err);
        button.disabled = false;
      }
    }

    // ---- the moustache
    let lip = null,
      coming = null,
      show = 0,
      late = 0,
      last = 0,
      pause = null; // [seconds, done, show], see wait
    const ready = () =>
      (coming ??= import('./poster/moustache.js')
        .then(async ({ Moustache }) => {
          const m = new Moustache(ctx);
          m.onhorn = () => ctx.discover(LIP);
          await engine.rehearsal.run(engine.room);
          return (lip = m);
        })
        .catch((e) => {
          coming = null;
          throw e;
        }));
    /** Somebody has drawn one: it grows where the lines are. */
    async function sprout(points) {
      const p = points.filter(Boolean),
        us = p.map((q) => q[0]),
        vs = p.map((q) => q[1]),
        mid = (a) => (Math.min(...a) + Math.max(...a)) / 2,
        ends = [Math.min(...us), mid(us), Math.max(...us)],
        v = mid(vs),
        [a, m, b] = ends.map((u) => ctx.glass.point(u, v)); // now, the globe may turn while it is fetched
      try {
        await ready();
        lip.grow(m, a, b); // one that sits somewhere else already comes over
      } catch (e) {
        console.error('[moustache]', e);
      }
    }
    /** Resolves false when it has been called for once more meanwhile. A slow machine takes several of these steps in one picture. */
    const wait = (s) => {
      if (late >= s) {
        late -= s;
        return true;
      }
      return new Promise((done) => {
        pause = [s - late, done, show];
        late = 0;
      });
    };
    ctx.eggs.define(LIP, async () => {
      show++;
      pause?.[1](false);
      pause = null;
      await ready();
      if (lip.on) lip.off();
      await lip.show(wait);
    });

    // ---- what brings it, and what ends it
    let half = null; // a stroke that was nothing by itself, and when
    bus.on('glass:stroke', ({ points } = {}) => {
      if (state === 'on') return off();
      if (state !== 'off' || !points) return;
      const shape = engine.cssW / engine.cssH,
        now = performance.now(),
        both = half && now - half.at < 5000 ? [...half.points, null, ...points] : null,
        what = read(points, shape) || (both && read(both, shape) === LIP ? LIP : '');
      half = what ? null : { points, at: now };
      if (what === LIP) sprout(read(points, shape) ? points : both);
      else if (what) on();
    });
    bus.on('tap', (o) => {
      if (photo) return;
      if (state === 'on') {
        o.touch = o.hit = null; // the picture is not where it seems to be: this one only turns the sheet back
        off();
      } else if (lip?.on && !ctx.view.inside && o.place === 'in') {
        const p = ctx.glass.point(o.u, o.v);
        if (!p || !lip.covers(p)) return;
        o.touch = o.hit = null;
        lip.leave();
      }
    });
    addEventListener(
      'keydown',
      (e) => {
        if (e.key !== 'Escape' || !w || state === 'out' || photo || ui.panel) return;
        e.stopImmediatePropagation();
        if (kept) kept.close();
        else off();
      },
      true,
    );
    bus.on('photo', ({ on: yes }) => {
      photo = !!yes;
      if (!photo && (state === 'on' || state === 'in') && !walked) ui.hide(true); // whoever photographs the poster comes back to it
      if (strip) strip.hidden = photo;
    });
    bus.on('changeover', off);
    bus.on('ceremony', ({ on: yes, id }) => {
      if (!yes || id === ID) return;
      off();
      lip?.leave();
    });
    bus.on('context:lost', () => {
      turn++;
      if (state === 'off') return;
      put();
      if (state !== 'out') aside(false);
      end();
    });
    ctx.eggs.define(ID, on);

    return {
      on,
      off,
      get state() {
        return state;
      },
      update(dt) {
        // breath fades by the clock on the wall, however long a frame takes, and so whoever draws in it goes by the same one
        const now = performance.now(),
          real = flags.still ? dt : Math.max(dt, Math.min(0.25, (now - last) / 1000));
        last = now;
        if (pause && (pause[0] -= real) <= 0) {
          const [left, done, mine] = pause;
          pause = null;
          late = Math.min(0.5, -left);
          done(mine === show);
        }
        if (lip?.on) {
          if (shown && !ctx.walk.shows(LIP)) lip.leave(); // the walk goes on
          shown = ctx.walk.shows(LIP);
          lip.update(dt, photo || state !== 'off');
        }
        if (state === 'off') return;
        if (walked && state !== 'out' && !ctx.walk.shows(ID)) off(); // the walk goes on
        if (state === 'in' && w > 0) {
          w = Math.min(1, w + dt / (press.steady ? 1.1 : IN));
          // there it goes, once for every ink
          if (!press.steady && pass < 8 && w > PASS(pass >> 1) + (pass & 1) * 0.15) {
            if (pass & 1) ctx.audio.play('wood.knock', { gain: 0.3, rate: 0.52 + (pass >> 1) * 0.05, caption: ' ' });
            else
              ctx.audio.play('page', { gain: 0.5, rate: 0.62 + (pass >> 1) * 0.06, caption: pass ? ' ' : 'a roller goes over the paper' });
            pass++;
          }
          if (w === 1) arrive();
        } else if (state === 'on') {
          if (!photo && !kept && (stay -= dt) <= 0) off();
        } else if (state === 'out') {
          w -= dt / OUT;
          if (w <= 0) return end();
        } else return;
        look.woodblock = w;
      },
    };
  },
};
