import { JOBS } from './press.js';

self.onmessage = ({ data: { id, job } }) => {
  try {
    const out = JOBS[job.kind](job);
    self.postMessage({ id, out }, [out.buffer]);
  } catch (e) {
    self.postMessage({ id, error: String(e) });
  }
};
