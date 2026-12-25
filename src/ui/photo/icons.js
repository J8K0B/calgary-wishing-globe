import { bar, block, cut, disc, star } from '../icons.js';

// Seven more printer's cuts, by the same hand as those of the interface (see ../icons.js): what is dark, and what is red.
const ICONS = {
  frame: [
    [
      'M4 4.4L13 4L13 7.4L7.4 7.6L7.2 13L4.2 13.2ZM19 4L28 4.2L27.8 13L24.6 13L24.6 7.6L19 7.4ZM4.2 19L7.2 19L7.4 24.6L13 24.6L13 27.8L4 27.8ZM24.6 19L27.8 18.8L28 27.6L19 28L19 24.8L24.6 24.6Z',
    ],
    disc(16, 16, 3.4),
  ],
  // a long lens, seen from the side
  length: [
    [
      `M3.4 12L8 11.8L8.2 20.4L3.6 20.6ZM9.4 9.6L16 9.2L16.2 23L9.6 22.8ZM17.4 7.2L25.8 6.4L26 25.8L17.6 25Z${cut(11.2, 11, 11.4, 21.4, 0.9)}${cut(13.8, 11, 14, 21.4, 0.9)}${cut(20, 9, 20.2, 23.4, 1)}`,
    ],
    'M27.2 8.4Q30.4 16 27.4 24Z',
  ],
  // the blades of the aperture
  focus: [
    [
      `${disc(16, 16, 12.8)}${star(16, 16, 3, 5.6, 5.4, -100)}${[0, 60, 120, 180, 240, 300]
        .map((a) => {
          const p = (d, r) => [16 + Math.cos(((a + d) * Math.PI) / 180) * r, 16 + Math.sin(((a + d) * Math.PI) / 180) * r];
          return cut(...p(-34, 11.8), ...p(16, 6.2), 0.9);
        })
        .join('')}`,
    ],
    disc(16, 16, 2.2),
  ],
  // the sun, halfway
  hour: [
    [
      `M2.6 22.6L29.4 22.2L29.4 25.2L2.8 25.6Z`,
      ...[-158, -124, -90, -56, -22].map((a) => {
        const c = Math.cos((a * Math.PI) / 180),
          d = Math.sin((a * Math.PI) / 180);
        return bar(16 + c * 10, 20.6 + d * 10, 16 + c * 14.6, 20.6 + d * 14.6, 2.8, 1.8);
      }),
    ],
    'M8.2 20.6A7.8 7.8 0 0 1 23.8 20.5Z',
  ],
  weather: [
    [
      ...[-90, -30, 30].map((a) => {
        const c = Math.cos((a * Math.PI) / 180) * 13,
          d = Math.sin((a * Math.PI) / 180) * 13;
        return bar(16 - c, 16 - d, 16 + c, 16 + d, 2.3, 2.5);
      }),
      ...[-90, -30, 30, 90, 150, 210].flatMap((a) =>
        [-0.42, 0.42].map((o) => {
          const t = (a * Math.PI) / 180,
            at = (r, k) => [16 + Math.cos(t + k) * r, 16 + Math.sin(t + k) * r];
          return bar(...at(6.6, 0), ...at(11, o), 2.2, 1.7);
        }),
      ),
    ],
    '',
  ],
  // a spirit level
  level: [
    [
      `M2.6 10.8Q2.6 9.6 3.8 9.6L28.2 9.2Q29.4 9.2 29.4 10.4L29.4 21.6Q29.4 22.8 28.2 22.8L3.8 23Q2.6 23 2.6 21.8ZM5.6 12.4L5.6 20L26.4 19.8L26.4 12.2Z`,
      bar(11.2, 12.2, 11.3, 20.2, 1.7),
      bar(20.8, 12, 20.7, 20, 1.7),
    ],
    `${disc(16, 16.1, 3.3, 2.6)}`,
  ],
  // an eye that is shut
  bare: [
    [
      'M2.8 12.6L5.6 11C10.8 18.2 21 18.2 26.4 10.8L29.2 12.4C22.8 22.2 9.4 22.4 2.8 12.6Z',
      bar(16, 19.4, 16, 25.2, 2.7, 1.9),
      bar(9.4, 18, 7, 23.2, 2.7, 1.9),
      bar(22.6, 18, 25, 23.2, 2.7, 1.9),
    ],
    '',
  ],
};
export const photoIcon = (name, size = 26) => block(...ICONS[name], { size });
