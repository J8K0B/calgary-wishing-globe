// Carves the mountains away from the page's thread, so nothing stutters while they are made.
import { carve } from './carve.js';

const it = carve();
let r;
do r = it.next();
while (!r.done);
const v = r.value;
postMessage(v, [v.h.buffer, v.relief.buffer, v.kind.buffer, ...v.meshes.flatMap((m) => [m.grid.buffer, m.index.buffer])]);
