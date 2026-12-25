// CSV as spreadsheets and people write it (RFC 4180, read generously).
//
//   readCsv(text)              -> { columns, rows, broken, slip, comma, eol, bom, ended }   rows are objects; throws Unreadable
//   writeRows(rows, shape)     -> text for some rows, in the shape of the file they go to
//   writeCsv(rows, shape)      -> the whole file, header first
//
// Safe cells: a value that starts with = + - or @ would run as a formula in a spreadsheet. It is written with a single
// quote in front, which is taken off again when it is read. A value that itself starts with such a quote gets one more,
// so every value comes back exactly as it was. The same goes for what follows a comma, a semicolon, a tab or a line break
// inside a value: a spreadsheet that parts its cells with another of these begins a new cell there, whatever quotes we write.

export class Unreadable extends Error {}

// The full-width signs and some hyphens are here because a spreadsheet that saves in the old Western encoding turns them into the plain ones.
const SIGNS = '=+\\-@＝＋－＠‐‑‒―−',
  CUT = '([,;，；\\t\\r\\n])',
  RISKY = new RegExp(`^[${SIGNS}\\t\\r]`),
  GUARDED = new RegExp(`^'[${SIGNS}'\\t\\r]`),
  RISKY_INSIDE = new RegExp(`${CUT}(?=["＂]*[${SIGNS}'])`, 'g'),
  GUARDED_INSIDE = new RegExp(`${CUT}'(?=["＂]*[${SIGNS}'])`, 'g');
export const protect = (value) => (RISKY.test(value) || GUARDED.test(value) ? "'" : '') + value.replace(RISKY_INSIDE, "$1'");
export const unprotect = (cell) => (GUARDED.test(cell) ? cell.slice(1) : cell).replace(GUARDED_INSIDE, '$1');

/** The shape of a new file. */
export const fresh = (columns) => ({ columns: [...columns], comma: ',', eol: '\n', bom: false, ended: true });

/** Column names as somebody may have retyped them: " First Name" is first_name. */
const columnName = (s) =>
  s
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');

/** The separator is the one the header uses most: a comma, or the semicolon or tab of a spreadsheet in another language. */
function findComma(text) {
  const count = { ',': 0, ';': 0, '\t': 0 };
  let quoted = false;
  for (const c of text) {
    if (c === '"') quoted = !quoted;
    else if (!quoted && (c === '\n' || c === '\r')) {
      if (count[','] + count[';'] + count['\t']) break;
    } else if (!quoted && c in count) count[c]++;
  }
  return Object.keys(count).reduce((a, b) => (count[b] > count[a] ? b : a));
}

const LONGEST = 20000; // a quoted cell that goes on longer than this, over the beginnings of our own rows, was never closed

/**
 * Splits the text into records: { cells, from, to, line, slip }. A quote somebody typed and never closed, or closed in the
 * middle of a value ("Peace" for all), is taken as an ordinary character, and `slip` says so. The same goes for a quote that
 * has swallowed the beginnings of other rows, which `opens` knows, if the record does not fit under the header. In a record
 * that fits they are what somebody has written, and nobody can write a row into the file that way.
 */
function records(text, comma, opens) {
  const out = [];
  let row = [],
    cell = '',
    quoted = false,
    closed = false,
    line = 1,
    start = 0,
    begun = 1,
    slip = '',
    quote = null,
    eaten = null,
    again = 0;
  const endCell = () => {
    row.push(cell);
    cell = '';
    closed = false;
  };
  // no blank lines, and no rows a spreadsheet emptied
  const endRow = (to) => {
    endCell();
    if (row.some((x) => x.trim() !== '')) out.push({ cells: row, from: start, to, line: begun, slip });
    row = [];
    slip = '';
    eaten = null;
  };
  for (let i = 0; i <= text.length; i++) {
    const c = text[i],
      end = c === undefined || c === '\n' || c === '\r'; // undefined after the last character
    const wrong = quoted
      ? (c === undefined || (eaten === quote && i - quote.at > LONGEST)) && quote
      : closed && !end && c !== comma && !/\s/.test(c)
        ? quote
        : end && eaten && row.length + 1 !== out[0]?.cells.length && eaten;
    if (wrong) {
      // back to that quote
      slip ||=
        closed && wrong === quote ? `line ${line} goes on after a closing quote` : `the quote opened in line ${wrong.line} is never closed`;
      if ((again += i - wrong.at) > 30 * text.length + 1e6) throw new Unreadable(slip); // reading it would take for ever
      i = wrong.at;
      line = wrong.line;
      row.length = wrong.cells;
      cell = '"';
      quoted = closed = false;
      eaten = null;
    } else if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          quoted = false;
          closed = true;
        }
      } else {
        if (c === '\n') {
          line++;
          if (!eaten && opens?.test(text.slice(i + 1, i + 90))) eaten = quote;
        }
        cell += c;
      }
    } else if (c === undefined) {
      if (cell !== '' || row.length || closed) endRow(i);
    } else if (c === '"' && !closed && cell.trim() === '') {
      // a space before the quote is a slip too
      cell = '';
      quoted = true;
      quote = { at: i, line, cells: row.length };
    } else if (c === comma) endCell();
    else if (end) {
      endRow(i);
      if (c === '\r' && text[i + 1] === '\n') i++;
      line++;
      start = i + 1;
      begun = line;
    } else if (!closed) cell += c;
  }
  return out;
}

/**
 * Reads a file. `needs` are the columns it must have, in any order; others are kept as they are. `wide` is the column
 * whose text may hold commas: if a row typed by hand forgot the quotes, the surplus cells belong there, provided the row
 * then `fits` better than without its last, empty cells. A row that a misplaced quote has torn costs its neighbours nothing:
 * it goes to `broken`, as { line, why, from, text }, together with what follows until a row is whole again.
 */
export function readCsv(text, { needs = [], wide = '', fits = () => true, opens } = {}) {
  const bom = text.startsWith('\ufeff');
  if (bom) text = text.slice(1);
  if (text.includes('\0')) throw new Unreadable('it is not a text file');
  let comma = text.match(/^sep=(.)\r?\n/i)?.[1]; //  a hint some spreadsheets leave in the first line
  if (comma) text = text.slice(text.indexOf('\n') + 1);
  else comma = findComma(text);
  const [head, ...others] = records(text, comma, opens);
  if (!head) throw new Unreadable('it is empty, not even the header is left');
  const columns = head.cells.map(columnName),
    missing = needs.filter((n) => !columns.includes(n)),
    twice = columns.find((n, i) => n && columns.indexOf(n) < i);
  if (missing.length) throw new Unreadable(`the header has no column ${missing.join(', ')}`);
  if (twice) throw new Unreadable(`the header has the column ${twice} twice`);
  const used = (i) => others.some(({ cells }) => cells.length <= head.cells.length && cells[i]?.trim()); // notes beside the table, in a column without a name
  while (columns.at(-1) === '' && !used(columns.length - 1)) columns.pop();
  columns.forEach((n, i) => {
    if (!n) columns[i] = `column_${i + 1}`;
  });
  const at = columns.indexOf(wide),
    rows = [],
    broken = [];
  const toRow = (cells) => Object.fromEntries(columns.map((name, i) => [name, unprotect((cells[i] ?? '').replace(/\r\n?/g, '\n'))]));
  let { slip } = head,
    torn = null;
  for (const { cells, from, to, line, slip: why } of others) {
    let plain = cells.length,
      row = null;
    while (plain > columns.length && cells[plain - 1].trim() === '') plain--;
    for (let n = plain; at >= 0 && !row && n <= cells.length; n++) {
      // try with none, one, two ... of the empty cells at the end
      const extra = Math.max(0, n - columns.length),
        tried = toRow([...cells.slice(0, at), cells.slice(at, at + extra + 1).join(comma), ...cells.slice(at + extra + 1, n)]);
      if (fits(tried)) row = tried;
    }
    const whole = row !== null || (at < 0 && plain === columns.length),
      ours = () => !why && opens?.test(text.slice(from, from + 90));
    if (whole || !(why || torn) || ours()) {
      // a row typed by hand may be short, but not after a slip
      rows.push(row ?? toRow(cells));
      slip ||= why;
      torn = null;
    } else if (torn) torn.text = text.slice(torn.from, to);
    else broken.push((torn = { line, why, from, text: text.slice(from, to) }));
  }
  return { columns, rows, broken, slip, comma, bom, eol: /\r\n/.test(text.slice(0, 4000)) ? '\r\n' : '\n', ended: /[\r\n]$/.test(text) };
}

const quote = (value) => {
  const v = protect(String(value ?? ''));
  return /[",;\t\r\n]|^\s|\s$/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
};

export const writeRows = (rows, { columns, comma, eol }) => rows.map((r) => columns.map((c) => quote(r[c])).join(comma) + eol).join('');
export const writeCsv = (rows, shape) => (shape.bom ? '\ufeff' : '') + shape.columns.join(shape.comma) + shape.eol + writeRows(rows, shape);
