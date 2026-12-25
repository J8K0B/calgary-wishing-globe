// Development only: every substance and primitive on one board.  tools/shot.mjs --pieces swatch
import { KINDS } from '../../core/material.js';
import { css } from '../../core/palette.js';
import { fitText } from '../../core/ink.js';
const COLORS = {
  wood: 'board',
  lacquer: 'signal',
  stone: 'stone',
  straw: 'straw',
  paper: 'paper',
  tile: 'slate',
  leaf: 'pine',
  bark: 'bark',
  metal: 'brass',
  wool: 'wool',
  fur: 'coyote',
  cloth: 'brand',
  tent: 'canvas',
  window: 'canvas',
  rock: 'rock',
  earth: 'soil',
  hay: 'hay',
  plaster: 'plaster',
  reed: 'reed',
  goldleaf: 'goldLeaf',
  skin: 'skin',
  flame: 'ember',
  blossom: 'wine',
  ice: 'snowShade',
  concrete: 'concrete',
  tower: 'glass',
  neon: 'neonRed',
  leather: 'leather',
};
export default {
  id: 'swatch',
  anchor: { x: 0, z: 4.3, h: 0 },
  lod: [6, 14],
  static(k, ctx) {
    Object.keys(KINDS).forEach((kind, i) => {
      const x = ((i % 9) - 4) * 0.34,
        y = 1.05 - Math.floor(i / 9) * 0.31,
        m = { kind, color: COLORS[kind] || 'canvas', phase: (i * 0.37) % 1, snow: 0 };
      k.ball(0.075, { ...m, at: [x - 0.075, y, 0] });
      k.box(0.09, 0.16, 0.07, { ...m, at: [x + 0.07, y, 0], bevel: 0.01 });
    });
    const ink = ctx.ink.region('swatch', 512, 128, (c, { w, h }) => {
      c.fillStyle = css('ink');
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      fitText(c, 'Riley · 2027', w * 0.9, h * 0.8);
      c.fillText('Riley · 2027', w / 2, h / 2);
    });
    k.box(0.9, 0.225, 0.03, { kind: 'wood', color: 'board', at: [-1, 1.35, 0], ink, bevel: 0.006 });
    k.box(0.9, 0.225, 0.03, { kind: 'metal', color: 'brass', at: [0, 1.35, 0], ink, engrave: true, bevel: 0.006 });
    k.cyl(0.1, 0.1, 0.26, { kind: 'tent', color: 'canvas', at: [0.75, 1.35, 0], ink });
    k.rope(
      [
        [1.0, 1.45, 0],
        [1.25, 1.3, 0],
        [1.5, 1.45, 0],
      ],
      (t) => 0.018 + 0.03 * Math.sin(t * Math.PI),
    );
    k.sheet((u, v) => [(u - 0.5) * 0.5 + 1.2, 1.75 + v * 0.2 + 0.05 * (2 * u - 1) ** 2, 0.1 - v * 0.25], 16, 6, {
      kind: 'tile',
      color: 'slate',
      thick: 0.02,
    });
    k.lathe(
      [
        [0, 0],
        [0.12, 0],
        [0.12, 0.03],
        [0.05, 0.06],
        [0.05, 0.2],
        [0.11, 0.24],
        [0.02, 0.33],
        [0, 0.35],
      ],
      { kind: 'stone', color: 'stone', at: [0.55, 1.62, 0] },
    );
    k.extrude(
      [
        [-0.12, 0],
        [0.12, 0],
        [0.12, 0.13],
        [0, 0.2],
        [-0.12, 0.13],
      ],
      0.02,
      { kind: 'wood', color: 'board', at: [0.2, 1.62, 0], bevel: 0.005 },
    );
    k.box(0.3, 0.12, 0.3, { kind: 'stone', color: 'stone', at: [-0.4, 1.7, 0], bevel: 0.02 });
    k.mirror(() => {
      k.tube(
        [
          [0.5, 1.62, 0],
          [0.6, 1.75, 0.05],
          [0.58, 1.9, 0],
        ],
        (t) => 0.02 * (1 - t * 0.7),
        { kind: 'bark', color: 'bark' },
      );
    });
    k.box(0.03, 0.4, 0.002, { kind: 'paper', color: 'paper', at: [-1.35, 1.75, 0], wind: (x, y) => 0.5 - y / 0.4, two: true });
  },
};
