import { HAND, READ, SHOW, fitText } from '../../../core/ink.js';
import { css } from '../../../core/palette.js';

// What is written on the plaza: the names in the bricks, the visitor's own, the sign over the skates, the numbers on the podium.
//
//   ink(ctx, 'names')     48 names on a sheet of COLS x ROWS. cell(region, i) is the place of one of them
//   yours(ctx)            the brick with the name of the visitor. It is painted again whenever that name changes
export const COLS = 4,
  ROWS = 12;
/** People from all over town. They bought a brick in 1988 and have looked for it ever since. */
const NAMES =
  'Ana,Omar,Mei,Kofi,Joss,Priya,Hank,Lena,Tuan,Dot,Sven,Amara,Walt,Noor,Rosa,Gus,Ines,Bao,Fern,Jamal,Olga,Pete,Suki,Marge,Dev,Kaya,Lars,Nell,Raj,Ivy,June,Chidi,Peg,Marco,Elsie,Kenji,Ruth,Tariq,Wren,Abe,Leila,Otto,Zara,Earl,Cleo,Anh,Hazel,Yara'.split(
    ',',
  );

const carved = (c, text, x, y, w, h, color) => {
  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  fitText(c, text, w * 0.84, h * 0.76, READ, 700);
  const m = c.measureText(text),
    up = m.actualBoundingBoxAscent || h * 0.5,
    down = m.actualBoundingBoxDescent || 0;
  c.fillStyle = color;
  c.fillText(text, x + w / 2, y + (h + up - down) / 2);
};
const names = (c, { w, h }) =>
  NAMES.forEach((n, i) =>
    carved(c, n.toUpperCase(), ((i % COLS) * w) / COLS, (Math.floor(i / COLS) * h) / ROWS, w / COLS, h / ROWS, '#2a130c'),
  );

/** An old enamel sign: a skate, and what a pair costs. */
const hut = (c, { w, h }) => {
  c.fillStyle = css('riverBlue');
  c.fillRect(0, 0, w, h);
  c.strokeStyle = css('felt');
  c.lineWidth = 3;
  c.strokeRect(6, 6, w - 12, h - 12);
  c.fillStyle = css('felt');
  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  fitText(c, 'WARM UP', w * 0.8, h * 0.5, SHOW, 400);
  c.fillText('WARM UP', w / 2, h * 0.5);
  c.fillStyle = css('amber');
  fitText(c, 'skates and cocoa', w * 0.72, h * 0.28, HAND, 400);
  c.fillText('skates and cocoa', w / 2, h * 0.82);
};
const numbers = (c, { w, h }) =>
  ['2', '1', '3'].forEach((n, i) => {
    c.fillStyle = css('riverBlue');
    c.textAlign = 'center';
    c.textBaseline = 'alphabetic';
    fitText(c, n, (w / 3) * 0.7, h * 0.92, SHOW, 400);
    c.fillText(n, ((i + 0.5) * w) / 3, h * 0.84);
  });

const PICTURES = { names: [416, 576, names], hut: [288, 112, hut], numbers: [192, 72, numbers] };
export const ink = (ctx, id) => ctx.ink.region(`plaza:${id}`, ...PICTURES[id]);

/** The place of the brick with that number, in fractions of the sheet: [u0, v0, u1, v1], v up. */
export const cell = (i) => {
  const c = i % COLS,
    r = Math.floor(i / COLS) % ROWS;
  return [c / COLS, 1 - (r + 1) / ROWS, (c + 1) / COLS, 1 - r / ROWS];
};
export const nameOf = (ctx) => (ctx.owner?.firstName || ctx.owner?.name || 'You').trim().split(/\s+/)[0];
/** Who lies to the left and to the right of it. */
export const BESIDE = ['Noor', 'Walt'],
  beside = (side) => NAMES.indexOf(BESIDE[side]);
export const yours = (ctx) =>
  ctx.ink.region('plaza:yours', 256, 128, (c, { w, h }) => {
    const name = nameOf(ctx);
    carved(c, name.length > 12 ? name : name.toUpperCase(), 0, 0, w, h, '#3a1608');
  });
