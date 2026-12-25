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
  ["doacao", "Doação", "doacao"], ["casa", "Casa", "gasto"], ["familia", "Família", "gasto"], ["dividas", "Dívidas e parcelas", "dividas"],
  ["investimento", "Investimento", "investimento"], ["mercado", "Mercado", "gasto"], ["lanchonete", "Lanchonete", "gasto"],
  ["transporte", "Transporte", "gasto"], ["saude", "Saúde", "gasto"], ["diversao", "Diversão", "gasto"], ["imprevistos", "Imprevistos", "gasto"],
].map(([id, nome, tipo], ordem) => ({ id: "cat-" + id, k: "cat", nome, tipo, ordem, u: 0 }));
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
const cicloLanc = l => l.ref || cicloDe(l.data); // ref: doação ou conta de um mês paga em outro
export const doado = (db, ym) => lista(db, "lanc").filter(l => l.cat === "cat-doacao" && cicloLanc(l) === ym).reduce((n, l) => n + l.valor, 0);
// Doações que faltam, do ciclo mais antigo ao atual: não somem na virada do mês.
export function doacoesPendentes(db, atual) {
  const cs = [...new Set(lista(db, "entrada").map(e => cicloDe(e.data)))].filter(c => c <= atual).sort();
  return cs.map(ym => ({ ym, falta: alvoDoacao(db, ym) - doado(db, ym) })).filter(x => x.falta > 0);
}

// ---- dívidas e parcelas -----------------------------------------------------------------------
// {nome, valor (da parcela), n, inicio: ciclo da 1ª, compra?: true, quitada?: data}. Numa compra feita no app, a 1ª parcela
// já desconta da categoria escolhida; da 2ª em diante ela entra em "Dívidas e parcelas".
export function parcelaEm(d, ym) {
  const i = difMes(d.inicio, ym);
  if (i < 0 || i >= d.n || (d.quitada && ym > cicloDe(d.quitada))) return null;
  return { i, faltam: d.n - i, valor: d.valor };
}
export const parcelasDo = (db, ym) => lista(db, "divida").map(d => ({ d, ...parcelaEm(d, ym) })).filter(x => x.valor && !(x.d.compra && x.i === 0));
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
    if (p) return { ...l, valor: p.valor, pago: true, fixo: false };
    const v = Math.min(partes[i], resto); resto -= v;
    return { ...l, valor: v || partes[i], pago: alvo > 0 && !v, fixo: !v }; // sem v: já foi doado por fora, ou o salário ainda não entrou
  });
  const contas = cs.filter(c => c.cat !== "cat-doacao").map(c => { const p = vivo(db, pgId(ym, c.id)); return { id: c.id, k: "conta", tipo: c.cat === "fatura" ? "fatura" : "conta", nome: c.nome, cat: c.cat, valor: p?.valor ?? valorConta(db, c, ym), pago: !!p, fixo: false }; });
  const dividas = parcelasDo(db, ym).filter(x => !noCartao(x.d)).map(({ d, faltam, valor }) => ({ id: d.id, k: "divida", tipo: "divida", nome: d.nome, valor, faltam, n: d.n, pago: parcelaPaga(db, d, ym), fixo: !!d.quitada }));
  return { linhas: [...doa, ...contas.filter(c => c.tipo === "conta"), ...dividas, ...contas.filter(c => c.tipo === "fatura")], semDestino: resto };
}
export function aPagar(db, ym) {
  const { linhas, semDestino } = pagamentos(db, ym), s = f => linhas.filter(x => !x.pago && f(x)).reduce((n, x) => n + x.valor, 0);
  return { contas: s(x => x.tipo !== "fatura"), fatura: s(x => x.tipo === "fatura"), semDestino };
}
// Sem plano no mês não há limite de onde separar.
export const reservado = (db, cat, ym) => !plano(db, ym) ? 0 : pagamentos(db, ym).linhas.filter(x => x.tipo === "conta" && !x.pago && x.cat === cat.id).reduce((n, x) => n + x.valor, 0);
export const contasNaCategoria = (db, id, ym) => contasDe(db, ym).filter(c => c.cat === id).reduce((n, c) => n + valorConta(db, c, ym), 0);

// ---- limites ----------------------------------------------------------------------------------
export const limite = (db, cat, ym) => cat.tipo === "dividas" ? comprometido(db, ym) : plano(db, ym)?.limites[cat.id] || 0;
export function gasto(db, cat, ym) {
  if (cat.tipo === "dividas") return parcelasDo(db, ym).filter(x => noCartao(x.d) || parcelaPaga(db, x.d, ym)).reduce((n, x) => n + x.valor, 0);
  if (cat.tipo === "doacao") return doado(db, ym);
  return lista(db, "lanc").filter(l => l.cat === cat.id && cicloLanc(l) === ym).reduce((n, l) => n + l.valor, 0);
}
// O que dá para gastar de verdade: as contas ainda não pagas da categoria já ficam separadas.
export const livre = (db, cat, ym) => limite(db, cat, ym) - gasto(db, cat, ym) - reservado(db, cat, ym);
export const lancDo = (db, ym) => lista(db, "lanc").filter(l => cicloDe(l.data) === ym).sort((a, b) => a.data === b.data ? b.c - a.c : a.data < b.data ? 1 : -1);
// No primeiro mês, o que entrou antes do plano já estava no "quanto ainda resta": conta para a doação, mas não soma de novo.
export const somaNoPlano = (p, e) => !p?.parcial || (!e.id.startsWith("sal-") && (e.data > p.desde || (e.data === p.desde && e.c >= p.c)));
export const basePlano = (db, ym) => { const p = plano(db, ym); return (p?.parcial ? p.disponivel : 0) + entradas(db, ym).reduce((n, e) => n + (somaNoPlano(p, e) ? e.valor : 0), 0); };
// contracheque "cc-mês" {bruto, vale, descontos}: só para acompanhar, não mexe em nenhum limite.
export const contracheque = (db, ym) => { const c = vivo(db, "cc-" + ym); return c && { ...c, liquido: c.bruto + c.vale - c.descontos, pct: c.bruto ? c.descontos / c.bruto : 0 }; };
export const diasRestantes = (hoje, ym) => Math.max(1, difDias(hoje, intervalo(ym).prox));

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
  const ritmo = Math.round(lim * (difDias(de, dom) + 1) / difDias(de, prox)), gastou = gasto(db, { id: "cat-diversao", tipo: "gasto" }, ym);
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
