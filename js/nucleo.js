// Regras do dinheiro, sem tela e sem armazenamento: tudo aqui é função pura e testada em test/nucleo.test.js.
// Valores são sempre inteiros em centavos. Datas são "AAAA-MM-DD" no fuso do aparelho. Meses são "AAAA-MM", os do calendário.

// ---- datas ------------------------------------------------------------------------------------
export const p2 = n => String(n).padStart(2, "0");
export const iso = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const data = s => { const [a, m, d] = s.split("-").map(Number); return new Date(a, m - 1, d, 12); };
export const addDias = (s, n) => { const d = data(s); d.setDate(d.getDate() + n); return iso(d); };
export const difDias = (a, b) => Math.round((data(b) - data(a)) / 864e5);
export const addMes = (ym, n) => { const [a, m] = ym.split("-").map(Number), t = a * 12 + m - 1 + n; return `${Math.floor(t / 12)}-${p2(t % 12 + 1)}`; };
export const difMes = (a, b) => { const [x, y] = a.split("-").map(Number), [z, w] = b.split("-").map(Number); return (z - x) * 12 + w - y; };

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export const nomeMes = ym => MESES[Number(ym.slice(5, 7)) - 1];
export const mesAno = ym => `${nomeMes(ym)} de ${ym.slice(0, 4)}`;
export const diaMes = s => { const d = Number(s.slice(8)); return `${d === 1 ? "1º" : d} de ${nomeMes(s)}`; };

// ---- valores ----------------------------------------------------------------------------------
export function lerValor(t) {
  let s = String(t).replace(/[^\d.,-]/g, "");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  const n = Number(s);
  return s && Number.isFinite(n) ? Math.max(0, Math.round(n * 100)) : 0;
}
export const reais = (c, cent = c % 100 !== 0) => (Math.abs(c) / 100).toLocaleString("pt-BR", { minimumFractionDigits: cent ? 2 : 0, maximumFractionDigits: 2 });
export const brl = c => (c < 0 ? "−" : "") + "R$\u00a0" + reais(c);
export const soma = (v, f = x => x) => v.reduce((n, x) => n + f(x), 0);

// ---- registros: um mapa id -> registro. Cada um tem k (tipo) e u (quando mudou) ------------------
export const lista = (db, k) => Object.values(db).filter(r => r.k === k && !r.del);
export const vivo = (db, id) => db[id] && !db[id].del ? db[id] : null;
const porCriacao = (a, b) => a.c - b.c || (a.id < b.id ? -1 : 1);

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

// ---- receitas -----------------------------------------------------------------------------------
// receita {tipo, nome, ym: mês em que conta, data?, bruto, descontos: [{nome, valor}], raiz?: de qual receita ela é repetição}
export const TIPOS = { salario: "Salário", decimo: "13º salário", ferias: "Férias", diarias: "Diárias", outros: "Outra" };
export const descontos = r => soma(r.descontos || [], d => d.valor), liquido = r => r.bruto - descontos(r);
export const receitas = (db, ym) => lista(db, "receita").filter(r => r.ym === ym).sort(porCriacao);
export const repetida = (r, ym) => { const { c, u, data, ...o } = r, raiz = r.raiz || r.id; return { ...o, id: `rp-${ym}-${raiz}`, ym, raiz, del: undefined }; };
// Salários do mês anterior que ainda não foram lançados neste.
export const aRepetir = (db, ym) => { const ja = new Set(receitas(db, ym).map(r => r.raiz || r.id)); return receitas(db, addMes(ym, -1)).filter(r => r.tipo === "salario" && !ja.has(r.raiz || r.id)); };

// ---- listas com check ---------------------------------------------------------------------------
// item {nome, lista: "contas" | "outros", tipo, valor?, inicio, fim?}. fixa: repete o valor. variavel: todo mês tem, com outro valor. unica: só no mês dela.
// debito {nome, valor da parcela, n: total, pagas: antes de entrar no app, inicio: mês da parcela pagas+1, quitada?: mês}. Aparece em Contas até acabar.
// "vm-mês-id" {valor} ou {pula}: vale só naquele mês. Numa variável, os meses seguintes repetem o último valor, menos os que têm "so". "vd-mês-id" {valor}: vale daquele mês em diante.
// "ok-mês-id" {valor, data}: o check. O id fixo impede que dois aparelhos marquem a mesma conta duas vezes.
export const TIPOS_ITEM = { fixa: "Fixa: o mesmo valor todo mês", variavel: "Variável: o valor muda", unica: "Só neste mês" };
export const idValor = (ym, id) => `vm-${ym}-${id}`, idDesde = (ym, id) => `vd-${ym}-${id}`, idFeito = (ym, id) => `ok-${ym}-${id}`;
export function valorDe(db, x, ym) { // null: variável ainda sem valor neste mês
  const m = vivo(db, idValor(ym, x.id)); if (m?.valor != null) return m.valor;
  if (x.k === "debito") return x.valor;
  if (x.tipo === "variavel") return null;
  const d = lista(db, "desde").filter(d => d.item === x.id && d.ym <= ym).sort((a, b) => a.ym < b.ym ? 1 : -1)[0];
  return d ? d.valor : x.valor ?? null;
}
// A conta de Contas que é a fatura de um banco: a que a pessoa ligou a ele ou, sem isso, a que tem nome de fatura.
export function contaDaFatura(db, banco) {
  const cs = lista(db, "item").filter(x => x.lista === "contas"), nome = banco === "nu" ? /nubank/i : /banco do brasil/i;
  return cs.find(x => x.banco === banco) || cs.find(x => !x.banco && nome.test(x.nome)) || cs.find(x => !x.banco && /fatura|cart[aã]o/i.test(x.nome)) || null;
}
// Quanto da fatura de um mês são compras parceladas. Se ela ainda não foi importada, conta o que sobra das parcelas da última. null: não dá para saber.
export function parcelasNaFatura(db, banco, ym) {
  const cs = lista(db, "compra").filter(c => c.banco === banco && c.tipo === "cartao" && c.ym <= ym), ult = cs.reduce((m, c) => c.ym > m ? c.ym : m, "");
  return ult ? soma(cs.filter(c => c.ym === ult && c.parc && c.valor > 0 && addMes(ult, c.parc.n - c.parc.k) >= ym), c => c.valor) : null;
}
export const bancoDe = (db, x) => x.k !== "item" || x.lista !== "contas" ? "" : x.banco || ["nu", "bb"].find(b => contaDaFatura(db, b)?.id === x.id && lista(db, "compra").some(c => c.banco === b && c.tipo === "cartao")) || "";
// Variável sem valor no mês: repete o último. Na fatura, o que se repete são as compras à vista; as parcelas seguem o calendário delas e vão acabando.
function ultimo(db, x, ym) {
  const no = m => vivo(db, idFeito(m, x.id))?.valor ?? vivo(db, idValor(m, x.id))?.valor, ms = []; let so;
  for (let i = 1, m = addMes(ym, -1); i <= 36 && m >= x.inicio; i++, m = addMes(m, -1)) if (no(m) != null) { if (vivo(db, idValor(m, x.id))?.so) so ||= m; else { ms.push(m); break; } }
  for (const m of so ? [...ms, so] : ms) { // sem outro mês para repetir, serve o que valia só para um
    const v = no(m), b = bancoDe(db, x), la = b ? parcelasNaFatura(db, b, m) : null; return la == null ? v : Math.max(0, v - la) + parcelasNaFatura(db, b, ym);
  }
  return x.valor ?? 0;
}
// As parcelas que passam pelo app, mês a mês. Pular um mês empurra o fim.
export function calendario(db, d) {
  const r = []; for (let k = d.pagas + 1, ym = d.inicio, i = 0; k <= d.n && i < 1200; i++, ym = addMes(ym, 1)) if (!vivo(db, idValor(ym, d.id))?.pula) r.push({ ym, k: k++ });
  if (!d.quitada) return r;
  const f = r.filter(x => x.ym <= d.quitada && vivo(db, idFeito(x.ym, d.id)));
  return f.some(x => x.ym === d.quitada) || !vivo(db, idFeito(d.quitada, d.id)) ? f : [...f, { ym: d.quitada, k: d.n }];
}
// Situação da dívida: quanto falta, quantas parcelas já foram e quando acaba.
export function situacao(db, d) {
  const cal = calendario(db, d), abertas = d.quitada ? [] : cal.filter(x => !vivo(db, idFeito(x.ym, d.id)));
  return { falta: soma(abertas, x => valorDe(db, d, x.ym)), abertas, pagas: d.quitada ? d.n : d.n - abertas.length, fim: cal.at(-1)?.ym };
}
// Parcela do cartão levada para Contas: debito com {cartao: banco, loja, ate: mês da última parcela}. Ela é paga dentro da fatura, então a conta
// ligada àquele banco (item.banco) mostra o total da fatura menos as separadas. O que fica gravado na conta é sempre o total da fatura.
export const separado = (db, ym, banco) => soma(lista(db, "debito").filter(d => d.cartao === banco && calendario(db, d).some(x => x.ym === ym)), d => vivo(db, idFeito(ym, d.id))?.valor ?? valorDe(db, d, ym));
// O que é cada item de Outros: o que a pessoa escolheu; sem isso, o que era no app antigo ou o que o nome diz.
export const DESTINOS = { investimento: "Investimento", doacao: "Doação", outro: "Outro" };
export const destinoPeloNome = nome => /doa[cç]|d[ií]zimo|oferta/i.test(nome) ? "doacao" : /invest|poupan|tesouro|\bcdb\b|\blc[ia]\b|\bfiis?\b|\ba[cç][oõ]es\b|reserva|previd[eê]ncia|caixinha|cofrinho|bitcoin|cripto/i.test(nome) ? "investimento" : "outro";
export function destino(db, x) {
  if (DESTINOS[x.destino]) return x.destino; const velho = x.id.replace(/^it-/, ""), cat = db[velho]?.cat || velho;
  return cat === "cat-doacao" ? "doacao" : cat === "cat-investimento" ? "investimento" : destinoPeloNome(x.nome);
}
export function linhas(db, ym, qual) {
  const linha = (x, o) => { const f = vivo(db, idFeito(ym, x.id)), v = f ? f.valor : valorDe(db, x, ym); return { id: x.id, k: x.k, nome: x.nome, tipo: x.tipo, valor: v ?? ultimo(db, x, ym), aprox: v == null, pelaFatura: v == null && !!bancoDe(db, x), pago: !!f, em: f?.data, ...o }; };
  const r = lista(db, "item").filter(x => x.lista === qual && x.inicio <= ym && (!x.fim || ym <= x.fim) && !vivo(db, idValor(ym, x.id))?.pula).sort(porCriacao).map(x => { const l = linha(x), sep = x.banco ? separado(db, ym, x.banco) : 0; return sep ? { ...l, bruto: l.valor, sep, valor: Math.max(0, l.valor - sep) } : l; });
  if (qual === "outros") for (const l of r) l.destino = destino(db, db[l.id]);
  if (qual === "contas") for (const d of lista(db, "debito").sort(porCriacao)) { const p = calendario(db, d).find(x => x.ym === ym); if (p) r.push(linha(d, { tipo: "parcela", parc: p.k, n: d.n, cartao: d.cartao, quitada: d.quitada === ym })); }
  return r;
}
// O placar do mês: o que entrou menos o que já teve check. Investir e doar também saem, porque o dinheiro deixa de estar na conta.
export function placar(db, ym) {
  const s = (q, f) => soma(linhas(db, ym, q).filter(f), x => x.valor), entrou = soma(receitas(db, ym), liquido), contas = s("contas", x => x.pago), outros = s("outros", x => x.pago), falta = s("contas", x => !x.pago) + s("outros", x => !x.pago);
  return { entrou, contas, outros, falta, sobra: entrou - contas - outros, depois: entrou - contas - outros - falta };
}
// Meses anteriores com algo sem check, do mais recente para o mais antigo.
export function pendentes(db, ym) {
  const r = []; for (let i = 1; i <= 12; i++) { const m = addMes(ym, -i), n = [...linhas(db, m, "contas"), ...linhas(db, m, "outros")].filter(x => !x.pago).length; if (n) r.push({ ym: m, n }); }
  return r;
}

// ---- previsão -----------------------------------------------------------------------------------
// O salário esperado: o último recebido, ou o que a pessoa disse que vai receber de um mês em diante ("prev-mês"), até cair outro depois dele.
export function salarioPrevisto(db, ym) {
  const sal = lista(db, "receita").filter(r => r.tipo === "salario" && r.ym <= ym), m = sal.reduce((a, r) => r.ym > a ? r.ym : a, ""), p = lista(db, "previsao").filter(p => p.ym <= ym).sort((a, b) => a.ym < b.ym ? 1 : -1)[0];
  return p && p.ym > m ? p.valor : soma(sal.filter(r => r.ym === m), liquido);
}
// Um mês futuro com as mesmas linhas de Contas e Outros. Certo: dívidas, parcelas do cartão e contas fixas. Estimado: o que varia e, sem receita lançada, o salário.
export function prever(db, ym) {
  const rs = receitas(db, ym), tem = rs.some(r => r.tipo === "salario"), entra = soma(rs, liquido) + (tem ? 0 : salarioPrevisto(db, ym)), ls = linhas(db, ym, "contas"), parcelas = ls.filter(x => x.k === "debito"), fixas = ls.filter(x => x.k === "item" && x.tipo !== "variavel"), variam = [];
  for (const x of ls.filter(x => x.k === "item" && x.tipo === "variavel")) { // da fatura, a parte que já é parcela vai para o lado do certo
    const b = bancoDe(db, db[x.id]), p = b ? Math.min(x.valor, Math.max(0, (parcelasNaFatura(db, b, ym) || 0) - (x.sep || 0))) : 0;
    if (p) parcelas.push({ id: x.id, nome: `${x.nome}: parcelas`, valor: p }); variam.push(p ? { ...x, nome: `${x.nome}: o resto`, valor: x.valor - p } : x);
  }
  const v = l => soma(l, x => x.valor), outros = linhas(db, ym, "outros"), sai = v(ls) + v(outros);
  return { ym, entra, estimada: !tem, parcelas, fixas, variam, outros, certo: v(parcelas) + v(fixas), sai, sobra: entra - sai, acabam: lista(db, "debito").filter(d => !d.quitada && calendario(db, d).at(-1)?.ym === ym).map(d => d.nome) };
}

// ---- ajustar um mês -----------------------------------------------------------------------------
// Os registros que põem valores novos num mês. novos: {id: centavos}; na fatura, o total dela. vale: "so" neste mês ou "frente", dele em diante.
export function ajustar(db, ym, novos, vale) {
  return [...linhas(db, ym, "contas"), ...linhas(db, ym, "outros")].filter(l => l.k === "item" && !l.pago && novos[l.id] != null && novos[l.id] !== (l.bruto ?? l.valor)).flatMap(l => {
    const vm = idValor(ym, l.id), r = { ym, item: l.id, valor: novos[l.id], del: undefined };
    if (l.tipo === "fixa" && vale === "frente") return [{ id: idDesde(ym, l.id), k: "desde", ...r }, ...(vivo(db, vm) ? [{ id: vm, k: "valor", del: true }] : [])];
    return [{ id: vm, k: "valor", ...r, ...(l.tipo === "variavel" && vale === "so" ? { so: true } : {}) }];
  });
}

// ---- categorias das faturas -----------------------------------------------------------------------
export const PADRAO = [["cat-mercado", "Mercado"], ["cat-lanchonete", "Lanchonete"], ["cat-transporte", "Transporte"], ["cat-saude", "Saúde"], ["cat-diversao", "Diversão"], ["casa", "Casa"], ["roupa", "Roupa"], ["educacao", "Educação"], ["compras", "Compras"]]
  .map(([id, nome], ordem) => ({ id: "g-" + id, k: "grupo", nome, ordem, u: 0 }));
export const grupos = db => lista(db, "grupo").sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
