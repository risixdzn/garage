// A table written as text, the way spreadsheets save it (CSV) and copy it
// (cells separated by tabs): rows of cells, nothing more.

/** What may separate the cells of a row. Brazilian Excel saves CSV with ";", because "," is its decimal mark. */
export const DELIMITERS = ["\t", ";", ","] as const;
export type Delimiter = (typeof DELIMITERS)[number];

/**
 * Spreadsheets run a cell that starts with one of these as a formula, so a name
 * like "-2° camber" or "+ 5 whp" would show up as an error there.
 */
const FORMULA_START = /^[=+\-@]/;

/** How many rows from the top are looked at to tell the delimiter. */
const SAMPLE_ROWS = 10;

/**
 * The delimiter a table uses. A real delimiter is in every row, the first one
 * included, so it is the one that is in the first row and in most of the
 * first ten, outside quoted cells; a tie goes to the tab and then to ";" (a
 * Brazilian sheet has commas in every number). Anything less is a comma in a
 * name: a table with a single column has no delimiter, and the answer is
 * then the tab, which splits nothing.
 */
export function detectDelimiter(text: string): Delimiter {
  const rowsWith = new Map<string, number>();
  let inFirstRow = new Set<string>();
  let inRow = new Set<string>();
  let rowHasText = false;
  let sampled = 0;
  let quoted = false;
  let atCellStart = true;
  const endRow = () => {
    if (!rowHasText) return; // an empty line says nothing
    for (const delimiter of inRow) rowsWith.set(delimiter, (rowsWith.get(delimiter) || 0) + 1);
    if (sampled === 0) inFirstRow = inRow;
    inRow = new Set();
    rowHasText = false;
    sampled++;
  };
  for (let i = 0; i < text.length && sampled < SAMPLE_ROWS; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') i++;
      else if (char === '"') quoted = false;
    } else if (char === "\n" || char === "\r") {
      endRow();
      atCellStart = true;
    } else {
      rowHasText = true;
      // as in parseTable: a quote opens a quoted cell only at the start of one
      quoted = char === '"' && atCellStart;
      atCellStart = DELIMITERS.some((delimiter) => delimiter === char);
      if (atCellStart) inRow.add(char);
    }
  }
  endRow();
  let best: Delimiter = DELIMITERS[0];
  for (const delimiter of DELIMITERS) {
    const rows = rowsWith.get(delimiter) || 0;
    if (inFirstRow.has(delimiter) && rows * 2 > sampled && rows > (rowsWith.get(best) || 0)) best = delimiter;
  }
  return best;
}

/**
 * The rows of a table written as text, split at `delimiter` (the one
 * `detectDelimiter` finds, unless said). A cell in double quotes may hold the
 * delimiter, line breaks, and "" for a quote; a quote anywhere else in a cell
 * (17" wheels) is just a quote. Empty rows are kept, so a row's position is
 * its row number in the spreadsheet.
 */
export function parseTable(text: string, delimiter?: Delimiter): string[][] {
  const source = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const splitAt = delimiter || detectDelimiter(source);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const endCell = () => {
    row.push(plainCell(cell));
    cell = "";
  };
  const endRow = () => {
    endCell();
    rows.push(row);
    row = [];
  };
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (quoted) {
      if (char !== '"') cell += char;
      else if (source[i + 1] === '"') cell += source[++i];
      else quoted = false;
    } else if (char === '"' && cell === "") quoted = true;
    else if (char === splitAt) endCell();
    else if (char === "\n") endRow();
    else cell += char;
  }
  // the last row, unless the text ended with a line break
  if (cell !== "" || row.length > 0) endRow();
  return rows;
}

/** Rows as text with `delimiter` between the cells; a cell that needs quotes gets them. */
export function formatTable(rows: readonly (readonly string[])[], delimiter: Delimiter): string {
  const needsQuotes = new RegExp(`["\\r\\n${delimiter}]|^\\s|\\s$`);
  const write = (cell: string) => {
    const safe = FORMULA_START.test(cell) ? "'" + cell : cell;
    return needsQuotes.test(safe) ? '"' + safe.replace(/"/g, '""') + '"' : safe;
  };
  return rows.map((row) => row.map(write).join(delimiter) + "\r\n").join("");
}

/** A cell as it was meant: without the apostrophe `formatTable` puts in front of what a spreadsheet would take for a formula. */
function plainCell(cell: string): string {
  return cell.startsWith("'") && FORMULA_START.test(cell.slice(1)) ? cell.slice(1) : cell;
}
