import test from "node:test";
import assert from "node:assert/strict";
import * as N from "../js/nucleo.js";

const mapa = (...rs) => Object.fromEntries([...N.PADRAO, ...rs].map((r, i) => [r.id, { u: 1, c: i, ...r }]));
const item = (id, o = {}) => ({ id, k: "item", nome: id, lista: "contas", tipo: "fixa", inicio: "2026-12", ...o });
const deb = (o = {}) => ({ id: "d", k: "debito", nome: "Curso", valor: 10000, n: 5, pagas: 2, inicio: "2026-12", ...o });
const ok = (ym, id, valor) => ({ id: N.idFeito(ym, id), k: "feito", ym, item: id, valor, data: ym + "-05" });
const rec = (id, o = {}) => ({ id, k: "receita", tipo: "salario", nome: "", ym: "2026-12", bruto: 600000, descontos: [], ...o });
const v = (db, ym, q = "contas") => N.linhas(db, ym, q).map(x => [x.id, x.valor, x.pago, x.aprox]);

test("datas e valores", () => {
  assert.equal(N.addMes("2026-12", 1), "2027-01"); assert.equal(N.addMes("2026-01", -1), "2025-12"); assert.equal(N.difMes("2026-11", "2027-02"), 3); assert.equal(N.diaMes("2026-12-01"), "1º de dezembro");
  for (const [t, n] of [["1.234,05", 123405], ["1.234", 123400], ["45,9", 4590], ["45.90", 4590], ["R$ 20", 2000], ["", 0], ["abc", 0], ["-5", 0]]) assert.equal(N.lerValor(t), n, t);
  assert.equal(N.brl(-1250), "−R$\u00a012,50"); assert.equal(N.brl(0), "R$\u00a00");
});
test("juntar dois aparelhos: fica o mais novo, nos dois sentidos", () => {
  const a = { x: { id: "x", u: 5, v: 1 }, y: { id: "y", u: 1 } }, b = { x: { id: "x", u: 3, v: 2 }, z: { id: "z", u: 2 }, y: { id: "y", u: 1, w: 1 } };
  assert.ok(N.iguais(N.juntar(a, b), N.juntar(b, a))); assert.equal(N.juntar(a, b).x.v, 1);
});
test("receita: impostos saem do bruto, e só o salário é oferecido de novo", () => {
  const db = mapa(rec("a", { descontos: [{ nome: "IR", valor: 90000 }, { nome: "Prev", valor: 60000 }] }), rec("b", { nome: "Outro emprego", bruto: 100000 }), rec("c", { tipo: "decimo" }));
  assert.equal(N.liquido(db.a), 450000); assert.equal(N.placar(db, "2026-12").entrou, 1150000);
  assert.deepEqual(N.aRepetir(db, "2027-01").map(r => r.id), ["a", "b"]);
  const r = N.repetida(db.a, "2027-01"); db[r.id] = { ...r, c: 9 }; assert.equal(N.liquido(r), 450000); assert.equal(N.repetida(db.a, "2027-01").id, r.id); assert.deepEqual(N.aRepetir(db, "2027-01").map(r => r.id), ["b"]);
  const f = N.repetida(db[r.id], "2027-02"); assert.equal(f.raiz, "a"); assert.deepEqual(N.aRepetir(db, "2027-02").map(r => r.id), [r.id]);
});
test("placar: check desconta, nas duas listas, e desmarcar devolve", () => {
  const db = mapa(rec("s"), item("net", { valor: 10000 }), item("luz", { tipo: "variavel" }), item("inv", { lista: "outros", valor: 50000 }), deb());
  assert.deepEqual(N.placar(db, "2026-12"), { entrou: 600000, contas: 0, outros: 0, falta: 70000, sobra: 600000, depois: 530000 });
  Object.assign(db, mapa(ok("2026-12", "net", 10000), ok("2026-12", "inv", 50000), ok("2026-12", "d", 10000)));
  assert.deepEqual(N.placar(db, "2026-12"), { entrou: 600000, contas: 20000, outros: 50000, falta: 0, sobra: 530000, depois: 530000 });
  db[N.idFeito("2026-12", "inv")].del = true; assert.equal(N.placar(db, "2026-12").sobra, 580000);
});
test("conta fixa repete, com valor só deste mês ou daqui em diante; os meses passados não mudam", () => {
  const db = mapa(item("net", { valor: 10000 }), { id: N.idDesde("2027-02", "net"), k: "desde", ym: "2027-02", item: "net", valor: 12000 }, { id: N.idValor("2027-03", "net"), k: "valor", ym: "2027-03", item: "net", valor: 5000 });
  assert.deepEqual(["2026-11", "2026-12", "2027-01", "2027-02", "2027-03", "2027-04"].map(m => N.linhas(db, m, "contas")[0]?.valor), [undefined, 10000, 10000, 12000, 5000, 12000]);
});
test("conta variável volta todo mês sem valor e mostra o último como referência", () => {
  const db = mapa(item("luz", { tipo: "variavel" }), { id: N.idValor("2026-12", "luz"), k: "valor", ym: "2026-12", item: "luz", valor: 4500 }, ok("2027-01", "luz", 5200));
  assert.deepEqual([v(db, "2026-12"), v(db, "2027-01"), v(db, "2027-02")], [[["luz", 4500, false, false]], [["luz", 5200, true, false]], [["luz", 5200, false, true]]]);
});
test("só neste mês, apagada daqui em diante e pulada", () => {
  const db = mapa(item("a", { tipo: "unica", valor: 1, fim: "2026-12" }), item("b", { valor: 2, fim: "2027-01" }), item("c", { valor: 3 }), { id: N.idValor("2027-01", "c"), k: "valor", ym: "2027-01", item: "c", pula: true });
  assert.deepEqual(["2026-12", "2027-01", "2027-02"].map(m => N.linhas(db, m, "contas").map(x => x.id).join("")), ["abc", "b", "c"]);
});
test("dívida: aparece em Contas até a última parcela e some", () => {
  const db = mapa(deb()), ms = ["2026-11", "2026-12", "2027-01", "2027-02", "2027-03"];
  assert.deepEqual(ms.map(m => N.linhas(db, m, "contas")[0]?.parc), [undefined, 3, 4, 5, undefined]); assert.equal(N.situacao(db, db.d).falta, 30000);
  Object.assign(db, mapa(ok("2026-12", "d", 10000))); let s = N.situacao(db, db.d); assert.deepEqual([s.falta, s.pagas, s.fim], [20000, 3, "2027-02"]);
  db.p = { id: N.idValor("2027-01", "d"), k: "valor", pula: true }; db[db.p.id] = db.p; delete db.p; assert.deepEqual(ms.map(m => N.linhas(db, m, "contas")[0]?.parc), [undefined, 3, undefined, 4, 5]); // pulou janeiro: acaba um mês depois
});
test("quitar de uma vez: o mês fica com o que foi pago e os próximos somem", () => {
  const db = mapa(deb({ quitada: "2027-01" }), ok("2026-12", "d", 10000), ok("2027-01", "d", 18000)); assert.deepEqual(["2026-12", "2027-01", "2027-02"].map(m => N.linhas(db, m, "contas").map(x => x.valor)), [[10000], [18000], []]); assert.equal(N.situacao(db, db.d).falta, 0);
  const cedo = mapa(deb({ inicio: "2027-03", quitada: "2027-01" }), ok("2027-01", "d", 25000)); assert.equal(N.linhas(cedo, "2027-01", "contas")[0].valor, 25000); assert.equal(N.linhas(cedo, "2027-03", "contas").length, 0); // quitou antes da próxima parcela
});
test("o que ficou sem check em meses passados é lembrado", () => {
  const db = mapa(item("net", { valor: 1 }), item("inv", { lista: "outros", valor: 1 }), ok("2026-12", "net", 1)); assert.deepEqual(N.pendentes(db, "2027-02"), [{ ym: "2027-01", n: 2 }, { ym: "2026-12", n: 1 }]); assert.deepEqual(N.pendentes(db, "2026-12"), []);
});
test("em 2.000 cenários: o placar é sempre a soma das linhas, e a dívida paga até o fim zera", () => {
  let x = 9; const rnd = n => (x = x * 48271 % 2147483647) % n, tipos = ["fixa", "variavel", "unica"];
  for (let i = 0; i < 2000; i++) {
    const n = 1 + rnd(9), pagas = rnd(n), db = mapa(rec("s", { bruto: rnd(900000) + 1 }), deb({ n, pagas, valor: rnd(50000) + 1 }), ...Array.from({ length: 5 }, (_, j) => item("i" + j, { tipo: tipos[rnd(3)], valor: rnd(90000) + 1, lista: rnd(2) ? "contas" : "outros" })));
    for (const q of ["contas", "outros"]) for (const l of N.linhas(db, "2026-12", q)) if (rnd(2)) Object.assign(db, mapa(ok("2026-12", l.id, l.valor)));
    const p = N.placar(db, "2026-12"), ls = [...N.linhas(db, "2026-12", "contas"), ...N.linhas(db, "2026-12", "outros")]; assert.equal(p.entrou - p.sobra + p.falta, N.soma(ls, l => l.valor)); assert.equal(p.depois, p.sobra - p.falta);
    const cal = N.calendario(db, db.d); assert.equal(cal.length, n - pagas); for (const c of cal) Object.assign(db, mapa(ok(c.ym, "d", db.d.valor))); assert.equal(N.situacao(db, db.d).falta, 0); assert.equal(N.linhas(db, N.addMes(cal.at(-1).ym, 1), "contas").some(l => l.id === "d"), false);
  }
});
test("previsão: fecha com o placar de Contas, separa o certo do estimado e repete o último valor", () => {
  const db = mapa(rec("s"), rec("dt", { tipo: "decimo", bruto: 300000 }), item("net", { valor: 10000 }), item("luz", { tipo: "variavel" }), ok("2026-12", "luz", 5000), item("inv", { lista: "outros", valor: 50000 }), deb());
  const p = N.prever(db, "2027-01"); assert.deepEqual([p.entra, p.estimada, p.certo, p.sai, p.sobra, p.acabam], [600000, true, 20000, 75000, 525000, []]); // 13º não se repete
  assert.deepEqual(N.prever(db, "2027-02").acabam, ["Curso"]); assert.equal(N.prever(db, "2027-03").sobra, 535000);
  db[N.idValor("2027-02", "luz")] = { id: N.idValor("2027-02", "luz"), k: "valor", ym: "2027-02", item: "luz", valor: 8000 }; assert.deepEqual(["2027-01", "2027-02", "2027-12"].map(m => N.prever(db, m).variam[0].valor), [5000, 8000, 8000]);
  db.x = rec("x", { ym: "2027-01", tipo: "diarias", bruto: 40000 }); assert.equal(N.prever(db, "2027-01").entra, 640000); db.y = rec("y", { ym: "2027-01", bruto: 610000 }); const q = N.prever(db, "2027-01"); assert.deepEqual([q.entra, q.estimada, q.sobra], [650000, false, N.placar(db, "2027-01").depois]);
});
test("previsão: salário informado vale do mês dito em diante, até cair outro", () => {
  const db = mapa(rec("s"), { id: "prev-2027-04", k: "previsao", ym: "2027-04", valor: 800000 }), v = () => ["2026-11", "2027-03", "2027-04", "2027-09"].map(m => N.salarioPrevisto(db, m)); assert.deepEqual(v(), [0, 600000, 800000, 800000]); db.t = rec("t", { ym: "2027-05", bruto: 810000 }); assert.equal(N.salarioPrevisto(db, "2027-09"), 810000);
});
test("previsão da fatura: as compras à vista se repetem e as parcelas vão acabando, separadas ou não", () => {
  const c = (id, valor, parc) => ({ id, k: "compra", banco: "nu", tipo: "cartao", ym: "2026-12", data: "2026-11-05", nome: id, valor, grupo: "", ...(parc ? { parc } : {}) });
  const db = mapa(rec("s"), item("fat", { nome: "Fatura do cartão", tipo: "variavel" }), ok("2026-12", "fat", 100000), c("a", 20000, { k: 5, n: 7 }), c("b", 10000, { k: 1, n: 2 }), c("m", 70000)), ms = ["2027-01", "2027-02", "2027-03"], tot = () => ms.map(m => [N.prever(db, m).sai, N.prever(db, m).certo]);
  assert.deepEqual(tot(), [[100000, 30000], [90000, 20000], [70000, 0]]);
  Object.assign(db, mapa({ ...db.fat, banco: "nu" }, deb({ nome: "Celular", valor: 20000, n: 7, pagas: 5, inicio: "2027-01", cartao: "nu" }))); assert.deepEqual(tot(), [[100000, 30000], [90000, 20000], [70000, 0]]); assert.deepEqual(N.prever(db, "2027-01").parcelas.map(x => x.valor), [20000, 10000]);
  for (const m of ms) assert.equal(N.prever(db, m).sai, N.placar(db, m).falta);
});
test("ajustar um mês: só nele ou dele em diante, em cada tipo de conta", () => {
  const novo = () => mapa(rec("s"), item("net", { valor: 10000 }), item("luz", { tipo: "variavel" }), ok("2026-12", "luz", 5000), item("inv", { lista: "outros", valor: 50000 }), item("doar", { lista: "outros", tipo: "variavel" }), ok("2026-12", "doar", 170000), deb());
  const val = (db, id) => ["2027-01", "2027-02", "2027-03"].map(m => [...N.linhas(db, m, "contas"), ...N.linhas(db, m, "outros")].find(x => x.id === id).valor), poe = (db, novos, vale, ym = "2027-01") => { const rs = N.ajustar(db, ym, novos, vale); for (const r of rs) db[r.id] = { u: 9, c: 9, ...r }; return rs.length; };
  let db = novo(), antes = N.prever(db, "2027-01").sobra; assert.equal(poe(db, { luz: 5000, d: 1, net: 10000 }, "so"), 0); // igual ao que estava, ou dívida: nada
  assert.equal(poe(db, { luz: 3000, net: 9000, inv: 0, doar: 60000 }, "so"), 4); assert.equal(N.prever(db, "2027-01").sobra, antes + 2000 + 1000 + 50000 + 110000);
  assert.deepEqual(["luz", "net", "inv", "doar"].map(id => val(db, id)), [[3000, 5000, 5000], [9000, 10000, 10000], [0, 50000, 50000], [60000, 170000, 170000]]);
  db[N.idFeito("2027-01", "luz")] = ok("2027-01", "luz", 3000); assert.deepEqual(val(db, "luz"), [3000, 5000, 5000]); assert.equal(poe(db, { luz: 100 }, "so"), 0); // já paga não muda
  poe(db, { net: 8000, doar: 65000 }, "frente"); assert.deepEqual([val(db, "net"), val(db, "doar")], [[8000, 8000, 8000], [65000, 65000, 65000]]); // troca o "só" de antes
  poe(db, { luz: 7000 }, "frente", "2027-02"); assert.deepEqual(val(db, "luz"), [3000, 7000, 7000]);
  db = mapa(item("gas", { tipo: "variavel", inicio: "2027-01" })); poe(db, { gas: 4000 }, "so"); assert.deepEqual(val(db, "gas"), [4000, 4000, 4000]); // sem outro valor para repetir
});
test("ajustar a fatura: o valor é o total dela, e a parcela separada continua à parte", () => {
  const db = mapa(rec("s"), item("fat", { nome: "Fatura do cartão", tipo: "variavel", banco: "nu" }), ok("2026-12", "fat", 100000), deb({ nome: "Celular", valor: 20000, n: 7, pagas: 5, inicio: "2027-01", cartao: "nu" })), antes = N.prever(db, "2027-01").sobra;
  for (const r of N.ajustar(db, "2027-01", { fat: 90000 }, "so")) db[r.id] = { u: 9, ...r }; assert.equal(N.prever(db, "2027-01").sobra, antes + 10000); assert.equal(N.linhas(db, "2027-01", "contas")[0].bruto, 90000); assert.equal(N.linhas(db, "2027-02", "contas")[0].bruto, 100000);
});
test("destino: escolhido, do app antigo ou pelo nome", () => {
  const antigo = { ct1: { cat: "cat-doacao" }, ct2: { cat: "cat-investimento" } }, d = (o) => N.destino(antigo, { id: "a", nome: "Coisa", ...o });
  assert.deepEqual([d({ nome: "Investimentos" }), d({ nome: "doações" }), d({ nome: "Dízimo" }), d({ nome: "Tesouro Selic" }), d({ nome: "Reserva" }), d({}), d({ id: "it-ct1" }), d({ id: "it-ct2" }), d({ id: "it-cat-doacao" }), d({ id: "it-cat-investimento" }), d({ nome: "Investimento", destino: "outro" })], ["investimento", "doacao", "doacao", "investimento", "investimento", "outro", "doacao", "investimento", "doacao", "investimento", "outro"]);
  const db = mapa(item("inv", { nome: "Investir", lista: "outros", valor: 100 }), item("net", { nome: "Reserva da casa", valor: 100 })); assert.equal(N.linhas(db, "2026-12", "outros")[0].destino, "investimento"); assert.equal(N.linhas(db, "2026-12", "contas")[0].destino, undefined);
});
test("anotar no cartão: a compra vai para a fatura certa pelo dia do fechamento", () => {
  const db = mapa({ id: "fecha-nu", k: "fecha", banco: "nu", vence: 7, antes: 7 }), f = d => N.faturaDe(db, "nu", d);
  assert.deepEqual(["2026-12-30", "2026-12-31", "2027-01-15", "2027-01-30", "2027-01-31", "2027-02-27", "2027-02-28", "2027-03-30"].map(f), ["2027-01", "2027-02", "2027-02", "2027-02", "2027-03", "2027-03", "2027-04", "2027-04"]);
  db["fecha-nu"] = { ...db["fecha-nu"], vence: 31, antes: 10 }; assert.deepEqual(N.ciclo(db, "nu", "2027-02"), { venc: "2027-02-28", fecha: "2027-02-18" }); assert.deepEqual(["2027-02-17", "2027-02-18"].map(f), ["2027-02", "2027-03"]);
});
test("anotar no cartão: gasta o reservado, só aumenta a fatura se passar, e some quando a compra real chega", () => {
  const nota = (id, valor, data, o = {}) => ({ id, k: "nota", banco: "nu", nome: "", valor, data, ...o }), c = (id, valor, data, ym, parc) => ({ id, k: "compra", banco: "nu", tipo: "cartao", ym, data, nome: id, valor, grupo: "", ...(parc ? { parc } : {}) });
  const db = mapa(rec("s"), { id: "fecha-nu", k: "fecha", banco: "nu", vence: 7, antes: 7 }, item("fat", { nome: "Fatura do cartão", tipo: "variavel" }), ok("2026-12", "fat", 100000), c("p", 30000, "2026-11-02", "2026-12", { k: 2, n: 9 }), c("m", 70000, "2026-11-09", "2026-12")), antes = ["2027-01", "2027-02", "2027-03"].map(m => N.prever(db, m).sai);
  db.n1 = nota("n1", 4000, "2026-12-31"); db.n2 = nota("n2", 6000, "2027-01-05"); assert.deepEqual(["2027-01", "2027-02", "2027-03"].map(m => N.prever(db, m).sai), antes); // ainda cabe: nenhum mês muda
  let f = N.fatura(db, "nu", "2027-02"); assert.deepEqual([f.previsto, f.base, f.anotado, f.cabe, f.importada, f.venc], [100000, 30000, 10000, 60000, false, "2027-02-07"]);
  db.n3 = nota("n3", 65000, "2027-01-10"); f = N.fatura(db, "nu", "2027-02"); assert.deepEqual([f.previsto, f.cabe], [100000, -5000]); const l = N.linhas(db, "2027-02", "contas")[0]; assert.deepEqual([l.valor, l.previsto], [105000, 100000]); assert.deepEqual(["2027-01", "2027-02", "2027-03"].map(m => N.prever(db, m).sai), [antes[0], antes[1] + 5000, antes[2]]);
  const sep = { ...db, d: { ...deb({ nome: "Celular", valor: 30000, n: 9, pagas: 2, inicio: "2027-01", cartao: "nu" }), u: 1, c: 9 }, fat: { ...db.fat, banco: "nu" } }; assert.equal(N.prever(sep, "2027-02").sai, antes[1] + 5000); // parcela separada não conta de novo
  const pago = { ...db, x: ok("2027-02", "fat", 90000) }; pago[pago.x.id] = pago.x; assert.equal(N.linhas(pago, "2027-02", "contas")[0].valor, 90000); // depois do check vale o que foi pago
  // chega a fatura: n1 com um dia de diferença, n2 não veio, e a compra repetida só serve a uma nota
  Object.assign(db, mapa(c("a", 4000, "2027-01-01", "2027-02"), c("b", 65000, "2027-01-10", "2027-02"), c("p3", 30000, "2026-11-02", "2027-02", { k: 4, n: 9 }))); f = N.fatura(db, "nu", "2027-02"); assert.deepEqual([f.importada, f.notas.map(n => n.id), f.base], [true, ["n2"], 99000]); assert.equal(N.linhas(db, "2027-02", "contas")[0].previsto, undefined);
  db.n4 = nota("n4", 4000, "2027-01-02"); assert.deepEqual(N.notasSoltas(db, "nu").map(n => n.id), ["n4", "n2"]); db.n2.para = "2027-03"; assert.equal(N.notasSoltas(db, "nu").find(n => n.id === "n2").ym, "2027-03"); assert.deepEqual(N.notasSoltas(db, "bb"), []);
});
test("locais: os que a pessoa escreveu primeiro, sem repetir, e o anotado aparece na linha da fatura e na previsão", () => {
  const chave = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase(), n = (id, nome, data) => ({ id, k: "nota", banco: "nu", nome, valor: 1000, data }), c = (id, nome, data, o = {}) => ({ id, k: "compra", banco: "nu", tipo: "cartao", ym: "2026-12", data, nome, valor: 500, ...o });
  const db = mapa(rec("s"), { id: "fecha-nu", k: "fecha", banco: "nu", vence: 7, antes: 7 }, item("fat", { nome: "Fatura do cartão", tipo: "variavel" }), ok("2026-12", "fat", 100000), n("a", "Feira do Zé", "2027-01-02"), n("b", "Padaria", "2027-01-03"), n("d", "Padaria", "2027-01-04"), n("e", "", "2027-01-04"), c("f", "FEIRA DO ZE", "2026-11-09"), c("g", "Posto", "2026-11-01"), c("h", "Posto", "2026-11-02"), c("i", "Livro", "2026-11-02"), c("j", "Velha", "2026-10-02", { parc: { k: 3, n: 4 } }), item("p", { nome: "Compra", tipo: "unica", avulso: true }));
  assert.deepEqual(N.locais(db, chave), ["Padaria", "Feira do Zé", "Posto", "Livro"]); assert.equal(N.linhas(db, "2027-02", "contas").find(x => x.id === "fat").anotado, 4000); assert.equal(N.linhas(db, "2027-01", "contas")[0].anotado, undefined); assert.deepEqual(["2027-01", "2027-02"].map(m => N.prever(db, m).anotado), [0, 4000]);
});
