// The postcards from Calgary: at most one a day, from the second day on, or as soon as a ballot is in the hat. Somebody signs them with a C. The coyote, who
// brings them, has no idea who that could be.
//
//   next({ read, day, days, voted })  -> the id of the one that is due, or null            read: { id: the day it was read }, as ctx.memory keeps it
//   CARDS   { id, title (over the slip), back (what is written on it), alt (what is printed on it, for those who do not see it),
//             look: where the globe shows the same thing: { id of a touchable, text of the button }, on: only at the turn of the year }
// The fronts are printed in src/ui/postcard/pictures.js. Everything the cards tell is true, except for what C. says about C.
export const CARDS = [
  {
    id: 'two-rivers',
    title: 'Where the rivers meet',
    back: 'This is the bend where the Elbow runs into the Bow. People were meeting here long before there was a city, and the place is called Mohkinstsis, which means elbow. The Bow comes down from a lake under a glacier. The Elbow strolls over from the Stampede grounds. Neither of them has ever been late.',
    alt: 'Two rivers run together between green banks. Over them the city, the Saddledome with the evening sun in its saddle, and the Rockies. On the water it says Bow and Elbow.',
    look: { id: 'river', text: 'Show me the place' },
  },
  {
    id: 'tower-light',
    title: 'A light for the city',
    back: 'They opened the Calgary Tower in June of 1968, all 191 metres of it. During the Winter Olympics of 1988 a flame burned on top, day and night, and on special evenings they still light it. When I have stayed out too late I look for the Tower first. Then I know where I am, and how much trouble I am in.',
    alt: 'The Calgary Tower at night, with a flame on top and rays of light all over the sky. It says Calgary by Night.',
    look: { id: 'tower', text: 'Show me the Tower' },
  },
  {
    id: 'winter-88',
    title: 'The winter of 1988',
    back: 'In February of 1988 the whole world came over and brought its skates. The big hockey games and the figure skating finals were held under this roof. One evening two men called Brian skated for the same gold medal, and you could have heard a mitten drop. I listened from the parking lot. It was a good seat.',
    alt: 'A large 1988 comes up like the sun behind the Saddledome. Two figure skaters on the ice in front of it.',
    look: { id: 'dome', text: 'Show me the Dome' },
  },
  {
    id: 'red-bridge',
    title: 'The red bridge',
    back: 'This bridge opened in March of 2012, for people on foot and people on bicycles. Some say it looks like a finger trap. You go in on one side, somebody else comes in on the other, and in the middle you say hello. That is most of what a city is for.',
    alt: 'A long red bridge like a braid, and people on it who come from both sides. Two of them wave. It says Meet me in the middle.',
    look: { id: 'peace-bridge', text: 'Show me the bridge' },
  },
  {
    id: 'chinook',
    title: 'A warm wind in January',
    back: 'On some winter days a warm wind comes down off the Rockies. You see it before you feel it: a long arch of cloud, and a strip of clear sky under it. On 11 January 1983 it took Calgary from 17 below to 13 above in four hours. The snowmen were not consulted.',
    alt: 'An arch of cloud over the mountains with a bright sky below it. The wind takes the hat off a snowman who stands in a puddle. A sign says minus 17, crossed out, and plus 13.',
    look: { id: 'rockies', text: 'Show me the mountains' },
  },
  {
    id: 'look-west',
    title: 'The view to the west',
    back: 'On a clear morning the mountains stand at the end of the street and you forget what you were saying. Three of them are sisters: Faith, Charity and Hope. Faith is the tall one, just over 2,900 metres. I have waved at them for years, and I am fairly sure that Hope waved back.',
    alt: 'Three pink peaks in the evening. On a bench in front of them sit somebody in a hat and somebody with large ears, seen from behind. It says Look West.',
    look: { id: 'faith', text: 'Show me the sisters' },
  },
];

const ORDER = CARDS.filter((c) => !c.on);
/** The first days of the year: whoever was away on the day itself gets the New Year's card a little late. */
export const LATE = 7;

export function next({ read = {}, day, days = 1, voted = false } = {}) {
  if (days < 2 && !voted) return null;
  if (Object.values(read).includes(day)) return null; // one a day is plenty, says the coyote
  const [year, month, date] = day.split('-').map(Number),
    special = CARDS.find((c) => c.on === 'new-year');
  if (special && year >= 2027 && month === 1 && date <= LATE && !read[special.id]) return special.id;
  return ORDER.find((c) => !read[c.id])?.id ?? null;
}
export const cardById = Object.fromEntries(CARDS.map((c) => [c.id, c]));
