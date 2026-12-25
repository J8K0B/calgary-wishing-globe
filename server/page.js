// Fills in what the page cannot know when it is built: the changeover, the helpline, whether an outside service reads the wishes,
// and whose globe a link shows.
import { possessive } from '../shared/names.js';

const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Sets <meta name="..."> or <meta property="...">, and adds it if the page has none. */
function meta(html, kind, name, content) {
  const tag = `<meta ${kind}="${name}" content="${escapeHtml(content)}">`,
    there = new RegExp(`<meta\\s+${kind}=["']${name}["'][^>]*>`, 'i');
  return there.test(html) ? html.replace(there, () => tag) : html.replace(/<\/head>/i, (end) => `  ${tag}\n${end}`);
}

/**
 * html: index.html. changeover in ms, helplineUrl, embeddings as in settings.js; owner: the first name behind a share link; friend: for whom, if it is a gift; origin: https://globe.example,
 * for the picture of a link preview, which has to be an absolute address.
 */
export function fillPage(html, { changeover, helplineUrl, embeddings, owner = '', friend = '', origin = '' }) {
  let out = meta(html, 'name', 'changeover', new Date(changeover).toISOString());
  out = meta(out, 'name', 'helpline', helplineUrl);
  if (embeddings?.url) out = meta(out, 'name', 'meaning', 'outside'); // the page says so where it tells who can read a wish: src/ui/kept.js
  if (owner) {
    const title = friend ? `${owner} shook this globe for you, ${friend}` : `You’re looking into ${possessive(owner)} globe`;
    out = meta(meta(out, 'property', 'og:title', title), 'name', 'robots', 'noindex'); // a first name is no matter for search engines
  }
  if (origin)
    out = out.replace(
      /(<meta\s+(?:property|name)=["'](?:og|twitter):image["']\s+content=["'])\.?\/(?!\/)/gi,
      (_, start) => `${start}${escapeHtml(origin)}/`,
    );
  return out;
}
