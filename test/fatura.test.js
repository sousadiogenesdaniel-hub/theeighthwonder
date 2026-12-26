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
  assert.deepEqual([a.ja.map(x => x.valor), a.novos.map(x => x.nome)], [[5000, 3334], ["Outro", "Bar"]]); // o Pix de 70 não é a compra de 70 no cartão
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
