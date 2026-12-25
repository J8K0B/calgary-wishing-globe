import { fill } from './fieldwork.js';
onmessage = async ({ data }) => {
  const t = performance.now(),
    r = await fill(data);
  postMessage({ ...r, ms: performance.now() - t }, [r.cells.buffer]);
};
