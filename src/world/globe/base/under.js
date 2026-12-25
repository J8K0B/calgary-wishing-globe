import { Mesh, Group, CanvasTexture, SRGBColorSpace, LinearMipmapLinearFilter, LinearFilter } from 'three';
import { RoomKit, SUB } from './roomkit.js';
import { text, madeOf } from './things.js';
import { MAKER } from '../../../maker.js';
import { SHOW, READ, fitText } from '../../../core/ink.js';
import { css } from '../../../core/palette.js';
import { rng } from '../../../core/random.js';

// Where nobody looks: bare turned wood, the felt ring the globe really stands on, holes for the music, and the maker's label.
export const BOARD = -7.66;
const W = 3.2,
  H = 2.2,
  NU = 24,
  NV = 17,
  PX = 1024,
  PY = 704,
  STRIP = 128; // the strip below the label holds the address of the letter on the desk
export const ADDRESS = { u: 0.5, v: STRIP / (PY + STRIP) };

function label(k) {
  const r = 0.62,
    start = 1.02; // one corner has come loose and curls down, away from the wood
  k.sheet(
    (u, v) => {
      const x = (u - 0.5) * W,
        z = (v - 0.5) * H,
        s = (x / W + z / H) * 1.9 - start + (0.12 * (x - z)) / W; // how far past the line where the glue gave up
      let dx = 0,
        dy = 0.012 + 0.005 * Math.sin(x * 2.3) * Math.sin(z * 3.1 + 1);
      if (s > 0) {
        const a = Math.min(1.5, s / r);
        dx = r * (Math.sin(a) - a);
        dy += r * (1 - Math.cos(a)) * 0.92;
      }
      return [x + dx * 0.72, BOARD - dy, z + dx * 0.68];
    },
    NU,
    NV,
    { exact: true, thick: 0.014, kind: SUB.paper, color: 'canvas', t: () => null, phase: 0.4 },
  );
}
function board(k) {
  const o = { seg: 96, crease: 0.5 };
  k.lathe(
    [
      [0, BOARD],
      [4, BOARD - 0.004],
      [8.42, BOARD],
    ],
    { ...o, kind: SUB.wood, color: 'board' },
  );
  k.lathe(
    [
      [8.42, BOARD],
      [8.42, -8.0],
    ],
    { ...o, kind: SUB.wood, color: 'board', ao: () => 0.55 },
  );
  k.lathe(
    [
      [9.26, -7.96],
      [9.25, -8.04],
      [9.16, -8.085],
      [8.95, -8.096],
      [8.7, -8.096],
      [8.5, -8.085],
      [8.42, -8.04],
      [8.41, -7.96],
    ].reverse(),
    { ...o, crease: 1.4, kind: SUB.felt, color: 'denim' },
  );
  k.lathe(
    [
      [10.8, -7.43],
      [9.27, -7.43],
      [9.27, -7.98],
    ].reverse(),
    { ...o, kind: SUB.wood, color: 'walnut', ao: () => 0.3 },
  );
}

/** Print the label for an owner. */
export function paintLabel(c, name) {
  const w = PX,
    h = PY,
    r = rng('label'),
    ink = '#1d1a24',
    blue = css('denim');
  c.fillStyle = '#efe3c8';
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 260; i++) {
    c.strokeStyle = `rgba(${r() < 0.5 ? '120,90,50' : '255,250,235'},${0.05 + r() * 0.12})`;
    c.lineWidth = 0.6 + r() * 1.6;
    const x = r() * w,
      y = r() * h,
      a = r() * 7,
      l = 10 + r() * 46;
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + r() * 10, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l);
    c.stroke();
  }
  const g = c.createRadialGradient(w * 0.45, h * 0.5, h * 0.3, w * 0.5, h * 0.5, w * 0.66);
  g.addColorStop(0, 'rgba(120,80,30,0)');
  g.addColorStop(1, 'rgba(120,80,30,.26)');
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
  // two printed rules with notched corners, a little worn
  const frame = (m, lw, q) => {
    c.lineWidth = lw;
    c.strokeStyle = blue;
    c.beginPath();
    c.moveTo(m + q, m);
    c.lineTo(w - m - q, m);
    c.arc(w - m, m, q, Math.PI, Math.PI / 2, true);
    c.lineTo(w - m, h - m - q);
    c.arc(w - m, h - m, q, -Math.PI / 2, Math.PI, true);
    c.lineTo(m + q, h - m);
    c.arc(m, h - m, q, 0, -Math.PI / 2, true);
    c.lineTo(m, m + q);
    c.arc(m, m, q, Math.PI / 2, 0, true);
    c.closePath();
    c.stroke();
  };
  frame(30, 7, 34);
  frame(44, 2.2, 34);
  // a small print of the mountain
  c.save();
  c.translate(150, 168);
  c.fillStyle = blue;
  c.beginPath();
  c.moveTo(-88, 62);
  c.bezierCurveTo(-46, 44, -28, 4, -15, -34);
  c.lineTo(-7, -30);
  c.lineTo(1, -35);
  c.lineTo(8, -31);
  c.lineTo(15, -34);
  c.bezierCurveTo(28, 4, 46, 44, 88, 62);
  c.closePath();
  c.fill();
  c.fillStyle = '#efe3c8';
  c.beginPath();
  c.moveTo(-18, -26);
  c.lineTo(-15, -34);
  c.lineTo(-7, -30);
  c.lineTo(1, -35);
  c.lineTo(8, -31);
  c.lineTo(15, -34);
  c.lineTo(20, -18);
  c.lineTo(12, 2);
  c.lineTo(7, -12);
  c.lineTo(1, 10);
  c.lineTo(-5, -10);
  c.lineTo(-12, 0);
  c.closePath();
  c.globalAlpha = 0.92;
  c.fill();
  c.restore();
  c.fillStyle = blue;
  c.textBaseline = 'alphabetic';
  c.textAlign = 'left';
  fitText(c, 'Fuji Wishing Globe', 540, 70, READ, 600);
  c.fillText('Fuji Wishing Globe', 262, 158);
  c.font = `400 33px ${READ}`;
  c.fillText('富士の願い玉　令和九年　未', 264, 214);
  c.fillRect(78, 258, w - 156, 2.2);
  c.fillStyle = ink;
  c.textAlign = 'center';
  const line = `Made for ${name}`;
  const size = Math.min(148, fitText(c, line, w - 190, 148, SHOW));
  c.font = `400 ${size}px ${SHOW}`;
  c.save();
  c.translate(w / 2, 372 + size * 0.24);
  c.rotate(-0.012);
  c.fillText(line, 0, 0);
  c.restore();
  c.fillStyle = blue;
  c.fillRect(78, 470, w - 156, 2.2);
  c.textAlign = 'left';
  c.fillStyle = css('brand');
  c.font = `600 80px ${READ}`;
  c.fillText('¥2,027', 84, 560);
  const past = 84 + c.measureText('¥2,027').width + 36;
  c.fillStyle = ink;
  c.font = `400 28px ${READ}`;
  c.fillText('Shake gently.', past, 522);
  c.fillText('The sheep are asleep.', past, 558);
  c.fillStyle = blue;
  fitText(c, MAKER, w - 236 - 86, 40, READ, 600);
  c.fillText(MAKER, 86, 625);
  // the maker's seal, pressed by hand
  c.save();
  c.translate(w - 146, 566);
  c.rotate(0.05);
  const s = 122;
  c.fillStyle = css('brand');
  c.beginPath();
  for (let i = 0; i <= 40; i++) {
    const t = (i / 40) * 4,
      e = Math.floor(t) % 4,
      f = (t % 1) * 2 - 1,
      q = s / 2 + (r() - 0.5) * 3.4,
      [x, y] = [
        [f * q, -q],
        [q, f * q],
        [-f * q, q],
        [-q, -f * q],
      ][e];
    c.lineTo(x, y);
  }
  c.closePath();
  c.fill();
  c.strokeStyle = c.fillStyle = '#efe3c8';
  c.lineWidth = 4.5;
  c.strokeRect(-s / 2 + 10, -s / 2 + 10, s - 20, s - 20);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = `400 88px ${SHOW}`;
  c.fillText('未', 0, 3);
  for (let i = 0; i < 90; i++) {
    c.globalAlpha = r() * 0.55;
    c.beginPath();
    c.arc((r() - 0.5) * s, (r() - 0.5) * s, r() * 2.1, 0, 7);
    c.fill();
  }
  c.restore();
}

export function buildUnder(ctx, material) {
  const k = new RoomKit({ detail: 2, name: 'under' });
  board(k);
  label(k);
  const mesh = new Mesh(k.build(), material);
  mesh.name = 'under';
  // the printed side of the paper faces down: give it its picture
  const p = mesh.geometry.attributes.position,
    n = mesh.geometry.attributes.normal,
    s = mesh.geometry.attributes.aK,
    t = mesh.geometry.attributes.aT;
  {
    let i0 = 0;
    while (s.getX(i0) !== SUB.paper) i0++;
    const nu = NU,
      nv = NV,
      row = nu + 1;
    for (let side = 0; side < 2; side++)
      for (let j = 0; j <= nv; j++)
        for (let i = 0; i <= nu; i++) {
          const q = i0 + (side * (nv + 1) + j) * row + i;
          if (n.getY(q) < 0.35 && p.getY(q) < BOARD) {
            s.setX(q, SUB.label);
            t.setXY(q, i / nu, ADDRESS.v + ((1 - ADDRESS.v) * j) / nv);
          }
        }
  }
  madeOf(material, mesh);
  const turn = new Group();
  turn.name = 'under';
  turn.add(mesh);
  ctx.room.add(turn);
  turn.visible = false;
  const cv = Object.assign(document.createElement('canvas'), { width: PX, height: PY + STRIP }),
    c = cv.getContext('2d');
  const tex = new CanvasTexture(cv);
  tex.colorSpace = SRGBColorSpace;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.magFilter = LinearFilter;
  tex.anisotropy = 8;
  text.tLabel.value = tex;
  const address = () => {
    // the letter lies on the desk before anyone has given a name, so it does not wait for one
    c.save();
    c.fillStyle = '#fff';
    c.fillRect(0, PY, PX, STRIP);
    c.fillStyle = '#1d1a24';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `400 104px ${SHOW}`; // "To Mount Fuji, Esq."
    [...'富士山様'].forEach((ch, i) => {
      c.save();
      c.translate(64 + i * 128, PY + STRIP / 2);
      c.rotate(-Math.PI / 2);
      c.fillText(ch, 0, 0);
      c.restore();
    });
    c.restore();
    tex.needsUpdate = true;
  };
  c.fillStyle = '#efe3c8';
  c.fillRect(0, 0, PX, PY);
  address();
  document.fonts?.load('400 104px "Sancreek"').then(address, () => {});
  return {
    turn,
    mesh,
    paint(name) {
      c.save();
      paintLabel(c, name);
      c.restore();
      address();
    },
    dispose() {
      mesh.geometry.dispose();
      turn.removeFromParent();
      tex.dispose();
    },
  };
}
