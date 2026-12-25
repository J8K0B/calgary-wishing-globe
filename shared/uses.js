// What the Saddledome could be next: the choices on the ballot. The page and the server read the same list.
// This is the one place to change a name or a line. Keep the ids once ballots have been cast: they are what the server writes down.
//
//   id       what is kept                     title    on the ballot and in the results
//   line     one sentence under the title     becomes  said while the Dome turns into it, right after the vote
//   short    in the middle of a sentence: "You voted for ..."
export const USES = [
  {
    id: 'music',
    title: 'A home for music',
    short: 'a home for music',
    line: 'Big tours, small rooms and a roof that carries the sound.',
    becomes: 'Listen. The house lights go down and the first chord fills the saddle.',
  },
  {
    id: 'spectacle',
    title: 'A great western show',
    short: 'a great western show',
    line: 'Horses, riders, light and music, any night of the year.',
    becomes: 'Sand on the floor, horses at a gallop, and every seat has a view.',
  },
  {
    id: 'sports',
    title: 'A year-round sports house',
    short: 'a year-round sports house',
    line: 'Courts, ice and turf for every kid and every league.',
    becomes: 'Four games at once, and somebody’s first goal.',
  },
  {
    id: 'esports',
    title: 'An esports arena',
    short: 'an esports arena',
    line: 'Thousands of fans, two teams and the biggest screen in town.',
    becomes: 'The screens wake up. Two teams put on their headsets and the bowl goes wild.',
  },
  {
    id: 'health',
    title: 'A place to get stronger',
    short: 'a place to get stronger',
    line: 'Training, recovery and a run around the concourse in January.',
    becomes: 'Runners on the ring, climbers on the wall, and a warm pool for sore knees.',
  },
  {
    id: 'studios',
    title: 'Studios for makers',
    short: 'studios for makers',
    line: 'Saddlers, welders, painters and film crews under one roof.',
    becomes: 'Benches, easels, a forge and a film set. The doors are open, have a look.',
  },
  {
    id: 'songs',
    title: 'A songwriters’ room',
    short: 'a songwriters’ room',
    line: 'A small stage, a good microphone and a chair for you.',
    becomes: 'One lamp, one guitar, and nobody talks until the last line.',
  },
  {
    id: 'community',
    title: 'A stage for everybody',
    short: 'a stage for everybody',
    line: 'Graduations, markets, dances and the science fair.',
    becomes: 'A market on the floor, a choir on the steps, and your neighbours all around.',
  },
  {
    id: 'breakfast',
    title: 'Stampede breakfast, all year',
    short: 'Stampede breakfast all year',
    line: 'Pancakes in January. Why wait for July?',
    becomes: 'Griddles as long as a hockey rink. Come hungry.',
  },
  {
    id: 'barbecue',
    title: 'An Alberta barbecue hall',
    short: 'an Alberta barbecue hall',
    line: 'Long tables, slow smoke and beef from down the road.',
    becomes: 'The smokers have been going since midnight. Pull up a bench.',
  },
  {
    id: 'dining',
    title: 'A fine western table',
    short: 'a fine western table',
    line: 'A proper dinner with that whole roof overhead.',
    becomes: 'White tablecloths at centre ice, and the lights of the city all around.',
  },
  {
    id: 'own',
    title: 'Something else',
    short: 'an idea of your own',
    line: 'Tell us what you would do with it.',
    becomes: 'Nobody has built this one yet. The floor is yours.',
  },
];
export const useById = Object.fromEntries(USES.map((u) => [u.id, u]));
/** What stands on the floor when nobody has asked for anything else. */
export const AT_REST = 'hockey';
