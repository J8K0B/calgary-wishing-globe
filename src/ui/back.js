/** The back gesture of a phone closes what is open, as it does everywhere else on the phone, instead of leaving the page. Where the browser has no word
 *  for that, nothing is done: filling the visitor's history with entries of our own would be worse.
 *      const back = onBack(() => close());   back.listen(true);  ...  back.listen(false); */
export function onBack(act) {
  let w = null;
  return {
    listen(on) {
      if (!on) {
        w?.destroy();
        w = null;
        return;
      }
      if (w || !globalThis.CloseWatcher) return;
      try {
        w = new CloseWatcher();
        w.onclose = () => {
          w = null;
          act();
        };
      } catch {
        w = null;
      }
    },
  };
}
