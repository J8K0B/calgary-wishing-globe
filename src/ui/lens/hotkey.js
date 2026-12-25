// A letter as a switch. Visitors may also type words at the globe (one of its secrets listens for them), so a letter counts only
// when it stands alone: nothing typed for a moment before it, nothing for a moment after.
export function hotkey(ctx, letter, act) {
  let typed = -1e4,
    timer = 0;
  addEventListener('keydown', (e) => {
    if (e.key.length !== 1 && e.key !== 'Process') return;
    clearTimeout(timer);
    if (
      e.defaultPrevented ||
      e.repeat ||
      e.isComposing ||
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      !ctx.entered ||
      e.target.matches?.('input:not([type=range]),textarea,select,[contenteditable=""],[contenteditable=true]')
    )
      return;
    const now = performance.now(),
      alone = now - typed > 900;
    if (/^\p{L}$/u.test(e.key)) typed = now;
    const mine = e.key.toLowerCase() === letter || (!/^[a-z]$/i.test(e.key) && e.code === `Key${letter.toUpperCase()}`); // on a Cyrillic or Greek keyboard the same key
    if (mine && alone)
      timer = setTimeout(() => {
        typed = -1e4;
        act();
      }, 330);
  });
}
