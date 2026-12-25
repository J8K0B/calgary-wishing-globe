// What each sound is worth: how loud it is, how far it carries, what is said about it to those who cannot hear it.
//
//   name: [loudness, caption, { ... }]
// loudness   LUFS of its loudest eighth of a second, heard from arm's length with gain 1. A quiet room is about -50, a spoken word -23
// caption    shown when captions are on or the sound is off; none for steps, and for noises that only underline something seen
//   carry    how far off it is still clear, in units of the globe: a wind bell carries, a snowflake does not
//   air      how much of the short, snowy echo it wakes          tail    how much the valley answers
//   takes    different takes kept ready; each is thrown away after `uses` plays and made anew, so nothing is ever heard often
//   vary     the pitch strays by up to so many cents             crowd   at most so many of it at once
//   place    where it sounds when no place is given: near (in the visitor's hands), globe, room
//   late     seconds it may arrive late when it has to be made first       duck    seconds for which everything else steps back
//   sudden   softened in calm mode
export const TABLE = {
  'bell.temple': [-19, 'a temple bell tolls', { carry: 9, air: 0.12, tail: 0.5, vary: 6, place: 'globe', late: 1.5, duck: 2.6 }],
  'bell.108': [
    -15,
    'the great bell is struck for the hundred and eighth time',
    { carry: 24, air: 0.1, tail: 0.75, vary: 0, place: 'globe', late: 2.5, duck: 7 },
  ],
  'bell.suzu': [-21, 'the shrine bell rattles', { carry: 4, air: 0.3, tail: 0.07, takes: 2, uses: 2, vary: 20 }],
  'bell.bead': [-28, 'small bells jingle', { carry: 3, air: 0.25, takes: 2, uses: 3, vary: 30 }],
  'bell.small': [-24, 'a wind bell rings', { carry: 5, air: 0.35, tail: 0.12, takes: 3, uses: 4, vary: 5, crowd: 8 }],
  chime: [-25, 'a small bright chime', { carry: 5, air: 0.35, tail: 0.1, vary: 4 }],
  'glass.tap': [-25, 'a knock on the glass', { carry: 3, takes: 2, uses: 3, vary: 10 }],
  'glass.crack': [-21, 'the glass cracks', { carry: 8, uses: 1, late: 0.5, sudden: 0.55 }],
  'glass.mend': [-28, 'gold runs into the cracks and the glass sings', { carry: 8, tail: 0.12, uses: 2, vary: 0, late: 1.2 }],

  'coin.toss': [-27, 'a coin spins through the air', { carry: 3, uses: 2 }],
  'coin.land': [-25, 'a coin lands on wood', { carry: 3, takes: 3, uses: 2, crowd: 6 }],
  'coin.box': [-24, 'the coin drops into the offering box', { carry: 3, uses: 2 }],
  clap: [-22, 'hands clap before the shrine', { carry: 4, air: 0.5, tail: 0.1, takes: 2, uses: 2, sudden: 0.6 }],
  'wood.knock': [-25, 'a knock on wood', { carry: 3, air: 0.35, takes: 3, uses: 5, vary: 25, crowd: 6 }],
  'wood.hang': [-26, 'wooden plaques clack together', { carry: 3, air: 0.3, takes: 3, uses: 3, crowd: 5 }],
  brush: [-32, 'a brush writes', { air: 0.1, takes: 4, uses: 5, vary: 60, crowd: 5 }],
  paper: [-28, 'paper rustles', { carry: 2.5, air: 0.15, takes: 2, uses: 3 }],
  'paper.fold': [-30, 'paper is folded', { air: 0.15, uses: 2 }],
  page: [-29, 'a page turns', { air: 0.1, takes: 2, uses: 2 }],
  stamp: [-26, 'a stamp comes down on paper', { air: 0.15, uses: 3 }],
  spark: [-27, 'light crackles through paper', { carry: 3, air: 0.35, tail: 0.05, uses: 2 }],
  kodama: [-26, 'the forest knocks back', { carry: 5, air: 0.6, tail: 0.3, takes: 3, uses: 2, vary: 40, crowd: 6 }],

  'sheep.bleat': [-22, 'a sheep bleats', { carry: 3.5, air: 0.35, tail: 0.05, takes: 3, uses: 1, vary: 15 }],
  'sheep.low': [-24, 'a sheep murmurs', { carry: 3, air: 0.25, takes: 2, uses: 1, vary: 15 }],
  'sheep.shake': [-28, 'a sheep shakes off the snow', { carry: 2.5, air: 0.2, uses: 2 }],
  'horse.nicker': [-24, 'the horse nickers', { carry: 3.5, air: 0.35, tail: 0.05, uses: 1 }],
  'horse.hoof': [-27, null, { carry: 3, air: 0.2, takes: 3, uses: 6, crowd: 6 }],
  'fox.yip': [-26, 'a fox yips', { carry: 5, air: 0.5, tail: 0.15, uses: 1 }],
  'hawk.cry': [-28, 'a hawk cries, high up', { carry: 9, air: 0.4, tail: 0.3, uses: 1, vary: 20 }],
  'owl.hoot': [-29, 'an owl calls in the poplars', { carry: 6, air: 0.5, tail: 0.25, uses: 1, vary: 20 }],
  'drum.belly': [-22, 'pom, pom: somebody drums on a round belly', { carry: 4, air: 0.35, tail: 0.06, takes: 2, uses: 4 }],
  'mochi.pound': [-26, 'rice is pounded', { carry: 4, air: 0.3, takes: 2, uses: 3 }],
  munch: [-31, 'something crisp is eaten', { air: 0.15, takes: 2, uses: 2 }],

  'step.snow': [-29, null, { carry: 2, air: 0.15, takes: 6, uses: 12, vary: 90, crowd: 7 }],
  'step.geta': [-28, 'wooden sandals: karan, koron', { carry: 3, air: 0.35, tail: 0.04, takes: 3, uses: 5 }],
  'ice.knock': [-24, 'a knock on the ice', { carry: 4, air: 0.3, tail: 0.1, uses: 2 }],
  'ice.answer': [-23, 'something knocks back from under the ice', { carry: 4, air: 0.2, tail: 0.15, uses: 2 }],
  'ice.crack': [-24, 'the ice cracks, and the crack runs away', { carry: 6, air: 0.3, tail: 0.3, uses: 1, late: 0.5, sudden: 0.6 }],
  'ice.sing': [-31, 'the river ice sings', { carry: 8, air: 0.25, tail: 0.5, uses: 1, late: 2 }],
  drop: [-27, 'a drop falls into the water', { carry: 3, air: 0.35, tail: 0.05, takes: 2, uses: 3, vary: 60 }],
  'snow.slide': [-27, 'snow slides from a roof', { carry: 4, air: 0.25, tail: 0.05, uses: 2, late: 0.5 }],
  gust: [-29, 'a gust of wind', { carry: 6, tail: 0.12, takes: 2, uses: 2, vary: 120, place: 'globe', late: 0.6 }],
  whoosh: [-22, 'water and snow swirl round the glass', { carry: 8, takes: 2, uses: 2, vary: 40, place: 'near', late: 0.5, sudden: 0.6 }],
  breath: [-30, 'a breath', { carry: 1.8, takes: 2, uses: 4 }],
  pop: [-25, 'pop', { carry: 2.5, takes: 2, uses: 4 }],
  'ball.roll': [-32, 'a ball rolls across a wooden floor', { carry: 3, air: 0.35, uses: 1 }],
  tongue: [-29, 'something wet unrolls', { carry: 2.5, air: 0.15, uses: 1 }],

  'key.wind': [-28, 'a small key turns, click by click', { carry: 3, takes: 2, uses: 6, vary: 6, crowd: 3, place: 'room' }],
  creak: [-26, 'old wood creaks', { carry: 3, air: 0.25, takes: 2, uses: 2, vary: 60, place: 'room' }],
  dream: [-28, 'a dream hums', { vary: 0, late: 2, duck: 3 }],
  dragon: [-26, 'something very long stirs in the deep', { carry: 9, tail: 0.6, vary: 20, place: 'globe', late: 1.5 }],
  kiai: [-27, 'three small cries on the wind', { carry: 4, air: 0.4, tail: 0.15, uses: 1, late: 0.5 }],
  thread: [-28, 'a silk string is plucked', { carry: 3, air: 0.3, tail: 0.05, uses: 4, vary: 8 }],
  petals: [-32, 'petals drift down', { carry: 3, air: 0.4, tail: 0.1, uses: 2, vary: 0, late: 0.6 }],

  'musicbox.note': [-25, 'one note of a music box', { carry: 5, air: 0.2, tail: 0.04, uses: 12, vary: 4, crowd: 9 }],
  'musicbox.tune': [-22, 'the music box plays', { carry: 14, air: 0.25, tail: 0.1, place: 'room' }], // the whole globe stands on it and hums along
  'musicbox.phrase': [-26, 'a music box plays a few notes', { carry: 9, air: 0.25, tail: 0.1 }],

  // Loops. Asked for with play() instead of loop(), they are heard for a few seconds.
  wind: [-36, 'wind', { carry: 6 }],
  snow: [-46, 'snow falls', { carry: 4 }],
  stream: [-29, 'water runs over stone', { carry: 2, air: 0.2 }],
  steam: [-34, 'a pot steams', { carry: 2 }],
  fire: [-31, 'a fire crackles', { carry: 2.2 }],
};

/** Other names people have used for the same thing. */
export const ALSO = {
  'snow.step': 'step.snow',
  'water.drop': 'drop',
  'bell.wind': 'bell.small',
  'bell.bonsho': 'bell.temple',
  owl: 'owl.hoot',
};

/** What a loop is made of: two layers of unequal length and speed. [ingredient, share, speed, filter] */
export const LOOPS = {
  wind: [
    ['~air.1', 1, 0.94, ['bandpass', 420, 0.9]],
    ['~air.2', 0.5, 1.07, ['bandpass', 1500, 0.7]],
  ],
  snow: [
    ['~hush.1', 1, 0.97],
    ['~hush.2', 0.8, 1.09],
  ],
  stream: [
    ['~water.1', 1, 0.96],
    ['~water.2', 0.7, 1.11],
  ],
  steam: [
    ['~steam.1', 1, 0.95],
    ['~steam.2', 0.7, 1.08],
  ],
  fire: [
    ['~ember.1', 1, 0.97],
    ['~ember.2', 0.8, 1.12],
  ],
};
/** What happens in a loop now and then, never twice in the same way: [one of these, seconds between them on average, share] */
export const NOW_AND_THEN = { fire: [['~snap.1', '~snap.2', '~snap.3', '~snap.4'], 1.7, 1.5] };
/** Made first, in this order, as soon as the visitor has touched anything. The long and rare ones are made when somebody wants them. */
export const FIRST = [
  'stamp',
  '~air.1',
  '~hush.1',
  '~air.2',
  '~hush.2',
  '~ir.room',
  '~ir.snow',
  'whoosh',
  'bell.suzu',
  'sheep.bleat',
  'step.snow',
  'bell.small',
  'wood.knock',
  'clap',
  'glass.tap',
  'page',
  'paper',
  '~ir.valley',
  'coin.toss',
  'coin.land',
  'coin.box',
  'wood.hang',
  'sheep.low',
  'sheep.shake',
  'gust',
  'breath',
  'pop',
  'horse.nicker',
  'horse.hoof',
  'bell.bead',
  'chime',
  'kodama',
  'brush',
  'musicbox.note',
  'key.wind',
  'spark',
  'thread',
  'munch',
  'fox.yip',
  'hawk.cry',
  'drum.belly',
];
