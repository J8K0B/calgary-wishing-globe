// The words the globe knows, in whatever way a hand may write them. Case, accents, blanks, apostrophes and exclamation marks do not count, and somebody who
// is happy holds a key down: however often a letter stands in a row, it counts once. No page and no scene here (lexicon.test.js).
const WORDS = {
  yahoo: ['yahoo', 'yeehaw', 'yeehah', 'yehaw', 'yaahoo', 'wahoo', 'woohoo', 'yippee', 'yippeekiyay', 'cowboyup'],
  flames: ['flames', 'goflamesgo', 'cofred', 'calgaryflames', 'itwasin'],
  goal: ['goal', 'heshootshescores', 'hescores', 'sheshootsshescores', 'shescores', 'scores', 'puck', 'hockey'],
  howdy: ['howdy', 'hidy', 'hidyandhowdy', 'howdydoo', 'howdypartner', 'howdoyoudo', 'polarbear', 'bears'],
  hello: ['hello', 'goodmorning', 'goodafternoon', 'goodevening', 'gday', 'bonjour', 'salut', 'hallo', 'hola', 'heythere'],
  oki: ['oki'],
  giddyup: ['giddyup', 'giddup', 'giddyap', 'giddyupandgo', 'hiyo', 'chuckwagon', 'chuckwagons', 'wagons'],
  whoa: ['whoa', 'woah', 'easygirl', 'easythere'],
  chinook: ['chinook', 'chinookarch'],
  stampede: ['stampede', 'calgarystampede', 'rodeo', 'eightseconds', 'midway', 'letsrodeo'],
  eightyeight: ['eightyeight', '88', '1988', 'nineteeneightyeight', 'olympics', 'winterolympics', 'olympicgames', 'goldmedal'],
  moosejaw: ['moosejaw', 'saskatchewan'],
  sorry: ['sorry', 'imsorry', 'iamsorry', 'pardon', 'excuseme'],
  thanks: ['thankyou', 'thanks', 'merci', 'muchobliged', 'thankyouverymuch'],
  please: ['please', 'whitehat', 'hatsoff', 'hat'],
  snow: ['snow', 'letitsnow', 'winter', 'snowglobe', 'shake'],
  pancakes: ['pancake', 'pancakes', 'syrup', 'maplesyrup', 'flapjack', 'flapjacks', 'breakfast', 'imhungry'],
  coyote: ['coyote', 'coyotes', 'howl'],
  magpie: ['magpie', 'chickadee', 'recount'],
  horse: ['toonie', 'loonie', 'horse', 'pony', 'carrot'],
  vote: ['vote', 'ballot', 'ivote', 'ivoted'],
  calgary: ['calgary', 'yyc', 'cowtown', 'albertabound', 'alberta'],
  mohkinstsis: ['mohkinstsis', 'mohkinstis'],
  dome: ['saddledome', 'thedome', 'dome'],
  newyear: ['happynewyear', 'newyear', 'bonneannee', 'auldlangsyne'],
  train: ['ctrain', 'train', 'allaboard', 'mindthegap'],
  bow: ['bow', 'bowriver', 'elbow', 'elbowriver', 'riverbow'],
  rockies: ['rockies', 'mountains', 'therockies', 'threesisters', 'banff', 'canmore'],
  tower: ['calgarytower', 'tower', 'huskytower'],
  edmonton: ['edmonton', 'oilers', 'gooilersgo', 'battleofalberta'],
  gingerbeef: ['gingerbeef', 'caesar', 'bloodycaesar'],
  eh: ['eh'],
  night: ['goodnight', 'sleepwell', 'sleeptight'],
  love: ['iloveyou', 'iloveit', 'ilovecalgary', 'ilovethis', 'love'],
  canada: ['canada', 'ohcanada', 'ocanada'],
  help: ['help', 'whatisthis', 'howdoesthiswork'],
};
/** Words of two or three letters stand in half of all others. On the keyboard they count only by themselves, after a pause. */
const SHORT = 3;

/** One spelling for all: lower case, no accents, letters and digits only. */
export const plain = (text) =>
  String(text ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '');
/** And as it is compared: a letter that is held down counts once, in "goaaal" as in "yahoo". */
const once = (text) => plain(text).replace(/(\p{L})\1+/gu, '$1');
const LIST = Object.entries(WORDS)
  .flatMap(([id, all]) => all.map((w) => [once(w), id]))
  .sort((a, b) => b[0].length - a[0].length);
export const IDS = Object.keys(WORDS);

/** What the end of `typed` says: { id, word, more } or null. more: a longer word could still come of it, so wait a moment. */
export function hear(typed, name) {
  const said = once(typed),
    own = once(name),
    all = own.length > 1 ? [[own, 'name'], ...LIST] : LIST;
  let hit = null;
  for (const [word, id] of all) {
    if (word.length <= SHORT && id !== 'name' ? said !== word : !said.endsWith(word)) continue;
    if (!hit || word.length > hit.word.length || (word.length === hit.word.length && id === 'name')) hit = { id, word };
  }
  if (hit)
    hit.more = all.some(([w]) => {
      for (let n = Math.min(w.length - 1, said.length); n >= hit.word.length; n--) if (said.endsWith(w.slice(0, n))) return true;
      return false;
    });
  return hit;
}
/** The same for a whole phrase, as written on the slip: the word may stand anywhere in it. */
export function read(text, name) {
  const said = once(text),
    own = once(name);
  if (!said) return null;
  if (own && said === own) return { id: 'name', word: own };
  for (const [word, id] of LIST) if (said === word) return { id, word };
  if (own.length > 2 && said.includes(own)) return { id: 'name', word: own };
  // in a longer phrase a short word has to stand by itself
  const parts = String(text)
    .split(/[^\p{L}\p{N}]+/u)
    .map(once);
  for (const [word, id] of LIST) if (word.length > SHORT + 1 ? said.includes(word) : parts.includes(word)) return { id, word };
  return null;
}
