// The CSV files: that what somebody has written comes back letter for letter, that no spreadsheet runs it, and that no writing leaves half a file behind.
import assert from 'node:assert/strict';
import { chmodSync, lstatSync, mkdirSync, readFileSync, readdirSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { Unreadable, fresh, readCsv, writeCsv } from '../server/csv.js';
import { Files } from '../server/files.js';
import { folder } from './helpers.js';

const COLUMNS = ['id', 'text', 'status'],
  shape = (more) => ({ ...fresh(COLUMNS), ...more });
const row = (id, text, status = 'active') => ({ id, text, status });
const options = { needs: ['id', 'text'], wide: 'text', fits: (r) => /^(active|void)$/.test(r.status) };
const HARD = [
  'plain',
  'a, b',
  'say "hi"',
  '"',
  '""',
  'line\nbreak',
  '=1+1',
  '+1 403',
  '-5',
  '@me',
  "'=x",
  "''=x",
  "'",
  "''",
  "'tis",
  "'quoted'",
  '\ttab',
  ' lead',
  'trail ',
  'a;b',
  'Zoë ਜੀ আম 🦬',
  '=SUM(A1:A9),"x"\n-y',
  "'-",
  '=HYPERLINK("http://x","y")',
  '\n',
  'commas, "quotes", a line\nbreak',
  'a;=1+1;b',
  "a;'=1+1;''-b",
  ";'",
  "'\t=x",
  '- a dog\n- a canoe\n\n+1\t@me',
  'a;"=1+1;""\'x;"b',
  "'＝1+1",
  "a；＝1+1，＋1,−1；'‐1",
];

test('every value comes back exactly as it was, whatever the spreadsheet makes of the rest', () => {
  for (const comma of [',', ';', '\t'])
    for (const eol of ['\n', '\r\n'])
      for (const bom of [false, true]) {
        const rows = HARD.map((text, i) => row(`b${i}`, text)),
          text = writeCsv(rows, shape({ comma, eol, bom }));
        const back = readCsv(text, options);
        assert.deepEqual(back.rows, rows);
        assert.equal(back.comma, comma);
        assert.equal(back.eol, eol);
        assert.equal(back.bom, bom);
        assert.equal(writeCsv(back.rows, back), text);
      }
});

test('no cell can run as a formula', () => {
  const lines = writeCsv(
    HARD.filter((v) => !v.includes('\n')).map((t, i) => row(`b${i}`, t)),
    shape(),
  ).split('\n');
  for (const l of lines.slice(1).filter(Boolean)) assert.match(l.slice(l.indexOf(',') + 1), /^"?[^=+\-@\t]/, l);
  assert.match(writeCsv([row('b', '=1+1, "hi"')], shape()), /b,"'=1\+1, ""hi""",active/);
  // A spreadsheet that parts its cells with something else than we do cuts right through our quotes. And one that saves in the old Western
  // encoding has only the plain signs.
  for (const comma of [',', ';'])
    for (const [i, value] of HARD.entries()) {
      const text = writeCsv([row(`b${i}`, value)], shape({ comma })),
        plain = text.replace(/[\uff01-\uff5e]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/[‐‑‒―−]/g, '-');
      for (const cell of plain.split(/[,;\t\r\n]/)) assert.doesNotMatch(cell, /^"*[=+\-@]/, text);
    }
});

test('files are read as people and spreadsheets leave them', () => {
  const read = (text) => readCsv(text, options).rows.map((r) => [r.id, r.text, r.status]),
    want = [
      ['b1', 'Ice, please', 'active'],
      ['b2', 'x', 'void'],
    ];
  assert.deepEqual(read('id,text,status\nb1,"Ice, please",active\nb2,x,void\n'), want);
  assert.deepEqual(
    read('\ufeffstatus;ID;Text\r\nactive;b1;Ice, please\r\n\r\nvoid;"b2";"x"'),
    want,
    'other order, semicolons, a mark, CRLF, blank lines, needless quotes, no last line end',
  );
  assert.deepEqual(
    read('id,text,status,,\nb1,"Ice, please",active,,\n,,,,\nb2,x,void,,\n'),
    want,
    'empty columns and rows of a spreadsheet',
  );
  assert.deepEqual(read('id,text,status\nb1,Ice, please,active\nb2,x,void\n'), want, 'forgotten quotes');
  assert.deepEqual(read('id,text,status\nb1,"Ice" for all,active\n'), [['b1', '"Ice" for all', 'active']], 'quotes in the middle');
  assert.deepEqual(read('id,text,status\nb1,"never closed,active\nb2,x,void\n'), [
    ['b1', '"never closed', 'active'],
    ['b2', 'x', 'void'],
  ]);
  assert.deepEqual(
    Object.keys(readCsv('id,text,status,note\nb1,x,active,mine\n', options).rows[0]),
    ['id', 'text', 'status', 'note'],
    'a column somebody added stays',
  );
  const noted = readCsv('id,text,status,,\nb1,x,active,call her,\nb2,y,void,,\n', options);
  assert.equal(noted.rows[0].column_4, 'call her', 'notes under no heading stay, too');
  assert.equal(writeCsv(noted.rows, noted).split('\n')[1], 'b1,x,active,call her');
});

test('what is not a table is refused', () => {
  for (const text of ['', '   \n', 'hello', 'id,status\nb1,active\n', 'id,text,id\nb1,x,b1\n', '\0\0\0PK'])
    assert.throws(() => readCsv(text, options), Unreadable, JSON.stringify(text));
});

test('a row torn by a quote costs its neighbours nothing', () => {
  const ours = { ...options, opens: /^"?b\d,/ },
    read = (text) => {
      const { rows, broken } = readCsv(`id,text,status\n${text}`, ours);
      return [rows.map((r) => r.id).join(' '), broken.map((b) => b.text)];
    };
  assert.deepEqual(
    read('b1,one,active\nb2,"a quote that is never closed\n'),
    ['b1', ['b2,"a quote that is never closed']],
    'in the last row',
  );
  assert.deepEqual(
    read('b1,one,active\nb2,"never closed,active\nb3,three,active\n'),
    ['b1 b2 b3', []],
    'a row that can still be understood is kept',
  );
  assert.deepEqual(
    read('b1,"line one\nsays "hi" there",active\nb2,two,active\n'),
    ['b2', ['b1,"line one\nsays "hi" there",active']],
    'with all its lines',
  );
  assert.deepEqual(
    read(`b1,"never closed\n${Array.from({ length: 900 }, (_, i) => `b2,"ballot, number ${i}\nof many",active\n`).join('')}`),
    [Array(900).fill('b2').join(' '), ['b1,"never closed']],
    'and all 900 after it',
  );
  const poem = 'b1,"a poem\nb2,which looks like a row, and is none\n",active\nb3,three,active\n';
  assert.deepEqual(read(poem), ['b1 b3', []], 'nobody can write a row into the file from within a text');
});

// ---------------------------------------------------------------- files on disk

function make(t, content, { table = {}, ...more } = {}) {
  const dir = folder(t),
    warned = [],
    files = new Files(dir, { ballots: { columns: COLUMNS, ...options, ...table } }, { warn: (w) => warned.push(w), ...more }),
    path = join(dir, 'ballots.csv');
  if (content !== undefined) writeFileSync(path, content);
  return { dir, files, warned, path, text: () => readFileSync(path, 'utf8') };
}
const rights = (path) => statSync(path).mode & 0o777;

test('new rows are appended, other changes replace the file, and nothing half written is left', async (t) => {
  const { files, path, text, dir } = make(t),
    rows = [row('b1', 'one')];
  assert.deepEqual(await files.changed(), { ballots: [] });
  assert.deepEqual(await files.changed(), {});
  assert.ok(await files.write({ ballots: { rows, added: rows } }));
  assert.equal(text(), 'id,text,status\nb1,one,active\n');
  const { ino } = statSync(path),
    two = row('b2', 'two\nlines');
  assert.ok(await files.write({ ballots: { rows: [...rows, two], added: [two] } }));
  assert.equal(statSync(path).ino, ino, 'the same file, appended to');
  assert.equal(text(), 'id,text,status\nb1,one,active\nb2,"two\nlines",active\n');
  assert.ok(await files.write({ ballots: { rows: [two] } }));
  assert.notEqual(statSync(path).ino, ino, 'a new file, renamed over the old one');
  assert.equal(text(), 'id,text,status\nb2,"two\nlines",active\n');
  assert.deepEqual(readdirSync(dir), ['ballots.csv']);
  assert.equal(rights(path), 0o600);
  assert.deepEqual(await files.changed(), {}, 'our own writing is no news');
});

test('the shape of a file survives: order, extra columns, separator, line ends, a missing last line end', async (t) => {
  const { files, text } = make(t, '\ufeffstatus;note;text;id\r\nactive;mine;one;b1');
  const { ballots } = await files.changed(),
    two = row('b2', 'a;b');
  await files.write({ ballots: { rows: [...ballots, two], added: [two] } });
  assert.equal(text(), '\ufeffstatus;note;text;id\r\nactive;mine;one;b1\r\nactive;;"a;b";b2\r\n');
  ballots[0].status = 'void';
  await files.write({ ballots: { rows: [ballots[0], two] } });
  assert.equal(text(), '\ufeffstatus;note;text;id\r\nvoid;mine;one;b1\r\nactive;;"a;b";b2\r\n');
});

test('a file changed on disk is noticed, also between reading and writing', async (t) => {
  const { files, path, text } = make(t, 'id,text,status\nb1,one,active\n');
  await files.changed();
  writeFileSync(path, 'id,text,status\nb1,uno,active\n');
  assert.equal(await files.write({ ballots: { rows: [] } }), false, 'nothing is written over an edit nobody has read');
  assert.match(text(), /uno/);
  assert.deepEqual(await files.changed(), { ballots: [row('b1', 'uno')] });
  assert.ok(await files.write({ ballots: { rows: [row('b1', 'eins')] } }));
  assert.match(text(), /eins/);
});

test('what was derived from another table is not written once that one has changed', async (t) => {
  const dir = folder(t),
    table = { columns: COLUMNS, ...options },
    files = new Files(dir, { ballots: table, draws: table }, { warn: () => {} }),
    draw = { draws: { rows: [row('d1', 'b1')], added: [row('d1', 'b1')] } };
  writeFileSync(join(dir, 'ballots.csv'), 'id,text,status\nb1,one,active\n');
  await files.changed();
  writeFileSync(join(dir, 'ballots.csv'), 'id,text,status\nb1,one,void\nb2,two,active\n');
  assert.equal(await files.write(draw, ['ballots']), false);
  assert.deepEqual(readdirSync(dir), ['ballots.csv'], 'no draw from ballots that are out of date');
  await files.changed();
  assert.equal(await files.write(draw, ['ballots']), true);
  assert.deepEqual(readdirSync(dir).sort(), ['ballots.csv', 'draws.csv']);
});

test('a file that cannot be read is kept aside, never overwritten', async (t) => {
  const { files, path, text, dir, warned } = make(t, 'id,text,status\nb1,one,active\n', {
    now: () => Date.parse('2026-12-24T18:03:09Z'),
  });
  await files.changed();
  writeFileSync(path, 'something else entirely');
  assert.deepEqual(await files.changed(), {}, 'the last good state goes on');
  assert.equal(warned.length, 1);
  assert.match(warned[0], /cannot be read/);
  assert.equal(text(), 'something else entirely');
  await files.write({ ballots: { rows: [row('b1', 'one'), row('b2', 'two')], added: [row('b2', 'two')] } });
  assert.equal(text(), 'id,text,status\nb1,one,active\nb2,two,active\n');
  assert.deepEqual(readdirSync(dir).sort(), ['ballots.csv', 'ballots.unreadable-20261224-180309.csv']);
  assert.equal(readFileSync(join(dir, 'ballots.unreadable-20261224-180309.csv'), 'utf8'), 'something else entirely');
});

test('other encodings are understood: UTF-16 and the old Western one', async (t) => {
  const { files, path, text } = make(t);
  await files.changed();
  writeFileSync(path, Buffer.from('\ufeffid\ttext\tstatus\r\nb1\tZoë\tactive\r\n', 'utf16le'));
  assert.deepEqual((await files.changed()).ballots, [row('b1', 'Zoë')]);
  writeFileSync(path, Buffer.from('id;text;status\r\nb1;Zo\xeb est l\xe0;active\r\n', 'latin1'));
  const { ballots } = await files.changed();
  assert.deepEqual(ballots, [row('b1', 'Zoë est là')]);
  await files.write({ ballots: { rows: [...ballots, row('b2', 'ਜੀ')], added: [row('b2', 'ਜੀ')] } });
  assert.equal(text(), 'id;text;status\r\nb1;Zoë est là;active\r\nb2;ਜੀ;active\r\n', 'from then on in UTF-8');
});

test('a link to a file stays a link, and a file keeps the rights it was given', async (t) => {
  const { files, dir, path } = make(t),
    real = join(dir, 'else', 'real.csv');
  mkdirSync(join(dir, 'else'));
  writeFileSync(real, 'id,text,status\nb1,one,active\n');
  chmodSync(real, 0o640);
  symlinkSync(real, path);
  await files.changed();
  await files.write({ ballots: { rows: [] } });
  assert.ok(lstatSync(path).isSymbolicLink());
  assert.equal(readFileSync(path, 'utf8'), 'id,text,status\n');
  assert.equal(rights(path), 0o640);
});

test('a secret file is for the keeper alone, whatever rights a spreadsheet has saved it with', async (t) => {
  const { files, path } = make(t, 'id,text,status\nb1,one,active\n', { table: { secret: true } }),
    save = (text) => {
      writeFileSync(path, text);
      chmodSync(path, 0o644);
    };
  save('id,text,status\nb1,one,active\n');
  const { ballots } = await files.changed();
  assert.equal(rights(path), 0o600, 'as soon as it is read');
  assert.deepEqual(await files.changed(), {}, 'which is no news');
  save('id,text,status\nb1,uno,active\n');
  await files.changed();
  chmodSync(path, 0o644);
  await files.write({ ballots: { rows: ballots } });
  assert.equal(rights(path), 0o600, 'and as soon as it is written');
});

test('who only reads leaves nothing in the folder, and changes no rights', async (t) => {
  const { files, dir, path } = make(t, 'id,text,status\nb1,one,active\n', { table: { secret: true }, reader: true });
  chmodSync(path, 0o644);
  let most = 0;
  const watch = setInterval(() => {
    most = Math.max(most, readdirSync(dir).length);
  }, 0);
  assert.deepEqual((await files.changed()).ballots, [row('b1', 'one')]);
  clearInterval(watch);
  assert.deepEqual(readdirSync(dir), ['ballots.csv']);
  assert.ok(most <= 1, 'not even a lock');
  assert.equal(rights(path), 0o644);
});
