// Lê a fatura do cartão (OFX ou CSV) no próprio aparelho e compara com o que já está no app. Nada daqui usa a rede.
import { addDias, addMes, difDias, lista, vivo } from "./nucleo.js";

export function decodificar(bytes) { try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { return new TextDecoder("windows-1252").decode(bytes); } }
const semAcento = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
function centavos(t) { // "-1.234,56", "-1234.56" e "R$ 12,3"
  const s = t.replace(/[^\d.,-]/g, ""), i = Math.max(s.lastIndexOf("."), s.lastIndexOf(",")), dec = i >= 0 && s.length - i - 1 <= 2;
  const n = Number((dec ? s.slice(0, i) : s).replace(/[^\d]/g, "") + (dec ? s.slice(i + 1).padEnd(2, "0") : "00"));
  return /^-|-$/.test(s) ? -n : n;
}
function dia(t) {
  const a = /^(\d{4})-?(\d{2})-?(\d{2})/.exec(t), b = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(t), s = a ? `${a[1]}-${a[2]}-${a[3]}` : b ? `${b[3]}-${b[2]}-${b[1]}` : "";
  return s && !isNaN(new Date(s + "T12:00:00")) ? s : "";
}
const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " }, limpo = s => s.replace(/&(#(\d+)|\w+);/g, (m, e, n) => n ? String.fromCharCode(n) : ENT[e] ?? m).replace(/\s+/g, " ").trim();
function resumir(s) { let h = 5381; for (const c of s) h = (h * 33 ^ c.codePointAt(0)) >>> 0; return h.toString(36); }
const campo = (b, t) => limpo(new RegExp(`<${t}>([^<\\r\\n]*)`, "i").exec(b)?.[1] || "");
function lerOfx(t) {
  return t.split(/<STMTTRN>/i).slice(1).map(b => ({ id: campo(b, "FITID"), data: dia(campo(b, "DTPOSTED")), valor: centavos(campo(b, "TRNAMT")), nome: campo(b, "MEMO") || campo(b, "NAME") }));
}
function lerCsv(t) {
  const ls = t.split(/\r?\n/).filter(l => l.trim()), sep = (ls[0].match(/;/g) || []).length > (ls[0].match(/,/g) || []).length ? ";" : ",";
  const partes = l => { const v = []; let a = "", q = false; for (let i = 0; i < l.length; i++) { const c = l[i]; if (c === '"') { if (q && l[i + 1] === '"') { a += c; i++; } else q = !q; } else if (c === sep && !q) { v.push(a); a = ""; } else a += c; } return [...v, a].map(x => x.trim()); };
  const cab = partes(ls[0]).map(c => semAcento(c).toLowerCase()), acha = (...n) => cab.findIndex(c => n.includes(c)), d = acha("date", "data"), n = acha("title", "titulo", "descricao", "lancamento", "estabelecimento"), v = acha("amount", "valor");
  return d < 0 || n < 0 || v < 0 ? [] : ls.slice(1).map(partes).map(p => ({ id: "", data: dia(p[d] || ""), valor: centavos(p[v] || ""), nome: limpo(p[n] || "") }));
}
const PAGOU = /^(pagamento (recebido|efetuado|da fatura|de fatura)|pagto|pgto)/i, PARCELA = /[\s\-–(]*(?:parcela|parc\.?)?\s*\b(\d{1,2})\s*(?:\/|de)\s*(\d{1,2})\)?\s*$/i;
// {erro} ou {itens, fim}. Em cada item, valor positivo é compra e negativo é estorno; parc é {k, n} em "Loja - Parcela 2/6".
export function ler(texto, nomeArquivo = "") {
  const t = texto.replace(/^\uFEFF/, "").trim(), ofx = /<OFX>/i.test(t);
  if (ofx && /<BANKMSGSRSV1>/i.test(t) && !/<CREDITCARDMSGSRSV1>/i.test(t)) return { erro: "Este é o extrato da conta. Por enquanto, o app lê só a fatura do cartão." };
  const brutos = (ofx ? lerOfx(t) : t ? lerCsv(t) : []).filter(x => x.data && x.valor && x.nome);
  if (!brutos.length) return { erro: "Não achei compras neste arquivo. Escolha a fatura do cartão em OFX ou CSV." };
  const uteis = brutos.filter(x => !PAGOU.test(semAcento(x.nome))), sinal = uteis.filter(x => x.valor < 0).length > uteis.length / 2 ? -1 : 1, vistos = {}; // no OFX a compra é negativa; no CSV, positiva
  const itens = uteis.map(x => {
    const p = PARCELA.exec(x.nome), parc = p && +p[2] > 1 && +p[1] >= 1 && +p[1] <= +p[2] ? { k: +p[1], n: +p[2] } : null, nome = (parc ? x.nome.slice(0, p.index).trim() : x.nome) || x.nome;
    let id = `imp-${x.id ? x.id.replace(/[^\w-]/g, "").slice(0, 60) : resumir(x.nome + x.valor)}-${x.data}`; const n = vistos[id] = (vistos[id] || 0) + 1; if (n > 1) id += "-" + n;
    return { id, data: x.data, valor: x.valor * sinal, nome: nome.slice(0, 60), parc };
  });
  const noNome = /(\d{4}-\d{2}-\d{2})/.exec(nomeArquivo)?.[1], fim = dia(campo(t, "DTEND")) || itens.map(x => x.data).sort().at(-1);
  return { itens, venc: noNome && dia(noNome) || addDias(fim, 7) };
}

// ---- lojas ------------------------------------------------------------------------------------
export const chaveLoja = nome => semAcento(nome).toUpperCase().replace(/[^A-Z]+/g, " ").trim().slice(0, 28) || semAcento(nome).toUpperCase().slice(0, 28);
export const idLoja = nome => "loja-" + chaveLoja(nome).replace(/ /g, "-");
const PALPITES = [
  ["cat-lanchonete", /IFOOD|IFD|LANCH|BURG|BURGUER|PADARIA|PANIF|PIZZ|RESTAUR|CAFE\b|CAFETERIA|SORVET|ACAI|DOCERIA|CONFEIT|CHURRASC|ESFIHA|PASTEL|MC ?DONALD|SUBWAY|RAPPI/],
  ["cat-saude", /FARMA|DROGA|DROGARIA|CLINICA|LABORAT|ODONTO|HOSPITAL|OTICA/],
  ["cat-transporte", /\bUBER\b|^POP\b|\bTAXI|POSTO\b|COMBUST|SHELL|IPIRANGA|PETROBRAS|ESTACION|PEDAGIO|SEM PARAR|PASSAGEN|ONIBUS|METRO\b/],
  ["cat-mercado", /SUPERM|ATACAD|HORTI|ACOUGUE|CARREFOUR|ASSAI|PAO DE ACUCAR|MERCEARIA|QUITANDA|MERCADINHO/],
  ["cat-diversao", /NETFLIX|SPOTIFY|CINEMA|CINEMARK|STEAM|PLAYSTATION|XBOX|NINTENDO|DISNEY|PRIME VIDEO|INGRESS|YOUTUBE/],
];
// Loja em que você já comprou coisas de categorias diferentes: o app não adivinha, pergunta compra por compra.
export const varia = (db, nome) => !!vivo(db, idLoja(nome))?.varia;
// O que lembrar de uma loja, olhando todas as compras dela que vieram de faturas.
export function memoria(db, chave) {
  const cs = [...new Set(lista(db, "lanc").filter(l => l.fat && l.id.startsWith("imp-") && (l.loja || chaveLoja(l.desc)) === chave).map(l => l.cat))];
  return cs.length ? { id: idLoja(chave), k: "loja", cat: cs.length === 1 ? cs[0] : "", varia: cs.length > 1, del: undefined } : null;
}
// "desvio-categoria": quem usa Mercado só para o rateio de casa, por exemplo, manda o palpite de mercado para outra categoria.
export const idDesvio = cat => "desvio-" + cat, temPalpite = cat => PALPITES.some(([id]) => id === cat);
// A categoria que você já escolheu para a loja vem antes do palpite pelo nome.
export function categoria(db, nome) {
  if (varia(db, nome)) return "";
  const serve = id => { const c = vivo(db, id); return c && !c.arq && c.tipo === "gasto" ? id : ""; }, k = chaveLoja(nome), palpite = PALPITES.find(([, r]) => r.test(k))?.[0];
  return serve(vivo(db, idLoja(nome))?.cat) || serve(vivo(db, idDesvio(palpite))?.para) || serve(palpite) || "";
}

// ---- comparar com o app -------------------------------------------------------------------------
const perto = (a, b) => Math.abs(a - b) <= 5; // a divisão das parcelas pode variar centavos
// novos: entram agora. ja: já estavam no app (muda: o que atualizar neles). estornos: compra e devolução na mesma fatura se anulam.
// duvidas: parecidas com algo anotado à mão; só quem comprou sabe. resp: {id do item: {l: id do registro, sim}}. Sem resposta, não entra em lugar nenhum.
// sobras: anotadas no crédito para esta fatura, mas que não vieram nela.
export function analisar(db, itens, ref, resp = {}) {
  const usados = new Set(), ja = [], novos = [], muda = [], soltos = [], fora = new Set(), total = itens.reduce((n, x) => n + x.valor, 0);
  for (const e of itens.filter(x => x.valor < 0)) {
    const c = itens.filter(x => x.valor === -e.valor && !fora.has(x)).sort((a, b) => (chaveLoja(b.nome) === chaveLoja(e.nome)) - (chaveLoja(a.nome) === chaveLoja(e.nome)))[0];
    fora.add(e); if (c && !vivo(db, c.id)) fora.add(c); else soltos.push(e);
  }
  const compras = itens.filter(x => x.valor > 0 && !fora.has(x)), feitos = lista(db, "lanc").filter(l => l.meio === "Crédito" && !l.conta), dividas = lista(db, "divida");
  const donos = new Map(lista(db, "lanc").filter(l => l.imp).map(l => [l.imp, l.id])); // anotadas à mão que já foram achadas numa fatura
  for (const x of compras) if (vivo(db, x.id) || donos.has(x.id)) { usados.add(x.id); usados.add(donos.get(x.id)); ja.push(x); }
  for (const x of compras.filter(x => !usados.has(x.id))) {
    if (x.parc) {
      const { k, n } = x.parc, ini = d => addMes(ref, (d.de || 1) - k);
      const d = dividas.find(d => !usados.has(d.id) && perto(d.valor, x.valor) && (d.compra ? (d.de || 1) - 1 + d.n === n && k > (d.de || 1) && [ini(d), addMes(ini(d), -1)].includes(d.inicio) : d.cartao && d.inicio <= ref && ref <= addMes(d.inicio, d.n - 1)));
      if (d) { usados.add(d.id); ja.push(x); if (d.compra && d.inicio !== ini(d)) muda.push({ ...d, inicio: ini(d) }); continue; }
    }
    const l = feitos.filter(l => !usados.has(l.id) && !l.imp && (!l.fat || l.fat === "fat-" + ref && !l.id.startsWith("imp-")) && Math.abs(difDias(l.data, x.data)) <= 3 && (l.parc ? x.parc?.k === 1 && vivo(db, l.parc)?.n === x.parc.n && perto(l.valor, x.valor) : l.valor === x.valor && !x.parc))
      .sort((a, b) => Math.abs(difDias(a.data, x.data)) - Math.abs(difDias(b.data, x.data)))[0];
    if (l) { usados.add(l.id); ja.push(x); muda.push({ ...l, ref, fat: "fat-" + ref, imp: x.id }); if (l.parc && vivo(db, l.parc)) muda.push({ ...db[l.parc], inicio: ref }); continue; }
    novos.push(x);
  }
  const duvidas = pares(db, novos, usados).map(([x, l]) => ({ x, l, sim: resp[x.id]?.l === l.id ? resp[x.id].sim : undefined })), fica = new Set(duvidas.filter(d => d.sim !== false).map(d => d.x));
  for (const { x, l } of duvidas.filter(d => d.sim)) {
    usados.add(l.id); ja.push(x); const parc = l.parc && vivo(db, l.parc);
    if (l.conta) { muda.push({ ...l, imp: x.id }); continue; } // o check da conta já registrou o gasto, no mês dela
    muda.push({ ...l, valor: x.valor, meio: "Crédito", ref, fat: "fat-" + ref, imp: x.id, antes: { valor: l.valor, meio: l.meio, ref: l.ref || null, parc: parc?.valor } });
    if (parc) muda.push({ ...parc, valor: x.valor, inicio: ref });
  }
  const emDuvida = new Set(duvidas.filter(d => d.sim === undefined).map(d => d.l.id)), sobras = feitos.filter(l => !l.fat && !l.imp && l.ref === ref && !usados.has(l.id) && !emDuvida.has(l.id)).sort((a, b) => a.data < b.data ? -1 : 1);
  return { novos: novos.filter(x => !fica.has(x)), ja, muda, duvidas, sobras, soltos, estornos: (fora.size - soltos.length) / 2, total };
}
// Pares que merecem a pergunta "é a mesma compra?": valor arredondado, data mais distante, outra forma de pagamento ou conta fixa paga no cartão.
function pares(db, novos, usados) {
  const feitos = lista(db, "lanc").filter(l => !l.fat && !l.imp && !usados.has(l.id) && db[l.cat]?.tipo === "gasto"), ps = [];
  for (const x of novos) for (const l of feitos) {
    if (x.parc ? x.parc.k !== 1 || !l.parc || vivo(db, l.parc)?.n !== x.parc.n : l.parc) continue;
    const dias = Math.abs(difDias(l.data, x.data)), dif = Math.abs(l.valor - x.valor), cartao = l.meio === "Crédito" || l.conta;
    if (cartao ? dias <= 3 && dif <= Math.max(200, x.valor / 10) || dias <= 10 && !dif : dias <= 3 && !dif) ps.push([x, l, !cartao, dif / x.valor + dias / 100]);
  }
  const foi = new Set(); return ps.sort((a, b) => a[2] - b[2] || a[3] - b[3]).filter(([x, l]) => !foi.has(x) && !foi.has(l) && foi.add(x).add(l));
}
// O que fazer com uma sobra: "prox" passa para a fatura seguinte; "tirar" apaga, mas dá para voltar desfazendo a importação.
export function mover(db, l, op, ref) {
  const d = l.parc && vivo(db, l.parc);
  if (op === "prox") return [{ ...l, ref: addMes(ref, 1) }, ...(d ? [{ ...d, inicio: addMes(ref, 1) }] : [])];
  return op === "tirar" ? [l, ...(d ? [d] : [])].map(r => ({ ...r, del: true, tirada: "fat-" + ref })) : [];
}
// Como tudo era antes da importação: some o que veio dela e volta o que foi anotado à mão.
export function desfazer(db, ref) {
  const f = "fat-" + ref, some = [f], volta = [];
  for (const l of lista(db, "lanc").filter(l => l.fat === f)) {
    if (l.id.startsWith("imp-")) { some.push(l.id, ...(vivo(db, l.parc) ? [l.parc] : [])); continue; }
    const a = l.antes; volta.push({ ...l, ...(a ? { valor: a.valor, meio: a.meio, ref: a.ref || undefined } : {}), fat: undefined, imp: undefined, antes: undefined });
    if (a?.parc && vivo(db, l.parc)) volta.push({ ...db[l.parc], valor: a.parc });
  }
  volta.push(...Object.values(db).filter(r => r.del && r.tirada === f).map(r => ({ ...r, del: undefined, tirada: undefined })));
  return { some, volta };
}
// Uma linha por loja, das que mais pesam para as que menos pesam.
export function porLoja(itens) {
  const g = {}; for (const x of itens) { const k = chaveLoja(x.nome); (g[k] ||= { chave: k, nome: x.nome, total: 0, itens: [] }).itens.push(x); g[k].total += x.valor; }
  return Object.values(g).sort((a, b) => b.total - a.total || (a.chave < b.chave ? -1 : 1));
}
// Os registros que a fatura cria. De uma parcela 2/6, as quatro seguintes já ficam nos próximos meses.
export function registros(db, a, cat, ref, venc, paga) {
  const rs = a.novos.flatMap(x => {
    const falta = x.parc ? x.parc.n - x.parc.k + 1 : 1, did = "d-" + x.id, l = { id: x.id, k: "lanc", data: x.data, valor: x.valor, cat: cat(x), meio: "Crédito", desc: x.nome, loja: chaveLoja(x.nome), ref, fat: "fat-" + ref, del: undefined };
    return falta > 1 ? [{ ...l, parc: did }, { id: did, k: "divida", nome: x.nome, valor: x.valor, n: falta, de: x.parc.k, inicio: ref, compra: true, cat: l.cat, del: undefined }] : [l];
  });
  const f = vivo(db, "fat-" + ref);
  return [...rs, ...a.muda, { id: "fat-" + ref, k: "fatura", nome: "Fatura do cartão", ym: ref, venc, valor: a.total, paga: f?.paga || paga || undefined, del: undefined }];
}
// A fatura cadastrada à mão como dívida de uma vez, que a importação substitui.
export const manual = (db, ref) => lista(db, "divida").filter(d => !d.compra && !d.cartao && !d.quitada && d.n === 1 && d.inicio === ref && /fatura|nubank|cart[aã]o/i.test(d.nome));
