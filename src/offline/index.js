// After the first visit the globe opens without a network. Asked for only in a finished build, over https (or on this
// machine), when the browser has nothing better to do, and never for guests, who leave nothing behind.
export function keepOffline({ flags }) {
  if (!import.meta.env.PROD || flags.guest || !('serviceWorker' in navigator) || !isSecureContext) return;
  const go = async () => {
    try {
      // in a sandboxed frame of somebody else's page the mere question throws
      await navigator.serviceWorker.register(new URL('sw.js', document.baseURI));
    } catch (e) {
      console.info('[offline]', e.message);
    }
  };
  if ('requestIdleCallback' in window) requestIdleCallback(go, { timeout: 20000 });
  else setTimeout(go, 8000);
}
