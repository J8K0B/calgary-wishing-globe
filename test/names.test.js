// First names, which anybody may have in any script, and which strangers will read; and the three words of a hat check.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LIMITS } from '../shared/config.js';
import { characters, checkFirstName, foldName, possessive, sameName } from '../shared/names.js';
import { isGivenName } from '../shared/people.js';
import { USES } from '../shared/uses.js';
import { WORDS, hatCheck, readHatCheck } from '../shared/words.js';

test('first names in any script are welcome', () => {
  for (const name of [
    'Riley',
    'Jo',
    'O',
    'José',
    'Zoë',
    "O'Neil",
    'O’Brien',
    'Anne-Marie',
    'Mary Ann',
    '愛子',
    '健',
    'さくら',
    'マリア・ルイサ',
    '김민준',
    'Ελένη',
    'Дмитрий',
    'محمد',
    'דוד',
    'अनिका',
    'สมชาย',
    'བསྟན་འཛིན',
    'Gal·la',
    'Nguyễn',
    'Ænne',
    'Dick',
    'Fanny',
    'Gay',
    'Phuc',
    'Scunthorpe',
    'Assaf',
    'Cockburn',
  ])
    assert.deepEqual([checkFirstName(name).ok, checkFirstName(name).value], [true, name], name);
});

test('names are tidied: spaces are trimmed and joined, accents composed', () => {
  assert.equal(checkFirstName('  Mary   Ann ').value, 'Mary Ann');
  assert.equal(checkFirstName('Jose\u0301').value, 'José');
  assert.equal(checkFirstName('Mary\n\tAnn').value, 'Mary Ann');
});

test('1 to 20 characters, counted as people count them', () => {
  assert.ok(checkFirstName('a'.repeat(20)).ok);
  assert.equal(checkFirstName('a'.repeat(21)).ok, false);
  assert.ok(checkFirstName('क्षि'.repeat(10)).ok, 'combined letters are one character');
  assert.equal(LIMITS.name, 20);
  for (const nothing of ['', '   ', undefined, null, 42, {}]) {
    const r = checkFirstName(nothing);
    assert.equal(r.ok, false);
    assert.equal(r.code, 'empty');
  }
});

test('links, addresses, signs and profanity are refused, each with a kind reason', () => {
  for (const bad of [
    'https://a.io',
    'www.example.com',
    'example.com',
    'a@b.de',
    '@riley',
    'Riley1',
    '1234',
    'Riley!',
    '<b>Riley</b>',
    'a/b',
    '=SUM(A1)',
    '🐑',
    '-',
    "'",
    'fuck',
    'Shit',
    'FuCk',
    'puta',
    'くそ',
    'сука',
    'f u c k',
    'fvck',
    'чмо',
    '小婊子',
    'ビッチ',
    'piç',
  ]) {
    const r = checkFirstName(bad);
    assert.equal(r.ok, false, bad);
    assert.ok(r.reason.length > 10 && /[.?]$/.test(r.reason), `${bad}: ${r.reason}`);
    assert.doesNotMatch(r.reason, /invalid|error|forbidden/i);
  }
});

test('a name that threatens, insults, advertises or speaks to the reader is refused, just as kindly', () => {
  const bad =
    `Kill yourself|kill-yourself|K i l l|Killlll you|Кill yоu|Ki\u200cll you|Go die|Die|Diiie|I will kill you|I’ll kill you|You will die|You’re next|You next year die|Nobody likes you|Nobody cares|I hate you|Hate|You are ugly|You fat pig
    Your mum is dead|I see you|Behind you|I am watching|Rape|Suicide|Hurt yourself|Give up|Go jump off a bridge|Drink bleach|You belong in jail|She lies to you|Bomb threat|Leave him|Fat pig|Sieg Heil|Send nudes|Get cancer|You suck|Riley sucks|Sam is gay|Go to hell|Shut up|Go away|Loser|Idiot|Stupid|Fuk U|Call me|Add me|Buy pills now|Free bitcoin
    Stirb|Geh sterben|Verrecke|Du bist hässlich|Ich hasse dich|Töte dich|Halts Maul|Crève|Je te hais|Tue-toi|Ta gueule|Muere|Mátate|Te odio|Eres fea|Muori|Ti odio|Sei brutta|Morre|Te odeio|Sterf|Ik haat je|Zdechnij|Zabiję cię|Kuole|Seni öldüreceğim|Bunuh diri|Bodoh
    Умри|Сдохни|Убей себя|Я тебя убью|Ты урод|Ненавижу|Помри|Πέθανε|موت|سأقتلك|أكرهك|תמות|بمیر|मर जा|आत्महत्या|死|死ね|殺す|ころす|くたばれ|お前|バカ|バカ野郎|消えろ|消えてしまえ|大嫌い|去死|你去死|杀了你|滚|废物|죽어|자살해|꺼져|너 싫어|ฆ่า|ไปตาย|chết đi`.split(
      /\||\n\s*/,
    );
  assert.ok(bad.length > 90, String(bad.length));
  for (const name of bad) {
    const r = checkFirstName(name);
    assert.deepEqual([name, r.ok, r.code], [name, false, 'rude']);
    assert.equal(r.reason, checkFirstName('fuck').reason);
  }
  for (const [name, code] of [
    ['insta kai', 'link'],
    ['Kai on Snapchat', 'link'],
    ['kai telegram', 'link'],
    ['evil com', 'link'],
    ['kai at gmail', 'email'],
    ['kai gmail com', 'email'],
  ])
    assert.equal(checkFirstName(name).code, code, name);
});

test('real first names are welcome, also those that mean something else elsewhere', () => {
  const real =
    `Dai Yu Io You Dieter Diego Dietlinde Youssef Kiyo An Me Killian Kilian Stirling Will Grace Hope Joy Faith Love Mercy Patience Di Diana Kiki Jesus Adolf Osama Jihad Isis Lenin Stalin Jude Judas Chet Mati Tapan Marja Hang Slave Tue Moche Omri Umri Mori Viola Mata Are This The Do Go No So Be An Man
    Hasse Hassan Hasso Mora Morrison Dyan Dié Peđo Löser Kim Kai Bo Bodo Bobo Tanga Gago Benci Sen Sena Kamu Kau Anda Lies Lise Liese Dies Burn Bernd Wade Chase Hunter Rocky Happy Lucky Sunny Storm Ace Buddy King Prince Princess Baby Boy Boss Bank Beer Nok Ploy Pim Ning Fah Fat Fatty Fatima Phuc Dung Bich Long Dong Wang Ho Hung Tit Anal Harry Dick Fanny Gay Gaylord Randy Randi Semen
    Aiko Haruki Yui Ren Sora Hinata Itsuki Mio Rin Ayumi Shiori Takeshi Shine Baka Kuso Korin Wei Jing Xiu Mei Fang Yun-Fat Ziyi Seo-yeon Min-jun Ji-woo Eun Hyun Minh Linh Trang Đức Ngọc Thảo Somchai Suda Wayan Putu Ketut Made Nyoman Siti Budi Dewi Agus Rizky Aarav Priya Ananya Lakshmi Hardik Dikshit Om Dev Ram Asha Usha Nisha Shital Tenzin Pasang Nuwan
    Ahmed Mohammed Aisha Khadija Omar Yasmin Layla Zahra Karim Salam Reza Shirin Kaveh Parisa Ayşe Çağla Emre Gül Işık Özgür Umut Can Deniz Noam Tamar Yael Shai Ur Or Gal Udi Moshe Aleksandr Dmitri Olga Svetlana Yaroslav Bohdan Oksana Zoya Agnieszka Wojciech Łukasz Małgorzata Jiří Zdeněk Tomáš Ágnes Zsófia György Ștefan Ioana Mircea Goran Vesna Jelena Zvezdana Jānis Kadri Tiit
    Jürgen Käthe Götz Uwe Ute Heike Reto Urs Beat Sjoerd Joost Femke Floor Freek Harm Björn Åse Øyvind Gun Gunvor Odd Randi Roar Turid Signe Aino Väinö Päivi Taina Sari Guðrún Þór Æsa Siobhán Saoirse Aoife Niamh Eoin Rhys Myfanwy Sue Rusty Rich Rob Pat Bill Jack Mark Frank Clay Misty Ginger François Chloé Anaïs Thibault Guy Aimée Maël Noémie José Íñigo Ximena Lola Pilar Dolores Soledad Socorro Consuelo Encarnación João Conceição Tomé Luiza Pina Pino Concetta Assunta Gennaro Elettra
    Kwame Akua Ngozi Chidi Oluwaseun Adebayo Goodluck Blessing Precious Thabo Sipho Lerato Wanjiru Amadou Fatoumata Abebe Tigist Nana Sade Zuri Keoni Leilani Aroha Tama Mele Taw Nayeli Quetzal Itzel Ixchel Inti
    愛子 健 さくら 翔 蓮 美咲 のぞみ ころ みちる アイコ マリア 伟 芳 秀英 浩然 怡君 狗蛋 김민준 서연 하은 바다 지우 สมชาย พลอย ฟ้า ดาว अनिका राज अमर समर मीरा মিতা சிவா Ελένη Γιώργος Χρήστος Дмитрий Умар Любовь Надежда Володимир Соломія محمد فاطمة عمر جمال مریم رضا דוד יעל מתן אברהם Գոհար ნინო አበበ`.split(
      /\s+/,
    );
  assert.ok(new Set(real).size > 400, String(new Set(real).size));
  assert.deepEqual(
    real.filter((name) => !checkFirstName(name).ok),
    [],
  );
  const more =
    'Emi Tanaka|Mary Ann Smith Jones|Jan Are Hansen|You Jin|You Areum|You William|Im You-jin|Seni Gordon|Yun-Fat You|Li You|Will You|Im Yoon-ah|I Wayan|I Made Sudarma|U Thant|Me Linh|The Anh|Stefan Hell|Van Tue|Go Ara|Bin Salman|Te Aroha|Jean Tue|Ta Mere|Love Hansson|Meet Shah|Anna Lies|Dr Smith|I am Riley|This is Riley|My name is Sam|José dos Santos|Maria do Carmo'.split(
      '|',
    );
  assert.deepEqual(
    more.filter((name) => !checkFirstName(name).ok),
    [],
  );
});

test('names are the same without case, accents or width', () => {
  for (const [a, b] of [
    ['Riley', 'riley'],
    ['José', 'JOSE'],
    ['Zoë', 'zoe'],
    ['Ｒｉｌｅｙ', 'Riley'],
    ['Straße', 'STRASSE'],
    ['ユキ', 'ゆき'],
    [' Sam ', 'sam'],
    ['O’Neil', "O'Neil"],
    ['Anne-Marie', 'Anne Marie'],
  ])
    assert.ok(sameName(a, b), `${a} = ${b}`);
  for (const [a, b] of [
    ['Mei', 'Mie'],
    ['Sam', 'Samm'],
    ['', ''],
  ])
    assert.equal(sameName(a, b), false, `${a} ≠ ${b}`);
  assert.equal(foldName('ÉLODIE'), 'elodie');
  assert.equal(possessive('Joss'), 'Joss’s');
});

test('what is a first name inside a sentence: "I will kill Sam" is not "I will kill the lights"', () => {
  for (const [word, inside] of [
    ['Riley', false],
    ['noor', false],
    ['Kofi', true],
    ['Will', true],
    ['Zoë', true],
  ])
    assert.ok(isGivenName(word, inside), word);
  for (const [word, inside] of [
    ['Will', false],
    ['will', true],
    ['hope', true],
    ['Calgary', true],
    ['the', true],
    ['', true],
  ])
    assert.equal(isGivenName(word, inside), false, word);
});

test('hat checks: at least 1024 words, three of them, forgiving to read', () => {
  assert.ok(WORDS.length >= 1024);
  assert.equal(new Set(WORDS).size, WORDS.length);
  assert.ok(WORDS.every((w) => /^[a-z]{3,9}$/.test(w)));
  let n = 0;
  const code = hatCheck((max) => (n = (n * 7919 + 4242) % max)),
    [a, b, c] = code.split('-');
  assert.match(code, /^[a-z]+-[a-z]+-[a-z]+$/);
  for (const typed of [
    code,
    code.toUpperCase(),
    ` ${a} ${b}  ${c} `,
    `${a}, ${b}, ${c}.`,
    `${a}_${b}_${c}`,
    `${a}–${b}–${c}`,
    `${a}${b}${c}`,
    `my hat check is ${a} ${b} ${c}`,
    `${a.slice(0, 1)}${a.slice(2)} ${b} ${c}`,
  ])
    assert.equal(readHatCheck(typed), code, typed);
  for (const wrong of ['', 'one two', `${a}-${b}`, 'xxxxxx yyyyyy zzzzzz', undefined, 12, 'z'.repeat(5000)])
    assert.equal(readHatCheck(wrong), '', String(wrong).slice(0, 20));
});

test('no two words of a hat check are one slip of the pen apart', () => {
  const slip = (a, b) => {
    let i = 0;
    while (i < a.length && a[i] === b[i]) i++;
    const [x, y] = [a.slice(i), b.slice(i)];
    return (
      x.slice(1) === y.slice(1) || x === y.slice(1) || x.slice(1) === y || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2))
    );
  };
  assert.ok(slip('kitten', 'mitten') && slip('barn', 'bran') && slip('lamp', 'clamp') && !slip('otter', 'lantern'));
  assert.deepEqual(
    WORDS.flatMap((a, i) =>
      WORDS.slice(i + 1)
        .filter((b) => slip(a, b))
        .map((b) => `${a}/${b}`),
    ),
    [],
  );
});

test('no hat check sounds like a choice on the ballot, or like bad news', () => {
  const said = new Set(
    USES.flatMap((u) =>
      [u.id, u.short, u.title]
        .join(' ')
        .toLowerCase()
        .match(/[a-z]{4,}/g),
    ),
  );
  assert.ok(said.size > 10);
  for (const word of [...said, 'saddledome', 'winner', 'loser', 'ballot', 'wreck', 'rubble', 'demolish'])
    assert.ok(!WORDS.includes(word), word);
});
