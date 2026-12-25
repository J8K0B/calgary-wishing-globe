import { h, bdi, slot } from '../dom.js';
import { AT_REST, useById } from '../../../shared/uses.js';
import { whenText } from '../when.js';
import { cut } from '../vote/cuts.js';
import { createSeat } from '../vote/seat.js';
import './results.css';

// The count, as a poster: twelve lines, sorted, the longest bar on top. Whoever touches a line sees the Dome become it.
//   ctx.ui.open('results')
const button = (text, act, cls = '') => h('button', { class: `btn ${cls}`, type: 'button', onclick: act }, text);
const votes = (n) => `${n.toLocaleString('en-CA')} ${n === 1 ? 'vote' : 'votes'}`;

export function installResults(ctx) {
  const { clock, store } = ctx,
    seat = createSeat(ctx);
  let now = null; // the open slip's api
  const own = () => (ctx.owner?.mine !== false && ctx.me?.ballot) || null;

  /** { voters, results: [{ use, votes }], winner: null | { firstName } }, or null while nobody can say. */
  async function count() {
    try {
      const s = await store.stats();
      if (s.results) return { voters: s.voterCount, results: s.results, winner: s.winner };
    } catch {
      /* no network: what we were told last */
    }
    const o = ctx.me?.outcome;
    return o ? { voters: o.voters, results: o.results, winner: o.winner } : null;
  }

  function sealed(el, voters) {
    el.append(
      h('p', {
        text: `${
          voters > 1
            ? `${voters.toLocaleString('en-CA')} ballots are in the hat. What is on them stays in there.`
            : 'What is on the ballots stays in the hat.'
        } ${whenText(clock)} it is turned over and counted.`,
      }),
      h(
        'p',
        {},
        button(own() ? 'My ballot' : 'To the ballot', () => ctx.ui.open('vote'), own() ? '' : 'red'),
      ),
    );
  }

  function poster(el, { voters, results, winner }) {
    const mine = own(),
      // the most votes first; where they are even, as on the ballot
      list = results.map((r, i) => ({ ...r, i })).sort((a, b) => b.votes - a.votes || a.i - b.i),
      most = list[0]?.votes ?? 0,
      rows = new Map();
    if (!most) now.title('Twelve open doors');
    async function show(id) {
      for (const [use, b] of rows) b.setAttribute('aria-pressed', String(use === id));
      const stands = await seat.look(id, { idea: id === 'own' && mine?.use === 'own' && !mine.flag ? mine.idea : '', seconds: 1.8 });
      if (stands && now) ctx.ui.announce(useById[id].becomes, 'page');
    }
    const line = ({ use, votes: n }) => {
      const u = useById[use],
        yours = mine?.use === use,
        b = h(
          'button',
          {
            class: `result${yours ? ' yours' : ''}`,
            type: 'button',
            'aria-pressed': 'false',
            'aria-label': most ? `${u.title}: ${votes(n)}${yours ? ', yours among them' : ''}` : u.title,
            onclick: () => show(use),
          },
          h('span', { class: 'result-cut' }, cut(use, 26)),
          h(
            'span',
            { class: 'result-name' },
            u.title,
            yours ? h('span', { class: 'result-yours' }, h('span', { class: 'mark x' }), ' your vote') : null,
          ),
          most ? [h('span', { class: 'result-bar' }), h('b', { class: 'result-votes', text: n.toLocaleString('en-CA') })] : null,
        );
      if (most) b.style.setProperty('--share', (n / most).toFixed(4));
      rows.set(use, b);
      return h('li', {}, b);
    };
    const all = `${voters === 1 ? 'One ballot' : `${voters.toLocaleString('en-CA')} ballots`}`,
      touch = 'Touch a line, and the Dome becomes it.';
    el.append(
      most ? '' : h('p', { text: `This hat stayed empty, so nobody is ahead. ${touch}` }),
      h(
        'ol',
        { class: `results${most ? '' : ' bare'}`, 'aria-label': most ? 'The count, the most votes first' : 'What the Dome could be next' },
        list.map(line),
      ),
      h('hr', { class: 'rule' }),
      most
        ? h('p', {
            class: 'small',
            text: `${all}${store.counted === false ? `, in this browser. ${voters === 1 ? 'It is' : 'They are'} not part of the draw.` : ', counted at midnight on New Year’s Eve.'} ${touch}`,
          })
        : '',
      winner ? h('p', { class: 'small' }, slot('One name came out of the hat, and it was {0}.', bdi(winner.firstName))) : '',
      ctx.me?.outcome?.drawn && ctx.owner?.mine !== false && ctx.ui.has('letter')
        ? h(
            'p',
            {},
            button('Read my letter', () => ctx.ui.open('letter')),
          )
        : '',
    );
    if (most) show(list[0].use);
  }

  ctx.ui.define('results', {
    title: () => (clock.turned ? 'What the Dome could be next' : 'Sealed until New Year'),
    kicker: 'The count',
    className: 'results-slip',
    async build(el, data, api) {
      now = api;
      const slow = setTimeout(() => el.append(h('p', { class: 'faint', text: 'One moment. The count is on its way.' })), 500);
      const c = await count();
      clearTimeout(slow);
      if (now !== api || !api.el.isConnected) return;
      el.replaceChildren();
      if (!clock.turned || (!c?.results && !clock.turned)) {
        const voters = ctx.systems.vote?.voters ?? 0;
        return sealed(el, voters);
      }
      if (!c?.results) {
        el.append(
          h('p', { text: 'The count has not come in yet. Give it a moment.' }),
          h(
            'p',
            {},
            button('Look again', () => api.rebuild()),
          ),
        );
        return;
      }
      poster(el, c);
    },
    onClose() {
      now = null;
      seat.leave();
    },
  });

  // The Dome of somebody who has not voted becomes what most people want, once that is known.
  const home = () => {
    const best = ctx.me?.outcome?.results?.reduce((a, b) => (b.votes > (a?.votes ?? 0) ? b : a), null);
    if (best && !ctx.me.ballot && ctx.dome.home === AT_REST) ctx.dome.setHome(best.use);
  };
  ctx.bus.on('outcome', home);
  if (ctx.me?.outcome) home();
}
