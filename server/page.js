// Fills in what the page cannot know when it is built: when the vote closes, the helpline, and whose globe a link shows.
import { possessive } from '../shared/names.js';

export const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Sets <meta name="..."> or <meta property="...">, and adds it if the page has none. */
function meta(html, kind, name, content) {
  const tag = `<meta ${kind}="${name}" content="${escapeHtml(content)}">`,
    there = new RegExp(`<meta\\s+${kind}=["']${name}["'][^>]*>`, 'i');
  return there.test(html) ? html.replace(there, () => tag) : html.replace(/<\/head>/i, (end) => `  ${tag}\n${end}`);
}

/**
 * html: index.html. changeover in ms, helplineUrl; owner: the first name behind a share link; friend: for whom, if it is a gift; origin: https://globe.example,
 * for the picture of a link preview, which has to be an absolute address.
 */
export function fillPage(html, { changeover, helplineUrl, owner = '', friend = '', origin = '' }) {
  let out = meta(html, 'name', 'changeover', new Date(changeover).toISOString());
  out = meta(out, 'name', 'helpline', helplineUrl);
  if (owner) {
    const title = friend ? `${owner} shook this globe for you, ${friend}` : `${possessive(owner)} Saddledome`;
    out = meta(meta(out, 'property', 'og:title', title), 'name', 'robots', 'noindex'); // a first name is no matter for search engines
  }
  if (origin)
    out = out.replace(
      /(<meta\s+(?:property|name)=["'](?:og|twitter):image["']\s+content=["'])\.?\/(?!\/)/gi,
      (_, start) => `${start}${escapeHtml(origin)}/`,
    );
  return out;
}
