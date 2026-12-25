// The three families, all SIL Open Font License. Loaded after the first frame, so the globe never waits for them.
//
//   Sancreek     signs, titles, plaques: the wood type of show posters
//   Zilla Slab   everything that is read
//   Caveat       handwriting: names on ballots, letters, postcards
//
// Each comes in small pieces by alphabet, and the browser fetches the piece in which a letter lies. Letters none of them has (a name in Arabic,
// Chinese, Greek, Punjabi ...) are set in the system's own serif, which is why every font stack ends with one.
//
//   await glyphs(text, families)     makes sure a text can be written; resolves with true if something had to be fetched for it
import '@fontsource/sancreek/400.css';
import '@fontsource/zilla-slab/400.css';
import '@fontsource/zilla-slab/400-italic.css';
import '@fontsource/zilla-slab/600.css';
import '@fontsource/caveat/500.css';

const FACES = { Sancreek: ['400'], 'Zilla Slab': ['400', '600'], Caveat: ['500'] };
const loaded = () => [...document.fonts].filter((f) => f.status === 'loaded').length;

/** families: names of families, or a font stack as in ink.js. */
export async function glyphs(text, families = Object.keys(FACES)) {
  const before = loaded(),
    names = typeof families === 'string' ? Object.keys(FACES).filter((f) => families.includes(f)) : families,
    faces = names.flatMap((f) => (FACES[f] ?? ['400']).map((w) => `${w} 48px "${f}"`));
  await Promise.all(faces.map((f) => document.fonts.load(f, text || 'A'))).catch(() => {}); // the system's own face will have to do
  return loaded() > before;
}
