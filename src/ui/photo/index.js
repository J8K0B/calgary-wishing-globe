import { h } from '../dom.js';
import { wallHours } from '../../core/clock.js';
import { hotkey } from '../lens/hotkey.js';
import { hourText } from '../when.js';
import { FRAMES, dress, factsOf, inked } from './frames.js';
import { photoIcon } from './icons.js';
import { showPrint, takePicture } from './print.js';
import './photo.css';

// Photo mode. The interface steps back; what stays is a narrow strip at the lower edge with the six things a photographer decides:
// the frame, the length of the lens, how much is sharp, the hour, the weather, and whether the camera stands level.
// Two of the frames are printed ones, a ticket and a postcard: they lie over the picture as they will be on the print (frames.js).
//   P or Escape leaves, Enter takes the picture, a touch on the picture brings the thing there into focus (camera rig, event `photo`).
// Whatever was changed goes back on leaving: the hour slides home, the weather returns, the lens is given back to the camera.
const WEATHER = [
  ['calm', 'Snow'],
  ['flurry', 'Flurry'],
  ['clear', 'Clear'],
  ['mist', 'Mist'],
  ['chinook', 'Chinook'],
];
const MM = [16, 135],
  STOP = [16, 1.2]; // ends of the two sliders
const scale = ([a, b], v) => a * (b / a) ** v,
  place = ([a, b], x) => Math.max(0, Math.min(1, Math.log(x / a) / Math.log(b / a)));
const mmOf = (deg) => 12 / Math.tan((deg * Math.PI) / 360),
  fovOf = (mm) => (Math.atan(12 / mm) * 360) / Math.PI; // the short side of a 24 x 36 negative

/** The hour of the scene, moved by hand: it follows the slider like something heavy, and slides home the short way round. */
function sunDial(ctx) {
  const { clock } = ctx;
  let now = 0,
    to = 0,
    home = false,
    raf = 0,
    last = 0;
  const real = () => wallHours(clock.now());
  const step = (t) => {
    raf = 0;
    const dt = Math.min(0.25, Math.max(0.001, (t - last) / 1000));
    last = t;
    if (home) {
      const r = real();
      to = r + 24 * Math.round((now - r) / 24);
    }
    const d = to - now;
    now += ctx.calm ? d : d * (1 - Math.exp(-dt * (home ? 3.4 : 5.5)));
    if (Math.abs(to - now) < 0.004) {
      now = to;
      if (home) {
        home = false;
        clock.scrubHours = null;
        return;
      }
    } else raf = requestAnimationFrame(step);
    clock.scrubHours = Math.min(23.9995, ((now % 24) + 24) % 24);
  };
  const go = () => {
    if (!raf) {
      last = performance.now();
      raf = requestAnimationFrame(step);
    }
  };
  return {
    real,
    get moved() {
      return clock.scrubHours != null && !home;
    },
    get value() {
      return (clock.scrubHours ?? real()) % 24;
    },
    set(x) {
      if (!raf) now = this.value; // a guided walk may have left it at another hour
      home = false;
      to = x;
      go();
    },
    release() {
      if (clock.scrubHours == null) return;
      if (!raf) now = this.value;
      home = true;
      go();
    },
  };
}

export function installPhoto(ctx) {
  const { ui, bus } = ctx,
    sun = sunDial(ctx);
  let open = null;
  const toggle = () => {
    if (open) open.leave();
    else
      open = session(ctx, sun, () => {
        open = null;
      });
  };
  ui.tool({
    id: 'photo',
    label: 'Photo mode',
    icon: 'photo',
    order: 80,
    hint: 'Choose the frame, the lens, the light and the hour.',
    act: () => {
      if (!open) toggle();
    },
  });
  hotkey(ctx, 'p', toggle);
  bus.on('changeover', () => open?.leave());
  // what happens now happens at its own hour
  bus.on('ceremony', ({ on }) => {
    if (on) open?.leave();
  });
}

function session(ctx, sun, done) {
  const { ui, rig, bus, engine, weather } = ctx,
    { look } = engine.post,
    was = { aperture: look.aperture, weather: weather.kind },
    off = [],
    from = document.activeElement;
  let shape = FRAMES[0],
    card = null, // what is printed around the picture
    aspect = 0,
    eyes = 0.5, // how far down in the picture the thing looked at stands
    mm = null,
    tool = 'frame',
    gone = false,
    bare = false,
    busy = false,
    print = null,
    raf = 0,
    rect = null,
    showing = '',
    printed = '',
    looked = 0,
    hintAt = 0;

  // ---- small parts
  const slider = (label, value, text, input, extra = {}) => {
    const out = h('output', { class: 'photo-value', text: text(value) }),
      range = h('input', { type: 'range', class: 'photo-range', 'aria-label': label, min: 0, max: 1, step: 0.002, ...extra, value });
    const tell = (v = +range.value) => {
      out.textContent = text(v);
      range.setAttribute('aria-valuetext', text(v));
      range.style.setProperty('--v', (v - range.min) / (range.max - range.min));
    };
    range.addEventListener('input', () => {
      input(+range.value);
      tell();
    });
    tell(value); // exact, also between two steps of the slider
    return {
      el: [range, out],
      range,
      set(v) {
        range.value = v;
        tell(v);
      },
    };
  };
  const choice = (label, items, now, pick) =>
    h(
      'div',
      { class: 'photo-choice', role: 'group', 'aria-label': label },
      items.map(([text, value, mark]) =>
        h(
          'button',
          {
            type: 'button',
            class: 'photo-pick',
            'aria-pressed': String(value === now()),
            onclick: (e) => {
              pick(value);
              for (const b of e.currentTarget.parentNode.children)
                if (b.dataset.once == null) b.setAttribute('aria-pressed', String(b === e.currentTarget));
            },
          },
          mark || null,
          text,
        ),
      ),
    );

  // ---- the picture's edge
  const frame = h('div', { class: 'photo-frame', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'), h('i')),
    cover = h('canvas', { class: 'photo-card', 'aria-hidden': 'true', hidden: true }),
    ring = h('div', { class: 'photo-focus', 'aria-hidden': 'true' }),
    horizon = h('div', { class: 'photo-horizon', 'aria-hidden': 'true' }),
    hint = h('p', { class: 'photo-hint', role: 'status' });
  const lie = (el, r) => {
    for (const [k, v] of [
      ['left', r.x],
      ['top', r.y],
      ['width', r.w],
      ['height', r.h],
    ])
      el.style.setProperty(k, `${v}px`);
  };
  function lay() {
    const W = innerWidth,
      H = innerHeight,
      below = strip.offsetHeight,
      m = Math.min(W, H) < 500 ? 10 : 18;
    root.style.setProperty('--strip-h', `${below}px`);
    card = shape.card?.(W > H) ?? null;
    const whole = card ? card.w / card.h : shape.aspect; // of the card, or of the picture where there is none
    frame.toggleAttribute('data-free', !whole);
    root.toggleAttribute('data-card', !!card);
    cover.hidden = !card;
    eyes = card?.eye ?? 0.5;
    if (!whole) {
      rect = null;
      aspect = 0;
    } else {
      const w = Math.round(Math.min(W - 2 * m, (H - below - 2 * m) * whole)),
        hh = Math.round(w / whole),
        x = Math.round((W - w) / 2),
        y = Math.round((H - below - hh) / 2);
      rect = { x, y, w, h: hh };
      if (card) {
        const k = w / card.w,
          [a, b, c, d] = card.win;
        lie(cover, rect);
        rect = { x: x + a * k, y: y + b * k, w: c * k, h: d * k };
        printCard(w, hh);
      }
      aspect = rect.w / rect.h;
    }
    lie(frame, rect || { x: 0, y: 0, w: W, h: H });
    // the thing looked at stands in the middle of the frame, not of the screen
    const cx = rect ? rect.x + rect.w / 2 : W / 2,
      cy = rect ? rect.y + rect.h * eyes : H / 2;
    rig.frame?.({
      top: Math.max(0, 2 * cy - H),
      right: Math.max(0, W - 2 * cx),
      bottom: Math.max(0, H - 2 * cy),
      left: Math.max(0, 2 * cx - W),
    });
  }
  /** The card as it will be on the print. The hour stands on it, so it is printed again while time goes by. */
  async function printCard(w, hh) {
    const facts = factsOf(ctx),
      now = card,
      d = Math.min(2, devicePixelRatio || 1),
      what = `${shape.id} ${w} ${hh} ${d} ${Object.values(facts).join('|')}`;
    if (what === printed) return;
    printed = what;
    await inked(ctx, facts);
    if (gone || what !== printed) return;
    cover.width = Math.round(w * d);
    cover.height = Math.round(hh * d);
    dress(cover, now, facts);
  }
  /** From the desk, a narrow frame would cut the globe: take a wider lens, unless a hand has already chosen one. */
  function fitLens() {
    if (mm != null || ctx.view.inside || ctx.view.tier !== 'desk') return;
    const room = rect && rect.h * 2 * Math.min(eyes, 1 - eyes);
    rig.state.fov = aspect ? (Math.atan((Math.max(0.3153, 0.2575 / (rect.w / room)) * innerHeight) / room) * 360) / Math.PI : null;
  }
  const say = (t, ms = 3600) => {
    hint.textContent = t;
    hint.classList.add('on');
    clearTimeout(hintAt);
    hintAt = setTimeout(() => hint.classList.remove('on'), ms);
  };

  // ---- the six decisions
  const TOOLS = {
    frame: [
      'Frame',
      () =>
        choice(
          'Frame',
          FRAMES.map((f) => [f.name, f, h('i', { class: 'pick-frame', 'data-a': f.id })]),
          () => shape,
          (f) => {
            shape = f;
            lay();
            fitLens();
          },
        ),
    ],
    length: [
      'Lens',
      () =>
        slider(
          'Focal length',
          place(MM, mm ?? mmOf(ctx.camera.fov)),
          (v) => `${Math.round(scale(MM, v))} mm`,
          (v) => {
            mm = scale(MM, v);
            rig.state.fov = fovOf(mm);
          },
        ).el,
    ],
    focus: [
      'Focus',
      () => {
        if (ctx.memory.once('hint-focus')) say('Touch a thing in the picture to bring it into focus.', 4200);
        return slider(
          'How much is sharp',
          place(STOP, 4 / Math.max(0.05, look.aperture)),
          (v) => {
            const n = scale(STOP, v);
            return `f/${n < 10 ? n.toFixed(1).replace('.0', '') : Math.round(n)}`;
          },
          (v) => {
            look.aperture = 4 / scale(STOP, v);
          },
        ).el;
      },
    ],
    hour: [
      'Hour',
      () => {
        const s = slider(
            'Hour of day',
            sun.value,
            hourText,
            (v) => {
              sun.set(v);
              back.disabled = false;
            },
            { max: 24, step: 0.05 },
          ),
          back = h(
            'button',
            {
              type: 'button',
              class: 'btn photo-now',
              disabled: !sun.moved,
              onclick: () => {
                sun.release();
                s.set(sun.real());
                back.disabled = true;
              },
            },
            'Now',
          );
        s.range.classList.add('sky');
        s.range.style.setProperty('--now', sun.real() / 24);
        return [...s.el, back];
      },
    ],
    weather: [
      'Weather',
      () => {
        const c = choice(
          'Weather',
          WEATHER.map(([k, t]) => [t, k]),
          () => weather.kind,
          (k) => weather.set(k, 4),
        );
        c.append(
          h('button', { type: 'button', class: 'photo-pick', 'data-once': '', onclick: () => ctx.shake(0.85, { how: 'button' }) }, 'Shake'),
        );
        return c;
      },
    ],
    level: [
      'Level',
      () => [
        spirit,
        h('output', { class: 'photo-value', 'data-part': 'pitch' }),
        h('button', { type: 'button', class: 'btn', onclick: () => rig.flyTo({ el: 0, seconds: ctx.calm ? 0.4 : 1.1 }) }, 'Level'),
      ],
    ],
  };
  const spirit = h('div', { class: 'photo-spirit', 'aria-hidden': 'true' }, h('i'), h('b'));
  const button = (cls, label, icon, act) =>
    h('button', { type: 'button', class: `photo-key ${cls}`, 'aria-label': label, title: label, onclick: act }, icon);
  const tabs = Object.entries(TOOLS).map(([id, [label]]) => {
    const b = button('photo-tab', label, photoIcon(id), () => choose(id));
    b.dataset.tool = id;
    b.append(h('span', { class: 'photo-tab-name', 'aria-hidden': 'true', text: label }));
    return b;
  });
  const ctl = h('div', { class: 'photo-ctl' }),
    shutter = button('photo-shutter', 'Take the picture', h('i'), () => take());
  const strip = h(
    'div',
    { class: 'photo-strip paper', 'data-edge': 't l r', role: 'group', 'aria-label': 'Photo mode' },
    button('photo-leave', 'Leave photo mode', ui.icon('close', 24), () => leave()),
    h('div', { class: 'photo-tabs' }, tabs),
    ctl,
    button('photo-bare', 'Hide everything', photoIcon('bare', 25), () => strip.isConnected && hideAll(true)),
    shutter,
  );
  const root = h('section', { class: 'photo', 'aria-label': 'Photo mode', tabindex: '-1' }, frame, cover, horizon, ring, hint, strip);
  function choose(id) {
    tool = id;
    hint.classList.remove('on');
    root.dataset.tool = id;
    for (const b of tabs) b.setAttribute('aria-pressed', String(b.dataset.tool === id));
    ctl.replaceChildren(...[TOOLS[id][1]()].flat());
    showing = '';
    if (root.isConnected) lay();
  }

  function hideAll(on) {
    if (bare === on) return;
    bare = on;
    root.toggleAttribute('data-bare', on);
    strip.inert = on;
    if (on) {
      say('Touch the picture, or press any key, to bring this back.', 2200);
      if (root.contains(document.activeElement)) root.focus({ preventScroll: true });
    } else root.focus({ preventScroll: true });
  }

  // Under the glass the camera rig focuses on what was touched. From outside it keeps to the globe; here the desk may be meant as well.
  const eye = {
    at: null,
    f: 0,
    update(dt) {
      const { view, camera } = ctx;
      if (!this.at || view.inside) {
        this.at = null;
        this.f = view.focus;
        return;
      }
      const want = Math.max(0.3, camera.getWorldDirection(dir).dot(this.at) - dir.dot(camera.position));
      this.f += (want - this.f) * (ctx.calm ? 1 : 1 - Math.exp(-dt * 6));
      view.focus = this.f;
    },
  };
  function aim({ hit, ray, place: spot }) {
    if (ctx.view.inside) return !!hit;
    if (hit) {
      eye.at = hit.clone();
      return true;
    }
    if (spot !== 'room' || !ray) return false;
    // what stands on the desk
    const t = (-7.4 - ray.origin.y) / ray.direction.y;
    if (!(t > 0 && t < 120)) return false;
    eye.at = ray.origin.clone().addScaledVector(ray.direction, t);
    return true;
  }

  // ---- each frame: the level, and only while it is looked at
  const dir = ctx.camera.position.clone();
  function tick(t) {
    raf = requestAnimationFrame(tick);
    if (card && t - looked > 500) {
      looked = t;
      printCard(cover.offsetWidth, cover.offsetHeight);
    }
    if (tool !== 'level' || bare) return;
    const { camera } = ctx;
    camera.getWorldDirection(dir);
    const pitch = (Math.asin(Math.max(-1, Math.min(1, dir.y))) * 180) / Math.PI,
      y = innerHeight * 0.5 * (1 + Math.tan((pitch * Math.PI) / 180) * camera.projectionMatrix.elements[5]),
      flat = Math.abs(pitch) < 0.6;
    horizon.style.transform = `translateY(${Math.max(-50, Math.min(innerHeight + 50, y)).toFixed(1)}px)`;
    spirit.lastChild.style.transform = `translateX(${(-Math.max(-1, Math.min(1, pitch / 30)) * 44).toFixed(1)}%)`; // of the tube: the bubble never leaves it
    const text = flat ? 'level' : `${Math.round(Math.abs(pitch))}° ${pitch < 0 ? 'down' : 'up'}`;
    if (text !== showing) {
      showing = text;
      const o = ctl.querySelector('[data-part=pitch]');
      if (o) o.textContent = text;
      root.toggleAttribute('data-level', flat);
    }
  }

  // ---- the picture
  async function take() {
    if (busy || gone) return;
    busy = true;
    shutter.classList.add('busy');
    print?.close();
    print = null;
    ctx.audio.play('wood.knock', { gain: 0.35, rate: 1.7, caption: 'a shutter clicks' });
    frame.classList.add('blink');
    await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 90))); // let the button answer first: a large picture takes a moment
    try {
      const pic = await takePicture(ctx, rect && { ...rect }, card);
      if (gone) return;
      print = showPrint(ctx, pic, {
        onclose() {
          print = null;
        },
      });
      root.append(print.el);
      const quick = !matchMedia('(pointer: coarse)').matches;
      if (quick) {
        print.save();
        say(`Saved: ${pic.name}`);
      } else say('Here is your print.');
      ui.announce(quick ? `Picture saved, ${pic.w} by ${pic.h} pixels.` : 'Picture taken. Save or share it.');
    } catch (e) {
      console.error('[photo]', e);
      say('The picture did not come out. Try again.');
    } finally {
      busy = false;
      shutter.classList.remove('busy');
      frame.classList.remove('blink');
    }
  }

  // ---- in and out
  const keys = (e) => {
    if (e.isComposing || ['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return;
    const at = e.target.closest?.('button,a,input');
    if (bare && !e.key.startsWith('Arrow') && e.key !== ' ') {
      e.preventDefault();
      e.stopImmediatePropagation();
      hideAll(false);
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (print) print.close();
      else leave();
    } else if (e.key === 'Enter' && !at && !e.repeat) {
      e.preventDefault();
      e.stopImmediatePropagation();
      take();
    }
  };
  function leave() {
    if (gone) return;
    gone = true;
    cancelAnimationFrame(raf);
    clearTimeout(hintAt);
    removeEventListener('keydown', keys, true);
    for (const f of off) f?.();
    engine.updaters.splice(engine.updaters.indexOf(eye), 1);
    print?.close();
    rig.state.fov = null;
    rig.frame?.(null);
    look.aperture = was.aperture;
    sun.release();
    if (weather.kind !== was.weather) weather.set(was.weather, 5);
    root.classList.remove('on');
    root.inert = true;
    setTimeout(() => root.remove(), ctx.calm ? 30 : 380);
    bus.emit('photo', { on: false });
    ui.hide(false);
    ctx.audio.play('paper', { gain: 0.25, caption: ' ' });
    ui.announce('Photo mode is over.');
    (from?.isConnected && !from.closest('[inert]') && from.offsetParent ? from : engine.canvas).focus({ preventScroll: true });
    done();
  }

  ui.hide(true);
  bus.emit('photo', { on: true });
  engine.updaters.push(eye);
  ui.root.append(root);
  choose('frame');
  lay();
  requestAnimationFrame(() => root.classList.add('on'));
  root.focus({ preventScroll: true });
  addEventListener('keydown', keys, true);
  raf = requestAnimationFrame(tick);
  ctx.audio.play('paper.fold', { gain: 0.3, caption: ' ' });
  ui.announce('Photo mode. Enter takes the picture, Escape leaves.');
  off.push(
    bus.on('resize', () => requestAnimationFrame(lay)),
    bus.on('tap', (p) => {
      const { x, y } = p;
      if (bare) {
        hideAll(false);
        return;
      }
      if (gone || !aim(p)) return;
      ring.style.setProperty('left', `${x}px`);
      ring.style.setProperty('top', `${y}px`);
      ring.getAnimations().forEach((a) => a.cancel());
      ring.animate(
        ctx.calm
          ? [{ opacity: 1 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }]
          : [
              { opacity: 0, transform: 'scale(1.9)' },
              { opacity: 1, transform: 'scale(1)', offset: 0.2, easing: 'cubic-bezier(.3,1.6,.5,1)' },
              { opacity: 1, transform: 'scale(1)', offset: 0.75 },
              { opacity: 0, transform: 'scale(1)' },
            ],
        1500,
      );
    }),
  );
  return { leave };
}
