import { describe, it as test } from "node:test";
import { deepStrictEqual, strictEqual, throws } from "node:assert";
import * as XLSX from "xlsx";
import { buildInsurerWorkbook, groupCommissions, parseBradescoWorkbook, parseGenericWorkbook, parsePrudentialLines, type CommissionRecord } from "./insurer-converter";

const rec = (o: Partial<CommissionRecord>): CommissionRecord => ({
  data: "10/10/2026", apolice: "1", nome: "A", produto: "VIDA", percentual: 20, premio: 100, comissao: 20, ...o,
});

test("exporta 20% e 25% sem juntar percentuais diferentes da mesma apólice", () => {
  const wb = buildInsurerWorkbook(groupCommissions([rec({}), rec({ premio: 50, comissao: 10 }), rec({ percentual: 25, comissao: 25 })]));
  const ws = wb.Sheets["VIDA"];
  if (!ws) throw new Error("Aba VIDA ausente");
  strictEqual(ws["E2"]?.v, 0.2);
  strictEqual(XLSX.utils.format_cell(ws["E2"]), "20%");
  strictEqual(XLSX.utils.format_cell(ws["E3"]), "25%");
  strictEqual(ws["F2"]?.v, 150);
  strictEqual(ws["G2"]?.v, 30);
  strictEqual(ws["H2"]?.v, 2);
});

test("Bradesco soma apenas parcelas iguais e identifica a parcela", () => {
  const g = groupCommissions([rec({ parcela: "7" }), rec({ parcela: "7", premio: 50, comissao: 10 }), rec({ parcela: "8", premio: 80, comissao: 16 })], "bradesco");
  const ws = buildInsurerWorkbook(g, "bradesco").Sheets["VIDA"];
  strictEqual(ws?.["I1"]?.v, "Parcela");
  strictEqual(g.get("VIDA")?.length, 2);
  strictEqual(ws?.["I2"]?.v, "7");
  strictEqual(ws?.["F2"]?.v, 150);
  strictEqual(ws?.["G2"]?.v, 30);
  strictEqual(ws?.["H2"]?.v, 2);
  strictEqual(ws?.["I3"]?.v, "8");
  strictEqual(ws?.["F3"]?.v, 80);
  strictEqual(ws?.["G3"]?.v, 16);
});

for (const [field, value] of [["apolice", "2"], ["percentual", 25], ["produto", "AUTO"]] as const) {
  test(`Bradesco mantém separado quando ${field} difere, mesmo com parcela igual`, () => {
    const base = rec({ parcela: "7" });
    const grouped = groupCommissions([base, { ...base, [field]: value }], "bradesco");
    strictEqual([...grouped.values()].flat().length, 2);
  });
}

test("Bradesco não soma parcelas ausentes", () => {
  throws(() => groupCommissions([rec({}), rec({})], "bradesco"), /Parcela não encontrada/);
});

test("Bradesco lê % Comissão variável e preserva 0% explícito", () => {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([
    ["", "", "", "", "", "", "AUTO"],
    ["LANÇ", "APÓLICE", "Data", "NOME", "VL_PRÊMIO", "% Comissão", "VALOR"],
    ["CRÉDITO", "1", "10/10/2026", "A", 100, "20,00", 20],
    ["CRÉDITO", "1", "10/10/2026", "A", 100, 0.25, 25],
    ["CRÉDITO", "1", "10/10/2026", "A", 100, "0,00", 0],
  ]);
  const percentCell = ws["F4"];
  if (!percentCell) throw new Error("Percentual ausente");
  percentCell.z = "0%";
  XLSX.utils.book_append_sheet(wb, ws, "Fatura");
  deepStrictEqual(parseBradescoWorkbook(wb).map((r) => r.percentual), [20, 25, 0]);
});

describe("Seguradoras: agrupamento por apólice e %", () => {
  test("soma prêmio e comissão da mesma apólice com o mesmo %", () => {
    const g = groupCommissions([rec({}), rec({ premio: 50, comissao: 10 })]).get("VIDA");
    if (!g?.[0]) throw new Error("Grupo VIDA ausente");
    strictEqual(g.length, 1);
    strictEqual(g[0].premio, 150);
    strictEqual(g[0].comissao, 30);
  });
  test("não soma quando o % é diferente", () => {
    strictEqual(groupCommissions([rec({}), rec({ percentual: 25 })]).get("VIDA")?.length, 2);
  });
  test("separa por produto", () => {
    deepStrictEqual([...groupCommissions([rec({}), rec({ produto: "AUTO" })]).keys()].sort(), ["AUTO", "VIDA"]);
  });
  test("ordena por data crescente", () => {
    const g = groupCommissions([rec({ apolice: "2", data: "20/10/2026" }), rec({ apolice: "3", data: "05/10/2026" })]).get("VIDA");
    if (!g) throw new Error("Grupo VIDA ausente");
    deepStrictEqual(g.map((r) => r.data), ["05/10/2026", "20/10/2026"]);
  });
});

test("Prudential: lê uma linha do extrato", () => {
  const [r] = parsePrudentialLines([
    "15/10/2026 34169190 93 VIDA 1099300051519 9 9 TROPICAL Pagamento de Comissão 5.827,16 15,00 874,07",
  ]);
  deepStrictEqual(r, { data: "15/10/2026", apolice: "1099300051519", parcela: "9", nome: "TROPICAL", produto: "VIDA", premio: 5827.16, percentual: 15, comissao: 874.07 });
});

describe("Prudential: parcela, apólice, nome e percentual, sem separar ramos", () => {
  const base = rec({ parcela: "5" });
  test("soma prêmio e comissão entre ramos e exporta uma única aba", () => {
    const grouped = groupCommissions([base, rec({ parcela: "5", produto: "ACIDENTES PESSOAIS", premio: 50, comissao: 10 })], "prudential");
    deepStrictEqual([...grouped.keys()], ["Prudential"]);
    const rows = grouped.get("Prudential");
    strictEqual(rows?.length, 1);
    strictEqual(rows?.[0]?.premio, 150);
    strictEqual(rows?.[0]?.comissao, 30);
    strictEqual(rows?.[0]?.lancamentos, 2);
    const wb = buildInsurerWorkbook(grouped, "prudential");
    deepStrictEqual(wb.SheetNames, ["Prudential"]);
    strictEqual(wb.Sheets["Prudential"]?.["I2"]?.v, "5");
    strictEqual(wb.Sheets["Prudential"]?.["E2"]?.v, 0.2);
  });
  for (const [field, value] of [["parcela", "6"], ["apolice", "2"], ["nome", "B"], ["percentual", 25]] as const) {
    test(`não soma quando ${field} difere`, () => {
      const grouped = groupCommissions([base, { ...base, [field]: value }], "prudential");
      strictEqual(grouped.get("Prudential")?.length, 2);
    });
  }
  test("soma quando o Nome é só a descrição do ramo", () => {
    const g = groupCommissions([rec({ parcela: "29", nome: "VIDA" }), rec({ parcela: "29", nome: "ACIDENTES PESSOAIS", produto: "ACIDENTES PESSOAIS", premio: 31.93, comissao: 9.58 })], "prudential").get("Prudential");
    strictEqual(g?.length, 1);
    strictEqual(g?.[0]?.comissao, 29.58);
  });
  test("mantém datas em ordem crescente na aba única", () => {
    const grouped = groupCommissions([{ ...base, data: "20/10/2026" }, { ...base, parcela: "6", data: "05/10/2026" }], "prudential");
    deepStrictEqual(grouped.get("Prudential")?.map((r) => r.data), ["05/10/2026", "20/10/2026"]);
  });
  test("PDF captura parcela, não endosso", () => {
    const [row] = parsePrudentialLines(["09/10/2026 34168146 93 VIDA 1099300044622 17 15 PCS Pagamento de Comissão 56,39 30,00 16,92"]);
    strictEqual(row?.parcela, "15");
  });
  test("Excel preserva parcelas distintas", () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
      ["Data", "Apólice", "Nome", "Ramo", "Nº Parcela", "% Comissão", "Prêmio", "Valor Comissão"],
      ["10/10/2026", "1", "A", 93, 5, 20, 100, 20],
      ["10/10/2026", "1", "A", 82, 5, 20, 50, 10],
      ["10/10/2026", "1", "A", 93, 6, 20, 100, 20],
    ]), "Extrato");
    const parsed = parseGenericWorkbook(wb, "prudential");
    deepStrictEqual(parsed.map((r) => r.parcela), ["5", "5", "6"]);
    const grouped = groupCommissions(parsed, "prudential").get("Prudential");
    strictEqual(grouped?.length, 2);
    strictEqual(grouped?.[0]?.comissao, 30);
  });
  test("não agrupa quando a parcela está ausente", () => {
    throws(() => groupCommissions([rec({})], "prudential"), /Parcela não encontrada/);
  });
});
