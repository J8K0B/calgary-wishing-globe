// The smallest WebM: one VP9 or VP8 track, a cluster a second, and an index so that players can jump back to the start.
//   webm({ w, h, fps, chunks: [{ data: Uint8Array, key }], codec: 'V_VP9' | 'V_VP8' }) -> Blob
const join = (parts) => {
  const all = parts.flat(Infinity),
    out = new Uint8Array(all.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of all) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};
const id = (v) => {
  const b = [];
  for (let x = v; x > 0; x = Math.floor(x / 256)) b.unshift(x & 255);
  return Uint8Array.from(b);
};
const size = (n) => {
  let l = 1;
  while (n >= 2 ** (7 * l) - 1) l++;
  const b = new Uint8Array(l);
  let x = n;
  for (let i = l - 1; i >= 0; i--) {
    b[i] = x & 255;
    x = Math.floor(x / 256);
  }
  b[0] |= 0x80 >> (l - 1);
  return b;
};
const el = (tag, ...body) => {
  const b = join(body);
  return join([id(tag), size(b.length), b]);
};
const num = (tag, v) => el(tag, v ? id(v) : Uint8Array.of(0)),
  str = (tag, s) => el(tag, new TextEncoder().encode(s)),
  real = (tag, v) => {
    const b = new Uint8Array(8);
    new DataView(b.buffer).setFloat64(0, v);
    return el(tag, b);
  };
/** A number that always takes four bytes: its place in the file has to be known before its value is. */
const fixed = (tag, v) => el(tag, Uint8Array.of((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255));

export function webm({ w, h, fps, chunks, codec = 'V_VP9' }) {
  const ms = (i) => Math.round((i * 1000) / fps),
    groups = []; // a new cluster at every key frame, and before its times grow out of 16 bits
  chunks.forEach((c, i) => {
    if (!groups.length || c.key || ms(i) - groups.at(-1).t > 5000) groups.push({ t: ms(i), key: c.key, items: [] });
    groups.at(-1).items.push([i, c]);
  });
  const head = el(
    0x1a45dfa3,
    num(0x4286, 1),
    num(0x42f7, 1),
    num(0x42f2, 4),
    num(0x42f3, 8),
    str(0x4282, 'webm'),
    num(0x4287, 2),
    num(0x4285, 2),
  );
  const info = el(
    0x1549a966,
    num(0x2ad7b1, 1000000),
    real(0x4489, (chunks.length * 1000) / fps),
    str(0x4d80, 'Calgary Wishing Globe'),
    str(0x5741, 'Calgary Wishing Globe'),
  );
  const tracks = el(
    0x1654ae6b,
    el(
      0xae,
      num(0xd7, 1),
      num(0x73c5, 1),
      num(0x83, 1),
      num(0x9c, 0),
      str(0x86, codec),
      num(0x23e383, Math.round(1e9 / fps)),
      el(0xe0, num(0xb0, w), num(0xba, h)),
    ),
  );
  const clusters = groups.map((g) =>
    el(
      0x1f43b675,
      num(0xe7, g.t),
      g.items.map(([i, c]) => {
        const t = ms(i) - g.t;
        return el(0xa3, Uint8Array.of(0x81, (t >> 8) & 255, t & 255, c.key ? 0x80 : 0), c.data);
      }),
    ),
  );
  const cues = (at) => {
    let p = at;
    return el(
      0x1c53bb6b,
      groups.map((g, i) => {
        const c = el(0xbb, num(0xb3, g.t), el(0xb7, num(0xf7, 1), fixed(0xf1, p)));
        p += clusters[i].length;
        return g.key ? c : [];
      }),
    );
  };
  const at = info.length + tracks.length + cues(0).length,
    body = [info, tracks, cues(at), ...clusters];
  return new Blob([head, id(0x18538067), size(body.reduce((n, b) => n + b.length, 0)), ...body], { type: 'video/webm' });
}
