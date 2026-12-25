import { h } from '../ui/dom.js';

// Handing things on: the device's own share sheet where there is one, else the clipboard or the downloads.
/** The address of a globe. It holds an opaque id, and for a gift the friend's first name. Never anything about a vote. */
export function globeUrl(shareId, to) {
  const u = new URL('.', location.href);
  u.search = u.hash = '';
  u.searchParams.set('g', shareId);
  if (to) u.searchParams.set('for', to);
  return u.href;
}
/** How an address reads on paper. */
export const plain = (url) => url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');

/** How far the sender has come, for every message that leaves the globe. */
export const tally = ({ count, total }) => (count ? `I have found ${count} of its ${total} secrets.` : `It has ${total} secrets.`);

/** -> 'shared', 'copied', 'cancelled', or 'shown' where neither is allowed: then the text has to be selected by hand. */
export async function pass({ title, text, url }) {
  if (navigator.share)
    try {
      await navigator.share({ title, text, url });
      return 'shared';
    } catch (e) {
      if (e.name === 'AbortError') return 'cancelled';
    }
  return (await copy(url)) ? 'copied' : 'shown';
}
export async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    /* not a secure page, or not allowed */
  }
  const t = h('textarea', { 'aria-hidden': 'true', tabindex: '-1', class: 'vh', value: text }),
    had = document.activeElement;
  document.body.append(t);
  t.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    /* no */
  }
  t.remove();
  had?.focus({ preventScroll: true });
  return ok;
}

export const fileOf = (blob, name) => new File([blob], name, { type: blob.type });
export const canPass = (file) => {
  try {
    return !!navigator.canShare?.({ files: [file] });
  } catch {
    return false;
  }
};
export async function passFile(file, title) {
  try {
    await navigator.share({ files: [file], title });
    return 'shared';
  } catch (e) {
    return e.name === 'AbortError' ? 'cancelled' : 'failed';
  }
}
export function save(file) {
  const url = URL.createObjectURL(file),
    a = h('a', { href: url, download: file.name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
