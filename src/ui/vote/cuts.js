import { s } from '../dom.js';
import './cuts.css';

// One printer's cut for every choice on the ballot, from the same drawer as the icons. They stand behind the doors, on the ticket stub, in the results and
// on the New Year letter. Ink is currentColor. What is cut away shows the paper underneath: --paper, or --ground if it lies on something else.
const ink = (d) => s('path', { d }),
  box = (x, y, width, height, rx = 0) => s('rect', { x, y, width, height, rx }),
  dot = (cx, cy, r) => s('circle', { cx, cy, r });
/** A line of ink, and one that has been cut out of it. */
const line = (d, w = 2.4) => s('path', { d, class: 'cut-ink', 'stroke-width': w }),
  gone = (d, w = 1.7) => s('path', { d, class: 'cut-gone', 'stroke-width': w }),
  hole = (cx, cy, r) => s('circle', { cx, cy, r, class: 'cut-hole' });
const tilt = (deg, ...kids) => s('g', { transform: `rotate(${deg} 24 24)` }, kids);

const CUTS = {
  // a guitar, plugged in
  music: () =>
    tilt(
      38,
      ink(
        'M24 25.4C27 21.4 29.8 19.4 31.9 20.6C34.2 21.9 32.6 25.2 31.7 27.4C31 29.2 32 30.8 33.4 33.2C36.4 38.8 32.2 47 24 47C15.8 47 11.6 38.8 14.6 33.2C16 30.8 17 29.2 16.3 27.4C15.4 25.2 13.8 21.9 16.1 20.6C18.2 19.4 21 21.4 24 25.4Z',
      ),
      box(22.3, 5, 3.4, 24),
      ink('M21 6.4L20.2 -1.4L27.6 0.4L27 6.4Z'),
      dot(18.9, 0.7, 1.1),
      dot(19.3, 4, 1.1),
      gone('M20 32.4H28M20 36.2H28', 1.9),
      gone('M21.2 41H26.8', 1.5),
    ),
  // the lead horse
  spectacle: () => [
    ink(
      'M7 46.5C6.6 34.4 9.6 25 16.4 17.6C18.6 15 19.6 11.4 19 6.6L23.6 11.2L26.6 8.4L27.4 12.8C32 14.4 35 17.6 37.4 22L42.6 30.6C43.8 32.8 43 35.4 40.8 36.4L38.4 37.4C36.6 38.2 34.6 37.6 33.4 36.2L30.6 32.8C28.8 33.6 27 33.6 25.2 32.8C26 37.4 28.8 41.6 33.2 46.5Z',
    ),
    hole(30.2, 21.4, 1.5),
    hole(39.6, 32.4, 1.1),
    gone('M12 42C12.4 34.6 14.4 28.8 18.6 23.4M17.4 44C17.2 38.6 18 34 20.2 29.8', 1.6),
    gone('M34.6 18.4L31.4 26.4L25.8 27.8M31.4 26.4L34.4 33.8', 1.5),
  ],
  // any ball will do
  sports: () => [
    dot(24, 24, 19.4),
    gone('M24 4V44M4 24H44', 1.8),
    gone('M10.2 9.6C17.4 17.6 17.4 30.4 10.2 38.4M37.8 9.6C30.6 17.6 30.6 30.4 37.8 38.4', 1.8),
  ],
  esports: () => [
    line('M24 14C24 8.6 29.4 10.4 29.4 4.6', 2.2),
    ink(
      'M13.6 13H34.4C40.2 13 43.2 18.4 44.8 26.4C46.4 34.4 45 39 40.8 39C37 39 34.8 35.4 31.8 32.2H16.2C13.2 35.4 11 39 7.2 39C3 39 1.6 34.4 3.2 26.4C4.8 18.4 7.8 13 13.6 13Z',
    ),
    gone('M14.4 18V27M9.9 22.5H18.9', 2.9),
    hole(33.6, 18.7, 1.8),
    hole(33.6, 26.3, 1.8),
    hole(29.8, 22.5, 1.8),
    hole(37.4, 22.5, 1.8),
  ],
  health: () =>
    tilt(
      -28,
      box(15, 21.8, 18, 4.4),
      box(11.4, 11.4, 6, 25.2, 2),
      box(30.6, 11.4, 6, 25.2, 2),
      box(5.2, 15.4, 5, 17.2, 1.8),
      box(37.8, 15.4, 5, 17.2, 1.8),
      box(1.4, 21.4, 3, 5.2, 1.2),
      box(43.6, 21.4, 3, 5.2, 1.2),
    ),
  // the brush and the hammer
  studios: () => [
    tilt(
      42,
      ink('M22.4 21H25.6L26.7 44.4A2.7 2.7 0 0 1 21.3 44.4Z'),
      box(20.7, 14.8, 6.6, 5),
      ink('M20.4 13.4C18.6 9 20.6 4.4 24.6 -0.6C27.4 4.6 29.4 9 27.6 13.4Z'),
    ),
    tilt(
      -42,
      s('path', { d: 'M22 14H26V45.4A2 2 0 0 1 22 45.4Z', class: 'cut-ring' }),
      ink('M11.6 5.2H30.4C34.4 5.2 37 7.8 38.4 12.2L34 12.8C33 11.8 31.6 11.6 30 11.6V15H18.6V13.4H11.6Z'),
    ),
  ],
  // the microphone everybody has sung into in front of a mirror
  songs: () => [
    box(13.4, 2.6, 21.2, 28.4, 10.6),
    gone('M14 11H21.4M26.6 11H34M14 15.4H21.4M26.6 15.4H34M14 19.8H21.4M26.6 19.8H34', 1.7),
    gone('M12 24.6H36', 1.7),
    line('M9 21.6C9 31.4 15.2 36.4 24 36.4C32.8 36.4 39 31.4 39 21.6', 2.6),
    line('M24 36V43.6', 2.8),
    box(14.4, 42.6, 19.2, 3.6, 1.6),
  ],
  // a stall at the market
  community: () => [
    ink(
      'M8.4 4.6H39.6L45.4 17.4C45.4 23 37.6 23 37.6 17.4C37.6 23 28.6 23 28.6 17.4C28.6 23 19.4 23 19.4 17.4C19.4 23 10.4 23 10.4 17.4C10.4 23 2.6 23 2.6 17.4Z',
    ),
    gone('M16.4 5.4L14.9 20M24 5.4V20M31.6 5.4L33.1 20', 2.5),
    box(6.4, 21.8, 2.8, 23.8),
    box(38.8, 21.8, 2.8, 23.8),
    box(6.4, 33, 35.2, 5.2),
    dot(14.6, 30.2, 2.5),
    dot(20.4, 30.2, 2.5),
    dot(17.5, 26.2, 2.5),
    ink('M27 32L28.2 25.6H35.4L36.6 32Z'),
  ],
  // butter first, then syrup
  breakfast: () => [
    ink('M18.4 9.6L24.8 6.4L31.2 9.6L24.8 12.8Z'),
    box(7.6, 14, 32.8, 6.6, 3.3),
    box(5.6, 21.6, 36.8, 6.6, 3.3),
    box(7.2, 29.2, 33.6, 6.6, 3.3),
    gone('M31.6 13V24.4', 3.4),
    line('M31.6 13V23.4', 1.6),
    gone('M16 13V18.8', 3.4),
    line('M16 13V17.8', 1.6),
    ink('M2.4 37.6H45.6C43.6 41.8 39.6 43.6 35 43.6H13C8.4 43.6 4.4 41.8 2.4 37.6Z'),
  ],
  // it has been going since midnight
  barbecue: () => [
    line('M19 7.6C16.6 5 21 3.6 18.8 0.8M28.6 7.6C26.2 5 30.6 3.6 28.4 0.8', 1.9),
    ink('M6.4 24C6.4 14.6 13.6 9.4 24 9.4C34.4 9.4 41.6 14.6 41.6 24Z'),
    ink('M6.8 26.2H41.2C40.4 33.4 33.6 37.4 24 37.4C14.4 37.4 7.6 33.4 6.8 26.2Z'),
    line('M15.4 35.4L10.4 46M32.6 35.4L36.4 43.4', 2.6),
    s('circle', { cx: 37.2, cy: 43.6, r: 2.6, class: 'cut-ink', 'stroke-width': 2 }),
    gone('M12.4 20.4C13 16.4 16 14 20 13.2', 1.6),
    gone('M20 30.4H28', 1.6),
  ],
  // something good lies under it
  dining: () => [
    dot(24, 8.2, 2.9),
    ink('M5.8 34C5.8 19.8 13.6 11.6 24 11.6C34.4 11.6 42.2 19.8 42.2 34Z'),
    gone('M11.4 29.6C12 22.8 15 18.6 20 16.6', 1.7),
    box(1.8, 36.2, 44.4, 4.4, 2.2),
  ],
  // nobody has drawn this one yet
  own: () => [
    tilt(
      40,
      box(20, -0.6, 8, 6.4, 2),
      box(20, 7, 8, 2.6),
      box(20, 10.8, 8, 22.4),
      ink('M20 34.6H28L24 44.6Z'),
      gone('M22.7 11.6V32.6M25.3 11.6V32.6', 0.9),
    ),
    line('M13.4 41.6C18.4 45.8 21.4 38.6 26 42.4C30.2 45.8 33.4 40 38.4 43', 2),
  ],
};

/** The cut of a choice as an SVG element. */
export function cut(id, size = 48, cls = '') {
  return s(
    'svg',
    { class: `cut ${cls}`, viewBox: '0 0 48 48', width: size, height: size, 'aria-hidden': 'true', focusable: 'false' },
    (CUTS[id] ?? CUTS.own)(),
  );
}
