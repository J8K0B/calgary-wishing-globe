import { h, uid } from '../dom.js';
import { USES, useById } from '../../../shared/uses.js';
import { cut } from './cuts.js';
import { face } from './stub.js';
import './vote.css';

// An arena ticket: the stub on the left, a row of holes, and what the ballot says on the right.
const day = (t) => new Intl.DateTimeFormat('en-CA', { day: 'numeric', month: 'long', timeZone: 'Etc/GMT+6' }).format(new Date(t));

/** The ticket one is filling in. `slot`: what is written by hand on it, shown while the choice is one's own idea. */
export function ticket({ slot = null, onNext, onPrev } = {}) {
  const stub = h('div', { class: 'stub' }),
    title = h('p', { class: 'title ballot-title' }),
    line = h('p', { class: 'ballot-line' }),
    becomes = h('p', { class: 'ballot-becomes' }),
    where = h('span'),
    main = h(
      'div',
      { class: 'ballot-main' },
      h('p', { class: 'ballot-band' }, h('span', { text: 'Ballot 2027' }), where),
      h('div', { class: 'ballot-words' }, title, line, slot, becomes),
    ),
    el = h('div', { class: 'ballot paper', 'data-edge': 'l r', 'data-noswipe': true, id: uid('ballot') }, stub, main);
  let still = true;
  leafable(el, onNext, onPrev);
  return {
    el,
    stub,
    /** use: an id, or '' while nothing has been chosen. dir: 1 the next one, -1 the one before, 0 no movement */
    show(use, { dir = 0, n = null, text = {} } = {}) {
      const u = useById[use],
        i = USES.indexOf(u);
      el.dataset.use = use;
      stub.replaceChildren(...face(use, n));
      title.textContent = text.title ?? u?.title ?? '';
      line.textContent = text.line ?? u?.line ?? '';
      where.textContent = u ? `${i + 1} of ${USES.length}` : '';
      becomes.textContent = u?.becomes ?? '';
      becomes.classList.toggle('there', !u);
      if (slot) slot.hidden = use !== 'own';
      if (dir && !still && !document.documentElement.classList.contains('calm')) {
        const from = `translateX(${dir * 26}px)`;
        main.lastChild.animate(
          [
            { transform: from, opacity: 0 },
            { transform: 'none', opacity: 1 },
          ],
          { duration: 280, easing: 'cubic-bezier(.2,.8,.3,1)' },
        );
        stub.querySelector('.cut')?.animate([{ transform: 'scale(.55) rotate(-14deg)' }, { transform: 'none' }], {
          duration: 320,
          easing: 'cubic-bezier(.3,1.5,.5,1)',
        });
      }
      still = false;
    },
    /** The Dome has become it. */
    stands: () => becomes.classList.add('there'),
    /** The number is printed, as by a machine that counts. */
    print(n) {
      const b = stub.querySelector('.stub-no b');
      b.className = '';
      b.textContent = n;
      return b
        .animate(
          [
            { transform: 'scale(1.9) rotate(-4deg)', opacity: 0 },
            { transform: 'scale(.94)', opacity: 1, offset: 0.7 },
            { transform: 'none', opacity: 1 },
          ],
          { duration: 260, easing: 'ease-in' },
        )
        .finished.catch(() => {});
    },
  };
}

/** The half that stays with the visitor. */
export function kept(ballot, { gold = false } = {}) {
  const u = useById[ballot.use],
    changed = ballot.changedAt && ballot.changedAt !== ballot.castAt;
  return h(
    'div',
    { class: `ballot kept paper${gold ? ' gold' : ''}`, 'data-edge': 'l r' },
    h('div', { class: 'kept-cut' }, cut(ballot.use, 46)),
    h(
      'div',
      { class: 'ballot-main' },
      h('p', { class: 'ballot-band' }, h('span', { text: `Ballot No. ${ballot.number}` })),
      h(
        'div',
        { class: 'ballot-words' },
        h('p', { class: 'title ballot-title', text: u?.title ?? '' }),
        ballot.use === 'own' && ballot.idea ? h('p', { class: 'hand kept-idea', dir: 'auto', text: ballot.idea }) : null,
        h('p', { class: 'small', text: `${changed ? 'Changed' : 'Dropped in'} on ${day(changed ? ballot.changedAt : ballot.castAt)}` }),
      ),
    ),
  );
}

/** Pulled to the side with a finger or the mouse, like the next picture. */
function leafable(el, next, prev) {
  let d = null;
  const put = (x) => {
    el.style.setProperty('--pull', `${x.toFixed(1)}px`);
    el.style.setProperty('--lean', `${(x * 0.02).toFixed(2)}deg`);
  };
  const free = () => {
    d = null;
    el.classList.remove('pulled');
    put(0);
  };
  el.addEventListener('pointerdown', (e) => {
    if (!next || e.button || d || e.target.closest('input,textarea,a,button')) return;
    d = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, on: false };
  });
  el.addEventListener('pointermove', (e) => {
    if (!d || e.pointerId !== d.id) return;
    const x = e.clientX - d.x,
      y = e.clientY - d.y;
    if (!d.on) {
      if (Math.abs(y) > 10 && Math.abs(y) > Math.abs(x)) return free();
      if (Math.abs(x) < 7) return;
      d.on = true;
      el.setPointerCapture(e.pointerId);
      el.classList.add('pulled');
    }
    put(x * 0.72);
  });
  el.addEventListener('pointerup', (e) => {
    if (!d || e.pointerId !== d.id) return;
    const x = e.clientX - d.x,
      quick = Math.abs(x) / Math.max(1, e.timeStamp - d.t) > 0.4,
      far = d.on && (Math.abs(x) > 46 || (quick && Math.abs(x) > 18));
    free();
    if (far) (x < 0 ? next : prev)();
  });
  el.addEventListener('pointercancel', free);
}
