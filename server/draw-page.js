// The page /draw: how the draw works. Paper on a dark desk like everything in the globe, but one still sheet without a script, so that it can be read by
// anybody, printed, and linked to from elsewhere. The words are in shared/draw.js, for the globe shows them on a slip as well.
import { howTheDrawWorks } from '../shared/draw.js';
import { escapeHtml } from './page.js';

/** The Dome from its long side, drawn with a few lines, and a row of lamps along the rim. */
function dome() {
  const n = (x) => +x.toFixed(1),
    sag = (t, y, deep) => y + deep * 4 * t * (1 - t), // the roof hangs between its two high ends
    along = (from, to, y, deep) =>
      Array.from({ length: 25 }, (_, i) => `${n(from + ((to - from) * i) / 24)} ${n(sag(i / 24, y, deep))}`).join('L'),
    lamps = Array.from(
      { length: 21 },
      (_, i) => `<circle cx="${n(24 + i * 14.6)}" cy="${n(sag((i + 0.3) / 20.6, 17, 33))}" r="2.4"/>`,
    ).join(''),
    columns = Array.from({ length: 13 }, (_, i) => {
      const t = (i + 0.5) / 13;
      return `M${n(34 + t * 272)} ${n(sag(t, 42, 33))}L${n(52 + t * 236)} 106`;
    }).join('');
  return `<svg class="dome" viewBox="0 0 340 112" aria-hidden="true"><path class="roof" d="M${along(18, 322, 24, 33)}L${along(312, 28, 36, 33)}Z"/><path class="legs" d="${columns}"/><path class="ground" d="M8 108H332"/><g class="lamps">${lamps}</g></svg>`;
}
const DOME = dome();

/** options: see howTheDrawWorks(). icon: the tag that gives the globe's own page its picture on a tab. */
export function drawPage({ icon = '<link rel="icon" href="data:,">', ...options }) {
  const { title, lead, parts } = howTheDrawWorks(options),
    p = (t) => (typeof t === 'string' ? `<p>${escapeHtml(t)}</p>` : `<p><a href="${escapeHtml(t.href)}">${escapeHtml(t.text)}</a></p>`);
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}. Calgary Wishing Globe</title>
  <meta name="description" content="${escapeHtml(lead)}">
  <meta name="theme-color" content="#0d0a09">
  ${icon}
  <link rel="stylesheet" href="draw.css">
</head>
<body>
  <main>
    ${DOME}
    <h1>${escapeHtml(title)}</h1>
    <p class="lead">${escapeHtml(lead)}</p>
${parts.map((part) => `    <section>\n      <h2>${escapeHtml(part.title)}</h2>\n${part.text.map((t) => `      ${p(t)}`).join('\n')}\n    </section>`).join('\n')}
    <p class="back"><a href="./">Back to the globe</a></p>
  </main>
</body>
</html>
`;
}

const FACES = [
  ['Sancreek', 'sancreek', 400],
  ['Zilla Slab', 'zilla-slab', 400],
  ['Zilla Slab', 'zilla-slab', 600],
];
/** The file of a typeface: sancreek-latin-400-normal.woff2, or with a hash in its name once it is built. */
const nameOf = (face, weight) => new RegExp(`/${face}-latin-${weight}-normal(?:-[\\w-]{8})?\\.woff2$`);
/** The addresses of the typefaces in a list of files that are served. */
export const facesIn = (files) => FACES.map(([, face, weight]) => files.find((f) => nameOf(face, weight).test(f)) ?? '');
/** The same where nothing is built, on the development server. */
export const FACES_AT_HOME = FACES.map(
  ([, face, weight]) => `/node_modules/@fontsource/${face}/files/${face}-latin-${weight}-normal.woff2`,
);

/** The style of the page. faces: from facesIn(); without them the letters are those of the visitor's own machine. */
export const drawStyle = (faces = []) => `${FACES.map(([family, , weight], i) =>
  faces[i] ? `@font-face{font-family:'${family}';font-weight:${weight};font-display:swap;src:url('${faces[i]}') format('woff2')}\n` : '',
).join('')}:root {
  --ink: #26170f;
  --paper: #f0e2c4;
  --red: #ae2018;
  --rule: linear-gradient(currentColor 0 3px, #0000 0 5px, currentColor 0);
}
* { box-sizing: border-box; margin: 0; }
html { background: #0d0a09; -webkit-text-size-adjust: 100%; text-size-adjust: 100%; }
body { min-height: 100vh; padding: clamp(0.75rem, 4vw, 3.5rem); background: radial-gradient(70rem 40rem at 50% -8rem, #5a3a1c, #0000), #0d0a09; }
main {
  --q: #0000 13px, #000 13.7px;
  max-width: 43rem;
  margin: 0 auto;
  padding: clamp(1.5rem, 6vw, 3.25rem) clamp(1.25rem, 7vw, 4rem) clamp(1.75rem, 6vw, 3rem);
  color: var(--ink);
  background: radial-gradient(60rem 30rem at 50% 0, #fbf1da, #0000) var(--paper);
  font: 400 1.0625rem/1.55 'Zilla Slab', Georgia, serif;
  mask:
    radial-gradient(circle at 0 0, var(--q)) 0 0 / 51% 51% no-repeat,
    radial-gradient(circle at 100% 0, var(--q)) 100% 0 / 51% 51% no-repeat,
    radial-gradient(circle at 0 100%, var(--q)) 0 100% / 51% 51% no-repeat,
    radial-gradient(circle at 100% 100%, var(--q)) 100% 100% / 51% 51% no-repeat;
}
.dome { display: block; width: min(17rem, 78%); margin: 0 auto 1.1rem; }
.roof { fill: var(--red); }
.legs, .ground { fill: none; stroke: var(--ink); stroke-width: 2.4; stroke-linecap: round; }
.lamps { fill: #d99a2b; stroke: var(--ink); stroke-width: 0.9; }
h1, h2 { font-family: Sancreek, 'Zilla Slab', Georgia, serif; font-weight: 400; text-wrap: balance; }
h1 { font-size: clamp(2rem, 8.4vw, 3.1rem); line-height: 1.05; text-align: center; color: var(--red); }
.lead { max-width: 30rem; margin: 0.7rem auto 0; padding-bottom: 1.3rem; text-align: center; font-weight: 600; text-wrap: balance; }
section { padding-top: 1.15rem; }
section:first-of-type { padding-top: 1.6rem; background: var(--rule) 0 0 / 100% 6px no-repeat; }
h2 { margin-bottom: 0.3rem; font-size: 1.45rem; line-height: 1.2; }
section p + p { margin-top: 0.55rem; }
a { color: #1f4470; text-decoration-color: var(--red); text-decoration-thickness: 2px; text-underline-offset: 0.18em; overflow-wrap: anywhere; }
a:hover { color: var(--red); }
a:focus-visible { outline: 3px solid var(--red); outline-offset: 3px; }
.back { margin-top: 1.9rem; padding-top: 1.5rem; background: var(--rule) 0 0 / 100% 6px no-repeat; text-align: center; font-weight: 600; }
.back a { display: inline-block; padding: 0.5rem 1.1rem; }
@media print {
  html, body, main { padding: 0; background: none; mask: none; }
  .back { display: none; }
}
`;
