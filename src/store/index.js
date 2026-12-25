// Where the ballots live: on the server when it answers, else in this browser. Both stores offer the same interface, which
// is listed in docs/ARCHITECTURE.md. ?store=local stays in the browser even when there is a server.
import { ApiStore } from './api.js';

const PATIENCE = 2500; // ms

export async function createStore(ctx) {
  let silent = null;
  if (ctx.flags?.params?.get('store') !== 'local') {
    const api = new ApiStore(ctx),
      answer = await api.answers(PATIENCE);
    // Somebody the server knows is not sent to an empty globe because a train went into a tunnel.
    if (answer === 'yes' || (answer === 'silent' && api.session)) return api;
    if (answer === 'silent') silent = api;
  }
  const { createLocalStore } = await import('./local.js'),
    store = createLocalStore(ctx); // brings the ledger, which the server's visitors never need
  // On a slow line the question may have been lost behind the page's own files. It is asked once more, with time: whoever gives a name meanwhile
  // still gets the server's globe (ui/gate.js), and a ballot that counts.
  if (silent) store.meanwhile = silent.answers(12000).then((a) => (a === 'yes' ? silent : null));
  return store;
}
export { StoreError } from './keep.js';
