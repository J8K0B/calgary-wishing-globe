import { cook } from './cook.js';

// A kitchen of its own, so that making a sound never costs the picture a frame. In: { id, name, seed, rate, soon } or { hurry: name }, which moves
// an order to the front. Out: { id, channels, rate } or { id, error }.
const book = [];
let busy = false;
function work() {
  const o = book.shift();
  if (!o) {
    busy = false;
    return;
  }
  try {
    const take = cook(o.name, o.seed, o.rate);
    postMessage(
      { id: o.id, ...take },
      take.channels.map((c) => c.buffer),
    );
  } catch (e) {
    postMessage({ id: o.id, error: String(e?.message || e) });
  }
  setTimeout(work); // between two sounds one looks up, whether something is urgent
}
addEventListener('message', ({ data: o }) => {
  if (o.hurry) {
    const i = book.findIndex((q) => q.name === o.hurry);
    if (i > 0) book.unshift(...book.splice(i, 1));
    return;
  }
  if (o.soon) book.unshift(o);
  else book.push(o);
  if (!busy) {
    busy = true;
    setTimeout(work);
  }
});
