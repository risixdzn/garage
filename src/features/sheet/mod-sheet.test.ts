import { describe, expect, it } from "vitest";
import type { Mod } from "@/domain/mod";
import { nameKey, namesByKind } from "@/domain/terms";
import { LANGUAGES } from "@/i18n/languages";
import { formatTable } from "@/lib/csv";
import {
  SHEET_COLUMNS,
  groupProblems,
  lineRanges,
  planImport,
  readSheetText,
  writeSheet,
  type SheetReading,
  type SheetRow,
} from "./mod-sheet";
import { sheetWords } from "./sheet-words";

const NONE = namesByKind([]);
const pt = sheetWords("pt-BR");
const en = sheetWords("en-US");

/** Reads a sheet that is expected to be usable as a whole, with the app in the language of `locale`. */
function read(text: string, locale = "pt-BR", names = NONE): SheetReading {
  const result = readSheetText(text, locale === "pt-BR" ? pt : en, names);
  if (!result.ok) throw new Error("unreadable: " + result.error.key);
  return result.value;
}
const failure = (text: string) => {
  const result = readSheetText(text, pt, NONE);
  return result.ok ? undefined : result.error;
};

const mod = (id: number, fields: Partial<Mod>): Mod => ({
  id,
  carId: 1,
  name: "m" + id,
  brand: "",
  category: "",
  priority: "medium",
  status: "planned",
  dates: {},
  expenses: [],
  notes: "",
  links: [],
  dependsOn: [],
  createdAt: id,
  updatedAt: id,
  ...fields,
});

describe("reading a sheet of modifications", () => {
  it("reads every column of a sheet saved by a Brazilian Excel", () => {
    const text = [
      "Modificação;Marca;Categoria;Prioridade;Etapa;Planejado em;Comprado em;Instalado em;Gasto 1;Valor 1;Gasto 2;Valor 2;Link 1;Nome do link 1;Precisa de;Anotações",
      'Coilovers;BC Racing;Suspensão;Alta;Instalado;10/01/2026;20/01/2026;05/02/2026;Peça;R$ 5.400,00;Mão de obra;600;loja.exemplo.com/coilovers;Loja;;"Altura: 5 cm; rígido"',
      'Rodas aro 17;Enkei;Rodas e pneus;;;;;;Peça;4000;;;;;"Pneus 205/45 R17; Coilovers";',
    ].join("\r\n");
    const { rows, problems, ignored } = read(text);
    expect(problems).toEqual([]);
    expect(ignored).toEqual([]);
    expect(rows).toEqual([
      {
        line: 2,
        draft: {
          name: "Coilovers",
          brand: "BC Racing",
          category: "Suspensão",
          priority: "high",
          status: "installed",
          dates: { planned: "2026-01-10", bought: "2026-01-20", installed: "2026-02-05" },
          expenses: [
            { label: "Peça", amount: 5400 },
            { label: "Mão de obra", amount: 600 },
          ],
          notes: "Altura: 5 cm; rígido",
          links: [{ url: "https://loja.exemplo.com/coilovers", label: "Loja" }],
          dependsOn: [],
        },
        needs: [],
      },
      {
        line: 3,
        draft: {
          name: "Rodas aro 17",
          brand: "Enkei",
          category: "Rodas e pneus",
          priority: "medium",
          status: "planned",
          dates: {},
          expenses: [{ label: "Peça", amount: 4000 }],
          notes: "",
          links: [],
          dependsOn: [],
        },
        needs: ["Pneus 205/45 R17", "Coilovers"],
      },
    ]);
  });

  it("makes do with the columns a simple sheet has, under the names people give them", () => {
    const { rows, ignored } = read(
      "peça\tPREÇO\tsite\tLoja\tComprei?\n  Downpipe \t1.800,50\thttps://a.example/dp\tZé\tsim\nFiltro\t R$ -   \t\t\t\n",
    );
    expect(ignored).toEqual(["Loja", "Comprei?"]); // a shop is not a link's name: said, not guessed
    expect(rows.map((row) => row.draft)).toMatchObject([
      { name: "Downpipe", expenses: [{ label: "", amount: 1800.5 }], links: [{ url: "https://a.example/dp", label: "" }] },
      { name: "Filtro", expenses: [], links: [], status: "planned", priority: "medium" },
    ]);
  });

  it("takes a dash for zero, as the accounting format of a spreadsheet shows it, and a name on two lines for one name", () => {
    const { rows, problems } = read('Nome;Gasto 1;Valor 1;Gasto 2;Valor 2\n"Kit de\n  freio";Peça;100;Frete; R$ -   \nMolas;;-;;\n');
    expect(problems).toEqual([]);
    expect(rows.map((row) => [row.draft.name, row.draft.expenses])).toEqual([
      [
        "Kit de freio",
        [
          { label: "Peça", amount: 100 },
          { label: "Frete", amount: 0 },
        ],
      ],
      ["Molas", []],
    ]);
  });

  it("reads titles and words of the other language", () => {
    const text = "Modification,Step,Priority,Installed on,Amount\nExhaust,Bought,LOW,,450.50\nIntake,done,Urgent,03/15/2026,\n";
    expect(read(text).rows.map((row) => row.draft)).toMatchObject([
      { name: "Exhaust", status: "bought", priority: "low", expenses: [{ label: "", amount: 450.5 }] },
      { name: "Intake", status: "installed", priority: "high", dates: { installed: "2026-03-15" } }, // 15 can only be the day
    ]);
  });

  it("takes the step from the dates when it isn't said, and refuses a date for a step that is said not to be reached", () => {
    const text =
      "Nome;Etapa;Planejado;Comprado;Instalado\nA;;01/02/2026;03/02/2026;\nB;;;;04/02/2026\nC;planejada;01/02/2026;;04/02/2026\nD;;;;\nE;comprado;01/02/2026;;\n";
    const { rows, problems } = read(text);
    expect(rows.map((row) => [row.draft.name, row.draft.status, row.draft.dates])).toEqual([
      ["A", "bought", { planned: "2026-02-01", bought: "2026-02-03" }],
      ["B", "installed", { installed: "2026-02-04" }],
      ["D", "planned", {}],
      ["E", "bought", { planned: "2026-02-01" }], // a step may be reached without a known date
    ]);
    expect(problems).toEqual([
      { line: 4, problem: { key: "sheet.problems.dateAhead", values: { step: "planejada", column: "Instalado" } } },
    ]);
  });

  it("reads 03/04 and 1.250 the way the app's language does, whatever language the titles are in", () => {
    const read1 = (text: string, locale: string) => {
      const [{ draft }] = read(text, locale).rows;
      return [draft.dates.bought, draft.expenses[0].amount];
    };
    // a Brazilian sheet with English titles is still full of Brazilian numbers
    expect(read1("Part;Bought;Price\nm;03/04/2026;1.250", "pt-BR")).toEqual(["2026-04-03", 1250]);
    expect(read1("Nome,Comprado em,Valor\nm,03/04/2026,1.250", "en-US")).toEqual(["2026-03-04", 1.25]);
  });

  it("reads a sheet the app wrote in the other language that language's way", () => {
    const read1 = (text: string, locale: string) => {
      const [{ draft }] = read(text, locale).rows;
      return [draft.dates.bought, draft.expenses[0].amount];
    };
    // only the app titles the name column "Modificação" or "Modification"
    expect(read1("Modificação;Comprado em;Valor 1\nm;03/04/2026;1.250", "en-US")).toEqual(["2026-04-03", 1250]);
    expect(read1("Modification,Bought on,Amount 1\nm,03/04/2026,1.250", "pt-BR")).toEqual(["2026-03-04", 1.25]);
  });

  it("lets the dates themselves settle their order when one of them can only be read one way", () => {
    const bought = (dates: string[]) =>
      read("Nome;Comprado em\n" + dates.map((date, i) => `m${i};${date}`).join("\n")).rows.map((row) => row.draft.dates.bought);
    expect(bought(["03/04/2026", "12/25/2026"])).toEqual(["2026-03-04", "2026-12-25"]);
    expect(bought(["2026-04-03", "3.4.26"])).toEqual(["2026-04-03", "2026-04-03"]);
  });

  it("takes the names of what a modification needs apart at “;”, “|” or a line break", () => {
    const text = 'Nome,Precisa de\nRodas,"Pneus; Cubos | Alinhamento\n ;Espaçadores"\n';
    expect(read(text).rows[0].needs).toEqual(["Pneus", "Cubos", "Alinhamento", "Espaçadores"]);
  });

  it("numbers expenses and links by their column titles, whatever their order", () => {
    const text = "Valor 2;Gasto 2;Nome;Valor;Link 3;Link\n80;Frete;Molas;900;b.example/x;a.example/y\n;;Barra;;;\n";
    expect(read(text).rows.map((row) => row.draft)).toMatchObject([
      {
        name: "Molas",
        expenses: [
          { label: "", amount: 900 },
          { label: "Frete", amount: 80 },
        ],
        links: [
          { url: "https://a.example/y", label: "" },
          { url: "https://b.example/x", label: "" },
        ],
      },
      { name: "Barra", expenses: [], links: [] },
    ]);
  });

  it("writes names that are already on a list the way the list spells them", () => {
    const names = { ...NONE, brand: ["Eibach"], category: ["Suspensão"], expenseLabel: ["Peça"], linkLabel: ["Loja do Zé"] };
    const text = "Nome;Marca;Categoria;Gasto 1;Valor 1;Link 1;Nome do link 1\nMolas;EIBACH;suspensao;peca;900;a.example;loja do ze\n";
    expect(read(text, "pt-BR", names).rows[0].draft).toMatchObject({
      brand: "Eibach",
      category: "Suspensão",
      expenses: [{ label: "Peça", amount: 900 }],
      links: [{ label: "Loja do Zé" }],
    });
  });

  it("spells a name that comes back in a later row the way the sheet first wrote it", () => {
    const text = [
      "Nome;Marca;Categoria;Gasto 1;Valor 1",
      "A;zeta parts;Kit big brake;Taxa alfândega;10",
      "B;Zeta Parts;KIT BIG BRAKE;taxa alfandega;20",
      ";ZETA;;;", // a row without a name teaches nothing
      "C;ZETA PARTS;kit big brake;TAXA ALFÂNDEGA;30",
    ].join("\n");
    const drafts = read(text).rows.map((row) => [row.draft.brand, row.draft.category, row.draft.expenses[0].label]);
    expect(drafts).toEqual(Array(3).fill(["zeta parts", "Kit big brake", "Taxa alfândega"]));
    // the lists the caller passed are left as they were
    const names = { ...NONE, brand: ["Zeta Parts"] };
    expect(read(text, "pt-BR", names).rows[0].draft.brand).toBe("Zeta Parts");
    expect(names.brand).toEqual(["Zeta Parts"]);
  });

  it("says what is wrong with a row, by its number in the spreadsheet, and reads the others", () => {
    const text = [
      "Modificação;Prioridade;Etapa;Comprado em;Gasto 1;Valor 1;Link 1",
      ";alta;;;;;", // 2: no name
      "", // 3: an empty row in the middle
      "Ok;;;;;;",
      "P;altíssima;;;;;",
      "S;;talvez;;;;",
      "D;;;31/02/2026;;;",
      "A;;;;Peça;mil;",
      "N;;;;Pintura;;",
      "L;;;;;;não é link",
      "Menos;;;;;-5;",
      "Erro;;;;;#DIV/0!;",
      "Negativo;;;;;R$ (50,00);",
      "TOTAL;;;;;1.234,56;",
      "Vezes;;;;;3x;",
      "Total (R$):;;;;;1.234,56;",
    ].join("\n");
    const { rows, problems } = read(text);
    expect(rows.map((row) => [row.line, row.draft.name])).toEqual([[4, "Ok"]]);
    expect(problems).toEqual([
      { line: 2, problem: { key: "sheet.problems.needName", values: { column: "Modificação" } } },
      { line: 5, problem: { key: "sheet.problems.badPriority", values: { typed: "altíssima", choices: "Baixa, Média, Alta" } } },
      { line: 6, problem: { key: "sheet.problems.badStatus", values: { typed: "talvez", choices: "Planejado, Comprado, Instalado" } } },
      {
        line: 7,
        problem: { key: "sheet.problems.badDate", values: { typed: "31/02/2026", column: "Comprado em", example: "15/03/2026" } },
      },
      { line: 8, problem: { key: "sheet.problems.badAmount", values: { typed: "mil", column: "Valor 1" } } },
      { line: 9, problem: { key: "sheet.problems.needAmount", values: { label: "Pintura" } } },
      { line: 10, problem: { key: "sheet.problems.badLink", values: { typed: "não é link" } } },
      { line: 11, problem: { key: "sheet.problems.badAmount", values: { typed: "-5", column: "Valor 1" } } },
      // what a spreadsheet shows for a broken formula or a negative is not an amount either
      { line: 12, problem: { key: "sheet.problems.badAmount", values: { typed: "#DIV/0!", column: "Valor 1" } } },
      { line: 13, problem: { key: "sheet.problems.badAmount", values: { typed: "R$ (50,00)", column: "Valor 1" } } },
      // and the row that adds the sheet up is not a modification
      { line: 14, problem: { key: "sheet.problems.totalRow", values: { name: "TOTAL" } } },
      // a note with a number in it is not money
      { line: 15, problem: { key: "sheet.problems.badAmount", values: { typed: "3x", column: "Valor 1" } } },
      { line: 16, problem: { key: "sheet.problems.totalRow", values: { name: "Total (R$):" } } },
    ]);
  });

  it("gathers the rows that share a problem, in the order the problems come up", () => {
    const { problems } = read("Nome;Etapa\nA;a caminhar\nB;\nC;talvez\nD;a caminhar\n;x\nE;A  Caminhar\n");
    expect(groupProblems(problems).map((group) => [group.lines, group.problem.key, group.problem.values?.typed])).toEqual([
      [[2, 5], "sheet.problems.badStatus", "a caminhar"],
      [[4], "sheet.problems.badStatus", "talvez"],
      [[6], "sheet.problems.needName", undefined],
      [[7], "sheet.problems.badStatus", "A  Caminhar"], // as typed: another thing to look for in the sheet
    ]);
    expect(groupProblems([])).toEqual([]);
    const twice = { line: 2, problem: { key: "sheet.problems.needNotFound" as const, values: { name: "Cubos" } } };
    expect(groupProblems([twice, twice]).map((group) => group.lines)).toEqual([[2]]);
  });

  it("writes row numbers the short way: a run as a range", () => {
    expect(lineRanges([2, 3, 4, 5, 9, 11, 12])).toBe("2–5, 9, 11–12");
    expect(lineRanges([7])).toBe("7");
    expect(lineRanges([])).toBe("");
  });

  it("says so when a row has text past the last title instead of dropping it", () => {
    // one column of names, pasted: the comma in a name is not a delimiter…
    expect(read("Nome\nRodas, aro 17\nFiltro, esportivo\n").rows.map((row) => row.draft.name)).toEqual([
      "Rodas, aro 17",
      "Filtro, esportivo",
    ]);
    // …but in a real table an unquoted delimiter splits the cell, and the row no longer fits its titles
    const { rows, problems } = read("Nome;Marca\nRodas; aro 17;Enkei\nFiltro;K&N\nMolas;Eibach;;\n");
    expect(rows.map((row) => row.draft.name)).toEqual(["Filtro", "Molas"]);
    expect(problems).toEqual([{ line: 2, problem: { key: "sheet.problems.extraCells" } }]);
  });

  it("splits the text the way that makes a row of titles it knows", () => {
    // the sheet's name alone on the first line, as some programs write it: no delimiter there, but the titles have it
    expect(
      read("Projeto Golf\n\nNome;Valor\nRodas;1,5\nPneus;2\n").rows.map((row) => [row.draft.name, row.draft.expenses[0].amount]),
    ).toEqual([
      ["Rodas", 1.5],
      ["Pneus", 2],
    ]);
    expect(read("Table 1\nName,Price\nWheels,1.5\n", "en-US").rows.map((row) => row.draft.name)).toEqual(["Wheels"]);
    // one column in which every name has a comma: the title has none, and splitting it would find no more titles
    expect(read("Peça\nRodas aro 17, pretas\nMolas, dianteiras\n").rows.map((row) => row.draft.name)).toEqual([
      "Rodas aro 17, pretas",
      "Molas, dianteiras",
    ]);
  });

  it("refuses a table it cannot use at all, saying why", () => {
    expect(failure("")).toEqual({ key: "sheet.problems.empty" });
    expect(failure("\n ; ;\n")).toEqual({ key: "sheet.problems.empty" });
    expect(failure("foo;bar\n1;2\n")).toEqual({ key: "sheet.problems.noTitles", values: { column: "Modificação" } });
    expect(failure("Marca;Valor\nEnkei;10\n")).toEqual({ key: "sheet.problems.noNameColumn", values: { column: "Modificação" } });
    expect(failure("Modificação;Marca\n\n;\n")).toEqual({ key: "sheet.problems.noRows" });
  });

  it("finds the row of titles under a heading, and counts rows as the spreadsheet does", () => {
    const { rows, problems } = read("Projeto Golf;;\nlista de peças;atualizada em 2026;\n\nPeça;Preço;Marca\nMolas;900;Eibach\n;50;\n");
    expect(rows.map((row) => [row.line, row.draft.name, row.draft.brand])).toEqual([[5, "Molas", "Eibach"]]);
    expect(problems).toEqual([{ line: 6, problem: { key: "sheet.problems.needName", values: { column: "Peça" } } }]);
  });

  it("takes the row with the most titles it knows when a heading above the table reads like one", () => {
    const { rows } = read("Item;;\nPeça;Preço\nMolas;900\n");
    expect(rows.map((row) => [row.line, row.draft.name, row.draft.expenses])).toEqual([[3, "Molas", [{ label: "", amount: 900 }]]]);
  });

  it("reads amounts with the currency before or after, and nothing else around them", () => {
    const amounts = (cells: string[]) => {
      const { rows, problems } = read("Nome;Valor\n" + cells.map((cell, i) => `m${i};${cell}`).join("\n"));
      return [rows.map((row) => row.draft.expenses[0].amount), problems.map((each) => each.problem.values?.typed)];
    };
    expect(amounts(["R$ 1.250,50", "R$1250", "1 250,00", "US$ 350,00", "99,90 €", "1250 BRL", "0,5", "R$ 0,00"])).toEqual([
      [1250.5, 1250, 1250, 350, 99.9, 1250, 0.5, 0],
      [],
    ]);
    expect(amounts(["ver 2 lojas", "2 un", "12x de 100", "10 reais", "?"])).toEqual([
      [],
      ["ver 2 lojas", "2 un", "12x de 100", "10 reais", "?"],
    ]);
  });

  it("reads the expected cost of what is past Planned, and leaves it alone on a planned row", () => {
    const text = [
      "Nome;Etapa;Valor;Custo previsto (R$)",
      "Molas;Comprado;1.000;R$ 900,00",
      "Barra;Planejado;350;350", // a plan's price is its expenses
      "Rodas;;;ainda vendo", // planned, as no step or date says otherwise
      "Pneus;Instalado;800;R$ -",
      "Kit;Instalado;;0",
      "Filtro;Comprado;;mil",
    ].join("\n");
    const { rows, problems } = read(text);
    expect(rows.map((row) => [row.draft.name, row.draft.estimate])).toEqual([
      ["Molas", 900],
      ["Barra", undefined],
      ["Rodas", undefined],
      ["Pneus", undefined], // zero is no estimate
      ["Kit", undefined],
    ]);
    expect(problems).toEqual([
      { line: 7, problem: { key: "sheet.problems.badAmount", values: { typed: "mil", column: "Custo previsto (R$)" } } },
    ]);
    expect(read("Modification,Step,Estimate\nExhaust,Bought,1250.5\n", "en-US").rows[0].draft.estimate).toBe(1250.5);
    expect(read("Nome;Etapa;Valor previsto\nMolas;Instalado;1.200\n").rows[0].draft.estimate).toBe(1200);
  });

  it("leaves alone columns whose title could mean something other than the expected cost", () => {
    // a quote still to ask for, a date the part is due, a budget for the whole project: notes, not the estimate
    const text = "Nome;Etapa;Orçamento;Previsto;Orçado;Budget\nMolas;Comprado;pedir em 2 lojas;15/03/2026;sim;1.000\n";
    const { rows, problems, ignored } = read(text);
    expect(problems).toEqual([]);
    expect(ignored).toEqual(["Orçamento", "Previsto", "Orçado", "Budget"]);
    expect(rows[0].draft).toMatchObject({ name: "Molas", status: "bought", estimate: undefined });
  });

  it("takes the first row that looks like titles, not a row of data that happens to use their words", () => {
    // one known title above a row with two cells that are also titles
    const { rows } = read("Peça;Tipo de gasto;Andamento\nCoilovers;Peça;Instalado\nMolas;Mão de obra;Comprado\n");
    expect(rows.map((row) => [row.line, row.draft.name])).toEqual([
      [2, "Coilovers"],
      [3, "Molas"],
    ]);
    // a heading that reads like a title, over titles of which the app knows only the name
    const under = read("Peças;;\nItem;Onde;Quanto\nMolas;loja;900\nRodas;ML;100\n");
    expect(under.rows.map((row) => row.draft.name)).toEqual(["Molas", "Rodas"]);
    expect(under.ignored).toEqual(["Onde", "Quanto"]);
    // a sheet of one column, under a heading
    expect(read("Lista do Golf\nPeça\nRodas\nMolas\n").rows.map((row) => row.draft.name)).toEqual(["Rodas", "Molas"]);
  });

  it("does not take a row of data for the titles when the titles above it name the name column some other way", () => {
    // no price to give the data away; but the row above already has as many known titles
    const text = "Componente;Tipo;Status\nCoilovers;Peça;Instalado\nRodas;Peça;Comprado\nAlinhamento;Serviço;\n";
    expect(failure(text)).toEqual({ key: "sheet.problems.noNameColumn", values: { column: "Modificação" } });
    expect(failure(text.replace(/;/g, "\t"))).toEqual({ key: "sheet.problems.noNameColumn", values: { column: "Modificação" } });
  });

  it("does not take a modification for the titles when the real titles lack the name column", () => {
    // "Peça" and "Instalado" in a row of data read like titles; the row above has more of them
    expect(failure("Fornecedor;Tipo;Status;Preço\nZé;Peça;Instalado;5400\nZé;Serviço;Comprado;600\n")).toEqual({
      key: "sheet.problems.noNameColumn",
      values: { column: "Modificação" },
    });
  });

  it("knows a title with a unit in brackets or a full stop after it, and skips the titles when they come again", () => {
    const text = "Descrição;Preço (R$);Obs.;Dt. compra\nMolas;900;duras;03/04/2026\n\nDescrição;Preço (R$);Obs.;Dt. compra\nBarra;350;;\n";
    const { rows, problems, ignored } = read(text);
    expect(problems).toEqual([]);
    expect(ignored).toEqual([]);
    expect(rows.map((row) => [row.line, row.draft.name, row.draft.notes, row.draft.dates.bought])).toEqual([
      [2, "Molas", "duras", "2026-04-03"],
      [5, "Barra", "", undefined],
    ]);
  });

  it("leaves alone a column whose title is there twice or that cannot be numbered, and rows shorter than the titles", () => {
    const { rows, ignored, untitled } = read("Nome;Marca;Marca;Etapa 2;Anotações\nMolas;Eibach;Outra\n");
    expect(ignored).toEqual(["Marca", "Etapa 2"]);
    expect(untitled).toEqual([]);
    expect(rows[0].draft).toMatchObject({ name: "Molas", brand: "Eibach", notes: "" });
  });

  it("says which columns have text but no title, by their letter in the spreadsheet", () => {
    const { rows, untitled } = read("Nome;;Valor;;\nMolas;rabisco;900;;\nBarra;;;;x\n");
    expect(rows.map((row) => row.draft.name)).toEqual(["Molas", "Barra"]);
    expect(untitled).toEqual(["B", "E"]);
  });

  it("has no title or word that stands for two things, in any language", () => {
    for (const language of LANGUAGES) {
      const words = sheetWords(language);
      const titles = SHEET_COLUMNS.flatMap((column) => [...new Set(words.columns[column].map(nameKey))]);
      expect(titles.filter((title, i) => titles.indexOf(title) !== i)).toEqual([]);
      for (const group of [words.statuses, words.priorities]) {
        const all = Object.values<string[]>(group).flatMap((same) => [...new Set(same.map(nameKey))]);
        expect(all.filter((word, i) => all.indexOf(word) !== i)).toEqual([]);
      }
    }
  });
});

describe("fitting a sheet to a car", () => {
  const row = (line: number, name: string, needs: string[] = []): SheetRow => ({
    line,
    draft: { ...mod(0, { name }), dependsOn: [] },
    needs,
  });
  const onCar = [mod(7, { name: "Coilovers" }), mod(8, { name: "Alinhamento", dependsOn: [7] })];

  it("leaves out rows the car already has by name, so a sheet can be imported again", () => {
    const plan = planImport([row(2, "coilovers"), row(3, "Rodas"), row(4, "ALINHAMENTO ")], onCar);
    expect(plan.existing.map((left) => left.line)).toEqual([2, 4]);
    expect(plan.mods.map((added) => added.draft.name)).toEqual(["Rodas"]);
  });

  it("says which needs of a row that is already on the car were not added, unless the car's has them", () => {
    const plan = planImport(
      [row(2, "Alinhamento", ["coilovers", "Rodas", "Cubos"]), row(3, "Rodas", ["Nada"]), row(4, "Coilovers", ["alinhamento"])],
      onCar,
    );
    expect(plan.mods.map((added) => added.draft.name)).toEqual(["Rodas"]);
    // in the order of the sheet, whichever kind of row they come from
    expect(plan.dropped).toEqual([
      { line: 2, problem: { key: "sheet.problems.needOfExisting", values: { name: "Rodas" } } },
      { line: 2, problem: { key: "sheet.problems.needNotFound", values: { name: "Cubos" } } },
      { line: 3, problem: { key: "sheet.problems.needNotFound", values: { name: "Nada" } } },
      { line: 4, problem: { key: "sheet.problems.needOfExisting", values: { name: "alinhamento" } } },
    ]);
  });

  it("finds a need among the rows before looking on the car, and takes the first row of that name", () => {
    const plan = planImport([row(2, "Suporte", ["Molas"]), row(3, "Molas"), row(4, "molas")], [mod(9, { name: "Outra" })]);
    expect(plan.mods.map((added) => added.needsAdded)).toEqual([[1], [], []]);
    const both = planImport([row(2, "Suporte", ["Coilovers"])], onCar);
    expect(both.mods[0]).toMatchObject({ draft: { dependsOn: [7] }, needsAdded: [] });
  });

  it("links each need by name: to another row, or to a modification on the car", () => {
    const plan = planImport([row(2, "Rodas", ["pneus", "Coilovers", "Pneus"]), row(3, "Pneus"), row(4, "Espaçadores", ["Rodas"])], onCar);
    expect(plan.dropped).toEqual([]);
    expect(plan.mods.map((added) => [added.draft.name, added.draft.dependsOn, added.needsAdded])).toEqual([
      ["Rodas", [7], [1]], // the tires are the second of the batch; named twice, linked once
      ["Pneus", [], []],
      ["Espaçadores", [], [0]],
    ]);
  });

  it("drops a need that is nowhere, that is the row itself, or that would close a loop, and says so", () => {
    const plan = planImport(
      [
        row(2, "Rodas", ["Pneus", "Cubos", "Rodas"]),
        row(3, "Pneus", ["Rodas"]),
        row(4, "Buchas", ["Alinhamento"]),
        row(5, "Barra", ["Buchas"]),
      ],
      // on the car, the coilovers are made to need the bushings-to-be through a modification named like a row
      [...onCar, mod(9, { name: "Molas", dependsOn: [8] })],
    );
    expect(plan.dropped).toEqual([
      { line: 2, problem: { key: "sheet.problems.needNotFound", values: { name: "Cubos" } } },
      { line: 2, problem: { key: "sheet.problems.needNotFound", values: { name: "Rodas" } } },
      { line: 3, problem: { key: "sheet.problems.needLoop", values: { name: "Rodas" } } },
    ]);
    expect(plan.mods.map((added) => [added.draft.dependsOn, added.needsAdded])).toEqual([
      [[], [1]],
      [[], []],
      [[8], []],
      [[], [2]],
    ]);
  });
});

describe("writing a sheet of modifications", () => {
  const tires = mod(2, { name: "Pneus 205/45 R17", brand: "Pirelli", expenses: [{ label: "Peça", amount: 2400.5 }] });
  const wheels = mod(1, {
    name: 'Rodas 17"; leves',
    brand: "Enkei",
    category: "Rodas e pneus",
    priority: "high",
    status: "bought",
    dates: { planned: "2026-01-10", bought: "2026-02-03" },
    expenses: [
      { label: "Peça", amount: 4000 },
      { label: "", amount: 120.75 },
    ],
    estimate: 3800,
    notes: "linha 1\nlinha 2",
    links: [
      { url: "https://loja.exemplo.com/rodas", label: "Loja" },
      { url: "https://forum.exemplo.com/t/1", label: "" },
    ],
    dependsOn: [2, 99],
  });
  const mods = [wheels, tires];

  it("lays them out with titles in the app's language, and dates and amounts as it writes them", () => {
    expect(writeSheet(mods, mods, pt)).toEqual([
      [
        ...["Modificação", "Marca", "Categoria", "Prioridade", "Etapa", "Planejado em", "Comprado em", "Instalado em"],
        ...["Gasto 1", "Valor 1", "Gasto 2", "Valor 2", "Custo previsto"],
        ...["Link 1", "Nome do link 1", "Link 2", "Nome do link 2", "Precisa de", "Anotações"],
      ],
      [
        ...['Rodas 17"; leves', "Enkei", "Rodas e pneus", "Alta", "Comprado", "10/01/2026", "03/02/2026", ""],
        ...["Peça", "4000", "", "120,75", "3800"],
        ...["https://loja.exemplo.com/rodas", "Loja", "https://forum.exemplo.com/t/1", ""],
        ...["Pneus 205/45 R17", "linha 1\nlinha 2"],
      ],
      ["Pneus 205/45 R17", "Pirelli", "", "Média", "Planejado", "", "", "", "Peça", "2400,5", "", "", "", "", "", "", "", "", ""],
    ]);
    const english = writeSheet([wheels], mods, en);
    expect(english[0].slice(0, 5)).toEqual(["Modification", "Brand", "Category", "Priority", "Step"]);
    expect(english[1].slice(3, 8)).toEqual(["High", "Bought", "01/10/2026", "02/03/2026", ""]);
    expect(english[1][11]).toBe("120.75");
  });

  it("leaves room for more expenses and links when asked, as the template does", () => {
    const [titles, first] = writeSheet([tires], mods, pt, { expenses: 3, links: 2 });
    expect(titles).toHaveLength(8 + 6 + 1 + 4 + 2);
    expect(first).toHaveLength(titles.length);
    expect(writeSheet([], [], pt)).toHaveLength(1); // just the titles
  });

  it("comes back the same when written to a file and read again, in either language", () => {
    for (const [words, locale, delimiter] of [[pt, "pt-BR", ";"] as const, [en, "en-US", ","] as const]) {
      const text = formatTable(writeSheet(mods, mods, words), delimiter);
      const { rows, problems, ignored } = read(text, locale);
      expect(problems).toEqual([]);
      expect(ignored).toEqual([]);
      expect(rows.map((row) => row.draft)).toEqual(
        mods.map(({ id: _id, carId: _carId, createdAt: _createdAt, updatedAt: _updatedAt, ...draft }) => ({ ...draft, dependsOn: [] })),
      );
      expect(rows.map((row) => row.needs)).toEqual([["Pneus 205/45 R17"], []]);
      // and linked again by name when it goes into an empty car
      expect(planImport(rows, []).mods.map((added) => added.needsAdded)).toEqual([[1], []]);
    }
  });

  it("comes back the same when the app has changed language in between", () => {
    const written = read(formatTable(writeSheet(mods, mods, pt), ";"), "en-US");
    const back = read(formatTable(writeSheet(mods, mods, en), ","), "pt-BR");
    expect(written.problems).toEqual([]);
    expect(written.rows.map((row) => row.draft)).toEqual(back.rows.map((row) => row.draft));
    expect(written.rows[0].draft).toMatchObject({ dates: wheels.dates, expenses: wheels.expenses, priority: "high", status: "bought" });
  });
});
