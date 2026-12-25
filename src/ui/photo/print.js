import { h } from '../dom.js';
import { READ } from '../../core/ink.js';
import { scrap, stampsOf } from '../../share/print.js';

// Taking the picture. The globe is drawn once more, larger than the screen, and what lies in the frame is cut out of it, so the
// picture holds exactly what was seen. Then a small print slides out at the edge, to be kept or passed on.
const two = (n) => String(n).padStart(2, '0');

/** rect: the frame in CSS pixels, or null for everything. Resolves to { blob, w, h, name }. */
export async function takePicture(ctx, rect) {
  const { engine, quality, clock, u } = ctx,
    W = engine.cssW,
    H = engine.cssH,
    small = matchMedia('(pointer: coarse)').matches;
  // as many pixels as this machine can surely hold
  const most = engine.software ? W * H : { high: small ? 3.2e6 : 8.3e6, medium: small ? 2.6e6 : 5.2e6, low: 2.4e6 }[quality.tier] || 2.4e6,
    edge = ctx.renderer.capabilities.maxTextureSize || 4096;
  const k = Math.max(1, Math.min(3, Math.sqrt(most / (W * H)), edge / Math.max(W, H))),
    glow = u.uHoverAmt.value;
  let cv = engine.capture(Math.round(W * k), Math.round(H * k), {
    before() {
      u.uHoverAmt.value = 0;
    },
    after() {
      u.uHoverAmt.value = glow;
    },
  });
  if (rect) {
    const cut = h('canvas', { width: Math.round(rect.w * k), height: Math.round(rect.h * k) });
    cut.getContext('2d').drawImage(cv, -rect.x * k, -rect.y * k);
    cv.width = 0;
    cv = cut;
  }
  await sign(ctx, cv).catch((e) => console.warn('[photo] unsigned', e));
  const blob = await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.95)),
    t = clock.hours(),
    out = { blob, w: cv.width, h: cv.height, name: `fuji-${clock.dayKey()}-${two(Math.floor(t))}${two(Math.floor((t % 1) * 60))}.jpg` };
  cv.width = 0;
  if (!blob) throw new Error('no picture');
  return out;
}

/** Whose globe it is, small in the lower corner, as on everything that leaves it: their seal, and how many stamps they have. */
async function sign(ctx, cv) {
  const { width: W, height: H } = cv,
    c = cv.getContext('2d'),
    u = Math.min(W, H),
    size = 0.085 * u,
    m = 0.035 * u,
    name = ctx.owner.firstName,
    { initial } = await import('../book/seal.js');
  await ctx.ink.loadGlyphs(initial(name));
  c.save();
  c.font = `600 ${Math.round(size * 0.3)}px ${READ}`;
  c.textAlign = 'right';
  c.textBaseline = 'alphabetic';
  c.fillStyle = '#f8f0de';
  c.shadowColor = 'rgba(8,8,14,.85)';
  c.shadowBlur = size * 0.16;
  for (let i = 0; i < 2; i++) c.fillText(stampsOf(ctx), W - m - size * 1.18, H - m - size * 0.08); // twice, for the shadow: it may stand on snow
  await scrap(c, name, W - m - size / 2, H - m - size / 2, size);
  c.restore();
}

/** The print. Returns { el, close() }. */
export function showPrint(ctx, pic, { onclose } = {}) {
  const url = URL.createObjectURL(pic.blob),
    file = new File([pic.blob], pic.name, { type: 'image/jpeg' }),
    shares = (() => {
      try {
        return !!navigator.canShare?.({ files: [file] });
      } catch {
        return false;
      }
    })();
  const save = () => {
    const a = h('a', { href: url, download: pic.name });
    document.body.append(a);
    a.click();
    a.remove();
  };
  const share = () =>
    navigator.share({ files: [file] }).catch((e) => {
      if (e.name !== 'AbortError') save();
    });
  const close = () => {
    if (el.classList.contains('going')) return;
    el.classList.add('going');
    setTimeout(
      () => {
        el.remove();
        URL.revokeObjectURL(url);
      },
      ctx.calm ? 60 : 400,
    );
    onclose?.();
  };
  const x = h(
    'button',
    { type: 'button', class: 'print-close', 'aria-label': 'Put the print away', onclick: close },
    ctx.ui.icon('close', 18),
  );
  const el = h(
    'figure',
    { class: 'photo-print', 'data-wide': pic.w > pic.h },
    h('div', { class: 'print-sheet' }, h('img', { src: url, alt: 'The picture just taken', width: pic.w, height: pic.h })),
    x,
    h(
      'figcaption',
      { class: 'print-acts' },
      h('button', { type: 'button', class: 'btn', onclick: save }, 'Save'),
      shares ? h('button', { type: 'button', class: 'btn', onclick: share }, 'Share') : null,
    ),
  );
  return { el, close, save };
}
