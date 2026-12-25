// First names: what the globe accepts, and when two of them are the same name.
import { LIMITS } from './config.js';

const APOSTROPHES = "'’‘ʼ＇׳"; //      straight, curly, modifier letter, full width, Hebrew geresh
const HYPHENS = '\\-‐‑־֊'; //          hyphen, non-breaking hyphen, Hebrew maqaf, Armenian hyphen
const DOTS = '·・･‧་༌'; //             the middle dot between the parts of a foreign name in Japanese, Chinese or Catalan, and the one between Tibetan syllables
const SEPARATORS = new RegExp(`[\\s${APOSTROPHES}${HYPHENS}${DOTS}\\u200c\\u200d]+`, 'gu');
const ALLOWED = new RegExp(`^[\\p{L}\\p{M}\\u200c\\u200d ${APOSTROPHES}${HYPHENS}${DOTS}]+$`, 'u');

const segmenter = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('en', { granularity: 'grapheme' }) : null;
/** Length as a reader counts it: é, ガ, 👩‍👧 and 🇯🇵 are one character each. */
export function characters(text) {
  if (!segmenter) return [...text.replace(/[\p{M}\u200c\u200d]/gu, '')].length;
  let n = 0;
  for (const _ of segmenter.segment(text)) n++; // eslint-disable-line no-unused-vars
  return n;
}

/** Tidy what was typed: one Unicode form, no invisible or direction-changing characters, single spaces. */
export function tidyName(raw) {
  return String(raw ?? '')
    .replace(/[`´′]/g, '’') // the wrong key for an apostrophe on many keyboards
    .normalize('NFKC')
    .replace(/[^\S ]+/g, ' ')
    .replace(/(?![\u200c\u200d])[\p{Cc}\p{Cf}]/gu, '') // the joiners stay: Persian and Indic names need them
    .replace(/ {2,}/g, ' ')
    .replace(/^[ \u200c\u200d]+|[ \u200c\u200d]+$/g, '');
}

const LETTERS = { ß: 'ss', æ: 'ae', œ: 'oe', ø: 'o', ł: 'l', đ: 'd', ð: 'd', þ: 'th', ħ: 'h', ı: 'i', ŋ: 'n', ς: 'σ', ə: 'e' };
/** Lower case without accents. Marks that change the sound in other scripts (が, vowel signs) stay; optional Hebrew and Arabic points go. */
export function fold(text) {
  return String(text ?? '')
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[\u0300-\u036f\u0591-\u05bd\u05bf-\u05c7\u0610-\u061a\u0640\u064b-\u065f\u0670\u1ab0-\u1aff\u1dc0-\u1dff\u20d0-\u20ff]/g, '')
    .replace(/[ßæœøłđðþħıŋςə]/g, (c) => LETTERS[c])
    .normalize('NFC');
}
/** Katakana to hiragana, as upper case is to lower case. */
export const foldKana = (text) => text.replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));

/** The form in which names are compared: Zoë = zoe, O'Neil = O’Neil, Anne-Marie = Anne Marie, アイコ = あいこ. */
export const foldName = (name) => foldKana(fold(tidyName(name))).replace(SEPARATORS, '');
export function sameName(a, b) {
  const x = foldName(a);
  return x !== '' && x === foldName(b);
}

/** Aiko’s, James’s, 愛子’s */
export const possessive = (name) => `${name}’s`;

// Obvious profanity in a handful of languages. Whole words only, so that Cockburn, Shittu or Scunthorpe pass,
// and nothing that is also somebody's name: Dick, Fanny, Gay, Randi, Phuc, Bich, Dung, Semen, Nazi (Georgia, Iran),
// Cono, Kuk, Huy, Hui, Paki and Anus are all in use, and a visitor's own name beats a snigger.
const RUDE_WORDS = `
  fuck fucker fuckers fucking fucked fucks fvck fcuk fck phuck biatch bltch shit shits shitty shitter bullshit cunt cunts bitch bitches ass arse asshat dumbass jackass whore whores
  slut sluts wanker wankers twat twats bollocks tosser prick cock cocks penis vagina blowjob handjob cum jizz dildo porn porno tits titties boobs
  bastard bastards crap piss douche douchebag retard retards rapist tranny fag fags chink kike spic gook coon hitler kys wtf stfu gtfo
  fucc fukk fuq phuk phuq fuker fuking shite shyt shyte sheit btch biotch beotch kunts wank wanking arsed knob knobs knobhead knobend bellend asswipe minge minger skank skanky slag slags thot tosspot bugger buggers buggery
  turd turds poop poopy poopoo fart farts farty pisser pissing pissed pisshead clit clitoris testicles scrotum ballsack nutsack orgasm erection cumshot cumslut cumdump spunk pornhub pornstar xxx dildos
  paedo paedos pedos nonce spastic spaz spazz mongoloid shemale ladyboy homo lesbo poof poofter kkk nazis wog wogs golliwog raghead wetback beaner japs kaffir ligma sugma goddamn hoes prostitute stripper
  puta putas puto putos putita putona mierda cabron cabrones cabrona pendejo pendejos pendeja joder jodete jodido gilipollas maricon maricones maricona hijoputa hijodeputa hijueputa chinga chingar chingada chingate chingadera verga vergas culero culo malparido malparida
  mamahuevo mamaguevo huevon cojones follar follame pollas ramera zorras gonorrea carajo pinche
  merde putain pute putes connard connards connasse salope salopes encule encules enculer couille couilles batard batards batarde branleur branleuse niquer salaud salauds petasse pouffiasse trouduc tapette gouine bougnoule bordel chatte
  scheisse scheiss sheisse arsch arschloch arschgeige arschgesicht fotze fotzen hure huren hurensohn wichser wixer wixxer wichse schlampe schlampen ficken ficker fick fickt gefickt kacke titten schwuchtel miststuck nutte nutten spast spasti spasten neger drecksau
  cazzo cazzi cazzone stronzo stronzi stronza puttana puttane puttaniere merda vaffanculo coglione coglioni minchia pompino bastardo bastarda zoccola mignotta frocio froci ricchione culattone cagare scopare sborra
  caralho caralhos porra foda fodase foder buceta boceta cuzao viado viados arrombado vadia putinha paneleiro filhodaputa punheta punheteiro xoxota xereca piroca
  kutwijf klootzak hoer hoeren kankerhoer kankerlijer teringlijer tyfus tyfuslijer mongool flikker eikel slet sletten neuken neuker tieten godver godverdomme
  fitta fittor fitte fittetryne knulla knull horunge kukhuvud javla javlar rovhal rovhul kusse luder forpult faen vittu vitun vitut perkele saatana mulkku kusipaa runkkari kyrpa huora
  kurwa kurwy kurwo chuj chuja chuju huj cipa cipka dupek jebac jebany pierdol pierdolony pierdolic pierdole spierdalaj wypierdalaj skurwysyn skurwiel pizda pizde kurva kurvy kokot kurac kurcina picka picko jebem jebote jebiga jebat zmrd curak hovno govno sranje supak drolja
  fasz faszfej geci picsa picsaba baszdmeg baszd seggfej buzi muie futui tarfa
  хуй хуя хуи хуйня хуйло хуесос хуета нахуй похуй пизда пизде пиздец пиздюк блядь бляди блядина блять бля сука суки сучка ебать ебал ебут ебаный ебанутый ебло еблан ебись заебал мудак мудаки мудила гандон гондон пидор пидоры пидорас пидарас пидр шлюха шлюхи шалава залупа говно дерьмо жопа срака чмо
  путка педераст шибан курва лайно гівно blyat blyad bliad cyka pidor pidoras pidaras mudak nahui nahuy pohuy pizdec pizdets ebat ebal yebat eblan zalupa zhopa hujnja
  μαλακας μαλακα μαλακια γαμω γαμησου γαμημενο πουτανα πουτανας πουστης πουστη μουνι αρχιδι αρχιδια καριολα σκατα malaka malakas poutana poustis gamoto gamisou mouni
  orospu orospucocugu siktir siktirgit sikerim sikeyim sikik yarrak yarak amcik pezevenk kahpe ibne yavsak gavat kaltak amk
  كس كسمك كسم زبي زب شرموطة شرموط قحبة عاهرة منيوك متناك متناكة خرا طيز sharmouta sharmuta sharmoota sharmout kosomak kosomek manyak כוסאמק כוס זונה שרמוטה מניאק זין کیر کس جنده کونی کون
  चूतिया चूत मादरचोद बहनचोद भोसड़ीके भोसड़ी रंडी गांडू गांड लौड़ा chutiya chutiye madarchod maderchod bhenchod behenchod banchod bhosdike bhosdi gandu gaandu gaand harami haramzada haramzadi haramkhor kutiya
  kontol memek ngentot bangsat bajingan jancok jancuk pukimak anjing asu goblog lonte pepek jembut ngewe putang putangina tangina tarantado ulol pakyu kantot
  くそ くそったれ びっち ちんこ ちんぽ ちんちん おちんちん まんこ おまんこ うんこ うんち おっぱい やりまん せっくす しね 死ね 糞 chinpo omanko
  操 幹 屌 傻逼 傻屄 肏 屄 鸡巴 鸡鸡 婊子 妈的 他妈的 操你妈 王八蛋 贱人 混蛋 混帳 骚货 屎 狗屎
  씨발 시발 씨팔 병신 개새끼 좆 존나 보지 자지 창녀 걸레 쌍년 썅년 지랄 섹스 เหี้ย ควย หี สัส เย็ด`;
const wordSet = (text) => new Set(foldKana(fold(text)).trim().split(/\s+/));
const RUDE = wordSet(RUDE_WORDS);
// Too blunt to be part of anyone's name, wherever they stand in it.
const RUDE_INSIDE = new RegExp(
  `fuck|nigg(?:er|a)|faggot|(?:ass|arse)hole|shit(?:head|hole|face|bag)|dick(?:head|face|wad)|cunt(?:face|s$)|piss(?:face|off)|cocksuck|cumslut|pussy|blyat|hurensohn|vaffanculo
  |ちんこ|まんこ|死ね|傻[逼屄比]|煞笔|操你|肏|屌|淫|婊|妓|[机機]掰|[鸡雞]掰|幹你|草泥[马馬]|卧槽|他[妈媽]的|去你[妈媽]|尼[玛瑪]|씨발|시발|씨팔|개새끼|병신|썅|좆|เหี้ย|ควย|เย็ด`.replace(
    /\s+/g,
    '',
  ),
);

// A first name is also the one thing a visitor can say to strangers, for it stands in their letters. So their own name must not
// threaten, insult, advertise or speak to the reader. What is somebody's name as well is in no list (Hang, Mata, Mati, Slave,
// Moche, Shine), or it counts only inside a sentence (You, Will, Are, Hasse). No list is complete; these stop what is plain.
const UNKIND = wordSet(`
  kill kills killed killing killer murder murdered murderer dead death suicide suicidal rape raped rapes raping hate hates hated hating ugly
  idiot idiots stupid dumb worthless hopeless pathetic disgusting scum terrorist terror bomb bombs hitler bleach stalker watching pervert pedophile paedophile sex sexy horny naked nude nudes milf viagra
  cancer aids freak creep psycho weirdo dimwit fatso incel
  stirb stirbt sterben sterbt verreck verrecke krepier selbstmord idiotin dummkopf hässlich missgeburt behindert sterf kanker dood lelijk
  crève crevez meurs mourir idiote abruti abrutie muere mueras mueran muérete morir mátate suicídate cállate idiota imbécil estúpido estúpida perra zorra maldito maldita morre morra
  muori crepa ammazzati stupido stupida imbecille cretino cretina zdechnij umrzyj zabij zabiję nienawidzę chcípni
  kuole aptal aptalsın defol gerizekalı bunuh bodoh goblok tolol mampus πέθανε ψόφα μισώ ηλίθιε βλάκα
  умри умрёшь сдохни сдохните убью убей убейся ненавижу идиот идиотка дурак дура урод уродина тварь мразь заткнись помри здохни ненавиджу
  موت انتحر سأقتلك أقتلك أكرهك كلب حمار حيوان غبي حقير اخرس بمیر احمق میکشمت תמות תמותי תשתוק טיפש אידיוט מכוער מכוערת שונא
  मर मरो आत्महत्या बेवकूफ कुत्ता कुत्ते कमीना कमीने हरामी ばか あほ ブス ブタ ハゲ きもい うざい うるさい 黙れ だまれ きえろ クズ ゴミ 바보 멍청이 미친 쓰레기 돼지 못생긴 ควาย`);
// Another accent makes these a name: Dié, Löser, Morón, Peđo, Paška, Chet, Ćuk, Cono, Pica, Pula, Dit, Lon, Cac, Mose.
const AS_TYPED = new Set(
  'die loser moron pedo paska chết giết çük piç göt puşt coño piça píča piča pulă möse địt đụ lồn cặc buồi đĩ đéo cứt'
    .normalize('NFC')
    .split(' '),
);
const UNKIND_INSIDE = new RegExp(
  `killyou|killme|hateyou|yourself|youare(?!um)|youwill(?!i|em|ow)|gotohell|死|[殺杀你妳滚滾贱賤蠢]|白[痴癡]|[废廢]物|垃圾|智障|神[经經]病|[闭閉]嘴|八怪|胖子
  |貴様|きさま|お前|(?<!お)おまえ|てめえ|あなた|野郎|嫌い|消え|ころ[すせ]|くたばれ|馬鹿|죽[어여을이일인는]|자살|새끼|꺼져|닥쳐|싫어|미친[놈년]|ฆ่า|ตาย|มึง|โง่`.replace(
    /\s+/g,
    '',
  ),
);
const SPEAKS = new RegExp(
  ` (?:${foldKana(
    fold(`
  your|yours|yourself|yourselves|youre|youll|youve|buy|bitcoins?|casino|crypto|pills|(?:to|in) hell|go (?:away|home|back)|shut up|get (?:lost|out)|nobody (?:cares|is|will)|fuk (?:u|you|off)
  (?:add|call|contact|dm|email|follow|kiss|mail|marry|message|msg|phone|ring|text|touch|visit|write) me|[^ ]+ (?:is|must|should|deserves)(?: [^ ]+)+|[^ ]+ (?:sucks|stinks)
  (?:suck|lick|eat|bite) (?:my|it|this)|bite me|(?:ur|yo|yer|ya) (?:mum|mom|mama|momma)(?: [^ ]+)*|deez nut[sz]|big (?:dick|cock|balls|boobs|tits)|(?:small|tiny) (?:dick|cock)|poo poo(?: [^ ]+)*|satan lord
  give up|jump (?:off|now|already)|go (?:jump|rot)|(?:leave|hurt|hit|beat|hunt|gas|burn|shoot|stab) (?:him|her|them|us)|fat (?:pig|cow|slob)|white power|sieg heil|hot (?:singles?|girls?|babes?)|al diablo
  du (?:bist|wirst|stirbst|sollst|opfer)|(?:hasse|töte|finde|sehe|kriege|bring|bringe|fick|verpiss) (?:dich|euch|alle)|halts?(?: s)? (?:das |die |dein )?(?:maul|fresse)|hau ab
  (?:je|on|va) (?:te|t|vous)|tu (?:es|vas|pues|sers)|t es|(?:tue|pends|suicide) toi|ta gueule|nique ta|ferme la|va (?:mourir|crever)
  te (?:odio|mato|mataré|voy|veo|amo|odeio|pego)|eres (?:una?|muy|el|la|feo|fea|tonto|tonta|gordo|gorda)|(?:eu|vou) te|se mata|ti (?:odio|ammazzo|uccido|vedo|amo)|sei (?:una?|brutto|brutta|morto|morta)
  (?:haat|vermoord|vind|zie|pak) (?:je|jou)|(?:je|jij) bent|rot op|seni (?:öldür|sev|gör|bul)[^ ]*(?:im|um)|tapa itsesi|aku (?:benci|bunuh)|(?:benci|bunuh) kamu|kamu (?:jelek|mati|akan|harus|gila)
  ты|тебя|тебе|тобой|твой|твоя|твоё|твою|твоє|أنت|أنتي|אותך|אתה|तुम|तू|तुझे|तेरी|तेरा|너|넌|널|네가|니가|당신`),
  )
    .trim()
    .split(/\s*\n\s*/)
    .join('|')}) `,
);
const BESIDE_YOU =
  wordSet(`i im we they are were re ll ve will hate love loves like likes see know knows watch want need miss find found follow hunt hurt beat touch kiss deserve suck
  stink smell look must should belong belongs fail fails failed lose lost cheat cheats cheated lie lies lied can cant never always alone soon nobody everybody everyone someone somebody
  who what when where why how old dirty pig next behind before after with without thank thanks`); // "You" alone is a name, and so are Li You and You Jin
const SERVICES =
  / (?:insta|instagram|snap|snapchat|tiktok|telegram|whatsapp|discord|facebook|twitter|wechat|onlyfans|skype|twitch|youtube|reddit|paypal) | com $/;
const MAIL = / (?:gmail|hotmail|yahoo|outlook|icloud|protonmail) /;
const LOOKALIKES = {
  а: 'a',
  в: 'b',
  е: 'e',
  і: 'i',
  ј: 'j',
  к: 'k',
  м: 'm',
  н: 'h',
  о: 'o',
  р: 'p',
  с: 'c',
  ѕ: 's',
  т: 't',
  у: 'y',
  х: 'x',
  α: 'a',
  ε: 'e',
  ι: 'i',
  κ: 'k',
  ν: 'v',
  ο: 'o',
  ρ: 'p',
  τ: 't',
  υ: 'u',
  χ: 'x',
};

/** The words of a name, first as they stand there, then read as somebody means them who writes "f u c k", "fuuuck" or a Russian "о" among Latin letters. */
function wordsOf(text) {
  const words = text
    .replace(/[\u200c\u200d]/g, '')
    .split(SEPARATORS)
    .filter(Boolean)
    .map((w) => (/[a-z]/.test(w) ? w.replace(/[а-яіјѕα-ω]/g, (c) => LOOKALIKES[c] ?? c) : w));
  const meant = words.flatMap((w) => ['$1', '$1$1'].map((calm) => w.replace(/(\p{L})\1{2,}/gu, calm)));
  for (const w of words) if (w.length > 4 && /([aeiou])\1/.test(w)) meant.push(w.replace(/([aeiou])\1/g, '$1')); // sluut
  if (words.length > 2 && words.every((w) => [...w].length === 1)) meant.push(words.join(''));
  return { words, all: [...words, ...meant] };
}

const isRude = (name) => wordsOf(foldKana(fold(name))).all.some((w) => RUDE.has(w) || RUDE_INSIDE.test(w));

/** Is a visitor's own name a message? 'rude' for unkind words, adverts and talk, 'link' or 'email' for an address, '' for a name. */
function message(name) {
  const { words, all } = wordsOf(foldKana(fold(name))),
    many = words.length > 1 ? ` ${words.join(' ')} ` : '';
  if (all.some((w) => UNKIND.has(w)) || UNKIND_INSIDE.test(words.join('')) || wordsOf(name.toLowerCase()).all.some((w) => AS_TYPED.has(w)))
    return 'rude';
  if (MAIL.test(many)) return 'email';
  if (SERVICES.test(many)) return 'link';
  const syllable = /(?:^| )you[-‐](\p{L}+)/iu.exec(name)?.[1].toLowerCase(),
    person = syllable && !BESIDE_YOU.has(syllable); // Im You-jin
  if (!person && words.includes('you') && words.some((w) => BESIDE_YOU.has(w) && (words.length > 2 || (w.length > 3 && w !== 'will'))))
    return 'rude'; // Will You may be a person
  return SPEAKS.test(many) && !/^ (?:this|it|i|(?:my )?name) (?:is|am) [^ ]+ $/.test(many) ? 'rude' : '';
}

const SAY = {
  empty: ['The globe would like a first name to call you by.', 'Leave this empty, or write their first name.'],
  long: [
    `That one will not fit on the plaque. Up to ${LIMITS.name} characters, please.`,
    `Just their first name, please, up to ${LIMITS.name} characters.`,
  ],
  letters: [
    'Letters, spaces, hyphens and apostrophes only, please.',
    'Just their first name, please: letters, spaces, hyphens and apostrophes.',
  ],
  link: ['That looks like a link. Your first name is enough.', 'That looks like a link. Their first name is enough.'],
  email: [
    'That looks like an email address. Your first name is enough, and the globe keeps nothing else.',
    'That looks like an email address. Their first name is enough.',
  ],
  rude: [
    'The fox would rather not say that one aloud. Is there another name you go by?',
    'The fox would rather not say that one aloud. Is there another name for them?',
  ],
};

/**
 * 1 to 20 characters in any script: letters, spaces, hyphens, apostrophes.
 * Returns { ok, value, code, reason }: value is the tidied name, reason a kind line to show when it is not ok.
 */
export function checkFirstName(raw, { about = false } = {}) {
  const typed = typeof raw === 'string' ? raw : '';
  const value = tidyName(typed.slice(0, 400));
  const no = (code) => ({ ok: false, value, code, reason: SAY[code][about ? 1 : 0] });
  if (!value) return no('empty');
  if (/\S+@\S+/.test(value)) return no('email');
  if (/:\/\/|^https?\b|\bwww\b|\p{L}\.\p{L}{2,}(?:\/|$)|\bdot (?:com|net|org|io)\b/iu.test(value)) return no('link');
  if (!ALLOWED.test(value) || !/\p{L}/u.test(value)) return no('letters');
  if (characters(value) > LIMITS.name || value.length > LIMITS.name * 6 || /\p{M}{7}/u.test(value)) return no('long'); // the last two stop towers of stacked accents
  if (isRude(value)) return no('rude');
  const said = about ? '' : message(value); // whom a wish is about, only its writer reads: "my dead dog" is welcome there
  if (said) return no(said);
  return { ok: true, value, code: '', reason: '' };
}
