// Small DOM helpers. Text only ever enters the page through textContent or text nodes, never as markup.
const NS = 'http://www.w3.org/2000/svg';
const PROPS = new Set(['value', 'checked', 'disabled', 'hidden', 'inert']);

function fill(node, o, kids) {
  for (const [k, v] of Object.entries(o)) {
    if (v == null) continue;
    if (k === 'text') node.textContent = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (PROPS.has(k)) node[k] = v;
    else if (v !== false) node.setAttribute(k, v === true ? '' : v); // write aria-*="false" as the string 'false'
  }
  node.append(...kids.flat(3).filter((x) => x != null && x !== false));
  return node;
}
/** h('button', { class: 'btn', onclick: f }, 'Text', child) */
export const h = (tag, o = {}, ...kids) => fill(document.createElement(tag), o, kids);
/** The same for SVG. */
export const s = (tag, o = {}, ...kids) => fill(document.createElementNS(NS, tag), o, kids);

/** Japanese with its reading: ja('絵馬', 'ema') */
export const ja = (text, reading) => [
  h('span', { class: 'ja', lang: 'ja', text }),
  ...(reading ? [' ', h('i', { class: 'yomi', text: reading })] : []),
];
/** A sentence with Japanese in it, as nodes: each voice, and each face, gets its own part of it. */
export const voices = (text) =>
  text
    .split(/([\u3005-\u3007\u3040-\u30ff\u3400-\u9fff\uff66-\uff9f][\u3000-\u30ff\u3400-\u9fff\uff01-\uff9f]*)/)
    .map((t, i) => (i & 1 ? h('span', { lang: 'ja', text: t }) : t))
    .filter(Boolean);
/** Something a visitor typed: keeps right-to-left names from disturbing the sentence around them. */
export const bdi = (text) => h('bdi', { text });
/** Text with {name}-like slots filled by nodes: slot('Welcome back, {0}.', bdi(name)) */
export const slot = (text, ...nodes) =>
  text.split(/(\{\d\})/).map((p) => {
    const m = /^\{(\d)\}$/.exec(p);
    return m ? nodes[+m[1]] : p;
  });

/** What a thing means, as a whole sentence: with a full stop, also when its author left it out. */
export const ended = (t = '') => (!t || /[.!?”]$/.test(t) ? t : `${t}.`);

/** The brush face follows an apostrophe with a hole wide enough for another letter. Close it, in brushed text only. */
export function kern(node) {
  const walk = document.createTreeWalker(node, 4),
    hits = [];
  while (walk.nextNode()) if (walk.currentNode.data.includes('’')) hits.push(walk.currentNode);
  for (const t of hits)
    t.replaceWith(
      ...t.data
        .split(/(’)/)
        .filter(Boolean)
        .map((p) => (p === '’' ? h('span', { class: 'ap', text: p }) : p)),
    );
  return node;
}

export const FOCUSABLE =
  'a[href],button:not([disabled]),input:not([disabled]),textarea:not([disabled]),select:not([disabled]),summary,[tabindex="0"]';
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let ids = 0;
export const uid = (p = 'ui') => `${p}-${++ids}`;
