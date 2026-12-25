// The smallest MP4 that plays everywhere: one track of H.264, the index in front, all frames in one chunk.
//   mp4({ w, h, fps, chunks: [{ data: Uint8Array, key, at }], description, colour }) -> Blob
// `chunks` come from WebCodecs in the 'avc' format (length prefixes), `description` is the avcC the encoder hands out. `at` says
// as which picture a chunk is shown: some encoders look ahead and hand the pictures out in another order.
const text = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0));
const u8 = (...v) => Uint8Array.from(v),
  u16 = (v) => u8(v >> 8, v & 255),
  u32 = (v) => u8((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255);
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
const box = (type, ...parts) => {
  const body = join(parts);
  return join([u32(body.length + 8), text(type), body]);
};
const full = (type, flags, ...parts) => box(type, u32(flags), ...parts); // version 0
const MATRIX = [0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000].map(u32),
  zeros = (n) => new Uint8Array(n);
// numbers of ISO/IEC 23091-2 for what WebCodecs calls them
const NCLX = {
  primaries: { bt709: 1, bt470bg: 5, smpte170m: 6, bt2020: 9, smpte432: 12 },
  transfer: { bt709: 1, smpte170m: 6, 'iec61966-2-1': 13 },
  matrix: { bt709: 1, bt470bg: 5, smpte170m: 6, 'bt2020-ncl': 9 },
};

export function mp4({ w, h, fps, chunks, description, colour }) {
  const scale = 90000,
    each = Math.round(scale / fps),
    long = each * chunks.length,
    keys = chunks.flatMap((c, i) => (c.key ? [u32(i + 1)] : [])),
    late = chunks.map((c, i) => (c.at ?? i) - i),
    wait = -Math.min(0, ...late),
    mixed = late.some((v) => v);
  const colr =
    colour?.matrix && NCLX.matrix[colour.matrix]
      ? box(
          'colr',
          text('nclx'),
          u16(NCLX.primaries[colour.primaries] ?? 1),
          u16(NCLX.transfer[colour.transfer] ?? 1),
          u16(NCLX.matrix[colour.matrix]),
          u8(colour.fullRange ? 128 : 0),
        )
      : [];
  const avc1 = box(
    'avc1',
    zeros(6),
    u16(1),
    zeros(16),
    u16(w),
    u16(h),
    u32(0x480000),
    u32(0x480000),
    zeros(4),
    u16(1),
    zeros(32),
    u16(24),
    u16(0xffff),
    box('avcC', new Uint8Array(description)),
    colr,
    box('pasp', u32(1), u32(1)),
  );
  const build = (offset) =>
    box(
      'moov',
      full('mvhd', 0, zeros(8), u32(scale), u32(long), u32(0x10000), u16(0x100), zeros(10), MATRIX, zeros(24), u32(2)),
      box(
        'trak',
        full('tkhd', 3, zeros(8), u32(1), zeros(4), u32(long), zeros(8), zeros(8), MATRIX, u32(w << 16), u32(h << 16)),
        mixed ? box('edts', full('elst', 0, u32(1), u32(long), u32(wait * each), u32(0x10000))) : [],
        box(
          'mdia',
          full('mdhd', 0, zeros(8), u32(scale), u32(long), u16(0x55c4), u16(0)),
          full('hdlr', 0, zeros(4), text('vide'), zeros(12), text('Calgary\0')),
          box(
            'minf',
            full('vmhd', 1, zeros(8)),
            box('dinf', full('dref', 0, u32(1), full('url ', 1))),
            box(
              'stbl',
              full('stsd', 0, u32(1), avc1),
              full('stts', 0, u32(1), u32(chunks.length), u32(each)),
              mixed
                ? full(
                    'ctts',
                    0,
                    u32(chunks.length),
                    late.map((v) => [u32(1), u32((v + wait) * each)]),
                  )
                : [],
              full('stss', 0, u32(keys.length), keys),
              full('stsc', 0, u32(1), u32(1), u32(chunks.length), u32(1)),
              full(
                'stsz',
                0,
                u32(0),
                u32(chunks.length),
                chunks.map((c) => u32(c.data.length)),
              ),
              full('stco', 0, u32(1), u32(offset)),
            ),
          ),
        ),
      ),
    );
  const head = box('ftyp', text('isom'), u32(0x200), text('isomiso2avc1mp41')),
    size = chunks.reduce((n, c) => n + c.data.length, 0),
    moov = build(0),
    at = head.length + moov.length + 8;
  return new Blob([head, build(at), u32(size + 8), text('mdat'), ...chunks.map((c) => c.data)], { type: 'video/mp4' });
}
