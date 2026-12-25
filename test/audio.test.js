// The sounds, as far as they can be judged without ears: every recipe cooks, nothing clips or clicks, and the tune is nobody else's.
import { test } from 'node:test';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

for (const [name, file] of [
  ['every sound can be made, and the tune is its own', 'check.mjs'],
  ['the stage: voices, captions, mute, an hour of night', 'stage.mjs'],
])
  test(
    `sound: ${name}`,
    { concurrency: true },
    () =>
      new Promise((ok, no) => {
        execFile(
          process.execPath,
          [fileURLToPath(new URL(`../tools/sound/${file}`, import.meta.url))],
          { maxBuffer: 1 << 24 },
          (e, out, err) => (e ? no(new Error(`${out}\n${err}`.trim().slice(-3000))) : ok()),
        );
      }),
  );
