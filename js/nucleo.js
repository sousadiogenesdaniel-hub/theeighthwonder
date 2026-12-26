// Regras do dinheiro, sem tela e sem armazenamento: tudo aqui é função pura e testada em test/nucleo.test.js.
// Valores são sempre inteiros em centavos. Datas são "AAAA-MM-DD" no fuso do aparelho. Ciclos são "AAAA-MM".

// ---- datas ------------------------------------------------------------------------------------
const p2 = n => String(n).padStart(2, "0");
export const iso = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const data = s => { const [a, m, d] = s.split("-").map(Number); return new Date(a, m - 1, d, 12); };
export const addDias = (s, n) => { const d = data(s); d.setDate(d.getDate() + n); return iso(d); };
export const difDias = (a, b) => Math.round((data(b) - data(a)) / 864e5);
export const addMes = (ym, n) => { const [a, m] = ym.split("-").map(Number), t = a * 12 + m - 1 + n; return `${Math.floor(t / 12)}-${p2(t % 12 + 1)}`; };
export const difMes = (a, b) => { const [x, y] = a.split("-").map(Number), [z, w] = b.split("-").map(Number); return (z - x) * 12 + w - y; };
export const segunda = s => addDias(s, -((data(s).getDay() + 6) % 7));

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
export const nomeMes = ym => MESES[Number(ym.slice(5, 7)) - 1];
export const mesAno = ym => `${nomeMes(ym)} de ${ym.slice(0, 4)}`;
export const diaMes = s => { const d = Number(s.slice(8)); return `${d === 1 ? "1º" : d} de ${nomeMes(s)}`; };
export const diaSemana = s => DIAS[data(s).getDay()];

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
export function intervalo(ym) {
  const ini = pagamento(ym), prox = pagamento(addMes(ym, 1));
  return { ini, prox, fim: addDias(prox, -1), dias: difDias(ini, prox) };
}

// ---- valores ----------------------------------------------------------------------------------
export function lerValor(t) {
  let s = String(t).replace(/[^\d.,-]/g, "");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  const n = Number(s);
  return s && Number.isFinite(n) ? Math.max(0, Math.round(n * 100)) : 0;
}
export const reais = (c, cent = c % 100 !== 0) => (Math.abs(c) / 100).toLocaleString("pt-BR", { minimumFractionDigits: cent ? 2 : 0, maximumFractionDigits: 2 });
export const brl = c => "R$\u00a0" + reais(c);

// ---- categorias -------------------------------------------------------------------------------
export const PADRAO = [
  ["doacao", "Doação", "doacao"], ["casa", "Casa", "gasto"], ["familia", "Família", "gasto"], ["dividas", "Outras parcelas", "dividas"],
  ["investimento", "Investimento", "investimento"], ["mercado", "Mercado", "gasto"], ["lanchonete", "Lanchonete", "gasto"],
  ["transporte", "Transporte", "gasto"], ["saude", "Saúde", "gasto"], ["diversao", "Diversão", "gasto"], ["imprevistos", "Imprevistos", "gasto"],
].map(([id, nome, tipo], ordem) => ({ id: "cat-" + id, k: "cat", nome, tipo, ordem, u: 0 }));
// Como cada categoria de gasto funciona. conta: paga de uma vez, com check. mes: quanto usou do planejado. livre: quanto resta por dia.
// sazonal: não acontece todo mês; o que sobra fica guardado para os meses seguintes.
export const JEITOS = { conta: "Conta", mes: "Gasto do mês", sazonal: "Sazonal", livre: "Diversão" };
const JEITO = { "cat-casa": "conta", "cat-familia": "conta", "cat-diversao": "livre", "cat-lanchonete": "livre" };
export const jeito = c => c.tipo !== "gasto" ? null : c.jeito || (c.grupo === "livre" ? "livre" : c.grupo && JEITO[c.id] === "livre" ? "mes" : JEITO[c.id] || "mes"); // c.grupo: versão 5
export const FIXAS = ["cat-doacao", "cat-dividas", "cat-investimento", "cat-diversao"]; // não podem ser arquivadas

// ---- registros: um mapa id -> registro. Cada um tem k (tipo) e u (quando mudou) ------------------
export const lista = (db, k) => Object.values(db).filter(r => r.k === k && !r.del);
export const cats = db => lista(db, "cat").filter(c => !c.arq).sort((a, b) => a.ordem - b.ordem || (a.id < b.id ? -1 : 1));
export const plano = (db, ym) => { const p = db["plano-" + ym]; return p && !p.del ? p : null; };

// Junta dois aparelhos: para cada registro fica a versão mais nova. Empate se resolve pelo conteúdo, igual nos dois lados.
export function juntar(a, b) {
  const r = { ...a };
  for (const id of Object.keys(b)) {
    const x = r[id], y = b[id];
    if (!x || y.u > x.u || (y.u === x.u && canon(y) > canon(x))) r[id] = y;
  }
  return r;
}
const canon = o => JSON.stringify(o, (_, v) => v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v);
export const iguais = (a, b) => canon(a) === canon(b);

// ---- entradas e doação ------------------------------------------------------------------------
export const DIZIMO = 0.1;
// entrada {nome, tipo, valor, data, doa: conta para os 10%}. O salário vem do plano ("sal-mês"); os outros tipos são extras.
export const TIPOS = { salario: "Salário", decimo: "13º salário", ferias: "Férias", diarias: "Diárias de viagem", outros: "Outros" };
export const tipoEntrada = e => e.id.startsWith("sal-") ? "salario" : TIPOS[e.tipo] ? e.tipo : "outros";
export const entradas = (db, ym) => lista(db, "entrada").filter(e => cicloDe(e.data) === ym);
export const recebido = (db, ym) => entradas(db, ym).reduce((n, e) => n + e.valor, 0);
export const minimoDoacao = (db, ym) => Math.ceil(entradas(db, ym).reduce((n, e) => n + (e.doa ? e.valor : 0), 0) * DIZIMO);
export const alvoDoacao = (db, ym) => Math.max(minimoDoacao(db, ym), plano(db, ym)?.limites["cat-doacao"] || 0);
const cicloLanc = l => l.ref || cicloDe(l.data); // ref: doação ou conta de um mês paga em outro, ou compra no crédito
export const doado = (db, ym) => lista(db, "lanc").filter(l => l.cat === "cat-doacao" && cicloLanc(l) === ym).reduce((n, l) => n + l.valor, 0);
// Doações que faltam, do ciclo mais antigo ao atual: não somem na virada do mês.
export function doacoesPendentes(db, atual) {
  const cs = [...new Set(lista(db, "entrada").map(e => cicloDe(e.data)))].filter(c => c <= atual).sort();
  return cs.map(ym => ({ ym, falta: alvoDoacao(db, ym) - doado(db, ym) })).filter(x => x.falta > 0);
}

// ---- cartão ------------------------------------------------------------------------------------
// "cartao" {venc: dia}. Compra no crédito conta no mês em que a fatura é paga (`ref`), e a fatura fecha 7 dias antes de vencer.
export const cartao = db => vivo(db, "cartao");
export function vencimentoDe(db, dia) {
  const c = cartao(db); if (!c) return null;
  for (let ym = dia.slice(0, 7); ; ym = addMes(ym, 1)) { const v = `${ym}-${p2(Math.min(c.venc, new Date(+ym.slice(0, 4), +ym.slice(5), 0).getDate()))}`; if (dia < addDias(v, -7)) return v; }
}
export const refCartao = (db, dia) => { const v = vencimentoDe(db, dia); return v && cicloDe(v); };
// O que já foi comprado no cartão e sai do salário daquele mês, com as parcelas.
export const faturaDe = (db, ym) => lista(db, "lanc").filter(l => l.meio === "Crédito" && l.ref === ym && !l.conta);
export const parcelasNoCartao = (db, ym) => parcelasDo(db, ym).filter(x => noCartao(x.d));
// Ao informar o cartão, as compras no crédito já registradas passam para o mês da fatura delas.
export function ligarCartao(db, venc) {
  const c = { id: "cartao", k: "cartao", venc, del: undefined }, novo = { ...db, cartao: c };
  return [c, ...lista(db, "lanc").filter(l => l.meio === "Crédito" && !l.conta && !l.fat && db[l.cat]?.tipo === "gasto").flatMap(l => { const ref = refCartao(novo, l.data); return ref === l.ref ? [] : [{ ...l, ref }, ...(vivo(db, l.parc) ? [{ ...db[l.parc], inicio: ref }] : [])]; })];
}

// ---- dívidas e parcelas -----------------------------------------------------------------------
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
export const parcelasDa = (db, id, ym) => parcelasDo(db, ym).filter(x => catDaParcela(db, x.d) === id);
export const emParcelas = (db, id, ym) => parcelasDa(db, id, ym).reduce((n, x) => n + x.valor, 0);
export const comprometido = (db, ym) => parcelasDo(db, ym).reduce((n, x) => n + x.valor, 0);
export const saldoDivida = (d, ym) => { if (d.quitada) return 0; const i = Math.max(0, difMes(d.inicio, ym)); return Math.max(0, d.n - i) * d.valor; };
export const ultimaParcela = d => addMes(d.inicio, d.n - 1);
export function dividir(total, n) { const v = Math.floor(total / n); return { valor: v, primeira: total - v * (n - 1) }; }

// ---- pagamentos do mês --------------------------------------------------------------------------
// conta {nome, cat, valor, inicio, fim?}: volta desmarcada todo mês. cat "cat-doacao": valor é a porcentagem (em centésimos)
// da doação do mês. cat "fatura": o check só marca que foi paga, porque cada compra já contou no dia em que foi registrada.
// ajuste "aj-mês-conta" {valor} ou {pula}: vale só naquele mês.
// O check grava "pg-mês-id". O id é fixo para que dois aparelhos marcando a mesma conta não a dupliquem.
export const pgId = (ym, id) => `pg-${ym}-${id}`, ajId = (ym, id) => `aj-${ym}-${id}`;
export const vivo = (db, id) => db[id] && !db[id].del ? db[id] : null;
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
export function aPagar(db, ym) {
  const { linhas, semDestino } = pagamentos(db, ym), s = f => linhas.filter(x => !x.pago && f(x)).reduce((n, x) => n + x.valor, 0);
  return { contas: s(x => x.tipo !== "fatura"), fatura: s(x => x.tipo === "fatura"), semDestino };
}
// A lista da tela: as linhas acima e, se nem toda a doação tem destino cadastrado, uma linha para o que falta doar.
export const DOA = "cat-doacao", doacoesSoltas = (db, ym) => lista(db, "lanc").filter(l => l.conta === DOA && l.ref === ym).sort((a, b) => a.id < b.id ? -1 : 1);
export function contasDoMes(db, ym) {
  const { linhas, semDestino } = pagamentos(db, ym), temDestino = linhas.some(x => x.tipo === "doacao"), ja = doado(db, ym), marcadas = doacoesSoltas(db, ym);
  const l = { id: DOA, k: "dizimo", tipo: "dizimo", nome: "Doação", cat: DOA, ja, temDestino, minimo: alvoDoacao(db, ym) <= minimoDoacao(db, ym) };
  return [...(semDestino ? [{ ...l, valor: semDestino, pago: false, fixo: false }] : ja && !temDestino ? [{ ...l, valor: ja, em: marcadas.at(-1)?.data, pago: true, fixo: !marcadas.length }] : []), ...linhas];
}
// A situação do mês: o que entrou, o que veio guardado dos sazonais, o que saiu e para onde vai o que ainda está na mão.
export function resumo(db, ym) {
  const inv = db["cat-investimento"], tirado = resgates(db, ym), base = basePlano(db, ym) - tirado, veio = tirado + lista(db, "cat").reduce((n, c) => n + pote(db, c, ym), 0), saiu = lista(db, "cat").reduce((n, c) => n + gasto(db, c, ym), 0), ap = aPagar(db, ym), guardado = emAberto(db, inv, ym);
  const sazonal = plano(db, ym) ? cats(db).filter(c => jeito(c) === "sazonal").reduce((n, c) => n + Math.max(0, livre(db, c, ym)), 0) : 0;
  const tenho = base + veio - saiu, pagar = ap.contas - guardado + ap.semDestino, investir = Math.max(0, guardado, limite(db, inv, ym) - gasto(db, inv, ym));
  return { base, veio, saiu, tenho, pagar, investir, sazonal, resto: tenho - pagar - investir - sazonal };
}
// Sem plano no mês não há limite de onde separar.
export const reservado = (db, cat, ym) => plano(db, ym) ? emAberto(db, cat, ym) + parcelasDa(db, cat.id, ym).filter(x => !jaSaiu(db, x, ym)).reduce((n, x) => n + x.valor, 0) : 0;
export const emAberto = (db, cat, ym) => pagamentos(db, ym).linhas.filter(x => x.tipo === "conta" && !x.pago && x.cat === cat.id).reduce((n, x) => n + x.valor, 0);
export const contasNaCategoria = (db, id, ym) => contasDe(db, ym).filter(c => c.cat === id).reduce((n, c) => n + valorConta(db, c, ym), 0);

// ---- limites ----------------------------------------------------------------------------------
const planejado = (db, cat, ym) => plano(db, ym)?.limites[cat.id] || 0, jaSaiu = (db, x, ym) => noCartao(x.d) || parcelaPaga(db, x.d, ym);
export const limite = (db, cat, ym) => planejado(db, cat, ym) + emParcelas(db, cat.id, ym);
const lancado = (db, cat, ym) => lista(db, "lanc").filter(l => l.cat === cat.id && cicloLanc(l) === ym).reduce((n, l) => n + l.valor, 0);
export function gasto(db, cat, ym) {
  if (cat.tipo === "doacao") return doado(db, ym);
  return lancado(db, cat, ym) + parcelasDa(db, cat.id, ym).filter(x => jaSaiu(db, x, ym)).reduce((n, x) => n + x.valor, 0);
}
// Sazonal: c.acumula é o mês em que começou a guardar e c.acumulou, o último (se deixou de ser sazonal). Nada fica gravado: o guardado sai
// sempre das contas dos meses passados, então corrigir um registro antigo corrige o guardado. Passar do guardado não deixa dívida para o mês seguinte.
// Tirar dinheiro do guardado para outra coisa vira um registro "pote-mês-categoria", que soma no plano daquele mês.
export const poteId = (ym, id) => `pote-${ym}-${id}`;
const semResgate = (db, c, m, v) => Math.max(0, v - (vivo(db, poteId(m, c.id))?.valor || 0));
export function pote(db, c, ym) {
  if (!c.acumula || ym <= c.acumula || c.acumulou && ym > c.acumulou) return 0;
  const leve = {}; // só o que esta conta usa: com anos de registros, varrer tudo a cada mês seria lento
  for (const id in db) { const r = db[id]; if (r.k === "lanc" ? r.cat === c.id || r.parc : r.k !== "ouro" && r.k !== "loja" && r.k !== "entrada") leve[id] = r; }
  let v = 0; for (let m = c.acumula; m < ym; m = addMes(m, 1)) v = Math.max(0, semResgate(leve, c, m, v) + limite(leve, c, m) - gasto(leve, c, m));
  return semResgate(db, c, ym, v);
}
export const resgates = (db, ym) => lista(db, "pote").filter(r => r.ym === ym).reduce((n, r) => n + r.valor, 0);
export const resgatar = (db, c, ym, valor) => ({ id: poteId(ym, c.id), k: "pote", ym, cat: c.id, valor: valor + (vivo(db, poteId(ym, c.id))?.valor || 0), del: undefined });
// Deixou de ser sazonal, ou foi arquivada: o que está guardado volta para o plano do mês, sem destino.
export function encerrarPote(db, c, ym) {
  if (!c.acumula || c.acumulou) return [];
  const v = Math.min(pote(db, c, ym), Math.max(0, livre(db, c, ym))); return [{ ...c, acumulou: ym }, ...(v ? [resgatar(db, c, ym, v)] : [])];
}
// O que o mês já gastou em categorias arquivadas: não aparece no plano, mas não está mais livre para receber outro destino.
export const gastoArquivado = (db, ym) => lista(db, "cat").filter(c => c.arq).reduce((n, c) => n + Math.max(0, gasto(db, c, ym) - pote(db, c, ym)), 0);
// Comprado no cartão, mas só sai do salário seguinte. Para um sazonal, esse dinheiro já tem dono.
export const jaNoCartao = (db, c, ym) => lista(db, "lanc").filter(l => l.cat === c.id && !l.conta && l.ref > ym && cicloDe(l.data) <= ym).reduce((n, l) => n + l.valor, 0);
export const disponivel = (db, c, ym) => livre(db, c, ym) - jaNoCartao(db, c, ym);
// O que dá para gastar de verdade: as contas ainda não pagas da categoria já ficam separadas.
export const livre = (db, cat, ym) => limite(db, cat, ym) + pote(db, cat, ym) - gasto(db, cat, ym) - reservado(db, cat, ym);
// Diversão é ritmo: vale o dia da compra, mesmo quando ela só será paga na próxima fatura.
export const comprado = (db, cat, ym) => lista(db, "lanc").filter(l => l.cat === cat.id && (l.meio === "Crédito" ? cicloDe(l.data) : cicloLanc(l)) === ym).reduce((n, l) => n + l.valor, 0);
export const curtir = (db, cat, ym) => planejado(db, cat, ym) - comprado(db, cat, ym) - emAberto(db, cat, ym);
const mesDaLista = l => l.meio === "Crédito" && l.ref || cicloDe(l.data);
export const naProxima = (db, ym) => lista(db, "lanc").filter(l => cicloDe(l.data) === ym && mesDaLista(l) > ym).sort((a, b) => a.data === b.data ? b.c - a.c : a.data < b.data ? 1 : -1);
export const lancDo = (db, ym) => lista(db, "lanc").filter(l => mesDaLista(l) === ym).sort((a, b) => a.data === b.data ? b.c - a.c : a.data < b.data ? 1 : -1);
// No primeiro mês, o que entrou antes do plano já estava no "quanto ainda resta": conta para a doação, mas não soma de novo.
export const somaNoPlano = (p, e) => !p?.parcial || (!e.id.startsWith("sal-") && (e.data > p.desde || (e.data === p.desde && e.c >= p.c)));
export const basePlano = (db, ym) => { const p = plano(db, ym); return (p?.parcial ? p.disponivel : 0) + entradas(db, ym).reduce((n, e) => n + (somaNoPlano(p, e) ? e.valor : 0), 0) + resgates(db, ym); };
// contracheque "cc-mês" {bruto, vale, descontos}: só para acompanhar, não mexe em nenhum limite.
export const contracheque = (db, ym) => { const c = vivo(db, "cc-" + ym); return c && { ...c, liquido: c.bruto + c.vale - c.descontos, pct: c.bruto ? c.descontos / c.bruto : 0 }; };
export const diasRestantes = (hoje, ym) => Math.max(1, difDias(hoje, intervalo(ym).prox));

// ---- plano automático ---------------------------------------------------------------------------
// Meta 50/20/20/10: ponto de partida conhecido (50/30/20) com a doação tirada dos 30. As contas reais vêm antes da meta.
export const META = { essencial: 0.5, investimento: 0.2, livre: 0.2, doacao: 0.1 };
export const grupo = c => { const j = jeito(c); return j && (j === "livre" || j === "sazonal" ? "livre" : "essencial"); };
const PESO = { "cat-mercado": 0.07, "cat-transporte": 0.04, "cat-saude": 0.02, "cat-imprevistos": 0.04 }; // parte do salário, enquanto não há histórico
const PESO_LIVRE = { "cat-diversao": 0.6, "cat-lanchonete": 0.4 };
const INV = "cat-investimento", cinco = v => Math.floor(Math.max(0, v) / 500) * 500; // de 5 em 5 reais
// Média dos últimos 3 meses inteiros, sem o que ainda está correndo. Cada mês vivido vale um terço: com 3, a sugestão é só a média real.
export function media(db, c, ym, hoje) {
  const ms = [1, 2, 3].map(i => addMes(ym, -i)).filter(m => plano(db, m) && !plano(db, m).parcial && !(hoje && hoje < intervalo(m).prox));
  return { n: ms.length, v: ms.length ? ms.reduce((n, m) => n + lancado(db, c, m), 0) / ms.length : 0 };
}
// O último plano de mês inteiro diz o que você pretende gastar: vale mais que o peso de fábrica.
const ultimoPlano = (db, ym) => lista(db, "plano").filter(p => !p.parcial && p.id < "plano-" + ym).sort((a, b) => a.id < b.id ? 1 : -1)[0];
const estimar = (padrao, m) => padrao * (1 - m.n / 3) + m.v * m.n / 3;
export const jaUsado = (db, c, ym) => Math.max(0, lancado(db, c, ym) + emAberto(db, c, ym) - pote(db, c, ym)); // abaixo disto o limite já nasceria estourado (as parcelas vêm à parte)
// Ordem: doação, contas e parcelas, essencial, e o que sobra meio a meio entre investimento e extras.
export function sugerir(db, ym, { renda, base, min, parcial, hoje }) {
  const { ini, prox } = intervalo(ym), parte = parcial ? difDias(hoje, prox) / difDias(ini, prox) : 1, soma = (v, f) => v.reduce((n, x) => n + f(x), 0);
  const antes = parcial ? null : ultimoPlano(db, ym), cs = cats(db).filter(c => c.tipo === "gasto"), ess = cs.filter(c => grupo(c) === "essencial"), livres = cs.filter(c => grupo(c) === "livre");
  const piso = Object.fromEntries([...cs, db[INV]].map(c => [c.id, Math.max(jaUsado(db, c, ym), jeito(c) === "conta" && antes?.limites[c.id] || 0)])), pisos = soma(Object.values(piso), x => x), parcelas = comprometido(db, ym);
  // Uma categoria do jeito "conta" (aluguel, água) repete o valor do último plano.
  // No primeiro mês a doação só encolhe para as contas caberem; o que falta continua pendente.
  const doa = Math.max(doado(db, ym), parcial ? Math.min(min, Math.max(0, base - parcelas - pisos)) : min), folga = base - doa - parcelas - pisos, lim = { "cat-doacao": doa, ...piso };
  const quer = ess.map(c => Math.max(0, cinco(estimar(antes?.limites[c.id] ?? (PESO[c.id] || 0) * renda * parte, media(db, c, ym, hoje))) - piso[c.id])), pede = soma(quer, x => x);
  const teto = Math.max(0, folga) * 0.6, k = pede > teto ? teto / pede : 1; // mês apertado: sempre fica algo para investir e curtir
  ess.forEach((c, i) => { lim[c.id] += cinco(quer[i] * k); });
  const resto = Math.max(0, folga - soma(ess, c => lim[c.id] - piso[c.id])), ant = addMes(ym, -1);
  const liberado = !parcial && db.inicio && ant >= cicloDe(db.inicio.data) ? Math.min(resto, Math.max(0, comprometido(db, ant) - parcelas)) : 0; // parcela que acabou: 70% vão para o investimento
  const alvo = META.livre * renda * parte, curtir = Math.min(Math.max(0, alvo - soma(livres, c => piso[c.id] + emParcelas(db, c.id, ym))), (resto - liberado) / 2 + liberado * 0.3);
  // Sazonal não segue a média: num ano sem comprar roupa ela seria zero. Repete o que você vem guardando ou começa com 2% do salário.
  const guarda = c => antes?.limites[c.id] || 0.1 * alvo;
  const w = livres.map(c => jeito(c) === "sazonal" ? guarda(c) : estimar((PESO_LIVRE[c.id] || 0.2) * alvo, media(db, c, ym, hoje))), tw = soma(w, x => x);
  livres.forEach((c, i) => { lim[c.id] += cinco(curtir * (tw ? w[i] / tw : 1 / livres.length)); });
  lim[INV] += resto - soma(livres, c => lim[c.id] - piso[c.id]); // os centavos e as sobras do arredondamento também
  return { lim, liberado, apertado: folga < 0 };
}
// ---- previsão de um mês que ainda não chegou -----------------------------------------------------
// O salário esperado: o último recebido, ou o que a pessoa disse que vai receber a partir de um mês ("prev-mês").
export function rendaPrevista(db, ym) {
  const u = v => v.sort((a, b) => a.m < b.m ? 1 : -1)[0], sal = u(lista(db, "entrada").filter(e => e.id.startsWith("sal-") && e.id <= "sal-" + ym).map(e => ({ m: e.id.slice(4), v: e.valor }))), prev = u(lista(db, "previsao").filter(p => p.ym <= ym).map(p => ({ m: p.ym, v: p.valor })));
  return (prev && (!sal || prev.m > sal.m) ? prev : sal)?.v || 0;
}
export const totalFatura = (db, ym) => faturaDe(db, ym).reduce((n, l) => n + l.valor, 0) + parcelasNoCartao(db, ym).reduce((n, x) => n + x.valor, 0);
// Comprometido: doação, contas, parcelas e o que já está na fatura. Previsto: o que a sugestão do plano daria a mais para cada categoria. O resto é para investir.
export function prever(db, ym, hoje) {
  const renda = rendaPrevista(db, ym), soma = v => v.reduce((n, x) => n + x.valor, 0), doacao = Math.max(doado(db, ym), Math.ceil(renda * DIZIMO));
  const { lim } = sugerir(db, ym, { renda, base: renda - gastoArquivado(db, ym), min: doacao, parcial: false, hoje }), gs = cats(db).filter(c => c.tipo === "gasto");
  const mais = c => ({ c, nome: c.nome, valor: lim[c.id] - jaUsado(db, c, ym), ja: jaUsado(db, c, ym) + emParcelas(db, c.id, ym) }), tem = x => x.valor > 0;
  const contas = [...pagamentos(db, ym).linhas.filter(x => x.tipo === "conta" && x.cat !== INV), ...gs.filter(c => jeito(c) === "conta").map(mais).filter(tem)].sort((a, b) => b.valor - a.valor);
  const parcelas = parcelasDo(db, ym).filter(x => !noCartao(x.d)).map(x => ({ nome: x.d.nome, valor: x.valor })), fatura = totalFatura(db, ym), previstos = gs.filter(c => jeito(c) !== "conta").map(mais).filter(tem).sort((a, b) => b.valor - a.valor);
  const guardado = gs.reduce((n, c) => n + Math.min(pote(db, c, ym), lancado(db, c, ym) + emAberto(db, c, ym)), 0); // a parte da fatura que o guardado dos sazonais já paga
  const comprometido = doacao + soma(contas) + soma(parcelas) + fatura - guardado, previsto = soma(previstos);
  return { renda, doacao, contas, parcelas, fatura, guardado, previstos, comprometido, previsto, investir: renda - comprometido - previsto };
}
export function areas(db, lim, ym) {
  const s = g => cats(db).filter(c => grupo(c) === g).reduce((n, c) => n + (lim[c.id] || 0) + emParcelas(db, c.id, ym), 0);
  return { essencial: s("essencial") + emParcelas(db, "cat-dividas", ym), investimento: lim[INV] || 0, livre: s("livre"), doacao: lim["cat-doacao"] || 0 };
}
// Fecha a conta do plano. Sobra vai para o investimento; falta sai dos extras, depois do investimento, depois do essencial.
export function acertar(db, ym, lim, falta, menos) {
  const r = { ...lim }; if (falta >= 0) { r[INV] = (r[INV] || 0) + falta; return r; }
  const cs = cats(db).filter(c => c.id !== menos), g = x => cs.filter(c => grupo(c) === x).sort((a, b) => (r[b.id] || 0) - (r[a.id] || 0));
  let f = -falta;
  for (const c of [...g("livre"), ...cs.filter(c => c.id === INV), ...g("essencial")]) { const t = Math.min(f, Math.max(0, (r[c.id] || 0) - jaUsado(db, c, ym))); r[c.id] = (r[c.id] || 0) - t; f -= t; }
  return r;
}
// Categorias que a pessoa separou uma da outra ("desvio") não se cobrem.
// De onde tirar para cobrir uma categoria que passou: primeiro outro extra, depois imprevistos, o resto do essencial, o que está guardado e, por último, o investimento.
export function fontes(db, id, ym) {
  const falta = -livre(db, db[id], ym), ordem = c => c.id === "cat-imprevistos" ? 1 : jeito(c) === "sazonal" ? 3 : grupo(c) === "livre" ? 0 : grupo(c) ? 2 : 4;
  const preso = Object.fromEntries(pagamentos(db, ym).linhas.filter(x => x.tipo === "plano" && !x.pago).map(x => [x.cat, x.valor])); // conta que ainda vai ser paga não cobre outra
  const v = cats(db).filter(c => c.id !== id && vivo(db, "desvio-" + c.id)?.para !== id && (c.tipo === "gasto" || c.id === INV)).map(c => ({ c, tem: (jeito(c) === "sazonal" ? disponivel : livre)(db, c, ym) - (preso[c.id] || 0) })).filter(x => x.tem > 0).sort((a, b) => ordem(a.c) - ordem(b.c) || b.tem - a.tem);
  const bastam = v.filter(x => x.tem >= falta);
  return (bastam.length ? bastam.slice(0, 2) : v.sort((a, b) => b.tem - a.tem).slice(0, 1)).map(x => ({ c: x.c, valor: Math.min(falta, x.tem) }));
}

export function posso(livre, valor, dias) {
  const depois = livre - valor;
  return { depois, porDia: Math.floor(depois / dias), r: depois < 0 ? "nao" : depois < livre / 2 ? "aperta" : "cabe" };
}

// ---- ouro: premia a disciplina, nunca a compra --------------------------------------------------
export const OURO = { dia: 10, semana: 50, revisao: 30, aporte: 100, quitar: 200, diasMin: 4 };
export const saldoOuro = db => lista(db, "ouro").reduce((n, o) => n + o.q, 0);
export const diaFechado = (db, d) => !!db["ouro-dia-" + d];
export function semana(db, seg) {
  const dom = addDias(seg, 6), ym = cicloDe(dom), p = plano(db, ym), { ini, prox } = intervalo(ym);
  let fechados = 0; for (let i = 0; i < 7; i++) if (diaFechado(db, addDias(seg, i))) fechados++;
  const de = p?.desde && p.desde > ini ? p.desde : ini, lim = p?.limites["cat-diversao"] || 0;
  const ritmo = Math.round(lim * (difDias(de, dom) + 1) / difDias(de, prox)), gastou = comprado(db, { id: "cat-diversao" }, ym);
  const ouro = lista(db, "ouro").filter(o => o.data >= seg && o.data <= dom && /^ouro-(dia|semana|revisao)/.test(o.id)).reduce((n, o) => n + o.q, 0);
  return { seg, dom, fechados, ritmo, gastou, ouro, noRitmo: !!p && gastou <= ritmo, premio: !!p && gastou <= ritmo && fechados >= OURO.diasMin };
}
// A revisão abre no domingo e fica até quarta-feira.
export function semanaParaRevisar(db, hoje) {
  const w = data(hoje).getDay(), seg = w === 0 ? segunda(hoje) : w <= 3 ? addDias(segunda(hoje), -7) : null, ini = db.inicio?.data;
  return seg && ini && ini <= addDias(seg, 6) && !db["ouro-revisao-" + seg] ? seg : null;
}
export function diasParaFechar(db, hoje) {
  const ontem = addDias(hoje, -1), ini = db.inicio?.data;
  return [ontem, hoje].filter(d => ini && d >= ini && !diaFechado(db, d));
}
