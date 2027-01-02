import test from "node:test";
import assert from "node:assert/strict";
import * as N from "../js/nucleo.js";
import * as F from "../js/fatura.js";

const mapa = (...rs) => Object.fromEntries([...N.PADRAO, ...rs].map(r => [r.id, { u: 1, c: 1, ...r }]));
const trn = (id, data, valor, memo, nome = "") => `<STMTTRN>\n<DTPOSTED>${data.replace(/-/g, "")}000000[-3:BRT]</DTPOSTED>\n<TRNAMT>${valor}</TRNAMT>\n<FITID>${id}</FITID>\n${nome ? `<NAME>${nome}</NAME>\n` : ""}<MEMO>${memo}</MEMO>\n</STMTTRN>`;
const cartao = (...ts) => `OFXHEADER:100\n\n<OFX><CREDITCARDMSGSRSV1><BANKTRANLIST><DTSTART>20261031<DTEND>20261130\n${ts.join("\n")}</BANKTRANLIST></CREDITCARDMSGSRSV1></OFX>`;
const extrato = (...ts) => `<OFX><BANKMSGSRSV1><STMTRS><BANKID>001</BANKID>\n${ts.join("\n")}</STMTRS></BANKMSGSRSV1></OFX>`;
const BASE = cartao(trn("a1", "2026-11-03", "-45.90", "Padaria Exemplo &amp; Cia"), trn("a2", "2026-11-05", "-1234.50", "Loja X - Parcela 2/6"), trn("a3", "2026-11-07", "900.00", "Pagamento recebido"), trn("a4", "2026-11-09", "-60.00", "Coisa Y"), trn("a5", "2026-11-10", "60.00", "Estorno de Coisa Y"), trn("a6", "2026-11-12", "-20.00", "Padaria Exemplo &amp; Cia"));
const entra = (db, texto, banco = "nu", o = {}) => { const r = F.importar(db, { ...F.ler(texto), banco, ...o }); for (const id of r.some) db[id] = { ...db[id], del: true }; for (const c of r.novas) db[c.id] = { u: 1, c: 1, ...c }; return r; };

test("fatura em OFX: sinais, entidades, parcela, pagamento fora e vencimento", () => {
  const f = F.ler(BASE, "Fatura_2026-12-07.ofx"); assert.deepEqual([f.tipo, f.venc, F.ler(BASE).venc], ["cartao", "2026-12-07", "2026-12-07"]);
  assert.deepEqual(f.itens.map(x => [x.data, x.valor, x.nome, x.parc]), [["2026-11-03", 4590, "Padaria Exemplo & Cia", null], ["2026-11-05", 123450, "Loja X", { k: 2, n: 6 }], ["2026-11-09", 6000, "Coisa Y", null], ["2026-11-10", -6000, "Estorno de Coisa Y", null], ["2026-11-12", 2000, "Padaria Exemplo & Cia", null]]);
  assert.deepEqual(F.ler(cartao(trn("1", "2026-11-05", "-10.00", "LOJA Z PARC 03/10 SAO PAULO BR"))).itens.map(x => [x.nome, x.parc]), [["LOJA Z SAO PAULO BR", { k: 3, n: 10 }]]);
});
test("OFX sem fechar as marcas, em windows-1252, e CSV do cartão", () => {
  const t = "<OFX><CREDITCARDMSGSRSV1><STMTTRN><TRNTYPE>DEBIT\n<DTPOSTED>20261103\n<TRNAMT>-10,5\n<FITID>1\n<MEMO>Pão\n</STMTTRN></OFX>";
  assert.deepEqual(F.ler(F.decodificar(Uint8Array.from(t, c => c.charCodeAt(0)))).itens.map(x => [x.valor, x.nome]), [[1050, "Pão"]]);
  const c = F.ler('date,title,amount\n2026-11-03,"Bar, do Zé",45.9\n2026-11-03,"Bar, do Zé",45.9\n2026-11-04,Pagamento recebido,-500\n2026-11-05,Loja - 1/3,"1.200,00"\n'); assert.equal(c.tipo, "cartao");
  assert.deepEqual(c.itens.map(x => [x.valor, x.nome, x.parc?.n]), [[4590, "Bar, do Zé", undefined], [4590, "Bar, do Zé", undefined], [120000, "Loja", 3]]); assert.equal(new Set(c.itens.map(x => x.id)).size, 3);
});
test("extrato da conta: saída é gasto, entrada é negativa, saldo fica fora e data no nome não vira parcela", () => {
  const f = F.ler(extrato(trn("1", "2026-12-05", "-50.00", "Compra com Cartão - 05/12 12:33 MERCADINHO Z"), trn("2", "2026-12-01", "6000.00", "Recebimento de Proventos"), trn("3", "2026-12-06", "-80.00", "Pix - Enviado", "FULANO TAL"), trn("4", "2026-12-06", "5870.00", "Saldo do dia"), trn("5", "2026-12-07", "-100.00", "Pagto cartão crédito")));
  assert.deepEqual([f.tipo, f.banco], ["conta", "bb"]); assert.deepEqual(f.itens.map(x => [x.valor, x.nome, x.parc]), [[5000, "Compra com Cartão - 05/12 12:33 MERCADINHO Z", null], [-600000, "Recebimento de Proventos", null], [8000, "Pix - Enviado FULANO TAL", null], [10000, "Pagto cartão crédito", null]]);
  assert.equal(F.chaveLoja("Compra com Cartão - 05/12 12:33 MERCADINHO Z"), "MERCADINHO Z"); assert.equal(F.chaveLoja("Pix - Enviado FULANO TAL"), "FULANO TAL"); assert.equal(F.chaveLoja("Pix - Enviado"), "PIX ENVIADO"); assert.equal(F.categoria(mapa(), f.itens[0].nome), "g-cat-mercado");
});
test("extrato em CSV, com título antes do cabeçalho e o lado em outra coluna ou em letra", () => {
  const a = F.ler('Extrato\n"Data","Lançamento","Detalhes","N° documento","Valor","Tipo Lançamento"\n"01/12/2026","Saldo Anterior","","","100,00",""\n"02/12/2026","Pix - Enviado","02/12 Beltrana","9","1.234,56","Saída"\n"03/12/2026","Salário","","8","6.000,00","Entrada"\n"31/12/2026","S A L D O","","","1,00",""');
  assert.deepEqual([a.tipo, a.itens.map(x => [x.data, x.valor, x.nome])], ["conta", [["2026-12-02", 123456, "Pix - Enviado 02/12 Beltrana"], ["2026-12-03", -600000, "Salário"]]]);
  assert.deepEqual(F.ler("Data;Histórico;Valor\n02/12/2026;Tarifa;10,00 D\n03/12/2026;Depósito;20,00 C").itens.map(x => x.valor), [1000, -2000]);
  assert.equal(F.ler("Data,Valor,Identificador,Descrição\n02/12/2026,-10.50,abc,Compra no débito - Loja").itens[0].valor, 1050);
});
test("arquivo errado explica o motivo", () => { assert.match(F.ler("%PDF-1.4").erro, /PDF/); for (const t of ["", "oi", "a,b\n1,2", "<OFX></OFX>"]) assert.match(F.ler(t).erro, /Não achei/); });
test("categoria: a escolha feita vem antes do palpite, e loja variada não recebe palpite", () => {
  const db = mapa(); assert.deepEqual(["IFD*Bar", "UBER *TRIP", "Drogaria 12", "Supermercado Z", "Loja X"].map(n => F.categoria(db, n)), ["g-cat-lanchonete", "g-cat-transporte", "g-cat-saude", "g-cat-mercado", ""]);
  db["palpite-g-cat-mercado"] = { id: "palpite-g-cat-mercado", k: "palpite", para: "g-casa" }; assert.equal(F.categoria(db, "Supermercado Z"), "g-casa");
  entra(db, BASE); const p = N.lista(db, "compra").filter(c => /Padaria/.test(c.nome)); for (const c of p) c.grupo = "g-casa"; for (const r of F.aprender(db, [p[0].nome])) db[r.id] = r; assert.equal(F.categoria(db, "PADARIA EXEMPLO CIA 2"), "g-casa");
  p[0].grupo = "g-roupa"; for (const r of F.aprender(db, [p[0].nome])) db[r.id] = r; assert.equal(F.categoria(db, p[0].nome), "");
  db["g-casa"].del = true; assert.equal(F.grupoDe(db, p[1]), "");
});
test("importar de novo não duplica, troca o que mudou e mantém as categorias, até vindo de outro formato", () => {
  const db = mapa(); entra(db, BASE); const id = N.lista(db, "compra").find(c => c.nome === "Coisa Y").id; db[id].grupo = "g-roupa";
  const n = () => N.lista(db, "compra").length; assert.equal(n(), 5); assert.ok(id.startsWith("cp-nu-cartao-2026-12-")); entra(db, BASE); assert.equal(n(), 5); assert.equal(db[id].grupo, "g-roupa");
  entra(db, "date,title,amount\n2026-11-09,Coisa Y,60\n2026-11-20,Nova,5", "nu", { venc: "2026-12-07" }); assert.deepEqual(F.compras(db, "nu", "cartao", "2026-12").map(c => [c.nome, c.grupo]), [["Nova", ""], ["Coisa Y", "g-roupa"]]);
  entra(db, BASE, "nu", { venc: "2027-01-07" }); entra(db, BASE, "bb"); assert.equal(n(), 2 + 5 + 5); // outro mês e outro banco não se misturam
});
test("extrato troca só os dias do arquivo", () => {
  const db = mapa(), a = extrato(trn("1", "2026-12-05", "-1.00", "A"), trn("2", "2026-12-10", "-2.00", "B")), b = extrato(trn("2", "2026-12-10", "-2.00", "B"), trn("3", "2027-01-02", "-3.00", "C")); entra(db, a, "bb"); assert.equal(entra(db, b, "bb").ym, "2027-01");
  assert.deepEqual([F.compras(db, "bb", "conta", "2026-12").length, F.compras(db, "bb", "conta", "2027-01").length], [2, 1]);
});
test("estudo: soma por categoria fecha com o total, estorno desconta e entrada não conta", () => {
  const db = mapa(); entra(db, BASE); const e = F.estudo(db, F.compras(db, "nu", "cartao", "2026-12")); assert.equal(e.total, 130040); assert.equal(N.soma(e.grupos, g => g.total), e.total); assert.deepEqual([e.parcelas, e.velhas, e.sem.length, e.lojas[0].nome], [123450, 123450, 3, "Loja X"]); assert.equal(e.grupos.find(g => g.nome === "Lanchonete").total, 6590);
  entra(db, extrato(trn("1", "2026-12-05", "-50.00", "Mercadinho"), trn("2", "2026-12-01", "6000.00", "Salário")), "bb"); const c = F.estudo(db, F.compras(db, "bb", "conta", "2026-12")); assert.deepEqual([c.total, c.entrou, c.grupos.length], [5000, 600000, 1]);
  assert.deepEqual(F.estudo(db, []).grupos, []);
});
test("parcelas: quantas faltam, quanto e até quando", () => {
  const db = mapa(); entra(db, cartao(trn("a", "2026-11-03", "-200.00", "Loja X - Parcela 5/10"), trn("b", "2026-11-04", "-50.00", "Loja Y - Parcela 3/3"), trn("c", "2026-11-05", "-9.00", "Solta")), "nu", { venc: "2026-12-07" });
  assert.deepEqual(F.parceladas(F.compras(db, "nu", "cartao", "2026-12")).map(p => [p.c.nome, p.k, p.n, p.faltam, p.resto, p.ate]), [["Loja X", 5, 10, 5, 100000, "2027-05"], ["Loja Y", 3, 3, 0, 0, "2026-12"]]);
});
test("levar uma parcela para Contas não muda o total de mês nenhum, e ela some no fim", () => {
  const item = { id: "fat", k: "item", nome: "Fatura do cartão", lista: "contas", tipo: "variavel", inicio: "2026-12" }, ok = (ym, id, valor) => ({ id: N.idFeito(ym, id), k: "feito", ym, item: id, valor });
  const db = mapa(item, ok("2026-12", "fat", 90000), { id: N.idValor("2027-02", "fat"), k: "valor", ym: "2027-02", item: "fat", valor: 70000 }); entra(db, cartao(trn("a", "2026-11-03", "-200.00", "Loja X - Parcela 5/10")), "nu", { venc: "2026-12-07" });
  const p = F.parceladas(F.compras(db, "nu", "cartao", "2026-12"))[0], ms = ["2026-12", "2027-01", "2027-02", "2027-05", "2027-06"], tot = () => ms.map(m => { const x = N.placar(db, m); return [x.contas + x.falta]; }), antes = tot();
  assert.equal(N.contaDaFatura(db, "nu").id, "fat"); assert.equal(F.comecaEm(db, p, item, "2026-12"), "2027-01"); assert.equal(F.comecaEm(db, p, null, "2026-12"), "2026-12"); assert.equal(F.emContas(db, p), null); // dezembro já teve check
  for (const r of F.separar(db, p, { nome: "Celular", inicio: "2027-01", conta: "fat" })) db[r.id] = { u: 2, c: 2, ...r };
  assert.deepEqual(tot(), antes); assert.deepEqual(ms.map(m => N.linhas(db, m, "contas").map(x => [x.valor, x.bruto, x.parc])), [[[90000, undefined, undefined]], [[70000, 90000, undefined], [20000, undefined, 6]], [[50000, 70000, undefined], [20000, undefined, 7]], [[50000, 70000, undefined], [20000, undefined, 10]], [[50000, undefined, undefined]]]); // em junho a parcela já acabou, e a estimativa da fatura cai junto
  const d = F.emContas(db, p); assert.equal(d.nome, "Celular"); assert.deepEqual([d.pagas, d.n, N.situacao(db, d).falta], [5, 10, 100000]);
  // check de uma e da outra; a fatura seguinte reconhece a mesma compra, com centavos de diferença, e outra compra da loja não se confunde
  db[N.idFeito("2027-02", d.id)] = ok("2027-02", d.id, 20000); assert.equal(N.placar(db, "2027-02").contas, 20000); db[N.idFeito("2027-02", "fat")] = ok("2027-02", "fat", 70000); assert.equal(N.placar(db, "2027-02").contas, 70000);
  entra(db, cartao(trn("a", "2026-12-03", "-200.03", "Loja X - Parcela 6/10"), trn("z", "2026-12-04", "-200.00", "Loja X - Parcela 1/10")), "nu", { venc: "2027-01-07" }); assert.deepEqual(F.parceladas(F.compras(db, "nu", "cartao", "2027-01")).map(q => [q.k, F.emContas(db, q)?.id === d.id]).sort((a, b) => a[0] - b[0]), [[1, false], [6, true]]);
  const agora = tot(); db[d.id] = { ...d, del: true }; assert.deepEqual(tot(), agora); // devolver para a fatura também não muda
});
test("contas por categoria: escolhida, mesmo nome ou palpite, e a soma é a de Contas", () => {
  const it = (id, nome, valor, o = {}) => ({ id, k: "item", nome, lista: "contas", tipo: "fixa", inicio: "2026-12", valor, ...o });
  const db = mapa(it("a", "saude", 10000), it("b", "Farmácia Z", 3000), it("c", "Aluguel", 50000, { grupo: "g-casa" }), it("d", "Coisa", 700), it("e", "Investir", 9000, { lista: "outros" }), it("f", "Fatura do cartão", 100000, { tipo: "variavel" }), { id: "vm-2026-12-f", k: "valor", ym: "2026-12", item: "f", valor: 100000 }, { id: "x", k: "debito", nome: "Empréstimo", valor: 2000, n: 3, pagas: 0, inicio: "2026-12", grupo: "g-apagada" });
  const ver = ym => { const e = F.porCategoria(db, ym); assert.equal(N.soma(e.grupos, g => g.total), N.soma(N.linhas(db, ym, "contas"), l => l.valor)); assert.ok(e.grupos.every(g => N.soma(g.itens, i => i.valor) === g.total)); return [Object.fromEntries(e.grupos.map(g => [g.nome, g.total])), e.importar, e.sem.map(s => s.id)]; };
  assert.deepEqual(ver("2026-12"), [{ "Fatura sem categoria": 100000, Casa: 50000, "Saúde": 13000, "Sem categoria": 2700 }, true, ["d", "x"]]);
  entra(db, cartao(trn("1", "2026-11-03", "-200.00", "Loja X - Parcela 5/10"), trn("2", "2026-11-04", "-300.00", "Supermercado"), trn("3", "2026-11-05", "-100.00", "Drogaria")), "nu", { venc: "2026-12-07" });
  assert.deepEqual(ver("2026-12").slice(0, 2), [{ "Fatura sem categoria": 60000, Casa: 50000, Mercado: 30000, "Saúde": 23000, "Sem categoria": 2700 }, false]); // 400 a mais que as compras: resto da fatura
  const p = F.parceladas(F.compras(db, "nu", "cartao", "2026-12"))[0]; db[p.c.id].grupo = "g-compras"; for (const r of F.separar(db, p, { nome: "Celular", inicio: "2026-12", conta: "f" })) db[r.id] = { u: 2, c: 2, ...r };
  assert.deepEqual(ver("2026-12")[0], { Casa: 50000, "Fatura sem categoria": 40000, Mercado: 30000, "Saúde": 23000, Compras: 20000, "Sem categoria": 2700 }); // a parcela separada não conta de novo
  db["vm-2026-12-f"].valor = 40001; const m = ver("2026-12")[0]; assert.ok(m.Mercado <= 15001 && m.Mercado >= 14999); // fatura menor que as compras: divide na proporção
  ver("2027-01"); assert.deepEqual(F.porCategoria(mapa(), "2026-12").grupos, []);
});
test("limites no cartão: a fatura vira parcelas mais limites, avisa onde passou e dá lugar ao que chegou", () => {
  const nota = (id, valor, data, grupo, o = {}) => ({ id, k: "nota", banco: "nu", nome: id, valor, data, grupo, ...o }), c = (id, valor, data, ym, grupo = "", parc) => ({ id, k: "compra", banco: "nu", tipo: "cartao", ym, data, nome: id, valor, grupo, ...(parc ? { parc } : {}) }), M = "g-cat-mercado", L = "g-cat-lanchonete";
  const db = Object.fromEntries([...N.PADRAO, { id: "fecha-nu", k: "fecha", banco: "nu", vence: 7, antes: 7 }, { id: "fat", k: "item", nome: "Fatura do cartão", lista: "contas", tipo: "variavel", inicio: "2026-12" }, c("p", 30000, "2026-10-02", "2026-12", "", { k: 2, n: 4 }), c("m", 40000, "2026-11-09", "2026-12", M)].map((r, i) => [r.id, { u: 1, c: i, ...r }]));
  const põe = (...rs) => rs.forEach(r => { db[r.id] = { u: 2, c: 50, ...r }; }), val = ym => N.linhas(db, ym, "contas")[0].valor, gs = ym => N.orcamento(db, "nu", ym).grupos.map(g => [g.id, g.gasto, g.limite]);
  assert.equal(N.orcamento(db, "nu", "2027-02").ativo, false); for (const [g, v] of [[M, 40000], [L, 25000], ["", 20000]]) põe(...N.mudarLimite(db, "nu", g, "2027-02", v, "frente"));
  assert.deepEqual(["2027-01", "2027-02", "2027-03"].map(m => N.orcamento(db, "nu", m).ativo), [false, true, true]); assert.deepEqual(["2027-02", "2027-03"].map(val), [115000, 85000]); // a parcela 4 de 4 cai em fevereiro
  põe(nota("n1", 10000, "2027-01-02", L), nota("n2", 5000, "2027-01-03", "g-casa"), nota("n3", 1000, "2027-01-04")); assert.deepEqual(gs("2027-02"), [[M, 0, 40000], [L, 10000, 25000], ["", 6000, 20000]]); assert.equal(val("2027-02"), 115000); // dentro do limite, nada muda
  põe(nota("n4", 20000, "2027-01-05", L)); let l = N.linhas(db, "2027-02", "contas")[0]; assert.deepEqual([l.valor, l.previsto, l.limites, l.anotado], [120000, 115000, true, 36000]); assert.deepEqual(N.orcamento(db, "nu", "2027-02").passou.map(g => g.id), [L]); assert.equal(val("2027-03"), 85000);
  const pz = F.porCategoria(db, "2027-02"); assert.equal(pz.total, 120000); assert.equal(N.soma(pz.grupos, g => g.total), 120000); assert.equal(pz.grupos.find(g => g.id === L).total, 30000);
  // só em um mês, dele em diante, pelo ajuste, e tirar
  põe(...N.mudarLimite(db, "nu", L, "2027-03", 10000, "so")); assert.deepEqual(["2027-03", "2027-04"].map(val), [70000, 85000]); põe(...N.ajustar(db, "2027-03", { [`lim|nu|${M}`]: 30000, [`lim|nu|${L}`]: 10000 }, "frente")); assert.deepEqual(["2027-02", "2027-03", "2027-04"].map(val), [120000, 60000, 75000]);
  põe(...N.mudarLimite(db, "nu", L, "2027-04", null, "frente")); assert.deepEqual([...N.limites(db, "nu", "2027-04").keys()].sort(), ["", M]);
  // parcela com check próprio não conta duas vezes
  const sep = { ...db, d: { id: "d", k: "debito", nome: "Celular", valor: 30000, n: 4, pagas: 3, inicio: "2027-02", cartao: "nu", u: 1, c: 60 }, fat: { ...db.fat, banco: "nu" } }; assert.equal(N.soma(N.linhas(sep, "2027-02", "contas"), x => x.valor), 120000);
  // importada antes de fechar: soma o que veio com o que falta; fechada: vale o que veio
  põe(nota("aj", 700, "2027-01-20", undefined, { ajuste: true }), c("q", 30000, "2026-10-02", "2027-02", "", { k: 4, n: 4 }), c("a", 10000, "2027-01-02", "2027-02", L), c("z", 52000, "2027-01-08", "2027-02", M), { id: "fat-nu-2027-02", k: "fat", fechada: false });
  assert.deepEqual(gs("2027-02"), [[M, 52000, 40000], [L, 30000, 25000], ["", 6700, 20000]]); assert.equal(val("2027-02"), 132000); assert.equal(N.fatura(db, "nu", "2027-02").fechada, false);
  põe({ id: "fat-nu-2027-02", k: "fat", fechada: true }); l = N.linhas(db, "2027-02", "contas")[0]; assert.deepEqual([l.valor, l.real, l.aprox], [92000, true, false]); assert.ok(!N.notasSoltas(db, "nu").some(n => n.id === "aj"));
  const cp = N.comparar(db, "nu", "2027-02"); assert.deepEqual(cp.grupos.map(g => [g.id, g.limite, g.anotado, g.gasto]), [[M, 40000, 0, 52000], [L, 25000, 30000, 10000], ["", 20000, 6000, 0]]); assert.deepEqual([cp.notou, cp.parcelas, cp.esquecidas.map(c => c.id)], [true, 30000, ["z"]]);
  põe({ id: N.idFeito("2027-02", "fat"), k: "feito", valor: 91000, data: "2027-02-07" }); assert.equal(val("2027-02"), 91000);
});
