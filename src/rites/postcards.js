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
  {
    id: 'pancakes',
    title: 'Pancakes from a wagon',
    back: 'In 1923 a chuckwagon driver by the name of Jack Morton parked downtown, lit his stove and handed pancakes to whoever came by. The city liked it so much that it never stopped. Every July there are free breakfasts all over town. You stand in line with strangers, and by the syrup you know their dog’s name.',
    alt: 'A stack of pancakes as high as a hill, with butter and syrup. At its foot a chuckwagon, a cook who throws a pancake, and a long line of people. It says Hotcakes, 1923.',
    look: { id: 'griddle', text: 'Show me the griddle' },
  },
  {
    id: 'white-hat',
    title: 'A hat for every guest',
    back: 'The white hat was first made here in 1946. Two years later football fans wore it all the way to Toronto for the Grey Cup, and soon Mayor Don Mackay gave one to every visitor he could catch. It is very hard to feel like a stranger in a hat like that. Yours is on the plaza, and it only looks too big.',
    alt: 'Downtown Calgary, where every building wears a white hat, and so do the Tower and the Saddledome. In front stand people in white hats, seen from behind, and one with pointed ears. It says Hats On.',
    look: { id: 'hat', text: 'Show me the hat' },
  },
  {
    id: 'trout',
    title: 'The day the truck broke down',
    back: 'In 1925 a truck with 45,000 young trout in the back broke down near Banff. There was no saving the truck, so the driver saved the fish and let them go. Their families have lived in the Bow ever since, and people come from far away to meet them. The trout find this a bit much.',
    alt: 'A driver in a hat empties a milk can of small fish into a river. Behind the driver a truck with its bonnet up and steam coming out. In the water swim large spotted trout. It says Let Them Go.',
    look: { id: 'river', text: 'Show me the river' },
  },
  {
    id: 'second-bird',
    title: 'The bird that came second',
    back: 'In 2022 Calgary voted for an official bird. The chickadee won with 44 percent and has been very modest about it. The magpie came second with about 24, and has asked for a recount every morning since. I can hear it from here.',
    alt: 'A large magpie with a medal stands on the second step, holding a card that says Recount. On the first step sits a very small chickadee. It says Second Place.',
    look: { id: 'magpie', text: 'Show me the magpie' },
  },
  {
    id: 'sea-before',
    title: 'The sea before the city',
    back: 'About 75 million years ago this was a warm green plain beside a sea, and the neighbours had horns. One of them, the Centrosaurus, was first found along the Red Deer River in 1901 and took it very well. Look into the river some evening. It has a long memory.',
    alt: 'Sunset on a beach between tree ferns. A large dinosaur with one horn on its nose walks along the water, a small one behind it. It says Beachfront, 75 million years ago.',
    look: { id: 'river', text: 'Show me the river' },
  },
  {
    id: 'bricks',
    title: 'A brick with your name on it',
    back: 'Before the Winter Olympics of 1988 you could buy a brick for $19.88 and have your name put on it. The plaza where the medals were handed out was paved with them. About 5,600 are being kept for the people who bought them. One in here was never picked up. I looked at the name, and it is yours.',
    alt: 'A pavement of red bricks with names and messages on them. One brick is yellow, lies crooked and has your name on it, and a price tag that says $19.88.',
    look: { id: 'plaza-ice', text: 'Show me the plaza' },
  },
  {
    id: 'wind-train',
    title: 'A train that runs on wind',
    back: 'The train here runs on the wind. Since 2001 it has bought as much wind power as it uses, and they say no other transit system in North America had done that before. You cannot feel it from inside. I sat on the platform for a whole afternoon with my ears up, just to be sure.',
    alt: 'A white train with a red stripe in front of tall wind turbines, and lines of wind between them. Somebody and a coyote wait beside the track. It says Runs on Wind.',
    look: { id: 'turbines', text: 'Show me the turbines' },
  },
  {
    id: 'new-year',
    on: 'new-year',
    title: 'From our home to yours',
    back: 'From our home in Calgary to yours, with warmest wishes. The lamps are on all round the roof, the river is singing under the ice, and somebody has made too many pancakes. May the new year be good to you and to everybody you like. The door is open. Push if it sticks.',
    alt: 'A window at night with red curtains. Outside, fireworks and the new year in golden numbers over the Saddledome. A coyote sits on the sill and looks out. It says Happy New Year.',
    look: { text: 'Show me the globe' },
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
