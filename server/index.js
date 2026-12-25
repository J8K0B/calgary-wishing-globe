// npm start: the globe and its API on one port.
import { createServer } from 'node:http';
import { resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { calgaryTime } from '../shared/draw.js';
import { Problem } from '../shared/ledger.js';
import { createApp } from './app.js';
import { readSettings } from './settings.js';
import { Site } from './site.js';

const say = (text) => console.log(`[globe] ${text}`);
const stop = (text) => {
  console.error(`[globe] ${text}`);
  process.exit(1);
};

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
let app;
// a setting that cannot be read, or one that would show the ballots and the winner's address to everybody
try {
  if (`${resolve(readSettings().dataDir)}${sep}`.startsWith(dist))
    throw new Error('DATA_DIR lies inside dist/, which everybody can read and every build empties. Choose another folder.');
  app = createApp();
} catch (e) {
  stop(e.message);
}
const { settings } = app,
  site = new Site({ root: dist, app });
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
    { closesAt, over } = app.store;
  say(`The globe stands at http://localhost:${port}`);
  say(
    `Ballots are kept in ${resolve(settings.dataDir)}. The vote ${over ? 'closed' : 'closes'} on ${calgaryTime(closesAt)} in Calgary (${new Date(closesAt).toISOString()}).`,
  );
  const missing = Object.entries({ SPONSOR_NAME: settings.sponsor, SPONSOR_CONTACT: settings.contact, RULES_URL: settings.rulesUrl })
    .filter(([, value]) => !value)
    .map(([name]) => name);
  if (missing.length)
    say(`/draw does not say everything yet. Before the draw, please set ${missing.join(', ').replace(/, (\w+)$/, ' and $1')}.`);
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
