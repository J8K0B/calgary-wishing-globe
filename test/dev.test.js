// The development server: the same API and the same page /draw as npm start, and the keeper's folder stays shut.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { folder, rawRequest } from './helpers.js';

const root = fileURLToPath(new URL('../', import.meta.url));
process.chdir(root);

test('the development server keeps the whole data folder to itself, with every copy an editor leaves there', async () => {
  const { isFileLoadingAllowed, resolveConfig } = await import('vite'),
    config = await resolveConfig({ root, configFile: join(root, 'vite.config.js'), logLevel: 'silent' }, 'serve'),
    served = (f) => isFileLoadingAllowed(config, join(root, f).replaceAll('\\', '/'));
  for (const f of [
    'ballots.csv',
    'ballots.csv~',
    'claims.csv',
    'protocol.csv',
    'ballots.xlsx',
    'ballots.ods',
    'ballots.txt',
    'data.zip',
    'README.txt',
    'salt.txt',
    '.lock',
    '.ballots.swp',
    'old/ballots',
    'demo/ballots.csv',
  ])
    assert.equal(served(`data/${f}`), false, f);
  for (const f of ['index.html', 'src/main.js', 'shared/config.js', 'node_modules/three/examples/jsm/tsl/lighting/data/x.js'])
    assert.equal(served(f), true, f);
});

test('npm run dev serves the API and /draw beside the page, and tells the page when the vote in this folder closes', async (t) => {
  const real = { ...process.env },
    ends = [];
  t.after(() => {
    process.env = real;
  });
  Object.assign(process.env, { DATA_DIR: folder(t), CHANGEOVER_AT: '2090-01-01', SPONSOR_NAME: 'Riley' });
  delete process.env.NO_API;
  const { default: config } = await import('../vite.config.js'),
    plugin = config.plugins.find((p) => p.name === 'globe-api');
  let handle;
  await plugin.configureServer({
    middlewares: {
      use: (f) => {
        handle = f;
      },
    },
    httpServer: { once: (_, f) => ends.push(f) },
  });
  const server = createServer((req, res) =>
    handle(req, res, () => {
      res.statusCode = 418;
      res.end('vite');
    }),
  );
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => {
    server.close();
    ends.forEach((f) => f());
  });
  const get = (path) => rawRequest(`http://127.0.0.1:${server.address().port}${path}`);
  assert.equal(JSON.parse((await get('/api/health')).text).ok, true);
  assert.match((await get('/draw')).text, /This draw is held by Riley\./);
  const css = (await get('/draw.css')).text,
    faces = [...css.matchAll(/url\('([^']+)'\)/g)].map((m) => m[1]);
  assert.equal(faces.length, 3);
  const { existsSync } = await import('node:fs');
  for (const f of faces) assert.ok(existsSync(join(root, f)), f);
  for (const path of ['/', '/src/main.js', '/drawing', '/shared/draw.js']) assert.equal((await get(path)).text, 'vite', path);
  const page = await plugin.transformIndexHtml('<head></head>', { server: {} });
  assert.match(page, /name="changeover" content="2090-01-01T06:00:00\.000Z"/);
  assert.match(page, /name="helpline" content="https:\/\/988\.ca\/"/);
  assert.equal(await plugin.transformIndexHtml('<head></head>', {}), '<head></head>', 'a build knows nothing yet');
});
