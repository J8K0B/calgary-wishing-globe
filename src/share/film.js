import { TAU, clamp, smoothstep } from '../core/random.js';
import { Studio } from './studio.js';
import { mp4 } from './mp4.js';
import { webm } from './webm.js';
import { sheet } from './print.js';

// A few seconds of the globe that never end. The camera goes round it once, and arrives where it set out; inside the glass, where there is no way
// round, it swings out and back. The snow cannot be made to repeat, so one second more is drawn than is needed and laid over the first. Every picture is drawn for the film, however long it takes, and
// handed to the browser's own encoder: an MP4 where there is one for H.264, else a WebM. Browsers without WebCodecs get the
// pictures played to their MediaRecorder at the right speed.
export const FILMS = { '4:5': { w: 720, h: 900 }, '9:16': { w: 720, h: 1280 } };
const gone = () => Object.assign(new Error('stopped'), { name: 'AbortError' });
const toBlob = (cv, q = 0.94) => new Promise((ok, no) => cv.toBlob((b) => (b ? ok(b) : no(new Error('no picture'))), 'image/jpeg', q));
/** The turn of the year is not to be missed over a film: nothing is begun in the last minute and a half, and what runs stops in time. */
export const turning = (ctx, ms = 90000) => {
  const left = ctx.clock.msToChangeover();
  return left > 0 && left < ms;
};
// nothing is drawn while nobody looks
const visible = () =>
  new Promise((ok) => {
    if (!document.hidden) {
      requestAnimationFrame(() => ok());
      return;
    }
    const f = () => {
      if (!document.hidden) {
        document.removeEventListener('visibilitychange', f);
        requestAnimationFrame(() => ok());
      }
    };
    document.addEventListener('visibilitychange', f);
  });

/** The best way this browser can write a film of that size, tried out with one black picture: some say yes and then fail. */
export async function encoderFor(w, h, fps, { only } = {}) {
  if (typeof VideoEncoder === 'function' && only !== 'recorder') {
    const bitrate = Math.round(w * h * fps * 0.34),
      base = { width: w, height: h, framerate: fps, bitrate, latencyMode: 'quality' },
      avc = { ...base, avc: { format: 'avc' } };
    const ways = [
      ...['avc1.640028', 'avc1.4d0028', 'avc1.42e028', 'avc1.42001f'].map((codec) => ({ ext: 'mp4', config: { ...avc, codec } })),
      { ext: 'webm', track: 'V_VP9', config: { ...base, codec: 'vp09.00.40.08' } },
      { ext: 'webm', track: 'V_VP8', config: { ...base, codec: 'vp8' } },
    ];
    for (const way of ways) {
      if (only && way.ext !== only) continue;
      try {
        if ((await VideoEncoder.isConfigSupported(way.config)).supported && (await tried(way))) return way;
      } catch {
        /* the next one */
      }
    }
  }
  if (typeof MediaRecorder === 'function' && HTMLCanvasElement.prototype.captureStream)
    for (const type of ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'])
      if (MediaRecorder.isTypeSupported(type)) return { recorder: true, ext: type.startsWith('video/mp4') ? 'mp4' : 'webm', type };
  return null;
}
async function tried(way) {
  const { width, height } = way.config,
    cv = sheet(width, height),
    c = cv.getContext('2d');
  c.fillRect(0, 0, width, height);
  const pen = open(way, 30);
  pen.add(cv, 0, true);
  const { chunks, description } = await pen.end();
  cv.width = 0;
  return chunks.length === 1 && (way.ext !== 'mp4' || !!description);
}
/** An encoder that keeps what comes out of it. */
function open(way, fps) {
  const chunks = [];
  let description = null,
    colour = null,
    broken = null;
  const enc = new VideoEncoder({
    error: (e) => {
      broken = e;
    },
    output(chunk, meta) {
      const d = meta?.decoderConfig;
      if (d?.description)
        description = d.description.slice
          ? d.description.slice(0)
          : new Uint8Array(d.description.buffer, d.description.byteOffset, d.description.byteLength).slice().buffer;
      if (d?.colorSpace) colour = d.colorSpace;
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      chunks.push({ data, key: chunk.type === 'key', at: Math.round((chunk.timestamp * fps) / 1e6) });
    },
  });
  enc.configure(way.config);
  return {
    add(cv, k, keyFrame) {
      if (broken) throw broken;
      const f = new VideoFrame(cv, { timestamp: Math.round((k * 1e6) / fps), duration: Math.round(1e6 / fps) });
      enc.encode(f, { keyFrame });
      f.close();
    },
    /** Do not let pictures pile up in memory. */
    async room() {
      for (let i = 0; enc.encodeQueueSize > 3 && i < 600 && !broken; i++) await new Promise((r) => setTimeout(r, 8));
      if (broken) throw broken;
    },
    async end() {
      await enc.flush();
      if (broken) throw broken;
      enc.close();
      return { chunks, description, colour };
    },
    drop() {
      if (enc.state !== 'closed') enc.close();
    },
  };
}

/** Pictures played at the right speed to a MediaRecorder. */
async function record(pictures, way, w, h, fps, signal) {
  const cv = sheet(w, h),
    c = cv.getContext('2d', { alpha: false }),
    stream = cv.captureStream(fps),
    rec = new MediaRecorder(stream, { mimeType: way.type, videoBitsPerSecond: 8e6 }),
    parts = [];
  rec.ondataavailable = (e) => {
    if (e.data.size) parts.push(e.data);
  };
  const ended = new Promise((ok, no) => {
    rec.onstop = ok;
    rec.onerror = (e) => no(e.error || new Error('recorder'));
  });
  let shown = -1,
    next = await createImageBitmap(pictures[0]);
  c.drawImage(next, 0, 0);
  rec.start();
  ended.catch(() => {});
  await new Promise((ok, no) => {
    const t0 = performance.now();
    let busy = false;
    const step = async () => {
      try {
        if (signal?.aborted) {
          no(gone());
          return;
        }
        const k = Math.floor(((performance.now() - t0) / 1000) * fps);
        if (k >= pictures.length) {
          ok();
          return;
        }
        if (k !== shown && !busy) {
          busy = true;
          const b = await createImageBitmap(pictures[k]);
          c.drawImage(b, 0, 0);
          b.close();
          shown = k;
          busy = false;
        }
        requestAnimationFrame(step);
      } catch (e) {
        no(e);
      }
    };
    requestAnimationFrame(step);
  }).finally(() => {
    if (rec.state !== 'inactive') rec.stop();
  });
  await ended;
  next.close();
  next = null;
  for (const t of stream.getTracks()) t.stop();
  cv.width = 0;
  return new Blob(parts, { type: way.type.split(';')[0] });
}

/**
 * Shoot the film. progress(done 0..1, secondsLeft), signal: an AbortSignal, sign(c, w, h): draws the signature on every picture.
 * Resolves to { blob, type, ext, w, h, seconds }. Rejects with an AbortError when stopped; the globe is as before in either case.
 */
export async function shoot(
  ctx,
  {
    format = '4:5',
    w = FILMS[format].w,
    h = FILMS[format].h,
    fps = 30,
    seconds = 0,
    fade = 1,
    before = 7,
    progress,
    signal,
    sign,
    only,
    seen,
  } = {},
) {
  const way = await encoderFor(w, h, fps, { only });
  if (!way) throw Object.assign(new Error('This browser cannot write films.'), { code: 'no-encoder' });
  if (!ctx.ceremony.begin('film', 300)) throw Object.assign(new Error('Something is going on in the globe.'), { code: 'busy' });
  const inside = ctx.view.inside,
    round = !inside && !ctx.calm; // for a visitor who asked for calm it only sways, too
  seconds ||= round ? 8 : 7;
  const N = Math.round(seconds * fps),
    F = Math.round(fade * fps),
    { pilot } = ctx.rig,
    falling = ctx.snow.falling,
    cv = sheet(w, h),
    c = cv.getContext('2d', { alpha: false }),
    first = [],
    kept = [];
  let studio = null,
    pen = null;
  const { canvas } = ctx.engine;
  // how far the camera may swing: at the desk a twelfth of a turn in all, inside no farther than there is air
  const calm = ctx.calm ? 0.45 : 1,
    A = calm * (inside ? Math.min(0.13, (0.45 * pilot.air) / Math.max(0.3, pilot.d)) : 0.25),
    view = inside ? 'here' : 'globe';
  const pose = (t) =>
    studio.stand({
      view,
      turn: round ? TAU * t : A * Math.sin(TAU * t),
      lift: (inside ? 0.012 : 0.03) * calm * Math.sin(TAU * t + 0.9),
      near: 1 - (inside ? 0.02 : 0.05) * calm * (0.5 - 0.5 * Math.cos(TAU * t)),
    });
  const stop = () => {
      if (signal?.aborted || ctx.engine.lost) throw gone();
      if (turning(ctx, 20000)) throw Object.assign(new Error('The year is about to turn.'), { code: 'turning' });
    },
    had = ctx.rig.enabled,
    giveBack = () => {
      if (!studio) return;
      canvas.classList.remove('filming');
      studio.close();
      studio = null;
      ctx.snow.falling = falling;
      ctx.rig.enabled = had;
    };
  try {
    studio = new Studio(ctx, w, h, { live: true });
    canvas.classList.add('filming');
    ctx.rig.enabled = false;
    if (!way.recorder) pen = open(way, fps);
    ctx.snow.falling = Math.max(falling, inside ? 0.6 : 0.85); // snow it shall, whatever the weather
    // now and then a picture, or the glass would stay black meanwhile
    for (let i = 0; i < before * 15; i++) {
      if (i % 12 === 0) {
        await visible();
        stop();
        pose(0);
        studio.draw();
      }
      studio.pass(1 / 15);
    }
    const t0 = performance.now();
    for (let i = 0; i < N + F; i++) {
      await visible();
      stop();
      pose((i % N) / N);
      studio.pass(1 / fps);
      studio.draw();
      c.drawImage(canvas, 0, 0); // in the same breath: afterwards the browser may clear it
      if (i >= N) {
        const b = await createImageBitmap(first[i - N]);
        c.globalAlpha = smoothstep(0, 1, (i - N + 1) / (F + 1));
        c.drawImage(b, 0, 0);
        c.globalAlpha = 1;
        b.close();
        first[i - N] = null;
      }
      if (i < F) first.push(await toBlob(cv));
      else {
        sign?.(c, w, h);
        seen?.(cv, i - F);
        if (pen) {
          pen.add(cv, i - F, (i - F) % fps === 0);
          await pen.room();
        } else kept.push(await toBlob(cv, 0.96));
      }
      const done = (i + 1) / (N + F);
      progress?.(done * (way.recorder ? 0.7 : 0.98), ((performance.now() - t0) / 1000 / done) * (1 - done) + (way.recorder ? seconds : 0));
    }
    let blob;
    if (pen) {
      const out = await pen.end();
      pen = null;
      blob = (way.ext === 'mp4' ? mp4 : webm)({
        w,
        h,
        fps,
        chunks: out.chunks,
        description: out.description,
        colour: out.colour,
        codec: way.track,
      });
    }
    giveBack();
    if (!blob) blob = await record(kept, way, w, h, fps, signal);
    progress?.(1, 0);
    return { blob, type: blob.type, ext: way.ext, w, h, seconds: N / fps };
  } finally {
    pen?.drop();
    giveBack();
    ctx.ceremony.end('film');
    cv.width = 0;
    first.length = kept.length = 0;
  }
}
export const left = (s) =>
  s > 90
    ? `${Math.round(s / 60)} minutes left`
    : s > 50
      ? 'a minute left'
      : s > 4
        ? `${Math.ceil(clamp(s, 5, 60) / 5) * 5} seconds left`
        : 'nearly done';
