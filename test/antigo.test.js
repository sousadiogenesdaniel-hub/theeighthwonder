import test from "node:test";
import assert from "node:assert/strict";
import * as N from "../js/nucleo.js";
import * as V from "../js/antigo.js";
import * as F from "../js/fatura.js";

// Um banco da versão 1 como ela gravava: plano com contas pagas pelo check, dívidas, fatura importada, doação e gastos soltos.
const YM = "2026-12", hoje = "2026-12-28";
const pg = (id, valor, cat, o = {}) => ({ id: `pg-${YM}-${id}`, k: "lanc", valor, cat, ref: YM, conta: id, data: "2026-12-26", meio: "conta do mês", desc: "x", ...o });
const antigo = () => Object.fromEntries([...V.PADRAO, ...[
  { ...V.PADRAO.find(c => c.id === "cat-casa"), nome: "Moradia" }, { id: "cat-luz", k: "cat", nome: "Energia", tipo: "gasto", jeito: "conta", ordem: 20 }, { id: "cat-inutil", k: "cat", nome: "Velha", tipo: "gasto", ordem: 30, arq: true },
  { id: "inicio", k: "inicio", data: "2026-12-24" }, { id: "sal-" + YM, k: "entrada", nome: "Salário", valor: 600000, data: "2026-12-01", doa: true }, { id: "cc-" + YM, k: "contracheque", ym: YM, bruto: 700000, vale: 50000, ir: 90000, prev: 60000, outros: 0, descontos: 150000 }, { id: "e1", k: "entrada", tipo: "decimo", nome: "", valor: 200000, data: "2026-12-18", doa: true },
  { id: "plano-" + YM, k: "plano", limites: { "cat-casa": 70000, "cat-luz": 4000, "cat-mercado": 50000 } }, pg("cat-casa", 70000, "cat-casa"), pg("cat-luz", 4500, "cat-luz"),
  pg("cat-doacao", 80000, "cat-doacao", { data: "2026-12-28" }),
  { id: "k1", k: "conta", nome: "Internet", cat: "cat-casa", valor: 9000, inicio: YM }, { id: "k2", k: "conta", nome: "Academia", cat: "cat-saude", valor: 8000, inicio: "2027-01" },
  { id: "d1", k: "divida", nome: "Dívida A", valor: 30000, n: 10, inicio: "2026-10" }, { id: `pg-${YM}-d1`, k: "pago", ref: YM, conta: "d1", data: "2026-12-26" },
  { id: "d2", k: "divida", nome: "Celular", valor: 10000, n: 3, de: 2, inicio: YM, compra: true, cat: "cat-saude" }, { id: "d3", k: "divida", nome: "Já foi", valor: 5000, n: 4, inicio: "2026-06", quitada: "2026-08-10" },
  { id: "fat-" + YM, k: "fatura", nome: "Fatura do cartão", ym: YM, venc: "2026-12-07", valor: 15000, paga: "2026-12-07" },
  { id: "imp-a-2026-11-10", k: "lanc", data: "2026-11-10", valor: 10000, cat: "cat-saude", meio: "Crédito", desc: "Celular", ref: YM, fat: "fat-" + YM, parc: "d2" }, { id: "imp-b-2026-11-12", k: "lanc", data: "2026-11-12", valor: 6000, cat: "cat-inutil", meio: "Crédito", desc: "Loja <B>", ref: YM, fat: "fat-" + YM },
  { id: "l1", k: "lanc", data: "2026-12-26", valor: 2500, cat: "cat-lanchonete", meio: "Pix", desc: "=Pastel" }, { id: "l2", k: "lanc", data: "2026-12-27", valor: 40000, cat: "cat-investimento", meio: "Pix", desc: "" },
  { id: "loja-LOJA-B", k: "loja", cat: "cat-inutil" }, { id: "desvio-cat-mercado", k: "desvio", para: "cat-saude" },
]].map((r, i) => [r.id, { u: 1, c: i, ...r }]));
const junta = (db, rs) => ({ ...db, ...Object.fromEntries(rs.map(r => [r.id, { u: 1, ...r }])) });

test("conversão: contas, checks, dívidas e receitas chegam iguais, sem tocar no que era antigo", () => {
  const a = antigo(), antes = JSON.stringify(a), db = junta(a, V.migrar(a, hoje)); assert.equal(JSON.stringify(a), antes); for (const id in a) assert.deepEqual(db[id], a[id]);
  const l = (ym, q) => N.linhas(db, ym, q).map(x => [x.nome, x.tipo, x.valor, x.pago]);
  assert.deepEqual(l(YM, "contas"), [["Moradia", "fixa", 70000, true], ["Energia", "variavel", 4500, true], ["Internet", "fixa", 9000, false], ["Fatura do cartão", "variavel", 15000, true], ["Dívida A", "parcela", 30000, true]]);
  assert.deepEqual(l(YM, "outros"), [["Doação", "variavel", 80000, true], ["Investimento", "unica", 40000, true]]);
  assert.deepEqual(l("2027-01", "contas").map(x => [x[0], x[3]]), [["Moradia", false], ["Energia", false], ["Internet", false], ["Fatura do cartão", false], ["Academia", false], ["Dívida A", false]]);
  const p = N.placar(db, YM); assert.deepEqual([p.entrou, p.contas, p.outros, p.falta], [800000, 119500, 120000, 9000]);
  const d = db["db-d1"]; assert.deepEqual([d.pagas, d.n, N.situacao(db, d).pagas, N.situacao(db, d).falta], [2, 10, 3, 210000]); assert.equal(N.situacao(db, db["db-d3"]).falta, 0); assert.equal(db["db-d2"], undefined); // parcela do cartão já está na fatura
  const s = N.receitas(db, YM); assert.deepEqual(s.map(r => [r.tipo, r.bruto, N.liquido(r)]), [["salario", 750000, 600000], ["decimo", 200000, 200000]]); assert.deepEqual(s[0].descontos.map(x => x.valor), [90000, 60000]);
});
test("conversão: a fatura importada vem com categorias, e importar o arquivo de novo a atualiza", () => {
  const a = antigo(), db = junta(a, V.migrar(a, hoje)), cs = F.compras(db, "nu", "cartao", YM), e = F.estudo(db, cs);
  assert.equal(e.total, 15000); assert.deepEqual(cs.map(c => [c.nome, c.valor, c.parc?.k, c.parc?.n]).sort(), [["Celular", 10000, 2, 4], ["Diferença até o total da fatura", -1000, undefined, undefined], ["Loja <B>", 6000, undefined, undefined]]);
  assert.equal(db["g-cat-casa"].nome, "Moradia"); assert.equal(db["g-cat-inutil"].nome, "Velha"); assert.equal(F.categoria(db, "Loja <B> 2"), "g-cat-inutil"); assert.equal(F.categoria(db, "Supermercado"), "g-cat-saude");
  const r = F.importar(db, { banco: "nu", tipo: "cartao", venc: "2026-12-07", itens: [{ id: "imp-b-2026-11-12", data: "2026-11-12", valor: 6000, nome: "Loja <B>", parc: null }] }); assert.equal(r.novas[0].id, cs.find(c => /Loja/.test(c.nome)).id); assert.equal(r.novas[0].grupo, "g-cat-inutil"); assert.equal(r.some.length, 2);
});
test("conversão: acontece uma vez, dá sempre o mesmo resultado e não roda em app vazio", () => {
  const a = antigo(), rs = V.migrar(a, hoje); assert.deepEqual(V.migrar(a, hoje), rs); assert.equal(new Set(rs.map(r => r.id)).size, rs.length); assert.deepEqual(V.migrar(junta(a, rs), hoje), []);
  assert.deepEqual(V.migrar(Object.fromEntries(N.PADRAO.map(g => [g.id, g])), hoje), []);
  const novo = { ...a, ...Object.fromEntries(N.PADRAO.map(g => [g.id, g])) }, db = junta(novo, V.migrar(novo, hoje)); assert.equal(N.grupos(db).some(g => g.nome === "Compras"), false); // backup antigo num app novo: ficam as categorias da pessoa
});
test("consulta: todas as receitas e gastos antigos, uma vez cada", () => {
  const r = V.arquivo(antigo(), hoje), s = t => N.soma(r.filter(x => x.tipo === t), x => x.valor); assert.equal(s("Receita"), 800000); assert.equal(s("Gasto"), 70000 + 4500 + 80000 + 30000 + 10000 + 6000 + 2500 + 40000); assert.ok(r.every(x => x.ym === YM)); assert.equal(r.find(x => x.valor === 6000).cat, "Velha");
});
