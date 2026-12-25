// Carves the mountains away from the page's thread, so nothing stutters while they are made.
import { carve } from './carve.js';

const it = carve();
let r;
do r = it.next();
while (!r.done);
postMessage(r.value, [r.value.h.buffer]);
