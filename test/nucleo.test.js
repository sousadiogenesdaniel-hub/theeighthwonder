import test from "node:test";
import assert from "node:assert/strict";
import * as N from "../js/nucleo.js";

const mapa = (...rs) => Object.fromEntries([...N.PADRAO, ...rs].map(r => [r.id, { u: 1, c: 1, ...r }]));
const lanc = (id, data, valor, cat, o = {}) => ({ id, k: "lanc", data, valor, cat: "cat-" + cat, ...o });
const sal = (ym, valor) => ({ id: "sal-" + ym, k: "entrada", data: N.pagamento(ym), valor, doa: true });

test("salário cai no primeiro dia útil", () => {
  assert.equal(N.pagamento("2026-12"), "2026-12-01");
  assert.equal(N.pagamento("2027-01"), "2027-01-04"); // 1º é feriado na sexta
  assert.equal(N.pagamento("2027-05"), "2027-05-03");
  assert.equal(N.pagamento("2026-11"), "2026-11-03"); // domingo e Finados
  assert.equal(N.pagamento("2027-03"), "2027-03-01");
  assert.equal(N.diaUtil("2027-02-08"), false); // carnaval
  assert.equal(N.diaUtil("2027-03-26"), false); // Sexta-feira Santa
});
test("dias antes do salário ainda são do ciclo anterior", () => {
  assert.equal(N.cicloDe("2026-12-24"), "2026-12");
  assert.equal(N.cicloDe("2027-01-03"), "2026-12");
  assert.equal(N.cicloDe("2027-01-04"), "2027-01");
  assert.equal(N.diasRestantes("2026-12-24", "2026-12"), 11);
  assert.equal(N.diasRestantes("2027-01-03", "2026-12"), 1);
});
test("lê valores do jeito brasileiro", () => {
  for (const [t, v] of [["1450", 145000], ["1.450", 145000], ["1.450,50", 145050], ["R$ 6.000,00", 600000], ["12,5", 1250], ["12.50", 1250], ["1.234.567", 123456700], ["", 0], ["abc", 0], ["-5", 0]]) assert.equal(N.lerValor(t), v, t);
  assert.equal(N.brl(1450), "R$\u00a014,50"); assert.equal(N.brl(500000), "R$\u00a05.000");
});
test("doação: mínimo de 10% do recebido, pendente até ser feita", () => {
  const db = mapa(sal("2026-12", 600000));
  assert.equal(N.minimoDoacao(db, "2026-12"), 60000);
  assert.deepEqual(N.doacoesPendentes(db, "2026-12"), [{ ym: "2026-12", falta: 60000 }]);
  db.a = lanc("a", "2026-12-24", 40000, "doacao", { ref: "2026-12" });
  assert.equal(N.doacoesPendentes(db, "2026-12")[0].falta, 20000);
  // paga em janeiro, mas referente a dezembro: quita dezembro e não conta para janeiro
  db.b = lanc("b", "2027-01-10", 20000, "doacao", { ref: "2026-12" });
  Object.assign(db, { "sal-2027-01": { ...sal("2027-01", 600000), u: 1 } });
  assert.deepEqual(N.doacoesPendentes(db, "2027-01"), [{ ym: "2027-01", falta: 60000 }]);
});
test("13º entra nos 10%, e uma entrada marcada para não contar fica fora", () => {
  const db = mapa(sal("2026-12", 600000), { id: "x", k: "entrada", data: "2026-12-18", valor: 300000, doa: true }, { id: "y", k: "entrada", data: "2026-12-20", valor: 10000, doa: false });
  assert.equal(N.minimoDoacao(db, "2026-12"), 90000);
});
test("parcelas: compra no app desconta a 1ª da categoria e as outras do futuro", () => {
  const db = mapa({ id: "d1", k: "divida", nome: "Curso", valor: 25000, n: 3, inicio: "2027-01" }, { id: "d2", k: "divida", nome: "Tênis", valor: 10000, n: 3, inicio: "2026-12", compra: true });
  assert.equal(N.comprometido(db, "2026-12"), 0);
  assert.equal(N.comprometido(db, "2027-01"), 35000);
  assert.equal(N.comprometido(db, "2027-03"), 25000);
  assert.equal(N.comprometido(db, "2027-04"), 0);
  db.d1.quitada = "2027-02-10";
  assert.equal(N.comprometido(db, "2027-02"), 35000); assert.equal(N.comprometido(db, "2027-03"), 0);
  assert.deepEqual(N.dividir(10000, 3), { valor: 3333, primeira: 3334 });
});
test("gastos por ciclo e por categoria", () => {
  const db = mapa(lanc("a", "2026-12-24", 1450, "lanchonete"), lanc("b", "2027-01-02", 1000, "lanchonete"), lanc("c", "2027-01-05", 500, "lanchonete"));
  const c = db["cat-lanchonete"];
  assert.equal(N.gasto(db, c, "2026-12"), 2450); assert.equal(N.gasto(db, c, "2027-01"), 500);
  assert.equal(N.posso(10000, 4000, 10).r, "cabe"); assert.equal(N.posso(10000, 6000, 10).r, "aperta"); assert.equal(N.posso(10000, 10001, 10).r, "nao");
});
test("juntar dois aparelhos não perde nada e dá o mesmo resultado nos dois", () => {
  const a = { x: { u: 5, v: "novo" }, y: { u: 1 }, e: { u: 3, v: 1 } }, b = { x: { u: 2, v: "velho" }, z: { u: 1, del: true }, e: { v: 2, u: 3 } };
  assert.ok(N.iguais(N.juntar(a, b), N.juntar(b, a)));
  assert.equal(N.juntar(a, b).x.v, "novo"); assert.deepEqual(Object.keys(N.juntar(a, b)).sort(), ["e", "x", "y", "z"]);
});
test("ouro da semana: ritmo de diversão e dias fechados", () => {
  const dia = d => ({ id: "ouro-dia-" + d, k: "ouro", data: d, q: 10 });
  const db = mapa({ id: "inicio", k: "inicio", data: "2026-12-24" }, { id: "plano-2026-12", k: "plano", limites: { "cat-diversao": 11000 }, parcial: true, disponivel: 100000, desde: "2026-12-24" },
    dia("2026-12-24"), dia("2026-12-25"), dia("2026-12-26"));
  let s = N.semana(db, "2026-12-21");
  assert.equal(s.ritmo, 4000); assert.equal(s.fechados, 3); assert.equal(s.premio, false);
  db.q = { ...dia("2026-12-27"), u: 1 };
  db["ouro-dia-2026-12-27"] = db.q; delete db.q;
  assert.equal(N.semana(db, "2026-12-21").premio, true); assert.equal(N.semana(db, "2026-12-21").ouro, 40);
  db.g = lanc("g", "2026-12-26", 4100, "diversao");
  assert.equal(N.semana(db, "2026-12-21").premio, false);
  assert.equal(N.semanaParaRevisar(db, "2026-12-26"), null);
  for (const d of ["2026-12-27", "2026-12-28", "2026-12-30"]) assert.equal(N.semanaParaRevisar(db, d), "2026-12-21");
  assert.equal(N.semanaParaRevisar(db, "2026-12-31"), null);
  assert.deepEqual(N.diasParaFechar(mapa({ id: "inicio", k: "inicio", data: "2026-12-24" }), "2026-12-24"), ["2026-12-24"]);
});
test("primeiro mês pela metade: a base é o que sobrou, mais o que entrar depois", () => {
  const db = mapa(sal("2026-12", 600000), { id: "plano-2026-12", k: "plano", limites: {}, parcial: true, disponivel: 150000, desde: "2026-12-24", c: 10 }, { id: "x", k: "entrada", data: "2026-12-28", valor: 20000, doa: true, c: 20 });
  assert.equal(N.basePlano(db, "2026-12"), 170000);
});
