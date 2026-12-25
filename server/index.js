// npm start: the globe and its API on one port.
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Problem } from '../shared/ledger.js';
import { createApp } from './app.js';
import { Site } from './site.js';

const say = (text) => console.log(`[globe] ${text}`);
const stop = (text) => {
  console.error(`[globe] ${text}`);
  process.exit(1);
};

let app;
// a setting that cannot be read
try {
  app = createApp();
} catch (e) {
  stop(e.message);
}
const { settings } = app,
  root = fileURLToPath(new URL('../dist/', import.meta.url)),
  site = new Site({ root, app, settings });
// a file to be mended has been told already, and the page can be shown meanwhile
try {
  await app.store.open();
} catch (e) {
  if (!(e instanceof Problem)) stop(`DATA_DIR cannot be used: ${e.message}`);
}
if (!(await site.look())) say('dist/ is missing. Run "npm run build"; the page is served as soon as it is there.');

const server = createServer({ headersTimeout: 10000, requestTimeout: 20000, keepAliveTimeout: 65000 }, (req, res) => {
  if (/^\/api(?:[/?]|$)/.test(req.url)) app.handle(req, res);
  else site.handle(req, res);
});
server.on('error', (e) =>
  stop(
    e.code === 'EADDRINUSE'
      ? `Port ${settings.port} is taken. Choose another: PORT=3001 npm start`
      : e.code === 'EACCES'
        ? `Port ${settings.port} may not be used. Choose one above 1024: PORT=3000 npm start`
        : e.message,
  ),
);
server.listen(settings.port, settings.host, () => {
  const { port } = server.address(),
    turn = settings.changeover > Date.now();
  say(`The globe stands at http://localhost:${port}`);
  say(
    `Wishes are kept in ${resolve(settings.dataDir)}. ${turn ? `The year turns at ${new Date(settings.changeover).toISOString()}.` : 'The year has turned, notices are delivered.'}`,
  );
});

let closing = false;
async function close() {
  if (closing) process.exit(1); // asked twice
  closing = true;
  setTimeout(() => process.exit(1), 8000).unref();
  server.close();
  server.closeIdleConnections();
  await app.close(); // what is written is written; the queue runs dry
  server.closeAllConnections();
  process.exit(0);
}
process.on('SIGTERM', close);
process.on('SIGINT', close);
