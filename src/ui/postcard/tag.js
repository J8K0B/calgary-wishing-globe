import { h } from '../dom.js';
import './tag.css';

/** A tag at the edge, under the one with the hours until New Year: for something that is there now. It is shown and hidden with `hidden`. */
export function cornerTag(ctx, { icon, text, act }) {
  const words = h('span', { text }),
    el = h('button', { class: 'post-tag paper', 'data-edge': 'r', type: 'button', hidden: true, onclick: act }, icon, words);
  ctx.ui.root.querySelector('.corner')?.append(el);
  el.say = (t) => {
    words.textContent = t;
  };
  return el;
}
