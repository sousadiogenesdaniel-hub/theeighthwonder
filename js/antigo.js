// O que sobrou da versão 1 do app (até a v15): só o bastante para ler os registros antigos, que nunca são alterados nem apagados.
// `migrar` copia contas, dívidas, receitas e faturas para o formato novo; `arquivo` monta a consulta do que foi registrado lá.
import { data, addDias, addMes, difMes, lista, vivo, p2 } from "./nucleo.js";

function pascoa(a) {
  const b = a % 19, c = Math.floor(a / 100), d = a % 100, e = Math.floor(c / 4), f = c % 4, g = Math.floor((c + 8) / 25),
    h = Math.floor((c - g + 1) / 3), i = (19 * b + c - e - h + 15) % 30, k = Math.floor(d / 4), l = d % 4,
    m = (32 + 2 * f + 2 * k - i - l) % 7, n = Math.floor((b + 11 * i + 22 * m) / 451), t = i + m - 7 * n + 114;
  return `${a}-${p2(Math.floor(t / 31))}-${p2(t % 31 + 1)}`;
}
const FIXOS = ["01-01", "04-21", "05-01", "09-07", "10-12", "11-02", "11-15", "11-20", "12-25"];
export function diaUtil(s) {
  const w = data(s).getDay();
  if (w === 0 || w === 6 || FIXOS.includes(s.slice(5))) return false;
  const p = pascoa(Number(s.slice(0, 4)));
  return ![-48, -47, -2, 60].some(n => addDias(p, n) === s); // carnaval (2 dias), Sexta-feira Santa, Corpus Christi
}

// ---- ciclo: do salário (1º dia útil) até a véspera do próximo salário ----------------------------
export const pagamento = ym => { let d = `${ym}-01`; while (!diaUtil(d)) d = addDias(d, 1); return d; };
export const cicloDe = s => { const ym = s.slice(0, 7); return s < pagamento(ym) ? addMes(ym, -1) : ym; };
export const PADRAO = [
  ["doacao", "Doação", "doacao"], ["casa", "Casa", "gasto"], ["familia", "Família", "gasto"], ["dividas", "Outras parcelas", "dividas"],
  ["investimento", "Investimento", "investimento"], ["mercado", "Mercado", "gasto"], ["lanchonete", "Lanchonete", "gasto"],
  ["transporte", "Transporte", "gasto"], ["saude", "Saúde", "gasto"], ["diversao", "Diversão", "gasto"], ["imprevistos", "Imprevistos", "gasto"],
].map(([id, nome, tipo], ordem) => ({ id: "cat-" + id, k: "cat", nome, tipo, ordem, u: 0 }));
const JEITO = { "cat-casa": "conta", "cat-familia": "conta", "cat-diversao": "livre", "cat-lanchonete": "livre" };
export const jeito = c => c.tipo !== "gasto" ? null : c.jeito || (c.grupo === "livre" ? "livre" : c.grupo && JEITO[c.id] === "livre" ? "mes" : JEITO[c.id] || "mes"); // c.grupo: versão 5
const nomeado = (db, id) => db[id]?.nome || PADRAO.find(c => c.id === id)?.nome || "Sem categoria";
export const cats = db => lista(db, "cat").filter(c => !c.arq).sort((a, b) => a.ordem - b.ordem || (a.id < b.id ? -1 : 1));
export const plano = (db, ym) => { const p = db["plano-" + ym]; return p && !p.del ? p : null; };
export const DIZIMO = 0.1;
// entrada {nome, tipo, valor, data, doa: conta para os 10%}. O salário vem do plano ("sal-mês"); os outros tipos são extras.
const TIPOS = ["decimo", "ferias", "diarias"];
export const tipoEntrada = e => e.id.startsWith("sal-") ? "salario" : TIPOS.includes(e.tipo) ? e.tipo : "outros";
export const entradas = (db, ym) => lista(db, "entrada").filter(e => cicloDe(e.data) === ym);
export const recebido = (db, ym) => entradas(db, ym).reduce((n, e) => n + e.valor, 0);
export const minimoDoacao = (db, ym) => Math.ceil(entradas(db, ym).reduce((n, e) => n + (e.doa ? e.valor : 0), 0) * DIZIMO);
export const alvoDoacao = (db, ym) => Math.max(minimoDoacao(db, ym), plano(db, ym)?.limites["cat-doacao"] || 0);
const cicloLanc = l => l.ref || cicloDe(l.data); // ref: doação ou conta de um mês paga em outro, ou compra no crédito
export const doado = (db, ym) => lista(db, "lanc").filter(l => l.cat === "cat-doacao" && cicloLanc(l) === ym).reduce((n, l) => n + l.valor, 0);
// {nome, valor (da parcela), n, inicio: ciclo da 1ª, compra?: true, quitada?: data}. Numa compra feita no app, a 1ª parcela
// já desconta da categoria como registro; da 2ª em diante, cada parcela conta na categoria dela (`cat`) todo mês.
// Sem categoria, ou se ela foi arquivada, a parcela fica em "Outras parcelas". No plano, `limites` guarda só o valor além das parcelas.
export function parcelaEm(d, ym) {
  const i = difMes(d.inicio, ym);
  if (i < 0 || i >= d.n || (d.quitada && ym > cicloDe(d.quitada))) return null;
  return { i, faltam: d.n - i, valor: d.valor };
}
export const parcelasDo = (db, ym) => lista(db, "divida").map(d => ({ d, ...parcelaEm(d, ym) })).filter(x => x.valor && !(x.d.compra && x.i === 0));
export function catDaParcela(db, d) {
  const c = db[d.cat || d.compra && Object.values(db).find(l => l.parc === d.id && !l.del)?.cat]; // compra registrada antes de a parcela guardar a categoria
  return c && !c.del && !c.arq && c.tipo === "gasto" ? c.id : "cat-dividas";
}
// conta {nome, cat, valor, inicio, fim?}: volta desmarcada todo mês. cat "cat-doacao": valor é a porcentagem (em centésimos)
// da doação do mês. cat "fatura": o check só marca que foi paga, porque cada compra já contou no dia em que foi registrada.
// ajuste "aj-mês-conta" {valor} ou {pula}: vale só naquele mês.
// O check grava "pg-mês-id". O id é fixo para que dois aparelhos marcando a mesma conta não a dupliquem.
export const pgId = (ym, id) => `pg-${ym}-${id}`, ajId = (ym, id) => `aj-${ym}-${id}`;
export const valorConta = (db, c, ym) => vivo(db, ajId(ym, c.id))?.valor ?? c.valor;
export const contasDe = (db, ym) => lista(db, "conta").filter(c => c.inicio <= ym && (!c.fim || ym <= c.fim) && !vivo(db, ajId(ym, c.id))?.pula).sort((a, b) => a.c - b.c || (a.id < b.id ? -1 : 1));
const noCartao = d => !!(d.compra || d.cartao);
export const parcelaPaga = (db, d, ym) => !!d.quitada || !!vivo(db, pgId(ym, d.id));
// Devolve as linhas da lista e quanto da doação ainda está sem destino. fixo: o check não pode ser mexido.
export function pagamentos(db, ym) {
  const cs = contasDe(db, ym), ds = cs.filter(c => c.cat === "cat-doacao"), alvo = alvoDoacao(db, ym), soma = v => v.reduce((n, x) => n + x, 0);
  const pct = ds.map(c => valorConta(db, c, ym)), partes = pct.map(p => Math.round(alvo * p / 10000));
  if (soma(pct) === 10000) partes[partes.length - 1] += alvo - soma(partes); // o arredondamento não deixa centavo pendente
  let resto = Math.max(0, alvo - doado(db, ym));
  const doa = ds.map((c, i) => {
    const l = { id: c.id, k: "conta", tipo: "doacao", nome: c.nome, cat: c.cat, pct: pct[i] }, p = vivo(db, pgId(ym, c.id));
    if (p) return { ...l, em: p.data, valor: p.valor, pago: true, fixo: false };
    const v = Math.min(partes[i], resto); resto -= v;
    return { ...l, valor: v || partes[i], pago: alvo > 0 && !v, fixo: !v }; // sem v: já foi doado por fora, ou o salário ainda não entrou
  });
  const fats = lista(db, "fatura").filter(f => f.ym === ym).map(f => ({ id: f.id, k: "fat", tipo: "fatura", nome: f.nome, cat: "fatura", valor: f.valor, em: f.paga, pago: !!f.paga, fixo: false }));
  const contas = cs.filter(c => c.cat !== "cat-doacao" && !(c.cat === "fatura" && fats.length)).map(c => { const p = vivo(db, pgId(ym, c.id)); return { id: c.id, k: "conta", tipo: c.cat === "fatura" ? "fatura" : "conta", nome: c.nome, cat: c.cat, valor: p?.valor ?? valorConta(db, c, ym), em: p?.data, pago: !!p, fixo: false }; });
  const dividas = parcelasDo(db, ym).filter(x => !noCartao(x.d)).map(({ d, faltam, valor }) => ({ id: d.id, k: "divida", tipo: "divida", nome: d.nome, valor, faltam, n: d.n, em: vivo(db, pgId(ym, d.id))?.data, pago: parcelaPaga(db, d, ym), fixo: !!d.quitada }));
  // O que o plano separou numa categoria do jeito "conta" também é um pagamento, mesmo sem conta cadastrada.
  const doPlano = !plano(db, ym) ? [] : cats(db).filter(c => jeito(c) === "conta").flatMap(c => {
    const suas = contas.filter(x => x.cat === c.id), p = vivo(db, pgId(ym, c.id)), g = lancado(db, c, ym), l = { id: c.id, k: "plano", tipo: "plano", nome: c.nome, cat: c.id, divide: suas.length > 0 };
    if (p) return [{ ...l, valor: p.valor, em: p.data, pago: true, fixo: false }];
    const falta = planejado(db, c, ym) - g - soma(suas.filter(x => !x.pago).map(x => x.valor)), avulso = g - soma(suas.filter(x => x.pago).map(x => x.valor));
    return falta > 0 ? [{ ...l, valor: falta, pago: false, fixo: false }] : avulso > 0 ? [{ ...l, valor: avulso, pago: true, fixo: true }] : []; // avulso: registrado sem usar o check
  });
  return { linhas: [...doa, ...doPlano, ...contas.filter(c => c.tipo === "conta"), ...dividas, ...fats, ...contas.filter(c => c.tipo === "fatura")], semDestino: resto };
}
// A lista da tela: as linhas acima e, se nem toda a doação tem destino cadastrado, uma linha para o que falta doar.
export const DOA = "cat-doacao", doacoesSoltas = (db, ym) => lista(db, "lanc").filter(l => l.conta === DOA && l.ref === ym).sort((a, b) => a.id < b.id ? -1 : 1);
export function contasDoMes(db, ym) {
  const { linhas, semDestino } = pagamentos(db, ym), temDestino = linhas.some(x => x.tipo === "doacao"), ja = doado(db, ym), marcadas = doacoesSoltas(db, ym);
  const l = { id: DOA, k: "dizimo", tipo: "dizimo", nome: "Doação", cat: DOA, ja, temDestino, minimo: alvoDoacao(db, ym) <= minimoDoacao(db, ym) };
  return [...(semDestino ? [{ ...l, valor: semDestino, pago: false, fixo: false }] : ja && !temDestino ? [{ ...l, valor: ja, em: marcadas.at(-1)?.data, pago: true, fixo: !marcadas.length }] : []), ...linhas];
}
const planejado = (db, cat, ym) => plano(db, ym)?.limites[cat.id] || 0;
const lancado = (db, cat, ym) => lista(db, "lanc").filter(l => l.cat === cat.id && cicloLanc(l) === ym).reduce((n, l) => n + l.valor, 0);

// ---- conversão para a versão 2 ------------------------------------------------------------------
const temAntigo = db => ["entrada", "lanc", "divida", "conta", "plano"].some(k => lista(db, k).length);
const MUDA = /[áa]gua|energia|\bluz\b|g[áa]s\b|mercado|fatura|cart[aã]o|doa[çc]/i; // contas que costumam mudar de valor todo mês
const catAntiga = id => id ? "g-" + id : "";
// Devolve só registros novos, com ids fixos: dois aparelhos convertendo os mesmos dados chegam ao mesmo resultado.
export function migrar(db, hoje) {
  if (db.versao2 || !temAntigo(db)) return [];
  const rs = new Map(), põe = r => { if (!rs.has(r.id)) rs.set(r.id, { c: rs.size + 1, ...r }); return rs.get(r.id); };
  const atual = cicloDe(hoje), meses = [...new Set([atual, ...lista(db, "plano").map(p => p.id.slice(6)), ...lista(db, "entrada").map(mesEntrada), ...Object.values(db).filter(r => !r.del && r.id.startsWith("pg-")).map(r => r.ref || r.id.slice(3, 10))])].sort();
  const inicio = db.inicio ? cicloDe(db.inicio.data) : meses[0], ids = new Map(), vista = new Map();
  const item = (id, nome, qual, tipo, ym, o = {}) => põe({ id: "it-" + id, k: "item", nome, lista: qual, tipo, inicio: ym, ...o });
  const feito = (ym, id, valor, em) => põe({ id: `ok-${ym}-${id}`, k: "feito", ym, item: id, valor, ...(em ? { data: em } : {}) });
  for (const ym of meses) for (const x of contasDoMes(db, ym)) {
    if (x.k === "divida") { if (x.pago && !db[x.id].quitada) ids.set(ym + "|" + x.id, x); continue; }
    const reg = vivo(db, x.id), doa = x.cat === "cat-doacao", fora = doa || x.cat === "cat-investimento", fat = x.tipo === "fatura", c = x.k === "conta" && !fat ? reg : null;
    const it = item(fat ? "fatura" : x.id, fat ? "Fatura do cartão" : x.nome, fora ? "outros" : "contas", c && c.fim === c.inicio ? "unica" : fora || fat || MUDA.test(x.nome) ? "variavel" : "fixa", c?.inicio || ym, c?.fim ? { fim: c.fim } : {});
    if (it.tipo !== "variavel") it.valor ??= c && !doa ? c.valor : x.valor;
    if (x.pago) feito(ym, it.id, x.valor, x.em);
    if (x.k === "plano" || x.k === "dizimo") vista.set(it, ym);
    if (x.valor && (it.tipo === "variavel" || it.valor !== x.valor)) põe({ id: `vm-${ym}-${it.id}`, k: "valor", ym, item: it.id, valor: x.valor });
    if (x.k === "dizimo" && !x.pago && x.ja) { const j = item(`doado-${ym}`, "Doação já feita", "outros", "unica", ym, { fim: ym, valor: x.ja }); feito(ym, j.id, x.ja); }
  }
  for (const [it, ym] of vista) if (meses.some(m => m > ym && m <= atual)) it.fim = ym; // deu lugar a contas com nome próprio
  for (const c of lista(db, "conta")) { // as que ainda vão começar, e os meses pulados
    if (c.cat !== "fatura" && !(c.fim && c.fim < c.inicio)) { const fora = c.cat === "cat-doacao" || c.cat === "cat-investimento", tipo = c.fim === c.inicio ? "unica" : fora || MUDA.test(c.nome) ? "variavel" : "fixa"; item(c.id, c.nome, fora ? "outros" : "contas", tipo, c.inicio, { ...(c.fim ? { fim: c.fim } : {}), ...(tipo === "variavel" || c.cat === "cat-doacao" ? {} : { valor: c.valor }) }); }
  }
  for (const a of lista(db, "ajuste")) { const m = /^aj-(\d{4}-\d{2})-(.+)$/.exec(a.id); if (m && a.pula && rs.has("it-" + m[2])) põe({ id: `vm-${m[1]}-it-${m[2]}`, k: "valor", ym: m[1], item: "it-" + m[2], pula: true }); }
  for (const l of lista(db, "lanc").filter(l => l.cat === "cat-investimento" && !l.conta)) { const ym = cicloLanc(l), it = item(l.id, l.desc || "Investimento", "outros", "unica", ym, { fim: ym, valor: l.valor }); feito(ym, it.id, l.valor, l.data); }
  for (const d of lista(db, "divida").filter(d => !noCartao(d))) { // as do cartão já estão dentro da fatura
    const antes = Math.min(d.n, Math.max(0, difMes(d.inicio, inicio))), id = "db-" + d.id;
    põe({ id, k: "debito", nome: d.nome, valor: d.valor, n: d.n, pagas: antes, inicio: addMes(d.inicio, antes), ...(d.quitada ? { quitada: cicloDe(d.quitada) } : {}) });
    for (const [k, x] of ids) if (k.endsWith("|" + d.id)) feito(k.slice(0, 7), id, x.valor, x.em);
  }
  for (const e of lista(db, "entrada")) {
    const tipo = tipoEntrada(e), ym = mesEntrada(e), cc = tipo === "salario" && vivo(db, "cc-" + ym), bruto = cc && cc.bruto + (cc.vale || 0), bate = cc && bruto - cc.descontos === e.valor;
    const partes = bate ? [["Imposto de renda", cc.ir], ["Previdência", cc.prev], ["Outros", cc.outros]].filter(p => p[1]) : [], soma = partes.reduce((n, p) => n + p[1], 0);
    põe({ id: "rc-" + e.id, k: "receita", tipo, nome: e.nome || "", ym, data: e.data, bruto: bate ? bruto : e.valor, descontos: !bate ? [] : soma === cc.descontos ? partes.map(([nome, valor]) => ({ nome, valor })) : [{ nome: "Descontos", valor: cc.descontos }] });
  }
  // faturas já importadas, com as categorias escolhidas
  const usadas = new Set();
  for (const f of lista(db, "fatura")) {
    const base = { k: "compra", banco: "nu", tipo: "cartao", ym: f.ym }, id = x => `cp-nu-cartao-${f.ym}-${x}`; let total = 0;
    const compra = (x, data, valor, nome, cat, parc) => { const g = cat === "cat-dividas" ? "" : cat; total += valor; usadas.add(g); põe({ id: id(x), ...base, data, valor, nome, grupo: catAntiga(g), ...(parc ? { parc } : {}) }); };
    for (const l of lista(db, "lanc").filter(l => l.fat === f.id)) { const d = vivo(db, l.parc); compra(l.imp || l.id, l.data, l.valor, l.desc || nomeado(db, l.cat), l.cat, d && { k: d.de || 1, n: (d.de || 1) - 1 + d.n }); }
    for (const { d, i } of parcelasDo(db, f.ym).filter(x => noCartao(x.d))) compra(d.id, f.venc || pagamento(f.ym), d.valor, d.nome, catDaParcela(db, d), { k: (d.de || 1) + i, n: (d.de || 1) - 1 + d.n });
    if (f.valor !== total) põe({ id: id("resto"), ...base, data: f.venc || pagamento(f.ym), valor: f.valor - total, nome: "Diferença até o total da fatura", grupo: "" });
  }
  lista(db, "cat").filter(c => c.tipo === "gasto" && (!c.arq || usadas.has(c.id))).sort((a, b) => a.ordem - b.ordem).forEach((c, ordem) => põe({ id: "g-" + c.id, k: "grupo", nome: c.nome, ordem }));
  for (const g of lista(db, "grupo")) if (!g.u && !rs.has(g.id)) rs.set(g.id, { id: g.id, k: "grupo", del: true }); // categorias de fábrica dão lugar às da pessoa
  for (const l of lista(db, "loja")) põe({ id: "rg-" + l.id.slice(5), k: "regra", grupo: rs.has("g-" + l.cat) ? "g-" + l.cat : "", ...(l.varia ? { varia: true } : {}) });
  for (const r of lista(db, "desvio")) if (rs.has("g-" + r.para)) põe({ id: "palpite-g-" + r.id.slice(7), k: "palpite", para: "g-" + r.para });
  põe({ id: "versao2", k: "versao", em: hoje });
  return [...rs.values()];
}
const mesEntrada = e => /^sal-\d{4}-\d{2}$/.test(e.id) ? e.id.slice(4) : cicloDe(e.data);

// ---- consulta ---------------------------------------------------------------------------------
// Tudo o que entrou e saiu na versão 1, uma linha por registro: {ym, data, tipo: "Receita" | "Gasto", nome, cat, valor, meio}.
export function arquivo(db, hoje) {
  const r = lista(db, "entrada").map(e => ({ ym: mesEntrada(e), data: e.data, tipo: "Receita", nome: e.nome || { salario: "Salário", decimo: "13º salário", ferias: "Férias", diarias: "Diárias" }[tipoEntrada(e)] || "Outra", cat: "", valor: e.valor, meio: "" }));
  for (const l of lista(db, "lanc")) r.push({ ym: cicloLanc(l), data: l.data, tipo: "Gasto", nome: l.desc || nomeado(db, l.cat), cat: nomeado(db, l.cat), valor: l.valor, meio: l.conta ? "Conta do mês" : l.meio || "" });
  const ds = lista(db, "divida"), ate = cicloDe(hoje);
  if (ds.length) for (let ym = db.inicio ? cicloDe(db.inicio.data) : ds.map(d => d.inicio).sort()[0]; ym <= ate; ym = addMes(ym, 1)) for (const { d, valor } of parcelasDo(db, ym)) {
    const p = vivo(db, pgId(ym, d.id)); if (noCartao(d) || p) r.push({ ym, data: p?.data || "", tipo: "Gasto", nome: d.nome, cat: nomeado(db, catDaParcela(db, d)), valor, meio: noCartao(d) ? "Parcela no cartão" : "Parcela" });
  }
  return r.sort((a, b) => a.ym !== b.ym ? (a.ym < b.ym ? 1 : -1) : a.data !== b.data ? (a.data < b.data ? 1 : -1) : 0);
}
