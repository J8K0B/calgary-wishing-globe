import { press, emboss, write } from './press.js';

const DO = { press, emboss, write };
self.onmessage = ({ data: { id, job } }) => {
  try {
    const out = DO[job.kind](job);
    self.postMessage({ id, out }, [out.buffer]);
  } catch (e) {
    self.postMessage({ id, error: String(e) });
  }
};
