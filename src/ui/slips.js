import { h, uid, FOCUSABLE } from './dom.js';
import { icon } from './icons.js';
import { onBack } from './back.js';
import './slips.css';

// Paper slips: the only kind of panel there is. One at a time, no backdrop, nothing behind it is blocked.
//
//   ctx.ui.define('fortune', {
//     title: 'Your fortune',            // string, or (data) => string
//     kicker: 'One a day',              // optional, a line of small capitals over the title; string, or (data) => string
//     tall: false,                      // take the whole height a slip may have (book pages), instead of what the content needs
//     className: '',
//     build(el, data, api) {},          // fill the empty element; may be async
//     focus: 'input',                   // optional selector to focus on opening with a mouse or keyboard; default the title
//     onClose() {},
//   });
//   api: { el (the slip), body, id, close(), title(text), rebuild(data), fit() }
export function createSlips(ctx, shell) {
  const { bus } = ctx,
    defs = new Map(),
    waiting = new Map();
  const host = h('div', { class: 'slips' });
  shell.append(host);
  let cur = null; // { id, def, el, api, opener }
  const back = onBack(() => shut());

  function define(id, def) {
    defs.set(id, def);
    bus.emit('panel:defined', { id });
    // asked for before its author had loaded
    if (waiting.has(id)) {
      const d = waiting.get(id);
      waiting.delete(id);
      open(id, d);
    }
  }

  function open(id, data) {
    const def = defs.get(id);
    waiting.clear(); // only the latest wish counts
    if (!def) {
      waiting.set(id, data);
      return false;
    }
    if (cur?.id === id) {
      cur.api.rebuild(data);
      return true;
    }
    const from = document.activeElement,
      opener = cur ? cur.opener : from && from !== document.body ? from : null;
    if (cur) leave(cur, false);

    const tid = uid('slip'),
      title = h('h2', { id: tid, class: 'title', tabindex: '-1' }),
      kicker = def.kicker ? h('p', { class: 'kicker' }) : null;
    const body = h('div', { class: 'slip-body' });
    const close = h(
      'button',
      { class: 'slip-close', type: 'button', 'aria-label': 'Close', onclick: () => api.close() },
      icon('close', 24),
    );
    const head = h('div', { class: 'slip-head' }, h('div', { class: 'slip-name' }, kicker, title), close);
    const el = h(
      'section',
      {
        class: `slip paper ${def.className || ''}`,
        'data-id': id,
        'data-edge': 't l',
        role: 'dialog',
        'aria-labelledby': tid,
        'data-tall': !!def.tall,
      },
      head,
      body,
    );
    const api = {
      id,
      el,
      body,
      close: () => {
        if (cur?.el === el) shut();
      },
      title: (t) => {
        title.textContent = t;
      },
      rebuild(d) {
        const top = body.scrollTop,
          had = body.contains(document.activeElement);
        body.replaceChildren();
        fillIn(d);
        body.scrollTop = top;
        if (had && !body.contains(document.activeElement)) title.focus({ preventScroll: true });
      },
      fit: () => fit(body),
    };
    const fillIn = (d) => {
      api.title(typeof def.title === 'function' ? def.title(d) : def.title || '');
      if (kicker) kicker.textContent = typeof def.kicker === 'function' ? def.kicker(d) : def.kicker;
      try {
        Promise.resolve(def.build?.(body, d, api))
          .then(() => fit(body))
          .catch((e) => console.error(`[ui] slip "${id}"`, e));
      } catch (e) {
        console.error(`[ui] slip "${id}"`, e);
      }
      fit(body);
    };
    cur = { id, def, el, api, opener };
    back.listen(true);
    fillIn(data);
    host.append(el);
    fit(body);
    watch(el, body, head);
    const coarse = matchMedia('(pointer: coarse)').matches; // do not raise a phone's keyboard unasked
    ((!coarse && def.focus && body.querySelector(def.focus)) || title).focus({ preventScroll: true });
    shell.dataset.panel = id;
    bus.emit('panel', { id, open: true });
    ctx.audio.play('paper', { gain: 0.35, caption: ' ' }); // a caption for every slip would be a nuisance
    return true;
  }

  function leave(p, giveBack = true) {
    p.sizes?.disconnect();
    p.el.inert = true;
    p.el.classList.add('leaving');
    const gone = () => p.el.remove();
    p.el.addEventListener('animationend', gone, { once: true });
    setTimeout(gone, 600);
    try {
      p.def.onClose?.();
    } catch (e) {
      console.error(`[ui] slip "${p.id}"`, e);
    }
    bus.emit('panel', { id: p.id, open: false });
    if (giveBack) {
      const o = p.opener;
      (o?.isConnected && !o.closest('[inert]') && o.offsetParent !== null ? o : ctx.engine.canvas).focus({ preventScroll: true });
    }
  }
  function shut() {
    back.listen(false);
    const p = cur;
    if (!p) return;
    cur = null;
    delete shell.dataset.panel;
    leave(p, p.el.contains(document.activeElement) || document.activeElement === document.body);
  }

  // A soft fade at the cut edges, and a tab stop, only when there is something to scroll to.
  function fit(body) {
    const more = body.scrollHeight > body.clientHeight + 6;
    body.classList.toggle('scrolls', more);
    if (more && !body.querySelector(FOCUSABLE)) body.tabIndex = 0;
    else body.removeAttribute('tabindex');
  }
  function watch(el, body, head) {
    const ro = new ResizeObserver(() => {
      fit(body);
      bus.emit('panel:size', {});
    });
    ro.observe(el);
    ro.observe(body);
    cur.sizes = ro;
    el.addEventListener(
      'animationend',
      (e) => {
        if (e.target === el) el.classList.add('still');
      },
      { once: true },
    );
    drag(el, head);
  }

  // Swiped away: down on portrait screens, to the right on landscape ones. Taken by its head, or anywhere that does not scroll.
  function drag(el, head) {
    let d = null;
    const down = (e) => {
      if (e.button || e.target.closest('button,a,input,textarea,select,[data-noswipe]')) return;
      const body = e.target.closest('.slip-body');
      if (body && (e.pointerType === 'mouse' || body.scrollHeight > body.clientHeight + 2)) return;
      d = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        t: e.timeStamp,
        v: 0,
        last: 0,
        by: 0,
        side: matchMedia('(orientation: landscape)').matches,
        on: false,
      };
    };
    const move = (e) => {
      if (!d || e.pointerId !== d.id) return;
      const by = Math.max(0, d.side ? e.clientX - d.x : e.clientY - d.y),
        off = Math.abs(d.side ? e.clientY - d.y : e.clientX - d.x);
      if (!d.on) {
        if (off > 12 && off > by) {
          d = null;
          return;
        }
        if (by < 6) return;
        d.on = true;
        el.setPointerCapture(e.pointerId);
        el.classList.add('still');
        el.classList.remove('settling');
      }
      d.v = d.v * 0.6 + ((by - d.last) / Math.max(1, e.timeStamp - d.t)) * 0.4;
      d.last = by;
      d.t = e.timeStamp;
      d.by = by;
      el.style.setProperty('transform', d.side ? `translateX(${by}px)` : `translateY(${by}px)`);
    };
    const up = (e) => {
      if (!d || e.pointerId !== d.id) return;
      const { on, by, v, side } = d;
      d = null;
      if (!on) return;
      if (e.type === 'pointerup' && (v > 0.45 || by > (side ? el.offsetWidth : el.offsetHeight) * 0.38)) {
        // `leaving` goes on from where the finger let go
        if (cur?.el === el) shut();
      } else {
        el.classList.add('settling');
        el.style.removeProperty('transform');
      }
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  }

  // Escape closes the slip before anybody else hears of it (the camera would step back out).
  addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape' && cur && !e.isComposing) {
        e.preventDefault();
        e.stopImmediatePropagation();
        shut();
      }
    },
    true,
  );

  return {
    define,
    open,
    has: (id) => defs.has(id),
    close(id) {
      if (!id || cur?.id === id) shut();
    },
    toggle(id, data) {
      if (cur?.id === id) shut();
      else open(id, data);
    },
    get panel() {
      return cur?.id ?? null;
    },
    get el() {
      return cur?.el ?? null;
    },
    get current() {
      return cur;
    },
    /** Build the open slip again, for instance when its data has arrived. */
    rebuild(id, data) {
      if (cur && (!id || cur.id === id)) cur.api.rebuild(data);
    },
  };
}
