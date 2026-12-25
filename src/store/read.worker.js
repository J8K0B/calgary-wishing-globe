// Reads the words on a ballot beside the page: may their writer be in trouble, do they wish harm on someone? See read() in local.js.
import { screenWords } from '../../shared/care.js';

self.onmessage = ({ data }) => self.postMessage(screenWords(...data));
