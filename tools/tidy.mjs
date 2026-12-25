// Runs in the page before anything else: while somebody is saving a file, Vite puts an error over everything. It must not end up in a picture.
export function tidy() {
  new MutationObserver(() => document.querySelector('vite-error-overlay')?.remove()).observe(document, { childList: true, subtree: true });
}
