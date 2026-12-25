import { h } from './dom.js';

const NS = 'http://www.w3.org/2000/svg';
/** A brand on paper or leather: the iron that signs a name at the gate. mark: one or two characters. */
export function iron(mark, { round = false, worn = false } = {}) {
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 64 64');
  s.setAttribute('class', `iron-mark${worn ? ' worn' : ''}`);
  const ring = document.createElementNS(NS, round ? 'circle' : 'rect');
  for (const [k, v] of Object.entries(round ? { cx: 32, cy: 32, r: 28 } : { x: 5, y: 5, width: 54, height: 54, rx: 7 }))
    ring.setAttribute(k, v);
  ring.setAttribute('class', 'iron-line');
  const t = document.createElementNS(NS, 'text');
  for (const [k, v] of Object.entries({ x: 32, y: 44, 'text-anchor': 'middle', class: 'iron-text' })) t.setAttribute(k, v);
  t.textContent = mark;
  s.append(ring, t);
  return h('span', { class: 'iron-wrap' }, s);
}
