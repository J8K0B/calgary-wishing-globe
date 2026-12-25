import { h } from './dom.js';
import { icon, hasIcon } from './icons.js';
import './say.css';

// Everything that is said in the globe: ctx.say(text, { who, kind, seconds, fresh, alone }). One line at a time, in order, long enough to read, on a strip
// that comes out of the printer like a ticket.
//   who   'narrator' (default) or a character: 'coyote', 'horse', 'hidy' ... gets a name and, if icons.js knows it, a small cut
//   fresh seconds after which a line that is still waiting its turn is no longer worth saying: for what belongs to a moment
//   kind  'say'; 'note' a practical hint, a little smaller; 'sound' a caption for a sound cue, only while sound is off or captions are on
//   alone true for a hint about the globe itself: nobody can follow it with a slip open. It waits until that is closed, and holds nothing else up
const NAMES = {
  coyote: 'The coyote',
  coyotes: 'The coyotes',
  horse: 'The horse',
  hidy: 'Hidy',
  howdy: 'Howdy',
  bears: 'Hidy and Howdy',
  hound: 'The hound',
  magpie: 'The magpie',
  owl: 'The owl',
  hawk: 'The hawk',
  bull: 'The bull',
  roper: 'The roper',
  cook: 'The cook',
  crowd: 'The crowd',
  announcer: 'The announcer',
  conductor: 'The conductor',
  fortune: 'The fortune-teller',
  hat: 'The hat',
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

  function say({ text, who = 'narrator', kind = 'say', seconds, fresh = kind === 'sound' ? STALE : Infinity, alone = false } = {}) {
    text = String(text ?? '').trim();
    if (!text) return;
    if (kind === 'sound' && !captions()) return;
    if (now?.text === text || queue.some((q) => q.text === text)) return;
    const item = { text, who, kind, alone, seconds: seconds || readingTime(text), until: performance.now() + fresh * 1000 };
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
      if (later(item) || (waits && item.kind !== 'sound')) continue; // words keep their order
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
  const later = (item) => item.alone && !!ctx.ui?.panel;
  /** On a short upright page an open slip leaves so little of the glass that a long line on top of it would lie across the middle. Then it waits. */
  function across(el) {
    const { inset, panel } = ctx.ui ?? {};
    if (!panel || innerWidth > innerHeight) return false;
    const room = innerHeight - inset.bottom - inset.top;
    return room / 2 - el.offsetHeight - 12 < 0.17 * room;
  }
  function strip(item) {
    const speaks = item.kind !== 'sound' && item.who !== 'narrator',
      el = h(
        'p',
        { class: 'line paper', 'data-edge': 'l r', 'data-kind': item.kind, onclick: () => next() },
        speaks && hasIcon(item.who) ? icon(item.who, 30) : null,
        h(
          'span',
          {},
          speaks && NAMES[item.who] ? h('b', { class: 'line-who', text: NAMES[item.who] }) : null,
          h('span', { class: 'line-text', dir: 'auto', text: item.text }),
        ),
      );
    el.style.setProperty('--feed', `${Math.min(1.1, 0.35 + [...item.text].length * 0.009)}s`);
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
        if (!later(now) && !across(now.el)) return;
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
