// The sounds, as far as they can be judged without ears: every recipe cooks, nothing clips or clicks, the horn beats, the flame goes whump, and both songs are right.
import { test } from 'node:test';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

for (const [name, file] of [
  ['every sound can be made, and both songs are played as everybody knows them', 'check.mjs'],
  ['the stage: voices, places, captions, mute, an hour of the night', 'stage.mjs'],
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
