import { h, s, bdi, slot, wait } from './dom.js';
import { ROCKING_C } from './icons.js';
import { makeBreath } from './paper.js';
import { Keep, GLOBE } from '../store/keep.js';
import { checkFirstName, tidyName } from '../../shared/names.js';
import './gate.css';

// The gate. `enter()` answers one question, whose globe this is and who is looking, and resolves with { visitor, owner }:
//   ?guest=Riley           a throwaway visitor in this tab
//   /?g=<shareId>          somebody else's globe: owner.mine is false, visitor may be nobody ({ id: null, firstName: '' })
//   a known visitor        straight in, greeted on the frost while the world is built
//   everyone else          "What's your first name?"
const NOBODY = { id: null, firstName: '', guest: true };
const FROM = 'dome:from'; // the link that brought a friend here, kept while they start a globe of their own
const time = (v, or) => (typeof v === 'number' ? v : Date.parse(v) || or);

/** The branding iron. Pressed hot on the frost it lets a visitor in. */
const iron = () =>
  s(
    'svg',
    { viewBox: '0 0 64 64', 'aria-hidden': 'true', focusable: 'false' },
    ['metal', 'heat'].map((c) => s('path', { class: c, d: ROCKING_C })),
  );

export function createGate(ctx, root, live) {
  const { flags, bus } = ctx;
  const breath = h('div', { class: 'breath' }),
    gate = h('main', { class: 'gate' }, breath);
  let shownNow = null,
    foot = null,
    raf = 0,
    since = 0,
    waiting = null,
    glass = 0,
    high = 200;
  const last = [0, 0, 0, 0, 0];

  /** Keep the writing on the glass whatever the camera, the window or a keyboard does. False while the camera stands nowhere yet. */
  function place(guess) {
    const e = ctx.engine,
      q = e.glassRect(),
      known = q.z < e.W || q.w < e.H,
      W = e.cssW,
      H = e.cssH,
      sx = W / e.W,
      sy = H / e.H;
    if (!known && !guess) return false;
    const r = known ? Math.min(q.z * sx, W * 1.2) / 2 : Math.min(W * 0.43, H * 0.355),
      x = known ? (q.x + q.z / 2) * sx : W / 2,
      mid = known ? H - (q.y + q.w / 2) * sy : H * 0.47;
    const vv = window.visualViewport,
      kb = vv ? innerHeight - vv.height - vv.offsetTop : 0;
    let y = mid - r * 0.17; // the base hides the lowest part of the ball
    if (kb > 120) y = Math.min(y, Math.max(vv.offsetTop + 150, vv.offsetTop + vv.height * 0.5)); // the camera lifts the globe above a phone's keyboard; this is for the moment before it has
    glass = r;
    set(0, '--gx', x);
    set(1, '--gc', mid);
    set(2, '--gy', y);
    set(3, '--gr', r);
    set(4, '--th', high);
    return true;
  }
  function set(i, name, v) {
    if (Math.abs(last[i] - v) > 0.2) {
      last[i] = v;
      gate.style.setProperty(name, `${v.toFixed(1)}px`);
    }
  }
  function follow(t) {
    raf = requestAnimationFrame(follow);
    since ||= t;
    if (place(t - since > 1500) && waiting) {
      const [node, below] = waiting;
      waiting = null;
      put(node, below);
    }
  }
  /** Shrink the lines until the longest one fits the glass; only after that may they wrap. */
  function fitLines() {
    const h1 = shownNow?.querySelector('.frost');
    if (!h1) return;
    h1.style.setProperty('--fit', '1');
    h1.classList.add('one');
    const most = Math.max(...[...h1.children].map((l) => l.scrollWidth)),
      k = Math.max(0.6, Math.min(1, shownNow.clientWidth / most));
    h1.style.setProperty('--fit', k.toFixed(3));
    h1.classList.toggle('one', most * k < shownNow.clientWidth + 2);
  }
  /** Text that cannot fit the ball (very large type, a tiny window) gets the whole screen instead, and may scroll. */
  function settle() {
    if (!shownNow) return;
    gate.classList.remove('big');
    place();
    fitLines();
    if (shownNow.offsetHeight > glass * 1.55) {
      gate.classList.add('big');
      fitLines();
    }
    high = shownNow.offsetHeight;
    place();
  }
  /** A phone that is turned: the globe has its new size only some frames later, and the words may not fit on it any more. */
  let width = innerWidth;
  function turned() {
    settle();
    if (width === innerWidth) return;
    width = innerWidth;
    for (const ms of [250, 900]) setTimeout(settle, ms);
  }
  function show(node, below = null) {
    if (!gate.isConnected) {
      makeBreath().catch(() => {});
      root.append(gate);
      raf = requestAnimationFrame(follow);
      addEventListener('resize', turned);
      document.fonts?.ready.then(settle);
    }
    if (glass) put(node, below);
    else waiting = [node, below];
  }
  function put(node, below) {
    for (const old of [shownNow, foot])
      if (old) {
        old.classList.add('gone');
        old.inert = true;
        setTimeout(() => old.remove(), 900);
      }
    shownNow = node;
    document.fonts?.ready.then(() => gate.isConnected && settle()); // these words may be the first that ask for their font, and measured in another one they come out too wide
    foot = below;
    gate.append(...[node, below].filter(Boolean));
    settle();
    node.onshow?.();
  }
  const written = (lines) =>
    h(
      'h1',
      { class: 'frost' },
      lines.map((l, i) => {
        const n = h('span', { class: 'frost-line' }, l, ' ');
        n.style.setProperty('--d', `${0.1 + i * 0.35}s`);
        return n;
      }),
    );

  /** Words on the frost while the world is still being built. `signed`: the iron the visitor has just pressed leaves its brand under them. */
  function tell(lines, doing, signed) {
    const bar = h('i'),
      node = h(
        'div',
        { class: 'asked', role: 'status' },
        written(lines),
        h('div', { class: 'waiting', 'aria-hidden': 'true' }, bar),
        doing ? h('p', { class: 'doing', text: doing }) : null,
      );
    bar.style.setProperty('--p', String(0.03 + progress * 0.97));
    node.bar = bar;
    show(node);
    if (signed) {
      node.querySelector('h1').after(h('span', { class: 'print', 'aria-hidden': 'true' }, iron()));
    }
  }
  let progress = 0;
  bus.on('progress', (p) => {
    progress = p;
    (shownNow ?? waiting?.[0])?.bar?.style.setProperty('--p', String(0.03 + p * 0.97));
  });
  bus.on('ready', () => {
    if (!gate.isConnected) return;
    gate.classList.add('melting');
    shownNow?.classList.add('gone');
    foot?.classList.add('gone');
  });
  bus.on('entered', () =>
    setTimeout(() => {
      cancelAnimationFrame(raf);
      gate.remove();
      shownNow = waiting = null;
      removeEventListener('resize', turned);
    }, 1500),
  );

  /** One question on the glass. `check(text, final)` gives '' or a kind reason; `send(text)` may throw one. */
  function ask({ lines, note, value = '', check, send, other, onOther, attrs = {} }) {
    return new Promise((done) => {
      const qid = 'gate-q',
        nid = 'gate-n',
        h1 = written(lines);
      h1.id = qid;
      const input = h('input', {
        type: 'text',
        name: 'given-name',
        'aria-labelledby': qid,
        'aria-describedby': nid,
        autocomplete: 'given-name',
        autocapitalize: 'words',
        autocorrect: 'off',
        spellcheck: 'false',
        enterkeyhint: 'go',
        dir: 'auto',
        value,
        ...attrs,
      });
      h1.addEventListener('click', () => input.focus());
      const hot = h('button', { class: 'iron', type: 'submit', 'aria-label': 'Step inside' }, iron());
      const ruler = h('span', { class: 'ruler', 'aria-hidden': 'true' }),
        line = h('div', { class: 'signed' }, input, h('i', { class: 'stroke' }), hot, ruler),
        say = h('p', { class: 'gate-note', id: nid }, note);
      const form = h('form', { class: 'asked', novalidate: true, autocomplete: 'on' }, h1, line, say);
      let busy = false,
        timer = 0;
      const tell = (why) => {
        say.classList.toggle('no', !!why);
        say.replaceChildren(...[why || note].flat());
        input.setAttribute('aria-invalid', String(!!why));
        if (why) live.polite(why);
        settle();
      };
      const look = () => {
        const n = [...input.value].length;
        ruler.textContent = input.value;
        line.style.setProperty('--fit', Math.min(1, (input.clientWidth - 8) / Math.max(1, ruler.offsetWidth)).toFixed(3)); // as large as the line allows
        gate.style.setProperty('--typed', String(Math.min(9, n)));
        hot.classList.toggle('ready', !check(input.value, true));
      };
      input.addEventListener('input', () => {
        look();
        clearTimeout(timer);
        // breathed onto the glass
        if (input.value && !ctx.calm) {
          const g = h('span', { class: 'ghost', 'aria-hidden': 'true', dir: 'auto', text: input.value });
          line.append(g);
          setTimeout(() => g.remove(), 950);
        }
        if (say.classList.contains('no')) tell(check(input.value, false));
        else timer = setTimeout(() => tell(check(input.value, false)), 450);
      });
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (busy) return;
        clearTimeout(timer);
        const why = check(input.value, true);
        if (why) {
          refuse(why);
          return;
        }
        busy = true;
        hot.classList.add('pressed');
        ctx.audio.play('brand');
        tell('');
        try {
          const [out] = await Promise.all([send(input.value), wait(260)]);
          done(out);
        } catch (err) {
          busy = false;
          hot.classList.remove('pressed');
          refuse(err.reason || err.message || 'That did not work. Try once more?');
        }
      });
      function refuse(why) {
        tell(why);
        line.classList.remove('shake-no');
        void line.offsetWidth;
        line.classList.add('shake-no');
        input.focus();
      }
      form.onshow = look;
      show(form, h('div', { class: 'gate-foot' }, h('button', { class: 'btn', type: 'button', onclick: onOther, text: other })));
      if (matchMedia('(pointer: fine)').matches) setTimeout(() => input.isConnected && input.focus({ preventScroll: true }), 900); // a phone's keyboard waits for a tap
    });
  }
  const no = (reason) => Object.assign(new Error(reason), { reason });

  /** What a store error means for somebody standing at the gate. */
  const away = 'The line is down. Please try again in a moment.';
  const reasons = {
    'rate-limited': 'Many visitors at once. Please try again in a minute.',
    offline: away,
    'not-found': 'No globe answers to these words. Is one of them spelled differently?',
    'invalid-name': 'The globe cannot write that name. Letters, spaces, hyphens and apostrophes, please.',
  };

  /** On a slow line the server may have answered after all, a little late: then the globe is kept there. */
  async function server() {
    const api = await Promise.race([ctx.store.meanwhile, new Promise((r) => setTimeout(r, 7000))]);
    if (api) ctx.store = api;
  }
  async function register(firstName) {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    await server();
    try {
      return await ctx.store.register({ firstName, tz });
    } catch (e) {
      if (e.code !== 'offline' && reasons[e.code]) throw no(reasons[e.code]);
      // The server went away between the first page and the name: keep this globe in the browser rather than turn anyone away.
      console.warn('[ui] registering failed, using this browser instead:', e.message);
      const kept = await localStore(ctx);
      if (!kept) throw no(away);
      ctx.store = kept;
      const out = await kept.register({ firstName, tz });
      late = 'The line is down just now, so this globe lives in your browser.';
      return out;
    }
  }
  /** The server's book first, then this browser's own, where globes live that were started while the server was away. */
  async function restore(words) {
    await server();
    try {
      return (await ctx.store.restore(words)).visitor;
    } catch (e) {
      const here = ctx.store.kind === 'api' && new Keep().get(GLOBE) && (await localStore(ctx)),
        out = here && (await here.restore(words).catch(() => null));
      if (!out) throw e;
      ctx.store = here;
      return out.visitor;
    }
  }
  let late = '';

  async function first(from, lost = '') {
    const code = () => {
      ticket();
    };
    let resolveAll;
    const all = new Promise((r) => {
      resolveAll = r;
    });
    const name = (value = '') =>
      ask({
        lines: ['What’s your', 'first name?'],
        value,
        note: lost
          ? `${lost} Write your name and press the hot iron.`
          : ['The name your friends call you.', h('br'), 'Then press the hot iron.'],
        check: (t, final) => {
          const r = checkFirstName(t);
          return r.ok || (!final && r.code === 'empty') ? '' : r.reason;
        },
        send: async (t) => {
          const { visitor, hatCheck } = await register(checkFirstName(t).value);
          // a friend's link brought them: the two are connected
          const linked =
            from?.shareId &&
            ctx.store.link(from.shareId).then(
              () => true,
              () => false,
            );
          return { visitor, hatCheck, isNew: true, linked };
        },
        other: 'I have a hat check',
        onOther: code,
      }).then(resolveAll);
    const ticket = () =>
      ask({
        lines: ['What does your', 'hat check say?'],
        attrs: { name: 'hat-check', autocomplete: 'off', autocapitalize: 'none', 'aria-label': 'Your hat check, three words' },
        note: 'The three words on the tag you were given at the door.',
        check: (t, final) =>
          final &&
          tidyName(t)
            .split(/[\s,.-]+/)
            .filter(Boolean).length < 3
            ? 'Three words, with spaces or hyphens between them.'
            : '',
        send: async (t) => {
          try {
            return { visitor: await restore(t.trim()) };
          } catch (e) {
            throw no(reasons[e.code] || 'These words open nothing here. Is one of them spelled differently?');
          }
        },
        other: 'I am new here',
        onOther: () => name(),
      }).then(resolveAll);
    name(from?.name || '');
    return all;
  }

  const own = (v) => ({
    firstName: v.firstName,
    since: time(v.since, ctx.clock.now()),
    mine: true,
    shareId: v.shareId ?? ctx.store?.session?.shareId ?? null,
    brandCount: v.brandCount ?? 0,
  });
  const fresh = (visitor) => ({ visitor, ballot: null, outcome: null, discoveries: [] });

  /** The visitor this browser remembers, or null. Without a network the session itself has to do. */
  async function known() {
    let { store } = ctx,
      ses = store?.session;
    if (!ses && store?.kind === 'api' && new Keep().session('local')) {
      // they came while the server was away: their globe is here, not there
      const here = await localStore(ctx);
      if (here?.session) {
        ctx.store = store = here;
        ses = here.session;
      }
    }
    if (!ses) return null;
    try {
      const me = await store.me();
      if (me?.visitor) return me;
    } catch (e) {
      if (e.code === 'unauthorized' || e.code === 'not-found') return null;
      console.warn('[ui] opening from memory:', e.message);
    }
    return store.session
      ? { ...fresh({ id: ses.visitorId, firstName: ses.firstName, since: ses.since, shareId: ses.shareId, brandCount: 0 }), offline: true }
      : null;
  }

  /** A friend's globe: { firstName, since, ... }, null if there is none, undefined if nobody answers. */
  async function lookUp(id) {
    await server();
    const g = await ctx.store.globe(id).catch((e) => (e.code === 'not-found' ? null : undefined));
    return g || !id.includes('.') ? g : ((await (await localStore(ctx))?.globe(id).catch(() => null)) ?? g); // a link made without the server carries its globe's name itself
  }

  async function enter() {
    const { store } = ctx,
      building = 'The snow is settling.';
    let from = null;
    try {
      from = JSON.parse(sessionStorage.getItem(FROM));
    } catch {
      /* none, or no storage */
    }

    if (flags.guest != null) {
      const r = checkFirstName(flags.guest),
        firstName = r.ok ? r.value : 'Guest';
      let visitor = { id: null, firstName, since: ctx.clock.now(), shareId: null, brandCount: 0 };
      try {
        visitor = (await store.guest(firstName)).visitor;
      } catch (e) {
        console.warn('[ui] guest', e.message);
      }
      ctx.me = fresh(visitor);
      tell([slot('Welcome, {0}.', bdi(firstName))], building);
      return { visitor, owner: own(visitor), how: 'guest' };
    }
    const me = await known();
    ctx.me = me;
    if (flags.globe && flags.globe !== ctx.store.session?.shareId) {
      const g = await lookUp(flags.globe);
      if (g) {
        const gift = flags.gift && checkFirstName(flags.gift),
          to = gift?.ok ? gift.value : null;
        if (me) ctx.store.link(flags.globe).catch(() => {}); // this visitor opened that link: the two are connected
        tell(
          to
            ? [slot('{0} shook this globe', bdi(g.firstName)), slot('for you, {0}.', bdi(to))]
            : ['You’re looking into', slot('{0}’s globe.', bdi(g.firstName))],
          building,
        );
        try {
          sessionStorage.setItem(FROM, JSON.stringify({ shareId: flags.globe, name: to || '' }));
        } catch {
          /* the link is lost, nothing else */
        }
        const visitor = me?.visitor ?? (to ? { ...NOBODY, firstName: to } : NOBODY);
        return {
          visitor,
          owner: {
            firstName: g.firstName,
            since: time(g.since, ctx.clock.now()),
            mine: false,
            shareId: flags.globe,
            brandCount: g.brandCount ?? 0,
          },
          how: 'friend',
          gift: to,
        };
      }
      live.polite('This globe could not be found.');
      late = g === null ? 'That globe could not be found. This one can be yours.' : 'That globe cannot be reached just now.';
    }
    if (me) {
      if (me.offline) late ||= 'The line is down just now. This is your globe as you left it.';
      tell(['Welcome back,', [bdi(me.visitor.firstName), '.']], building);
      return { visitor: me.visitor, owner: own(me.visitor), how: 'back' };
    }

    const { visitor, hatCheck, isNew, linked } = await first(from, late);
    late = ''; // a wrong link is told on the frost itself
    try {
      sessionStorage.removeItem(FROM);
    } catch {
      /* fine */
    }
    ctx.me = isNew ? fresh(visitor) : (await ctx.store.me().catch(() => null)) || fresh(visitor);
    if (linked) linked.then((ok) => ok && ctx.ui.refresh()); // the friend counts from the first visit on
    tell(isNew ? [[bdi(visitor.firstName), '’s'], 'Saddledome'] : ['Welcome back,', [bdi(visitor.firstName), '.']], building, isNew);
    return { visitor, owner: own(visitor), how: isNew ? 'new' : 'restored', hatCheck };
  }

  /** Frost grows back over the glass, then the page opens again without the friend's address: their own globe, or the question. */
  async function startOwn() {
    await frostOver(ctx);
    const url = new URL(location.href);
    for (const k of ['g', 'for', 'guest', 'egg', 'tour']) url.searchParams.delete(k);
    location.assign(url.href);
  }
  return {
    enter,
    startOwn,
    get late() {
      const t = late;
      late = '';
      return t;
    },
  };
}

/** Frost creeps back within a second. */
export function frostOver(ctx, seconds = 1.1) {
  ctx.ui.hide(true);
  return new Promise((done) => {
    const t0 = performance.now(),
      from = ctx.glass.frost || 0;
    const f = (t) => {
      const x = Math.min(1, Math.max(0, (t - t0) / (seconds * 1000)));
      ctx.glass.frost = from + (1 - from) * x * x * (3 - 2 * x);
      if (x < 1) requestAnimationFrame(f);
      else done();
    };
    requestAnimationFrame(f);
    setTimeout(done, seconds * 1000 + 700); // also when no frames are drawn
  });
}
/** The globe in this browser. Loaded when it is needed: it brings the ledger. */
const localStore = (ctx) => import('../store/local.js').then((m) => m.createLocalStore(ctx)).catch(() => null);
