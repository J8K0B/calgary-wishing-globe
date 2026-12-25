import { defineConfig, normalizePath } from 'vite';
import { resolve } from 'node:path';
import { readFileSync, realpathSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

// In development the API and the page /draw run inside Vite's own server, so one command and one port serve everything.
// In production `npm start` (server/index.js) serves dist/ and the same.
const api = () => {
  const load = (f) => import(/* @vite-ignore */ pathToFileURL(resolve(`server/${f}.js`)).href);
  let app = null;
  return {
    name: 'globe-api',
    async configureServer(server) {
      if (process.env.NO_API) return;
      const [{ createApp }, { Site }, { FACES_AT_HOME }] = await Promise.all(['app', 'site', 'draw-page'].map(load));
      app = createApp({ dev: true });
      const site = new Site({ app, faces: FACES_AT_HOME });
      server.middlewares.use((req, res, next) => {
        if (req.url.startsWith('/api/')) app.handle(req, res);
        else if (/^\/draw(?:\/|\.css)?(?:\?|$)/.test(req.url)) site.handle(req, res);
        else next();
      });
      server.httpServer?.once('close', () => app.close());
    },
    // `npm start` writes into the page when the vote closes, and the helpline; the development server has to do the same.
    async transformIndexHtml(html, { server }) {
      if (!server) return html;
      const [{ fillPage }, { readSettings }] = await Promise.all(['page', 'settings'].map(load)),
        settings = app?.settings ?? readSettings();
      await app?.store.open().catch(() => {});
      return fillPage(html, { ...settings, changeover: app?.store.closesAt ?? settings.changeover });
    },
  };
};

// import.meta.glob() must notice new files even when HMR is off (the screenshot harness runs that way).
const freshGlobs = () => ({
  name: 'globe-fresh-globs',
  configureServer(server) {
    const flush = () => {
      for (const env of Object.values(server.environments)) env.moduleGraph?.invalidateAll();
    };
    server.watcher.on('add', flush);
    server.watcher.on('unlink', flush);
  },
});

// src/offline/sw.js keeps the globe for visits without a network. It has to know the names of the built files. The pieces of
// the typefaces for other alphabets stay out: they are kept when somebody's name has needed one.
const offline = () => ({
  name: 'globe-offline',
  apply: 'build',
  enforce: 'post',
  generateBundle(_, bundle) {
    const main = /(?:sancreek|zilla-slab|caveat)-latin-\d+-\w+-[\w-]{8}\.woff2$/,
      files = Object.keys(bundle)
        .filter(
          (f) => f.startsWith('assets/') && ((/\.js$/.test(f) && !/\/[46]00-[\w-]{8}\.js$/.test(f)) || /\.css$/.test(f) || main.test(f)),
        )
        .sort();
    const source = readFileSync(resolve(process.cwd(), 'src/offline/sw.js'), 'utf8'),
      version = createHash('sha256').update(source).update(files.join()).digest('base64url').slice(0, 12);
    this.emitFile({
      type: 'asset',
      fileName: 'sw.js',
      source: source.replace('[/* files */]', JSON.stringify(files)).replace("'version'", JSON.stringify(version)),
    });
  },
});

// The keeper's files lie inside the project folder, which the development server would otherwise hand to anyone who asks: the
// tables, and whatever copies an editor or a spreadsheet leaves beside them. By its full path, for three has a folder "data" too.
const keepersFolder = () => {
  const real = (dir) => {
      try {
        return realpathSync(dir);
      } catch {
        return dir;
      }
    },
    dirs = [resolve('data'), resolve(process.env.DATA_DIR || 'data')];
  return [...new Set([...dirs, ...dirs.map(real)])].map((dir) => `${normalizePath(dir).replace(/[\\$^*+?()[\]{}|!@]/g, '\\$&')}/**`);
};

export default defineConfig({
  base: './',
  plugins: [api(), freshGlobs(), offline()],
  build: {
    target: 'es2022',
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 2200 /* the world is one file on purpose: 0.8 MB on the wire, and a whole first visit stays below 2 MB */,
    sourcemap: false,
    // A few files instead of a hundred: the library, what the first picture needs, the world, and the paper that comes later: book and cards.
    // The lists *.models.js lie in the world and are read at once (core/works/models.js). In the world's file they would pull all of it into
    // the first load, so they stay with the page.
    rolldownOptions: {
      output: {
        codeSplitting: {
          includeDependenciesRecursively: false,
          groups: [
            { name: 'three', test: /node_modules[\\/]three/, priority: 30 },
            {
              name: 'world',
              test: /src[\\/]world[\\/](?!globe|sky|index|.*\.models\.js)|src[\\/](eggs|audio|rites)[\\/](?!catalog|recipes)|src[\\/]share[\\/].*\.system\.js/,
              priority: 20,
            },
            { name: 'share', test: /src[\\/]share[\\/](?!.*\.system\.js)/, priority: 10 },
            { name: 'book', test: /src[\\/]ui[\\/](book|lens|photo)[\\/]/, priority: 10 },
          ],
        },
      },
    },
  },
  server: {
    host: true,
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '*.csv', '*.csv.*', '*.tmp', 'salt.txt', ...keepersFolder()] },
    watch: { ignored: ['**/data/**', '**/.shots/**', '**/dist/**'] },
    hmr: process.env.NO_HMR ? false : { overlay: false },
  },
});
