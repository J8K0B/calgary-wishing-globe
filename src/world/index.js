// Discovery by file name: *.system.js are systems, *.piece.js are set pieces.
// The harness loads only what it is asked for; the app loads everything.
export const systemLoaders = import.meta.glob([
  './**/*.system.js',
  '../audio/*.system.js',
  '../eggs/*.system.js',
  '../core/*.system.js',
  '../share/*.system.js',
  '../rites/*.system.js',
]);
// the board of samples stays in the workshop
export const pieceLoaders = {
  ...import.meta.glob(['./**/*.piece.js', '!./dev/**']),
  ...(import.meta.env.DEV ? import.meta.glob('./dev/*.piece.js') : {}),
};
const base = (p) =>
  p
    .split('/')
    .pop()
    .replace(/\.(system|piece)\.js$/, '');
/** Load modules whose file name (without suffix) is in `names`, or all but `except` when names is null. */
export async function loadModules(loaders, names = null, except = []) {
  const out = [];
  await Promise.all(
    Object.entries(loaders).map(async ([path, load]) => {
      if (names ? !names.includes(base(path)) : except.includes(base(path))) return;
      try {
        const m = await load();
        if (m.default) out.push(...[m.default].flat());
      } catch (e) {
        console.error(`[load] ${path}`, e);
      }
    }),
  );
  if (names)
    for (const n of names) if (!Object.keys(loaders).some((p) => base(p) === n)) console.error(`[load] no module file named "${n}"`);
  return out;
}
