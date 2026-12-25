import { h, kern, voices } from './dom.js';
import { icon, hasIcon } from './icons.js';
import './say.css';

// Everything that is said in the globe: ctx.say(text, { who, kind, seconds, fresh }). One line at a time, in order, long enough to read.
//   who   'narrator' (default) or a character: 'fox', 'horse', 'sheep' ... gets a small ink mark, and is named for screen readers
//   fresh seconds after which a line that is still waiting its turn is no longer worth saying: for what belongs to a moment
//   kind  'say' brushed; 'note' a practical hint, in print; 'sound' a caption for a sound cue, only while sound is off or captions are on
const NAMES = {
  fox: 'The fox',
  horse: 'The horse',
  sheep: 'A sheep',
  tanuki: 'The tanuki',
  kappa: 'The kappa',
  baku: 'The dream eater',
  giant: 'The giant',
};
const STALE = 2.5; // a caption that has waited longer than this belongs to a sound long gone

export function createSay(ctx, shell, live) {
  const box = h('div', { class: 'say', 'aria-hidden': 'true' }),
    queue = [],
    log = [];
  shell.append(box);
  let now = null,
    timer = 0;
  const captions = () => !!ctx.memory.get('captions', false) || ctx.audio.muted;
  /** Seconds a line needs: a slow reader's pace, by words or, for scripts without spaces, by characters. */
  const readingTime = (t) => Math.min(13, Math.max(3.2, 1.7 + Math.max(t.split(/\s+/).length * 0.36, [...t].length * 0.066)));

  function say({ text, who = 'narrator', kind = 'say', seconds, fresh = kind === 'sound' ? STALE : Infinity } = {}) {
    text = String(text ?? '').trim();
    if (!text) return;
    if (kind === 'sound' && !captions()) return;
    if (now?.text === text || queue.some((q) => q.text === text)) return;
    const item = { text, who, kind, seconds: seconds || readingTime(text), until: performance.now() + fresh * 1000 };
    if (kind === 'sound') {
      if (queue.some((q) => q.kind === 'sound')) return;
    } else {
      for (let i = queue.length - 1; i >= 0; i--) if (queue[i].kind === 'sound') queue.splice(i, 1);
    }
    queue.push(item);
    if (!now || (now.kind === 'sound' && kind !== 'sound')) next(); // words go before noises
  }
  function next() {
    clearTimeout(timer);
    if (now) {
      const old = now.el;
      old.classList.add('going');
      setTimeout(() => old.remove(), 460);
      now = null;
    }
    let waits = false;
    for (let i = 0; i < queue.length; i++) {
      const item = queue[i];
      if (performance.now() > item.until) {
        queue.splice(i--, 1);
        continue;
      }
      if (waits && item.kind !== 'sound') continue; // words keep their order
      const el = strip(item);
      box.append(el);
      hug(el);
      if (across(el)) {
        el.remove();
        waits = true;
        continue;
      }
      queue.splice(i, 1);
      begin(item, el);
      return;
    }
    if (waits) timer = setTimeout(next, 1500);
  }
  /** On a short upright page an open slip leaves so little of the glass that a long line on top of it would lie across the middle. Then it waits. */
  function across(el) {
    const { inset, panel } = ctx.ui ?? {};
    if (!panel || innerWidth > innerHeight) return false;
    const room = innerHeight - inset.bottom - inset.top;
    return room / 2 - el.offsetHeight - 12 < 0.17 * room;
  }
  function strip(item) {
    const mark = item.kind !== 'sound' && hasIcon(item.who) && item.who !== 'narrator' ? icon(item.who, 26) : null;
    const el = h(
      'p',
      { class: 'line paper', 'data-edge': 't r b l', 'data-kind': item.kind, onclick: () => next() },
      mark,
      h('span', { class: 'line-text', dir: 'auto' }, voices(item.text)),
    );
    if (item.kind === 'say') kern(el);
    el.style.setProperty('--write', `${Math.min(2.6, 0.5 + [...item.text].length * 0.022)}s`);
    return el;
  }
  function begin(item, el) {
    now = { ...item, el, since: performance.now() };
    const named = NAMES[item.who] ? `${NAMES[item.who]}: ${item.text}` : item.text;
    if (item.kind !== 'sound' || ctx.memory.get('captions', false)) live.polite(item.kind === 'sound' ? `Sound: ${item.text}` : named);
    if (item.kind !== 'sound') {
      log.push(named);
      if (log.length > 12) log.shift();
    }
    hold(item.seconds * 1000 + 450);
  }
  /** A paragraph that wraps is as wide as it may be; cut the strip to the words instead. */
  function hug(el) {
    el.style.removeProperty('width');
    const words = el.querySelector('.line-text'),
      r = document.createRange();
    r.selectNodeContents(words);
    const q = [...r.getClientRects()],
      w = Math.max(...q.map((b) => b.right)) - Math.min(...q.map((b) => b.left)) /* a line may be made of several pieces */,
      spare = words.getBoundingClientRect().width - w;
    if (spare > 3) el.style.setProperty('width', `${Math.ceil(el.getBoundingClientRect().width - spare) + 1}px`);
  }
  // nothing is lost while the tab is away
  function hold(ms) {
    timer = setTimeout(() => (document.hidden ? hold(2500) : next()), ms);
  }
  ctx.bus.on('say', say);
  return {
    say,
    log,
    /** The room has changed. A line that has hardly been read yet comes back when the slip is closed. */
    fit() {
      if (now) {
        hug(now.el);
        if (!across(now.el)) return;
        if (performance.now() - now.since < now.seconds * 500) {
          const { el, since, ...item } = now;
          queue.unshift(item);
        }
        next();
      } else if (queue.length) next();
    },
    get busy() {
      return !!now || queue.length > 0;
    },
    /** What this line told of is over. */
    end(text) {
      if (now?.text === text) next();
    },
    clear() {
      queue.length = 0;
      if (now) next();
    },
  };
}
