import test from "node:test";
import assert from "node:assert/strict";
import * as N from "../js/nucleo.js";
import * as F from "../js/fatura.js";

const mapa = (...rs) => Object.fromEntries([...N.PADRAO, ...rs].map(r => [r.id, { u: 1, c: 1, ...r }]));
const trn = (id, data, valor, memo) => `<STMTTRN>\n<TRNTYPE>DEBIT</TRNTYPE>\n<DTPOSTED>${data.replace(/-/g, "")}000000[-3:BRT]</DTPOSTED>\n<TRNAMT>${valor}</TRNAMT>\n<FITID>${id}</FITID>\n<MEMO>${memo}</MEMO>\n</STMTTRN>`;
const ofx = (...ts) => `OFXHEADER:100\nENCODING:UTF-8\n\n<OFX><CREDITCARDMSGSRSV1><BANKTRANLIST><DTSTART>20261031<DTEND>20261130\n${ts.join("\n")}</BANKTRANLIST></CREDITCARDMSGSRSV1></OFX>`;
const BASE = ofx(trn("a1", "2026-11-03", "-45.90", "Padaria Exemplo &amp; Cia"), trn("a2", "2026-11-05", "-1234.50", "Loja X - Parcela 2/6"), trn("a3", "2026-11-07", "900.00", "Pagamento recebido"), trn("a4", "2026-11-09", "-60.00", "Coisa Y"), trn("a5", "2026-11-10", "60.00", "Estorno de Coisa Y"), trn("a6", "2026-11-12", "-20.00", "Padaria Exemplo &amp; Cia"));

test("lê OFX: sinais, entidades, parcela, pagamento fora e vencimento pelo nome", () => {
  const f = F.ler(BASE, "Fatura_2026-12-07.ofx");
  assert.equal(f.venc, "2026-12-07"); assert.equal(F.ler(BASE).venc, "2026-12-07");
  assert.deepEqual(f.itens.map(x => [x.data, x.valor, x.nome, x.parc]), [["2026-11-03", 4590, "Padaria Exemplo & Cia", null], ["2026-11-05", 123450, "Loja X", { k: 2, n: 6 }], ["2026-11-09", 6000, "Coisa Y", null], ["2026-11-10", -6000, "Estorno de Coisa Y", null], ["2026-11-12", 2000, "Padaria Exemplo & Cia", null]]);
});
test("lê OFX sem fechar as marcas e em windows-1252, e CSV", () => {
  const t = "<OFX><CREDITCARDMSGSRSV1><STMTTRN><TRNTYPE>DEBIT\n<DTPOSTED>20261103\n<TRNAMT>-10,5\n<FITID>1\n<MEMO>Pão\n</STMTTRN></OFX>";
  assert.deepEqual(F.ler(F.decodificar(Uint8Array.from(t, c => c.charCodeAt(0)))).itens.map(x => [x.valor, x.nome]), [[1050, "Pão"]]);
  const c = F.ler('date,title,amount\n2026-11-03,"Bar, do Zé",45.9\n2026-11-03,"Bar, do Zé",45.9\n2026-11-04,Pagamento recebido,-500\n2026-11-05,Loja - 1/3,"1.200,00"\n');
  assert.deepEqual(c.itens.map(x => [x.valor, x.nome, x.parc?.n]), [[4590, "Bar, do Zé", undefined], [4590, "Bar, do Zé", undefined], [120000, "Loja", 3]]);
  assert.equal(new Set(c.itens.map(x => x.id)).size, 3); // duas compras iguais no mesmo dia são duas
});
test("arquivo errado explica o motivo", () => {
  assert.match(F.ler("<OFX><BANKMSGSRSV1></OFX>").erro, /extrato da conta/); for (const t of ["", "oi", "a,b\n1,2", "%PDF-1.4"]) assert.match(F.ler(t).erro, /Não achei/);
});
test("categoria: a escolha feita vale mais que o palpite", () => {
  const db = mapa(); assert.deepEqual(["IFD*Bar", "UBER *TRIP", "Drogaria 12", "Supermercado Z", "Mercado Livre", "Loja X"].map(n => F.categoria(db, n)), ["cat-lanchonete", "cat-transporte", "cat-saude", "cat-mercado", "", ""]);
  db[F.idLoja("Padaria 77")] = { id: F.idLoja("Padaria 77"), k: "loja", cat: "cat-mercado" }; assert.equal(F.categoria(db, "PADARIA 78"), "cat-mercado");
  db["cat-mercado"].arq = true; assert.equal(F.categoria(db, "PADARIA 78"), "cat-lanchonete");
});
const aplicar = (db, rs) => rs.forEach(r => { db[r.id] = { u: 1, c: 1, ...r }; });
const importar = (db, itens, ref, venc) => { const a = F.analisar(db, itens, ref); aplicar(db, F.registros(db, a, () => "cat-mercado", ref, venc, venc)); return a; };
test("importar duas vezes não duplica, e o estorno anula a compra", () => {
  const db = mapa(), { itens, venc } = F.ler(BASE), a = importar(db, itens, "2026-12", venc);
  assert.deepEqual([a.novos.length, a.estornos, a.soltos.length, a.total], [3, 1, 0, 130040]); assert.equal(N.gasto(db, db["cat-mercado"], "2026-12"), 130040);
  assert.deepEqual([1, 2, 3, 4, 5].map(i => N.comprometido(db, N.addMes("2026-12", i))), [123450, 123450, 123450, 123450, 0]);
  const b = importar(db, itens, "2026-12", venc); assert.deepEqual([b.novos.length, b.ja.length], [0, 3]); assert.equal(N.gasto(db, db["cat-mercado"], "2026-12"), 130040);
  const l = N.pagamentos(db, "2026-12").linhas; assert.deepEqual(l.map(x => [x.tipo, x.valor, x.pago]), [["fatura", 130040, true]]);
  // a parcela 3/6 da fatura seguinte já está prevista
  const c = F.analisar(db, F.ler(ofx(trn("b1", "2026-12-05", "-1234.52", "Loja X - Parcela 3/6"))).itens, "2027-01"); assert.deepEqual([c.novos.length, c.ja.length, c.muda.length], [0, 1, 0]);
});
test("reconhece o que foi registrado à mão, e passa para o mês da fatura", () => {
  const db = mapa({ id: "m", k: "lanc", data: "2026-12-26", valor: 5000, cat: "cat-diversao", meio: "Crédito" }, { id: "px", k: "lanc", data: "2026-12-26", valor: 7000, cat: "cat-diversao", meio: "Pix" }, { id: "p1", k: "lanc", data: "2026-12-27", valor: 3334, cat: "cat-diversao", meio: "Crédito", parc: "dv" }, { id: "dv", k: "divida", nome: "Tênis", valor: 3333, n: 3, inicio: "2026-12", compra: true });
  const a = importar(db, F.ler(ofx(trn("1", "2026-12-27", "-50.00", "Cinema"), trn("2", "2026-12-26", "-50.00", "Outro"), trn("3", "2026-12-26", "-70.00", "Bar"), trn("4", "2026-12-28", "-33.34", "Tenis - Parcela 1/3"))).itens, "2027-01", "2027-01-07");
  assert.deepEqual([a.ja.map(x => x.valor), a.novos.map(x => x.nome), a.duvidas.map(d => [d.x.nome, d.l.id])], [[5000, 3334], ["Outro"], [["Bar", "px"]]]); // o Pix de 70 pode não ser a compra de 70 no cartão: pergunta
  assert.deepEqual([db.m.ref, db.p1.ref, db.dv.inicio], ["2027-01", "2027-01", "2027-01"]); assert.equal(N.gasto(db, db["cat-diversao"], "2026-12"), 7000); assert.equal(N.comprometido(db, "2027-02"), 3333);
});
test("cartão: a compra conta no mês em que a fatura é paga", () => {
  const db = mapa({ id: "a", k: "lanc", data: "2026-12-26", valor: 9000, cat: "cat-diversao", meio: "Crédito", parc: "d" }, { id: "d", k: "divida", valor: 9000, n: 2, inicio: "2026-12", compra: true }, { id: "plano-2026-12", k: "plano", limites: { "cat-diversao": 20000 } });
  assert.equal(N.refCartao(db, "2026-12-26"), null); aplicar(db, N.ligarCartao(db, 7));
  assert.deepEqual(["2026-11-29", "2026-11-30", "2026-12-30", "2026-12-31"].map(d => N.vencimentoDe(db, d)), ["2026-12-07", "2027-01-07", "2027-01-07", "2027-02-07"]);
  assert.deepEqual([db.a.ref, db.d.inicio], ["2027-01", "2027-01"]); const c = db["cat-diversao"];
  assert.deepEqual([N.gasto(db, c, "2026-12"), N.gasto(db, c, "2027-01"), N.curtir(db, c, "2026-12")], [0, 9000, 11000]); assert.deepEqual([N.lancDo(db, "2026-12").length, N.naProxima(db, "2026-12").length, N.lancDo(db, "2027-01").length], [0, 1, 1]);
  db.cartao.venc = 31; assert.equal(N.vencimentoDe(db, "2027-02-10"), "2027-02-28");
});
test("loja com compras de tipos diferentes: o app para de adivinhar", () => {
  const db = mapa(), k = F.chaveLoja("Bazar Exemplo"), l = (id, cat) => { db[id] = { id, k: "lanc", data: "2026-11-05", valor: 1, cat, meio: "Crédito", desc: "Bazar Exemplo", loja: k, fat: "fat-2026-12" }; };
  assert.equal(F.memoria(db, k), null); l("imp-1", "cat-mercado"); aplicar(db, [F.memoria(db, k)]); assert.equal(F.categoria(db, "BAZAR EXEMPLO 2"), "cat-mercado");
  l("imp-2", "cat-diversao"); aplicar(db, [F.memoria(db, k)]); assert.deepEqual([F.varia(db, "Bazar Exemplo"), F.categoria(db, "Bazar Exemplo")], [true, ""]);
  l("imp-2", "cat-mercado"); aplicar(db, [F.memoria(db, k)]); assert.deepEqual([F.varia(db, "Bazar Exemplo"), F.categoria(db, "Bazar Exemplo")], [false, "cat-mercado"]);
});
test("a parcela conta na categoria dela todo mês, sem mexer no total", () => {
  const ym = "2027-01", db = mapa({ id: "x", k: "cat", nome: "Compras", tipo: "gasto", ordem: 99 }, { id: "sal-" + ym, k: "entrada", data: "2027-01-04", valor: 500000, doa: true }, { id: "plano-" + ym, k: "plano", limites: { x: 10000 } },
    { id: "cel", k: "divida", nome: "Celular", valor: 20000, n: 6, de: 5, inicio: "2026-12", compra: true, cat: "x" }, { id: "pos", k: "divida", nome: "Curso", valor: 40000, n: 3, inicio: "2026-12", cat: "x" }, { id: "emp", k: "divida", nome: "Empréstimo", valor: 5000, n: 9, inicio: "2026-12" });
  const x = db.x, v = () => [N.limite(db, x, ym), N.gasto(db, x, ym), N.reservado(db, x, ym), N.livre(db, x, ym)];
  assert.deepEqual(v(), [70000, 20000, 40000, 10000]); // a do cartão já saiu na fatura; a do curso espera o check
  assert.equal(N.cats(db).reduce((n, c) => n + N.limite(db, c, ym), 0), 10000 + N.comprometido(db, ym)); assert.equal(N.limite(db, db["cat-dividas"], ym), 5000);
  db[N.pgId(ym, "pos")] = { id: N.pgId(ym, "pos"), k: "pago", data: "2027-01-05" }; assert.deepEqual(v(), [70000, 60000, 0, 10000]); assert.equal(N.resumo(db, ym).saiu, 60000);
  assert.deepEqual(["2027-02", "2027-03", "2027-06"].map(m => N.emParcelas(db, "x", m)), [60000, 20000, 0]);
  x.arq = true; assert.equal(N.emParcelas(db, "x", ym), 0); assert.equal(N.emParcelas(db, "cat-dividas", ym), 65000); x.arq = false;
  delete db.cel.cat; db.l = { id: "l", k: "lanc", data: "2026-11-01", ref: "2026-12", valor: 20000, cat: "x", meio: "Crédito", parc: "cel" }; assert.equal(N.catDaParcela(db, db.cel), "x"); // importada antes desta versão
});
test("com parcelas em qualquer categoria, a sugestão ainda fecha a conta", () => {
  let s = 7; const r = n => (s = s * 48271 % 2147483647) % n;
  for (let i = 0; i < 1500; i++) {
    const ym = "2027-01", cs = N.PADRAO.filter(c => c.tipo === "gasto").map(c => c.id), db = mapa(...Array.from({ length: r(6) }, (_, j) => ({ id: "d" + j, k: "divida", nome: "p", valor: r(60000), n: 1 + r(9), inicio: "2026-12", cat: cs[r(cs.length + 1)], compra: !r(2), cartao: !r(3) }))), renda = 300000 + r(600000), min = Math.ceil(renda / 10);
    const { lim } = N.sugerir(db, ym, { renda, base: renda, min, parcial: false, hoje: "2027-01-04" }), a = N.areas(db, lim, ym);
    assert.equal(Object.values(lim).reduce((n, v) => n + v, 0) + N.comprometido(db, ym), renda); assert.equal(Object.values(a).reduce((n, v) => n + v, 0), renda); assert.ok(Object.values(lim).every(v => v >= 0));
  }
});
const it = (id, data, valor, nome, parc = null) => ({ id: "imp-" + id, data, valor, nome, parc }), reg = (id, data, valor, o = {}) => ({ id, k: "lanc", data, valor, cat: "cat-lanchonete", meio: "Crédito", desc: id, ref: "2027-01", ...o });
test("anotada à mão e importada duas vezes continua uma só", () => {
  const db = mapa(reg("m", "2026-12-10", 5000)), its = [it("1", "2026-12-10", 5000, "Loja")];
  for (let i = 0; i < 3; i++) assert.deepEqual([importar(db, its, "2027-01", "2027-01-07").novos.length, N.lista(db, "lanc").length], [0, 1]);
  delete db.m.imp; assert.equal(importar(db, its, "2027-01", "2027-01-07").novos.length, 0); assert.equal(db.m.imp, "imp-1"); // importada antes desta versão
});
test("é a mesma compra? pergunta o parecido, junta ou separa, e desfaz", () => {
  const novo = () => mapa({ id: "cartao", k: "cartao", venc: 7 }, reg("doce", "2026-12-10", 5000), reg("pix", "2026-12-12", 3000, { meio: "Pix", ref: undefined }), reg("longe", "2026-12-02", 1500), reg("net", "2026-12-11", 5590, { conta: "ct", meio: "conta do mês", ref: "2026-12" }), reg("tenis", "2026-12-14", 20000, { parc: "dt" }), { id: "dt", k: "divida", valor: 20000, n: 3, inicio: "2027-01", compra: true },
    reg("nada", "2026-12-15", 9900), reg("tarde", "2026-12-29", 700));
  const its = [it("1", "2026-12-11", 4987, "Loja A"), it("2", "2026-12-12", 3000, "Loja B"), it("3", "2026-12-09", 1500, "Loja C"), it("4", "2026-12-12", 5590, "Loja D"), it("5", "2026-12-15", 19990, "Loja E", { k: 1, n: 3 }), it("6", "2026-12-15", 4000, "Loja F")];
  let db = novo(), a = F.analisar(db, its, "2027-01"); const p = a.duvidas.map(d => [d.x.nome.slice(-1), d.l.id]).sort();
  assert.deepEqual(p, [["A", "doce"], ["B", "pix"], ["C", "longe"], ["D", "net"], ["E", "tenis"]]); assert.deepEqual([a.novos.map(x => x.nome), a.ja.length, a.sobras.map(l => l.id)], [["Loja F"], 0, ["nada", "tarde"]]);
  const resp = sim => Object.fromEntries(a.duvidas.map(d => [d.x.id, { l: d.l.id, sim }])), ir = sim => { const r = F.analisar(db, its, "2027-01", resp(sim)); aplicar(db, F.registros(db, r, () => "cat-mercado", "2027-01", "2027-01-07", null)); return r; };
  const antes = JSON.stringify(novo()), v = id => [db[id].valor, db[id].meio, db[id].ref, db[id].cat]; ir(true);
  assert.deepEqual([v("doce"), v("pix"), v("net")], [[4987, "Crédito", "2027-01", "cat-lanchonete"], [3000, "Crédito", "2027-01", "cat-lanchonete"], [5590, "conta do mês", "2026-12", "cat-lanchonete"]]); assert.deepEqual([db.dt.valor, N.gasto(db, db["cat-mercado"], "2027-01")], [19990, 4000]);
  const b = F.analisar(db, its, "2027-01"); assert.deepEqual([b.novos.length, b.duvidas.length, b.ja.length], [0, 0, 6]); // de novo: nada muda
  aplicar(db, F.mover(db, db.nada, "tirar", "2027-01")); aplicar(db, F.mover(db, db.tarde, "prox", "2027-01")); assert.deepEqual([!!db.nada.del, db.tarde.ref], [true, "2027-02"]); db.tarde.ref = "2027-01";
  db = JSON.parse(JSON.stringify(db)); const { some, volta } = F.desfazer(db, "2027-01"); aplicar(db, volta); for (const id of some) delete db[id]; delete db.net.imp; assert.deepEqual(JSON.parse(JSON.stringify(db)), JSON.parse(antes));
  db = novo(); assert.equal(ir(false).novos.length, 6); assert.deepEqual([v("doce")[0], N.lista(db, "lanc").length], [5000, 13]);
});
test("o que é diferente demais não vira pergunta", () => {
  const db = mapa(reg("a", "2026-12-10", 5000), reg("b", "2026-12-10", 800, { meio: "Pix" }), reg("c", "2026-12-10", 3000, { cat: "cat-doacao" }));
  assert.deepEqual(F.analisar(db, [it("1", "2026-12-10", 4400, "A"), it("2", "2026-12-14", 4990, "B"), it("3", "2026-12-10", 790, "C"), it("4", "2026-12-21", 5000, "D"), it("5", "2026-12-10", 3000, "E")], "2027-01").duvidas, []);
});
test("desvio: o palpite de uma categoria vai para outra, e a escolha da loja ainda vale mais", () => {
  const db = mapa({ id: "x", k: "cat", nome: "Meu mercado", tipo: "gasto", ordem: 50 }, { id: F.idDesvio("cat-mercado"), k: "desvio", para: "x" }); assert.deepEqual(["Supermercado Z", "Drogaria 1"].map(n => F.categoria(db, n)), ["x", "cat-saude"]);
  db[F.idLoja("Supermercado Z")] = { id: F.idLoja("Supermercado Z"), k: "loja", cat: "cat-mercado" }; assert.equal(F.categoria(db, "Supermercado Z"), "cat-mercado"); assert.equal(F.categoria(db, "Atacado W"), "x"); db.x.arq = true; assert.equal(F.categoria(db, "Atacado W"), "cat-mercado");
});
