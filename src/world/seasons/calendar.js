// What the year brings, and when. A season is a module of its own, asked for on its own days only:
//
//   <id>.js exports   words(day)      what ctx.season says while it lasts: { name, meaning, seen }. day: { year, month, day, weekday }
//                     piece(given)    its things: a piece as core/stage.js knows them
//                     given(ctx)      if the piece needs something that only the page knows. It goes to the workshop as well, so it has to be plain data
//
// days(year) gives the first and the last day as numbers, month * 100 + day. The first season that fits has the day.

/** The first such weekday (0 is Sunday) from this day of the month on. */
const from = (year, month, day, weekday) => day + ((weekday - new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 7) % 7);

export const KEPT = [
  // lights in the poplars, from late November until the Christmas trees go out
  { id: 'lights', days: () => [1120, 106], load: () => import('./lights.js') },
  // the Games of 1988 were in these two weeks, and Family Day always falls into them
  { id: 'games', days: () => [213, 228], load: () => import('./games.js') },
  { id: 'crocus', days: () => [401, 430], load: () => import('./crocus.js') },
  // the third Saturday in June, and the week before it
  { id: 'neighbours', days: (y) => [595 + from(y, 6, 15, 6), 600 + from(y, 6, 15, 6)], load: () => import('./neighbours.js') },
  // ten days from the first Friday after the second of July
  { id: 'stampede', days: (y) => [700 + from(y, 7, 3, 5), 709 + from(y, 7, 3, 5)], load: () => import('./stampede.js') },
  { id: 'orange', days: () => [930, 930], load: () => import('./orange.js') },
  { id: 'larches', days: () => [918, 1005], load: () => import('./larches.js') },
];

/** The season of this day, or undefined. */
export function due({ year, month, day }) {
  const n = month * 100 + day;
  return KEPT.find((s) => {
    const [a, b] = s.days(year);
    return a <= b ? n >= a && n <= b : n >= a || n <= b;
  });
}
