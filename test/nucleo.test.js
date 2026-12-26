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
// ---- pagamentos do mês
const conta = (id, cat, valor, o = {}) => ({ id, k: "conta", nome: id, cat, valor, inicio: "2027-01", ...o });
const pgto = (ym, id, valor, cat, data) => lanc(N.pgId(ym, id), data, valor, cat, { ref: ym, conta: id });
const linha = (db, ym, id) => N.pagamentos(db, ym).linhas.find(l => l.id === id);
test("conta fixa volta desmarcada todo mês e fica reservada até o check", () => {
  const db = mapa({ id: "plano-2027-01", k: "plano", limites: { "cat-casa": 30000 } }, conta("net", "cat-casa", 10000), conta("uma", "cat-casa", 5000, { fim: "2027-01" }));
  const casa = db["cat-casa"];
  assert.equal(N.livre(db, casa, "2027-01"), 15000); assert.equal(N.aPagar(db, "2027-01").contas, 30000); // 15000 das contas e 15000 que o plano pôs em Casa
  db.p = pgto("2027-01", "net", 10000, "casa", "2027-01-05"); db[db.p.id] = db.p; delete db.p;
  assert.equal(linha(db, "2027-01", "net").pago, true); assert.equal(N.livre(db, casa, "2027-01"), 15000); assert.equal(N.aPagar(db, "2027-01").contas, 20000);
  assert.equal(linha(db, "2027-02", "net").pago, false); assert.equal(linha(db, "2027-02", "uma"), undefined); assert.equal(linha(db, "2026-12", "net"), undefined);
});
test("valor só daquele mês, mês pulado e conta paga com atraso", () => {
  const db = mapa(conta("bus", "cat-transporte", 20000), { id: "aj-2027-02-bus", k: "ajuste", valor: 60000 }, { id: "aj-2027-03-bus", k: "ajuste", pula: true });
  assert.deepEqual(["2027-01", "2027-02", "2027-03", "2027-04"].map(m => linha(db, m, "bus")?.valor), [20000, 60000, undefined, 20000]);
  const p = pgto("2027-01", "bus", 20000, "transporte", "2027-02-10"); db[p.id] = p;
  assert.equal(N.gasto(db, db["cat-transporte"], "2027-01"), 20000); assert.equal(N.gasto(db, db["cat-transporte"], "2027-02"), 0);
});
test("fatura: o check não desconta de novo", () => {
  const db = mapa(conta("cartao", "fatura", 80000), lanc("a", "2027-01-06", 5000, "lanchonete")), soma = () => N.cats(db).reduce((n, c) => n + N.gasto(db, c, "2027-01"), 0);
  assert.equal(soma(), 5000); assert.deepEqual(N.aPagar(db, "2027-01"), { contas: 0, fatura: 80000, semDestino: 0 });
  db[N.pgId("2027-01", "cartao")] = { id: N.pgId("2027-01", "cartao"), k: "pago" };
  assert.equal(soma(), 5000); assert.equal(N.aPagar(db, "2027-01").fatura, 0);
});
test("parcela: entra sozinha, conta como paga só com o check; as do cartão ficam na fatura", () => {
  const db = mapa({ id: "d1", k: "divida", nome: "Curso", valor: 25000, n: 2, inicio: "2027-01" }, { id: "d2", k: "divida", nome: "Tênis", valor: 10000, n: 3, inicio: "2026-12", compra: true }, { id: "d3", k: "divida", nome: "Mesa", valor: 3000, n: 3, inicio: "2027-01", cartao: true });
  const c = db["cat-dividas"];
  assert.deepEqual(N.pagamentos(db, "2027-01").linhas.map(l => l.id), ["d1"]); assert.equal(N.comprometido(db, "2027-01"), 38000); assert.equal(N.gasto(db, c, "2027-01"), 13000);
  db[N.pgId("2027-01", "d1")] = { id: "x", k: "pago" };
  assert.equal(N.gasto(db, c, "2027-01"), 38000); assert.equal(linha(db, "2027-02", "d1").pago, false);
});
test("doação dividida: fecha no centavo, aceita doação por fora e o que sobra fica pendente", () => {
  const db = mapa(sal("2027-01", 600035), conta("a", "cat-doacao", 5000), conta("b", "cat-doacao", 2000), conta("c", "cat-doacao", 2000), conta("d", "cat-doacao", 1000));
  const alvo = N.minimoDoacao(db, "2027-01"), v = () => N.pagamentos(db, "2027-01").linhas.map(l => l.valor), soma = xs => xs.reduce((n, x) => n + x, 0);
  assert.equal(alvo, 60004); assert.equal(soma(v()), alvo); assert.equal(N.pagamentos(db, "2027-01").semDestino, 0);
  for (const l of N.pagamentos(db, "2027-01").linhas) { const p = pgto("2027-01", l.id, l.valor, "doacao", "2027-01-05"); db[p.id] = p; }
  assert.deepEqual(N.doacoesPendentes(db, "2027-01"), []); assert.equal(N.aPagar(db, "2027-01").contas, 0);
  db.e = { id: "e", k: "entrada", data: "2027-01-10", valor: 100000, doa: true, u: 1 }; // entrou mais dinheiro depois
  assert.equal(N.pagamentos(db, "2027-01").semDestino, 10000);
  // sem salário ainda: não dá para marcar
  assert.ok(N.pagamentos(db, "2027-02").linhas.every(l => l.fixo && !l.pago));
  // doou tudo por fora: os destinos aparecem como feitos
  const db2 = mapa(sal("2027-01", 600000), conta("a", "cat-doacao", 5000), lanc("z", "2027-01-05", 60000, "doacao", { ref: "2027-01" }));
  assert.equal(linha(db2, "2027-01", "a").pago, true); assert.equal(linha(db2, "2027-01", "a").fixo, true);
  // só metade tem destino
  const db3 = mapa(sal("2027-01", 600000), conta("a", "cat-doacao", 5000)); assert.deepEqual(N.aPagar(db3, "2027-01"), { contas: 30000, fatura: 0, semDestino: 30000 });
});
test("os dois aparelhos marcam a mesma conta: ela conta uma vez só", () => {
  const db = mapa(conta("net", "cat-casa", 10000)), p = pgto("2027-01", "net", 10000, "casa", "2027-01-05"), a = { ...db, [p.id]: { ...p, u: 5 } }, b = { ...db, [p.id]: { ...p, data: "2027-01-06", u: 6 } };
  assert.equal(N.gasto(N.juntar(a, b), db["cat-casa"], "2027-01"), 10000);
});
test("primeiro mês: entrada de antes do plano conta na doação e não soma de novo; a de depois soma", () => {
  const e = (id, data, valor, c) => ({ id, k: "entrada", tipo: "decimo", data, valor, doa: true, c });
  const db = mapa(sal("2026-12", 600000), { id: "plano-2026-12", k: "plano", limites: {}, parcial: true, disponivel: 150000, desde: "2026-12-24", c: 10 }, e("a", "2026-12-18", 100000, 50), e("b", "2026-12-24", 20000, 5), e("d", "2026-12-24", 30000, 50));
  assert.equal(N.basePlano(db, "2026-12"), 180000); assert.equal(N.minimoDoacao(db, "2026-12"), 75000);
  assert.equal(N.tipoEntrada(db.a), "decimo"); assert.equal(N.tipoEntrada({ id: "x" }), "outros"); assert.equal(N.tipoEntrada(db["sal-2026-12"]), "salario");
});
test("contracheque só acompanha: não muda plano nem doação", () => {
  const db = mapa(sal("2027-01", 600000)), antes = [N.basePlano(db, "2027-01"), N.minimoDoacao(db, "2027-01")];
  assert.equal(N.contracheque(db, "2027-01"), null);
  db["cc-2027-01"] = { id: "cc-2027-01", k: "contracheque", ym: "2027-01", bruto: 750000, vale: 100000, descontos: 250000 };
  const c = N.contracheque(db, "2027-01"); assert.equal(c.liquido, 600000); assert.equal(Math.round(c.pct * 1000), 333);
  assert.deepEqual([N.basePlano(db, "2027-01"), N.minimoDoacao(db, "2027-01")], antes);
});
// ---- plano automático
const total = (db, ym, lim) => Object.values(lim).reduce((n, v) => n + v, 0) + N.comprometido(db, ym);
const cheio = (db, o = {}) => N.sugerir(db, "2027-01", { renda: 600000, base: 600000, min: 60000, parcial: false, hoje: "2027-01-04", ...o });
test("plano automático: contas primeiro, e todo real com destino", () => {
  const db = mapa(conta("alug", "cat-casa", 150000), conta("net", "cat-casa", 10000), { id: "d1", k: "divida", nome: "Curso", valor: 25000, n: 6, inicio: "2027-01" });
  const { lim } = cheio(db), a = N.areas(db, lim, "2027-01");
  assert.equal(total(db, "2027-01", lim), 600000); assert.equal(lim["cat-casa"], 160000); assert.equal(lim["cat-doacao"], 60000); assert.equal(lim["cat-mercado"], 42000);
  assert.ok(a.livre <= 120000 && a.livre >= 118000, a.livre); assert.ok(a.investimento >= 120000, a.investimento); assert.ok(lim["cat-diversao"] > lim["cat-lanchonete"]);
});
test("plano automático: mês apertado ainda deixa algo para investir e curtir", () => {
  const db = mapa(conta("alug", "cat-casa", 440000)), { lim, apertado } = cheio(db);
  assert.equal(total(db, "2027-01", lim), 600000); assert.equal(apertado, false); assert.ok(lim["cat-investimento"] >= 19000); assert.ok(lim["cat-diversao"] >= 10000); assert.ok(lim["cat-mercado"] > 0);
  const db2 = mapa(conta("alug", "cat-casa", 560000)), s = cheio(db2); assert.equal(s.apertado, true); assert.equal(total(db2, "2027-01", s.lim), 620000); assert.equal(s.lim["cat-doacao"], 60000);
});
test("plano automático: dinheiro extra não aumenta os gastos, vai para o investimento", () => {
  const db = mapa(conta("alug", "cat-casa", 100000)), a = cheio(db).lim, b = cheio(db, { base: 900000, min: 90000 }).lim;
  assert.equal(b["cat-diversao"], a["cat-diversao"]); assert.equal(b["cat-mercado"], a["cat-mercado"]); assert.equal(b["cat-investimento"] - a["cat-investimento"], 270000);
});
test("plano automático: parcela que acaba vai em maior parte para o investimento", () => {
  const base = [conta("alug", "cat-casa", 350000), { id: "inicio", k: "inicio", data: "2026-12-24" }], d = n => ({ id: "d1", k: "divida", nome: "Curso", valor: 40000, n, inicio: "2026-12" });
  const com = cheio(mapa(...base, d(6))).lim, sem = cheio(mapa(...base, d(1))), dif = id => sem.lim[id] - com[id];
  assert.equal(sem.liberado, 40000); assert.ok(dif("cat-investimento") > dif("cat-diversao") + dif("cat-lanchonete"));
});
test("plano automático: aprende com os gastos reais em três meses", () => {
  const plano = ym => ({ id: "plano-" + ym, k: "plano", limites: {} });
  const um = mapa(plano("2026-12"), lanc("a", "2026-12-10", 30000, "transporte")), tres = mapa(plano("2026-10"), plano("2026-11"), plano("2026-12"), ...["2026-10-10", "2026-11-10", "2026-12-10"].map((d, i) => lanc("m" + i, d, 90000, "mercado")));
  assert.equal(cheio(um).lim["cat-transporte"], 26000); assert.equal(cheio(tres).lim["cat-mercado"], 90000); assert.equal(cheio(tres).lim["cat-saude"], 0);
});
test("plano automático: primeiro mês divide só o que resta, e a doação cede às contas ficando pendente", () => {
  const db = mapa(conta("net", "cat-casa", 30000, { inicio: "2026-12" })), s = (base) => N.sugerir(db, "2026-12", { renda: 600000, base, min: 60000, parcial: true, hoje: "2026-12-24" }).lim;
  assert.equal(total(db, "2026-12", s(140000)), 140000); assert.equal(s(140000)["cat-doacao"], 60000); assert.ok(s(140000)["cat-diversao"] <= 24000);
  assert.equal(s(70000)["cat-doacao"], 40000); assert.equal(s(70000)["cat-casa"], 30000); assert.equal(total(db, "2026-12", s(0)), 30000);
});
test("plano automático: em 3.000 cenários a soma sempre fecha e nada fica negativo", () => {
  let x = 7; const rnd = n => (x = x * 48271 % 2147483647) % n;
  for (let i = 0; i < 3000; i++) {
    const db = mapa(...N.PADRAO.filter(c => c.tipo === "gasto").filter(() => rnd(2)).map((c, j) => conta("k" + j, c.id, rnd(120000) + 1)), { id: "d", k: "divida", valor: rnd(90000), n: 5, inicio: "2027-01" }, conta("i", "cat-investimento", rnd(50000)), ...(rnd(2) ? [lanc("g", "2027-01-05", rnd(50000), "diversao")] : []));
    const renda = 200000 + rnd(900000), extra = rnd(200000), base = renda + extra, s = cheio(db, { renda, base, min: Math.ceil(base / 10) });
    assert.ok(Object.values(s.lim).every(v => v >= 0 && Number.isInteger(v)));
    if (!s.apertado) assert.equal(total(db, "2027-01", s.lim), base); for (const c of N.cats(db)) if (c.tipo === "gasto") assert.ok(s.lim[c.id] >= N.jaUsado(db, c, "2027-01"));
  }
});
test("acertar a conta do plano e cobrir uma categoria que passou", () => {
  const lim = { "cat-doacao": 60000, "cat-diversao": 50000, "cat-lanchonete": 30000, "cat-investimento": 40000, "cat-mercado": 20000 };
  const db = mapa({ id: "plano-2027-01", k: "plano", limites: lim }, lanc("a", "2027-01-05", 45000, "diversao"), lanc("b", "2027-01-05", 34000, "lanchonete"));
  assert.equal(N.acertar(db, "2027-01", lim, 1000)["cat-investimento"], 41000);
  const r = N.acertar(db, "2027-01", lim, -10000, "cat-lanchonete"); assert.equal(r["cat-diversao"], 45000); assert.equal(r["cat-investimento"], 35000); assert.equal(r["cat-lanchonete"], 30000); assert.equal(r["cat-doacao"], 60000);
  assert.deepEqual(N.fontes(db, "cat-lanchonete", "2027-01").map(f => [f.c.id, f.valor]), [["cat-diversao", 4000], ["cat-mercado", 4000]]);
});

test("cada categoria tem o seu jeito", () => {
  const j = id => N.jeito(mapa()["cat-" + id]);
  assert.deepEqual(["casa", "familia", "mercado", "saude", "diversao", "lanchonete", "doacao"].map(j), ["conta", "conta", "mes", "mes", "livre", "livre", null]);
  const c = o => N.jeito({ id: "cat-x", tipo: "gasto", ...o });
  assert.deepEqual([c({}), c({ grupo: "livre" }), c({ grupo: "essencial" }), c({ jeito: "conta", grupo: "livre" }), c({ id: "cat-casa", grupo: "essencial" }), c({ id: "cat-lanchonete", grupo: "essencial" })], ["mes", "livre", "mes", "conta", "conta", "mes"]);
  assert.equal(N.grupo({ id: "x", tipo: "gasto", jeito: "conta" }), "essencial");
});
test("o que o plano pôs em Casa vira um pagamento com check", () => {
  const ym = "2027-01", db = mapa(sal(ym, 600000), { id: "plano-" + ym, k: "plano", limites: { "cat-casa": 100000, "cat-mercado": 50000 } }), casa = () => N.pagamentos(db, ym).linhas.find(x => x.id === "cat-casa"), põe = l => { db[l.id] = { u: 1, c: 1, ...l }; };
  assert.deepEqual([casa().valor, casa().pago], [100000, false]); assert.deepEqual(N.fontes({ ...db, m: lanc("m", "2027-01-05", 60000, "mercado") }, "cat-mercado", ym), []); // conta por pagar não cobre ninguém
  põe(lanc("a", "2027-01-05", 40000, "casa")); assert.deepEqual([casa().valor, casa().pago], [60000, false]); // registrou uma parte sem o check
  põe(lanc(N.pgId(ym, "cat-casa"), "2027-01-06", 55000, "casa", { conta: "cat-casa", ref: ym })); assert.deepEqual([casa().valor, casa().pago, casa().em], [55000, true, "2027-01-06"]); assert.equal(N.livre(db, db["cat-casa"], ym), 5000);
  delete db[N.pgId(ym, "cat-casa")]; põe(lanc("b", "2027-01-07", 60000, "casa")); assert.deepEqual([casa().valor, casa().pago, casa().fixo], [100000, true, true]);
  assert.equal(N.pagamentos(db, "2027-02").linhas.length, 0); // sem plano, nada a cobrar
});
test("a linha da doação aparece, some do pendente e volta se entrar mais dinheiro", () => {
  const ym = "2027-01", db = mapa(sal(ym, 600000)), l = () => N.contasDoMes(db, ym)[0];
  assert.deepEqual([l().valor, l().pago, l().minimo], [60000, false, true]);
  const d = lanc(N.pgId(ym, "cat-doacao"), "2027-01-05", 60000, "doacao", { conta: "cat-doacao", ref: ym }); db[d.id] = d; assert.deepEqual([l().valor, l().pago, l().fixo], [60000, true, false]);
  db.e = { id: "e", k: "entrada", data: "2027-01-10", valor: 100000, doa: true, c: 1 }; assert.deepEqual([l().valor, l().pago, l().ja], [10000, false, 60000]);
});
test("a situação do mês fecha: o que tenho é igual a pagar, investir e o resto", () => {
  const ym = "2027-01", db = mapa(sal(ym, 600000), { id: "plano-" + ym, k: "plano", limites: { "cat-doacao": 60000, "cat-casa": 150000, "cat-investimento": 180000, "cat-mercado": 100000, "cat-diversao": 110000 } }, lanc("a", "2027-01-05", 30000, "mercado"), lanc("b", "2027-01-05", 80000, "investimento"), { id: "ap", k: "conta", nome: "Fundo", cat: "cat-investimento", valor: 50000, inicio: ym, c: 1 });
  assert.deepEqual(N.resumo(db, ym), { base: 600000, veio: 0, saiu: 110000, tenho: 490000, pagar: 210000, investir: 100000, sazonal: 0, resto: 180000 });
  assert.equal(N.livre(db, db["cat-mercado"], ym) + N.livre(db, db["cat-diversao"], ym), 180000);
});

const saz = (id, o = {}) => ({ id, k: "cat", nome: id, tipo: "gasto", jeito: "sazonal", ordem: 50, acumula: "2027-01", ...o }), pl = (ym, limites) => ({ id: "plano-" + ym, k: "plano", ym, limites });
test("sazonal: a sobra passa para os meses seguintes, e o que passou não vira dívida", () => {
  const db = mapa(saz("r"), ...["2027-01", "2027-02", "2027-03", "2027-04", "2027-05"].flatMap(m => [sal(m, 500000), pl(m, { r: 14000 })])), v = m => N.pote(db, db.r, m), g = (id, data, valor) => { db[id] = { id, k: "lanc", data, valor, cat: "r", meio: "Pix" }; };
  assert.deepEqual(["2026-12", "2027-01", "2027-02", "2027-03"].map(v), [0, 0, 14000, 28000]); assert.equal(N.livre(db, db.r, "2027-03"), 42000);
  g("a", "2027-03-10", 40000); assert.deepEqual([N.livre(db, db.r, "2027-03"), v("2027-04"), N.jaUsado(db, db.r, "2027-03")], [2000, 2000, 12000]);
  g("b", "2027-04-10", 20000); assert.deepEqual([N.livre(db, db.r, "2027-04"), v("2027-05")], [-4000, 0]);
  const r = N.resumo(db, "2027-03"); assert.deepEqual([r.base, r.veio, r.saiu, r.tenho, r.sazonal], [500000, 28000, 40000, 488000, 2000]); assert.equal(r.tenho, r.pagar + r.investir + r.sazonal + r.resto);
  db.a.valor = 10000; assert.equal(v("2027-04"), 32000); // corrigir o passado corrige o guardado
  db.c = { id: "c", k: "lanc", data: "2027-02-20", ref: "2027-03", valor: 5000, cat: "r", meio: "Crédito" }; assert.deepEqual([N.livre(db, db.r, "2027-02"), N.disponivel(db, db.r, "2027-02")], [28000, 23000]);
});
test("sazonal: tirar do guardado e encerrar não criam nem somem com dinheiro", () => {
  const db = mapa(saz("r"), sal("2027-01", 500000), pl("2027-01", { r: 20000 }), sal("2027-02", 500000), pl("2027-02", { r: 5000 })), ym = "2027-02", antes = N.resumo(db, ym);
  const x = N.resgatar(db, db.r, ym, 8000); db[x.id] = x; assert.deepEqual([N.pote(db, db.r, ym), N.basePlano(db, ym), N.resumo(db, ym).tenho, N.resumo(db, ym).base], [12000, 508000, antes.tenho, 500000]);
  for (const r of N.encerrarPote(db, db.r, ym)) db[r.id] = r; db.r.jeito = "mes"; assert.deepEqual([N.pote(db, db.r, ym), N.pote(db, db.r, "2027-03"), db[x.id].valor, N.resumo(db, ym).tenho], [0, 0, 20000, antes.tenho]); assert.deepEqual(N.encerrarPote(db, db.r, ym), []);
});
test("sazonal: a sugestão repete o que você guarda, fecha a conta e é o último a cobrir os extras", () => {
  const db = mapa(saz("r"), saz("p", { ordem: 51 }), sal("2026-12", 600000), pl("2026-12", { r: 20000, p: 10000 })), { lim } = cheio(db);
  assert.equal(Object.values(lim).reduce((n, x) => n + x, 0), 600000); assert.ok(lim.r > lim.p && lim.p > 0); assert.ok(Math.abs(lim.r / lim.p - 2) < .3);
  const d = mapa(saz("r"), pl("2027-01", { r: 90000 }), pl("2027-02", { r: 0, "cat-diversao": 1000, "cat-mercado": 9000 }), lanc("x", "2027-02-10", 5000, "diversao")); assert.deepEqual(N.fontes(d, "cat-diversao", "2027-02").map(f => f.c.id), ["cat-mercado", "r"]);
});
test("sazonal: cinco anos de registros continuam rápidos", () => {
  const rs = []; for (let i = 0; i < 3600; i++) rs.push(lanc("l" + i, N.addDias("2027-01-04", i / 2 | 0), 1000, i % 3 ? "mercado" : "saude"));
  const ms = Array.from({ length: 60 }, (_, i) => N.addMes("2027-01", i)), db = mapa(...rs, ...["a", "b", "c", "d", "e", "f"].map(x => saz(x)), ...ms.flatMap(m => [sal(m, 1), pl(m, { a: 100 })])), t = performance.now(); N.resumo(db, "2031-12"); const gasto = performance.now() - t; assert.equal(N.pote(db, db.a, "2031-12"), 5900); assert.ok(gasto < 600, "resumo levou " + Math.round(gasto) + " ms"); console.log("resumo após 5 anos:", Math.round(gasto), "ms");
});

test("a sugestão repete as contas do último plano e parte do que você planejou", () => {
  const db = mapa(pl("2026-12", { "cat-casa": 91237, "cat-mercado": 100000 })); const { lim } = cheio(db, { hoje: "2026-12-26" }); assert.equal(lim["cat-casa"], 91237); assert.equal(lim["cat-mercado"], 100000); assert.equal(total(db, "2027-01", lim), 600000);
  db.g = lanc("g", "2026-12-05", 40000, "mercado"); assert.equal(cheio(db, { hoje: "2026-12-26" }).lim["cat-mercado"], 100000); assert.equal(cheio(db).lim["cat-mercado"], 80000); // mês correndo não entra na média
});
test("previsão: salário esperado vale do mês dito em diante, até cair outro", () => {
  const db = mapa(sal("2026-12", 600000), { id: "prev-2027-03", k: "previsao", ym: "2027-03", valor: 800000 }), v = m => N.rendaPrevista(db, m); assert.deepEqual(["2026-11", "2027-01", "2027-03", "2027-08"].map(v), [0, 600000, 800000, 800000]); db["sal-2027-04"] = sal("2027-04", 810000); assert.equal(v("2027-05"), 810000);
});
test("previsão: separa o comprometido do previsto, e a soma fecha", () => {
  const db = mapa(sal("2026-12", 600000), { id: "cartao", k: "cartao", venc: 7 }, pl("2026-12", { "cat-casa": 90000, "cat-mercado": 50000 }), conta("net", "cat-casa", 10000), { id: "div", k: "divida", nome: "Empréstimo", valor: 30000, n: 5, inicio: "2026-12" }, { id: "cel", k: "divida", nome: "Celular", valor: 20000, n: 5, inicio: "2026-12", compra: true, cat: "cat-saude" }, lanc("m", "2026-12-20", 15000, "mercado", { meio: "Crédito", ref: "2027-01" }));
  const p = N.prever(db, "2027-01", "2026-12-26"); assert.deepEqual([p.renda, p.doacao, p.contas.map(x => x.valor), p.parcelas.map(x => x.valor), p.fatura], [600000, 60000, [80000, 10000], [30000], 35000]); assert.equal(p.comprometido, 215000);
  assert.deepEqual(p.previstos.filter(x => x.c.id === "cat-mercado").map(x => [x.valor, x.ja]), [[35000, 15000]]); assert.equal(p.renda, p.comprometido + p.previsto + p.investir); assert.ok(p.investir > 100000);
  assert.equal(N.prever(db, "2027-06", "2026-12-26").parcelas.length, 0); assert.ok(N.prever(mapa(), "2027-01", "2026-12-26").renda === 0);
});
test("previsão: em 1.000 cenários, investir é o mesmo que a sugestão do plano daria", () => {
  let x = 11; const rnd = n => (x = x * 48271 % 2147483647) % n, ids = N.PADRAO.filter(c => c.tipo === "gasto").map(c => c.id);
  for (let i = 0; i < 1000; i++) {
    const db = mapa(saz("r"), sal("2026-12", 300000 + rnd(700000)), pl("2026-12", { r: rnd(20000), "cat-casa": rnd(90000), "cat-mercado": rnd(90000) }), pl("2027-01", { r: rnd(20000) }), ...Array.from({ length: rnd(5) }, (_, j) => ({ id: "d" + j, k: "divida", nome: "d", valor: rnd(40000) + 1, n: 1 + rnd(9), inicio: "2027-01", cat: ids[rnd(ids.length)], cartao: !rnd(2) })), ...Array.from({ length: rnd(6) }, (_, j) => ({ ...lanc("l" + j, "2027-01-20", rnd(30000) + 1, "x"), cat: rnd(4) ? ids[rnd(ids.length)] : "r", meio: "Crédito", ref: "2027-02" })), ...(rnd(2) ? [conta("k", ids[rnd(ids.length)], rnd(60000) + 1), conta("i", "cat-investimento", rnd(20000) + 1)] : []));
    const p = N.prever(db, "2027-02", "2027-01-25"), s = N.sugerir(db, "2027-02", { renda: p.renda, base: p.renda, min: p.doacao, parcial: false, hoje: "2027-01-25" });
    assert.ok(p.previstos.every(y => y.valor > 0)); if (!s.apertado) assert.equal(p.investir, s.lim["cat-investimento"]); else assert.ok(p.investir <= s.lim["cat-investimento"]);
  }
});
