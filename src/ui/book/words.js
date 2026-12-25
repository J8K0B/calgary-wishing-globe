// What the characters on the pages say. A Japanese word never stands alone: every one has its reading and its meaning here.

/** id -> [reading, meaning] of the characters on that secret's seal. */
export const ON_SEAL = {
  'bleating-snow': ['hitsuji', 'sheep'],
  'black-sheep': ['kuro-hitsuji', 'black sheep'],
  'passing-reins': ['uma, hitsuji', 'horse and sheep'],
  'hour-of-sheep': ['hitsuji no koku', 'the hour of the sheep'],
  'counting-sheep': ['yume', 'dream'],
  'sheep-kanji': ['hitsuji', 'the sheep of the zodiac'],
  'ring-bell': ['go-en', 'a lucky bond'],
  'paper-lightning': ['kaminari', 'lightning'],
  'first-dream': ['hatsuyume', 'first dream of the year'],
  'diamond-fuji': ['hikari', 'light'],
  omikuji: ['kichi', 'good fortune'],
  'blossom-princess': ['hana', 'blossom'],
  'hundred-eight-bells': ['hyakuhachi', 'one hundred and eight'],
  hatsuhinode: ['hatsuhi', 'first sun'],
  'summit-shrine': ['okumiya', 'innermost shrine'],
  'kasa-jizo': ['kasa', 'straw hat'],
  kitsune: ['kitsune', 'fox'],
  tanuki: ['tanuki', 'raccoon dog'],
  'lantern-ghost': ['chōchin', 'paper lantern'],
  'yuki-onna': ['yuki-onna', 'snow woman'],
  'kasa-obake': ['kasa', 'umbrella'],
  kappa: ['kappa', 'river child'],
  tengu: ['tengu', 'heavenly dog, a very old name'],
  kamaitachi: ['kamaitachi', 'sickle weasel'],
  baku: ['baku', 'eater of dreams'],
  'zashiki-warashi': ['warashi', 'child'],
  'night-parade': ['hyakki', 'a hundred demons'],
  tsukumogami: ['tsukumo', 'ninety-nine, of a great age'],
  'bamboo-cutter': ['taketori', 'bamboo cutter'],
  'moon-rabbit': ['getto', 'moon rabbit'],
  subaru: ['Subaru', 'the Pleiades'],
  'treasure-ship': ['takarabune', 'treasure ship'],
  'mirror-dragon': ['ryū', 'dragon'],
  koi: ['koi', 'carp'],
  daidarabotchi: ['kyojin', 'giant'],
  'globe-in-globe': ['ireko', 'one inside the other'],
  'makers-mark': ['mei', 'signature of the maker'],
  breath: ['iki', 'breath'],
  woodblock: ['ukiyo', 'floating world'],
  kintsugi: ['kintsugi', 'joined with gold'],
  'teru-teru-bozu': ['hare', 'clear sky'],
  'say-the-word': ['kotodama', 'spirit of words'],
};
/** What a secret's Japanese name means. Those that are missing here say the same as their seal. */
export const NAMED = {
  'bleating-snow': 'bleating snow',
  'black-sheep': 'black sheep',
  'passing-reins': 'from horse to sheep',
  'hour-of-sheep': 'the hour of the sheep',
  'counting-sheep': 'counting sheep',
  'ring-bell': 'five yen and a bond',
  'paper-lightning': 'paper streamers',
  'diamond-fuji': 'Diamond Fuji',
  omikuji: 'fortune slip',
  'blossom-princess': 'the goddess of Fuji',
  'hundred-eight-bells': 'the bell of New Year’s Eve',
  hatsuhinode: 'first sunrise',
  'kasa-jizo': 'Jizō with straw hats',
  'lantern-ghost': 'lantern ghost',
  'kasa-obake': 'umbrella ghost',
  'zashiki-warashi': 'child of the parlour',
  'night-parade': 'a hundred demons walk by night',
  tsukumogami: 'spirit of an old tool',
  'bamboo-cutter': 'The Tale of the Bamboo Cutter',
  'moon-rabbit': 'the rabbit in the moon',
  'mirror-dragon': 'mirrored dragon',
  koi: 'carp in deep winter',
  daidarabotchi: 'the giant who made mountains',
  woodblock: 'pictures of the floating world',
  'teru-teru-bozu': 'shining, shining monk',
};
/** The small second seal of each group. */
export const GROUP_SEAL = {
  sheep: { text: '未年', reading: 'hitsujidoshi', meaning: 'year of the sheep', shape: 'slab' },
  shrine: { text: '正月', reading: 'shōgatsu', meaning: 'New Year', shape: 'oval' },
  yokai: { text: '百鬼', reading: 'hyakki', meaning: 'a hundred spirits', shape: 'slab' },
  legend: { text: '物語', reading: 'monogatari', meaning: 'old tales', shape: 'oval' },
  glass: { text: '玻璃', reading: 'hari', meaning: 'glass', shape: 'slab' },
};
/** The place these stamps come from, as a shrine puts its own name on every page. */
export const HOUSE = { text: '玻璃富士', reading: 'hari Fuji', meaning: 'Fuji in glass' };
/** Written above the date: at a shrine, and everywhere else. */
export const SEEN = {
  shrine: { text: '奉拝', reading: 'hōhai', meaning: 'worshipped with respect' },
  other: { text: '拝見', reading: 'haiken', meaning: 'humbly seen' },
};
export const BOOK = { text: '御朱印帳', reading: 'goshuinchō', meaning: 'stamp book' };
export const THREADS = {
  brush: { text: '縁', reading: 'en', meaning: 'a bond between people' },
  seal: { text: '結', reading: 'musubi', meaning: 'a knot' },
};
export const FORTUNE = { word: { text: 'おみくじ', reading: 'omikuji' }, brush: { text: '運', reading: 'un', meaning: 'fortune' } };
export const VOW = { text: '満願', reading: 'mangan', meaning: 'the vow fulfilled' };
/** For days in a row: written by src/rites/rewards.system.js into ctx.memory 'rewards' as a list of these ids. */
export const REWARDS = [
  { id: 'petals', days: 2, name: 'plum petals' },
  { id: 'red', days: 3, name: 'red lacquer' },
  { id: 'leaf', days: 5, name: 'gold leaf in the snow' },
  { id: 'denim', days: 7, name: 'indigo lacquer' },
  { id: 'green', days: 10, name: 'green lacquer' },
  { id: 'gold', days: 14, name: 'a globe that snows gold' },
];
/** Everything the canvases write, to load before drawing. */
export const GLYPHS =
  '五円令和元年月日〇一二三四五六七八九十' +
  BOOK.text +
  VOW.text +
  HOUSE.text +
  THREADS.brush.text +
  THREADS.seal.text +
  FORTUNE.brush.text +
  '大中小末凶' +
  Object.values(GROUP_SEAL)
    .map((g) => g.text)
    .join('') +
  SEEN.shrine.text +
  SEEN.other.text;
