// What each sound is worth: how loud it is, how far it carries, what is said about it to those who cannot hear it.
//
//   name: [loudness, caption, { ... }]
// loudness   LUFS of its loudest eighth of a second, heard from arm's length with gain 1. A quiet room is about -50, a spoken word -23
// caption    shown when captions are on or the sound is off; none for steps, and for noises that only underline something seen
//   carry    how far off it is still clear, in units of the globe: a horn carries, a snowflake does not
//   air      how much of the echo of its place it wakes (snow outside, the hall under the roof)          tail    how much the valley answers
//   takes    different takes kept ready; each is thrown away after `uses` plays and made anew, so nothing is ever heard often
//   vary     the pitch strays by up to so many cents             crowd   at most so many of it at once
//   place    where it sounds when no place is given: near (in the visitor's hands), globe, room
//   through  no wall keeps it back
//   late     seconds it may arrive late when it has to be made first       duck    seconds for which everything else steps back
//   sudden   softened in calm mode
export const TABLE = {
  // ---- the Dome
  'goal.horn': [
    -16,
    'the goal horn goes off',
    { carry: 14, air: 0.2, tail: 0.3, uses: 5, vary: 3, crowd: 1, place: 'globe', late: 2.5, duck: 1.4, sudden: 0.6, through: true },
  ],
  'crowd.cheer': [
    -20,
    'a whole building cheers',
    { carry: 8, air: 0.2, tail: 0.12, takes: 2, uses: 3, vary: 60, crowd: 2, place: 'globe', late: 1.5 },
  ],
  'crowd.wave': [-21, 'the wave goes round', { carry: 8, air: 0.2, tail: 0.08, uses: 3, vary: 30, crowd: 2, place: 'globe', late: 1.5 }],
  applause: [-23, 'people clap', { carry: 5, air: 0.25, tail: 0.05, uses: 3, vary: 40, crowd: 2, place: 'globe', late: 1 }],
  clap: [-23, 'hands clap', { carry: 4, air: 0.45, tail: 0.08, takes: 3, uses: 3, crowd: 6, sudden: 0.7 }],
  whoop: [-23, 'yahoo!', { carry: 4, air: 0.3, tail: 0.04, takes: 2, uses: 2, vary: 50, place: 'globe', late: 0.8 }],
  choir: [-24, 'a choir sings', { carry: 6, air: 0.3, tail: 0.08, uses: 4, vary: 0, crowd: 1, late: 2 }],
  organ: [-23, 'the organ plays a charge', { carry: 7, air: 0.2, uses: 6, vary: 0, crowd: 1, late: 1.5 }],
  guitar: [-24, 'a guitar plays', { carry: 5, air: 0.2, uses: 4, vary: 0, crowd: 2, late: 1.2 }],
  drums: [-22, 'the drummer lets go', { carry: 6, air: 0.2, uses: 4, vary: 8, crowd: 1, late: 1.2, sudden: 0.75 }],
  'puck.hit': [-24, 'a stick meets a puck', { carry: 4, air: 0.35, takes: 3, uses: 5, vary: 60, crowd: 6 }],
  'puck.post': [-23, 'off the post', { carry: 5, air: 0.4, takes: 2, uses: 4, vary: 25, sudden: 0.8 }],
  skate: [-30, 'blades on ice', { carry: 2.5, air: 0.2, takes: 2, uses: 3, crowd: 5 }],
  'skate.stop': [-27, 'somebody stops in a spray of ice', { carry: 3, air: 0.2, takes: 2, uses: 3, vary: 60 }],
  'house.on': [-25, 'the lights come on, row by row', { carry: 7, air: 0.15, uses: 4, vary: 10, late: 0.8 }],
  bounce: [-27, 'a ball bounces', { carry: 3, air: 0.4, takes: 2, uses: 6, vary: 60, crowd: 6 }],

  // ---- the Stampede
  klaxon: [-21, 'a-oo-gah!', { carry: 8, air: 0.2, tail: 0.12, uses: 4, vary: 10, sudden: 0.6, late: 1 }],
  chute: [-23, 'the chute flies open', { carry: 5, air: 0.2, tail: 0.08, uses: 3, vary: 30, late: 0.5, sudden: 0.65 }],
  'bull.snort': [-23, 'a bull snorts', { carry: 3, air: 0.15, takes: 2, uses: 2, sudden: 0.75 }],
  rope: [-28, 'a rope whirls', { carry: 3, air: 0.1, uses: 3, vary: 60, late: 0.5 }],
  flapjack: [-27, 'a pancake lands', { carry: 3, air: 0.15, takes: 2, uses: 4, vary: 80, crowd: 6 }],
  'wheel.creak': [-30, 'the big wheel creaks', { carry: 4, air: 0.25, tail: 0.05, takes: 2, uses: 3, vary: 80 }],
  'midway.bell': [-23, 'a bell rings on the midway', { carry: 6, air: 0.3, tail: 0.1, uses: 6, vary: 4, sudden: 0.75 }],
  'coin.toss': [-27, 'a coin spins through the air', { carry: 3, uses: 2 }],
  'coin.land': [-25, 'a coin lands', { carry: 3, takes: 3, uses: 2, crowd: 6 }],
  'fortune.wake': [-26, 'the old announcer clears his throat', { carry: 2.5, air: 0.15, uses: 2, vary: 0, crowd: 1, late: 1.2 }],
  card: [-28, 'a card slides out', { carry: 2.5, air: 0.15, takes: 2, uses: 4 }],
  'horse.nicker': [-24, 'a horse nickers', { carry: 3.5, air: 0.35, tail: 0.05, uses: 1 }],
  'horse.hoof': [-27, null, { carry: 3, air: 0.2, takes: 3, uses: 6, crowd: 6 }],

  // ---- the winter of 1988
  sled: [-23, 'a bobsled rushes by', { carry: 4, air: 0.2, tail: 0.05, uses: 2, late: 0.6 }],
  'sled.tip': [-23, 'the sled tips over', { carry: 4, air: 0.2, tail: 0.05, uses: 2, late: 0.5, sudden: 0.65 }],
  ski: [-26, 'skis hiss down the track', { carry: 4, air: 0.15, uses: 3, vary: 30 }],
  'ski.land': [-24, 'two skis slap down on the snow', { carry: 4, air: 0.25, tail: 0.05, uses: 3, sudden: 0.8 }],
  torch: [-26, 'a torch catches fire', { carry: 4, air: 0.2, uses: 4 }],

  // ---- the city
  flame: [
    -18,
    'gas hisses, and the big flame on the Tower catches',
    { carry: 12, air: 0.15, tail: 0.35, uses: 3, vary: 15, crowd: 2, place: 'globe', late: 1, duck: 0.9, sudden: 0.65 },
  ],
  lift: [-27, 'the lift hums up the Tower', { carry: 6, air: 0.2, tail: 0.04, uses: 4, vary: 10, crowd: 2, place: 'globe', late: 1.2 }],
  'train.bell': [-25, 'ding, ding: the CTrain', { carry: 7, air: 0.25, tail: 0.12, uses: 12, vary: 3, crowd: 6 }],
  'train.pass': [-25, 'a train hums past on the wind', { carry: 6, air: 0.2, tail: 0.1, uses: 3, vary: 30, crowd: 2, late: 1.5 }],
  'train.doors': [-28, 'train doors slide', { carry: 4, air: 0.2, uses: 4 }],
  'train.far': [
    -25,
    'a freight train calls, a long way off',
    { carry: 24, air: 0.2, tail: 0.9, uses: 1, vary: 20, crowd: 1, place: 'globe', late: 3 },
  ],
  'firework.launch': [-26, 'a rocket goes up', { carry: 8, air: 0.2, tail: 0.1, takes: 2, uses: 4, vary: 120, sudden: 0.7 }],
  'firework.burst': [
    -20,
    'fireworks boom over the city',
    { carry: 14, air: 0.1, tail: 0.45, takes: 2, uses: 4, vary: 150, crowd: 5, place: 'globe', late: 0.25, sudden: 0.5 },
  ],
  'firework.crackle': [-28, 'gold crackles in the sky', { carry: 10, air: 0.15, tail: 0.2, takes: 2, uses: 3, vary: 80, sudden: 0.8 }],

  // ---- paper, wood, brass and glass
  'ticket.tear': [-28, 'a ticket is torn off', { carry: 2.5, air: 0.1, takes: 2, uses: 3 }],
  'ticket.drop': [-27, 'a ticket flutters in', { carry: 3, air: 0.15, takes: 2, uses: 4 }],
  'hat.tip': [-28, 'a hat is tipped', { carry: 3, air: 0.15, takes: 2, uses: 4 }],
  paper: [-28, 'paper rustles', { carry: 2.5, air: 0.15, takes: 2, uses: 3 }],
  'paper.fold': [-30, 'paper is folded', { air: 0.15, uses: 2 }],
  page: [-29, 'a page turns', { air: 0.1, takes: 2, uses: 2 }],
  pen: [-30, 'a pencil scribbles', { carry: 2, air: 0.1, takes: 2, uses: 3, vary: 60 }],
  brush: [-32, 'a mitten brushes the snow away', { air: 0.1, takes: 3, uses: 5, vary: 60, crowd: 5 }],
  stamp: [-26, 'a stamp comes down on paper', { air: 0.15, uses: 3 }],
  brand: [-27, 'a hot iron hisses', { carry: 3, air: 0.12, takes: 2, uses: 3 }],
  chime: [-25, 'a small bright chime', { carry: 5, air: 0.35, tail: 0.1, vary: 4 }],
  spark: [-27, 'a spark runs along a wire', { carry: 3, air: 0.35, tail: 0.05, uses: 2 }],
  pop: [-25, 'pop', { carry: 2.5, takes: 2, uses: 4 }],
  'bell.small': [-24, 'a small brass bell rings', { carry: 5, air: 0.35, tail: 0.12, takes: 3, uses: 4, vary: 5, crowd: 8 }],
  'bell.sleigh': [-25, 'sleigh bells jingle', { carry: 4, air: 0.3, tail: 0.05, takes: 2, uses: 3, vary: 25 }],
  'wood.knock': [-25, 'a knock on wood', { carry: 3, air: 0.35, takes: 3, uses: 5, vary: 25, crowd: 6 }],
  creak: [-26, 'old boards creak', { carry: 3, air: 0.25, takes: 2, uses: 2, vary: 60, place: 'room' }],
  'glass.tap': [-25, 'a knock on the glass', { carry: 3, takes: 2, uses: 3, vary: 10 }],
  'glass.crack': [-21, 'the glass cracks', { carry: 8, uses: 1, late: 0.5, sudden: 0.55 }],
  'glass.mend': [-28, 'silver runs into the crack and the glass sings', { carry: 8, tail: 0.12, uses: 2, vary: 0, late: 2.5 }],

  // ---- animals
  'coyote.yip': [-26, 'a coyote yips', { carry: 5, air: 0.45, tail: 0.15, takes: 2, uses: 2, vary: 60 }],
  'coyote.howl': [-25, 'a coyote howls', { carry: 8, air: 0.35, tail: 0.4, uses: 1, vary: 60, late: 1.5 }],
  magpie: [-26, 'a magpie scolds', { carry: 4, air: 0.3, tail: 0.05, takes: 2, uses: 2, vary: 40 }],
  'hawk.cry': [-28, 'a red-tailed hawk cries, high up', { carry: 9, air: 0.35, tail: 0.3, uses: 1, vary: 20, late: 1 }],
  'owl.hoot': [-29, 'an owl calls in the poplars', { carry: 6, air: 0.5, tail: 0.25, uses: 1, vary: 20, late: 1.5 }],
  'hound.bark': [-23, 'a big dog barks', { carry: 4, air: 0.35, tail: 0.06, takes: 2, uses: 2, vary: 50, sudden: 0.7 }],
  'hound.pant': [-31, 'a dog pants, very happy', { carry: 2, air: 0.1, uses: 3 }],
  'rabbit.thump': [-27, 'a hind foot thumps the snow', { carry: 3, air: 0.2, takes: 2, uses: 3 }],
  rumble: [-27, 'something very large breathes', { carry: 8, air: 0.1, tail: 0.4, uses: 2, vary: 20, place: 'globe', late: 1 }],

  // ---- snow, ice, water and air
  'step.snow': [-29, null, { carry: 2, air: 0.15, takes: 6, uses: 12, vary: 90, crowd: 7 }],
  'ice.knock': [-24, 'a knock on the ice', { carry: 4, air: 0.3, tail: 0.1, uses: 2 }],
  'ice.crack': [-24, 'the ice cracks, and the crack runs away', { carry: 6, air: 0.3, tail: 0.3, uses: 1, late: 0.5, sudden: 0.6 }],
  'ice.sing': [-31, 'the river ice sings', { carry: 8, air: 0.25, tail: 0.5, uses: 1, late: 2 }],
  drop: [-27, 'a drop falls into the water', { carry: 3, air: 0.35, tail: 0.05, takes: 2, uses: 3, vary: 60 }],
  splash: [-25, 'a splash', { carry: 4, air: 0.3, tail: 0.04, takes: 2, uses: 2, vary: 60 }],
  'snow.slide': [-27, 'snow slides from a roof', { carry: 4, air: 0.25, tail: 0.05, uses: 2, late: 0.5 }],
  gust: [-29, 'a gust of wind', { carry: 6, tail: 0.12, takes: 2, uses: 2, vary: 120, place: 'globe', late: 0.6 }],
  whoosh: [-22, 'water and snow swirl round the glass', { carry: 8, takes: 2, uses: 2, vary: 40, place: 'near', late: 0.5, sudden: 0.6 }],
  swish: [-26, 'a swish of air', { carry: 4, air: 0.15, takes: 2, uses: 5, vary: 80 }], // whoosh with a place
  breath: [-30, 'a breath', { carry: 1.8, takes: 2, uses: 4 }],

  aurora: [-28, 'the northern lights shimmer, almost a sound', { carry: 14, air: 0.1, tail: 0.3, uses: 2, vary: 0, crowd: 1, late: 1.5 }],

  // ---- the music box
  'key.wind': [-28, 'a small key turns, click by click', { carry: 3, takes: 2, uses: 6, vary: 6, crowd: 3, place: 'room' }],
  'musicbox.note': [-25, 'one note of a music box', { carry: 5, air: 0.2, tail: 0.04, uses: 12, vary: 4, crowd: 9 }],
  'musicbox.tune': [-22, 'the music box plays “Red River Valley”', { carry: 14, air: 0.25, tail: 0.1, place: 'room' }], // the whole globe stands on it and hums along
  'musicbox.auld': [-22, 'the music box plays “Auld Lang Syne”', { carry: 14, air: 0.25, tail: 0.1, place: 'room' }],
  'musicbox.phrase': [-26, 'a music box plays a few notes', { carry: 9, air: 0.25, tail: 0.1 }],

  // Loops. Asked for with play() instead of loop(), they are heard for a few seconds.
  wind: [-36, 'wind', { carry: 6 }],
  snow: [-46, 'snow falls', { carry: 4 }],
  river: [-30, 'the river runs on under its ice', { carry: 3, air: 0.2 }],
  chinook: [-31, 'a warm wind comes down from the mountains', { carry: 9, place: 'globe' }],
  fire: [-31, 'a fire crackles', { carry: 2.4 }],
  steam: [-34, 'a coffee pot steams', { carry: 2 }],
  city: [-38, 'the city hums', { carry: 9 }],
  'crowd.murmur': [-28, 'a crowd murmurs', { carry: 5, air: 0.15, place: 'globe' }],
  rink: [-30, 'skates cut the ice', { carry: 3.5, air: 0.2, place: 'globe' }],
  calliope: [-28, 'a fairground organ plays, a little out of tune', { carry: 7, air: 0.4, tail: 0.12 }],
  griddle: [-31, 'butter sizzles', { carry: 2.2, air: 0.1 }],
  gallop: [-25, 'horses gallop', { carry: 4, air: 0.2, tail: 0.04, vary: 40 }],
  wagon: [-27, 'a chuckwagon rattles by', { carry: 4, air: 0.15, tail: 0.03, vary: 40 }],
};

/** Other names people have used for the same thing. */
export const ALSO = {
  hoof: 'horse.hoof',
  'snow.step': 'step.snow',
  'fox.yip': 'coyote.yip',
  'bell.bead': 'bell.sleigh',
  dream: 'aurora',
};

/** What a loop is made of: two layers of unequal length and speed, so that together they do not come round. A tune has only one.
 *  [ingredient, share, speed, filter] */
export const LOOPS = {
  wind: [
    ['~air.1', 1, 0.94, ['bandpass', 420, 0.9]],
    ['~air.2', 0.5, 1.07, ['bandpass', 1500, 0.7]],
  ],
  snow: [
    ['~hush.1', 1, 0.97],
    ['~hush.2', 0.8, 1.09],
  ],
  river: [
    ['~water.1', 1, 0.94],
    ['~water.2', 0.8, 1.09],
  ],
  chinook: [
    ['~warm.1', 1, 0.95],
    ['~warm.2', 0.8, 1.08],
  ],
  steam: [
    ['~steam.1', 1, 0.95],
    ['~steam.2', 0.7, 1.08],
  ],
  fire: [
    ['~ember.1', 1, 0.97],
    ['~ember.2', 0.8, 1.12],
  ],
  city: [
    ['~hum.1', 1, 0.97],
    ['~hum.2', 0.8, 1.06],
  ],
  'crowd.murmur': [
    ['~murmur.1', 1, 0.98],
    ['~murmur.2', 0.85, 1.05],
  ],
  rink: [
    ['~blades.1', 1, 0.95],
    ['~blades.2', 0.8, 1.1],
  ],
  calliope: [['~calliope', 1, 1, ['lowpass', 2700, -3]]], // heard through the canvas of a tent
  griddle: [
    ['~griddle.1', 1, 0.97],
    ['~griddle.2', 0.8, 1.09],
  ],
  gallop: [
    ['~gallop.1', 1, 1],
    ['~gallop.2', 0.6, 1.07],
  ],
  wagon: [
    ['~wagon.1', 1, 0.96],
    ['~wagon.2', 0.8, 1.1],
  ],
};
/** What happens in a loop now and then, never twice in the same way: [one of these, seconds between them on average, share] */
export const NOW_AND_THEN = {
  fire: [['~snap.1', '~snap.2', '~snap.3', '~snap.4'], 1.7, 1.5],
  chinook: [['~drip.1', '~drip.2', '~drip.3'], 0.55, 0.9], // every roof in town
};
/** Made first, in this order, as soon as the visitor has touched anything, and kept for good. */
export const FIRST = [
  'brand',
  '~air.1',
  '~hush.1',
  '~air.2',
  '~hush.2',
  '~ir.room',
  '~ir.snow',
  'whoosh',
  'step.snow',
  'page',
  'paper',
  'pop',
  'bell.sleigh',
  'glass.tap',
  'wood.knock',
  'chime',
  '~ir.hall',
  'goal.horn',
  'crowd.cheer',
  'ticket.drop',
  'swish',
  'breath',
  '~water.1',
  '~water.2',
  '~hum.1',
  '~hum.2',
  '~ir.valley',
  'gust',
  'hat.tip',
  'stamp',
  'musicbox.note',
  'key.wind',
  'clap',
  'horse.nicker',
  'horse.hoof',
  'spark',
];
/** Made after that, when the kitchen has nothing else to do: what takes long to make, and yet has to be there at the very moment. All the others are made
 *  when somebody wants them. */
export const LATER = ['klaxon', 'flame', 'lift', 'whoop', 'coyote.yip', 'organ', 'applause', 'crowd.wave', 'train.pass', 'choir'];
