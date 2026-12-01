import { describe, expect, it } from "vitest";
import { detectDelimiter, formatTable, parseTable } from "./csv";

describe("tables as text", () => {
  it("reads commas, semicolons and tabs, whichever the first row uses", () => {
    expect(parseTable("a,b,c\n1,2,3\n")).toEqual([
      ["a", "b", "c"],
      ["1", "2", "3"],
    ]);
    // Brazilian Excel: semicolons between cells, commas inside the numbers
    expect(parseTable("Modificação;Valor\r\nRodas;1.200,50\r\n")).toEqual([
      ["Modificação", "Valor"],
      ["Rodas", "1.200,50"],
    ]);
    // cells copied from a spreadsheet
    expect(parseTable("Name\tNotes\nWheels\tlight, strong; cheap")).toEqual([
      ["Name", "Notes"],
      ["Wheels", "light, strong; cheap"],
    ]);
  });

  it("tells the delimiter from what most rows have, not from a stray comma", () => {
    expect(detectDelimiter('"a;b;c;d",x,y\n')).toBe(","); // what is inside quotes doesn't count
    // the delimiter is in the first row and in most rows; a heading a spreadsheet saved has it too
    expect(detectDelimiter('"Parts, as of March";\n;\nname;price\nWheels;1,5\nTires;2\n')).toBe(";");
    expect(detectDelimiter("name,notes\nWheels,light; strong; cheap\nTires,\n")).toBe(",");
    // Brazilian numbers put a comma in every row: a tie goes to the semicolon or the tab
    expect(detectDelimiter("Modificação;Valor, R$\nRodas;1,5\nPneus;2,5")).toBe(";");
    expect(detectDelimiter("Nome\tValor, R$\nA\t10,5\nB\t1,5")).toBe("\t");
    // a quote in the middle of a cell is just a quote, as when reading
    expect(detectDelimiter('Nome;Rodas 17";Valor\nA;b;1,5\nB;"c, d, e, f";2,5')).toBe(";");
    // one column: its title has no delimiter, so nothing is split, whatever the names contain
    expect(parseTable("Peça\nRodas aro 17, pretas\nMolas, dianteiras\nFiltro; esportivo")).toEqual([
      ["Peça"],
      ["Rodas aro 17, pretas"],
      ["Molas, dianteiras"],
      ["Filtro; esportivo"],
    ]);
    // and a comma in the title alone doesn't make a table of it
    expect(detectDelimiter("Peça, com marca\nRodas\nMolas\nBarra")).toBe("\t");
    expect(detectDelimiter("")).toBe("\t");
  });

  it("reads what Excel writes when the first title itself needs quotes", () => {
    // the mark at the start of the file must not hide that the first cell is quoted
    expect(parseTable('\uFEFF"Peça; modelo";Valor\r\n"Rodas ""leves""; 17";1,5\r\n')).toEqual([
      ["Peça; modelo", "Valor"],
      ['Rodas "leves"; 17', "1,5"],
    ]);
    expect(detectDelimiter('nome,"a;b;""c;d"";e"\nx,"1;2"\n')).toBe(",");
  });

  it("reads line ends of every kind", () => {
    expect(parseTable("a;b\rc;d\r\ne;f\ng;h")).toEqual([
      ["a", "b"],
      ["c", "d"],
      ["e", "f"],
      ["g", "h"],
    ]);
  });

  it("reads quoted cells with delimiters, quotes and line breaks inside", () => {
    const text = 'name,notes\n"Wheels, 17""","first line\nsecond ""line"""\nPlain 17" wheels,ok\n';
    expect(parseTable(text)).toEqual([
      ["name", "notes"],
      ['Wheels, 17"', 'first line\nsecond "line"'],
      ['Plain 17" wheels', "ok"],
    ]);
  });

  it("keeps empty rows and cells in place, and ignores the mark Excel puts at the start of a file", () => {
    expect(parseTable("\uFEFFa;b\n\n;x\n")).toEqual([["a", "b"], [""], ["", "x"]]);
    expect(parseTable("")).toEqual([]);
    expect(parseTable("a;b")).toEqual([["a", "b"]]); // no line break at the end
    expect(parseTable("a;b\n1;")).toEqual([
      ["a", "b"],
      ["1", ""],
    ]);
  });

  it("does not choke on a quote that is never closed: the rest of the text is that one cell", () => {
    expect(parseTable('a,b\nc,d\ne,"never closed,1\n2,3')).toEqual([
      ["a", "b"],
      ["c", "d"],
      ["e", "never closed,1\n2,3"],
    ]);
  });

  it("writes what it can read back, quoting only where needed", () => {
    const rows = [
      ["name", "notes", "amount"],
      ['Wheels; 17"', "two\nlines", "1200,5"],
      [" padded ", "", "0"],
    ];
    const text = formatTable(rows, ";");
    expect(text).toBe('name;notes;amount\r\n"Wheels; 17""";"two\nlines";1200,5\r\n" padded ";;0\r\n');
    expect(parseTable(text)).toEqual(rows);
    expect(parseTable(formatTable(rows, ","))).toEqual(rows);
    expect(parseTable(formatTable(rows, "\t"))).toEqual(rows);
  });

  it("keeps a spreadsheet from running a cell as a formula, and reads it back as it was", () => {
    const rows = [["name"], ["-2° camber plates"], ["=SUM(A1:A9)"], ["+5 whp"], ["@home"], ["'quoted'"]];
    const text = formatTable(rows, ",");
    expect(text).toBe("name\r\n'-2° camber plates\r\n'=SUM(A1:A9)\r\n'+5 whp\r\n'@home\r\n'quoted'\r\n");
    expect(parseTable(text)).toEqual(rows);
  });
});
