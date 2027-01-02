// Lê a fatura do cartão ou o extrato da conta (OFX ou CSV) no próprio aparelho e estuda os gastos por categoria. Nada daqui usa a rede.
import { addDias, addMes, difMes, lista, vivo, soma, linhas, grupos, bancoDe as bancoDaConta, contaDaFatura, calendario, orcamento, mesmaCompra } from "./nucleo.js";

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
function lerOfx(t, conta) {
  return t.split(/<STMTTRN>/i).slice(1).map(b => {
    const memo = campo(b, "MEMO"), nome = campo(b, "NAME"), juntos = conta && memo && nome && !memo.toUpperCase().includes(nome.toUpperCase()) ? `${memo} ${nome}` : memo || nome;
    return { id: campo(b, "FITID"), data: dia(campo(b, "DTPOSTED")), valor: centavos(campo(b, "TRNAMT")), nome: juntos };
  });
}
function lerCsv(t) {
  const ls = t.split(/\r?\n/).filter(l => l.trim()), sepDe = l => (l.match(/;/g) || []).length > (l.match(/,/g) || []).length ? ";" : ",";
  const partes = (l, sep) => { const v = []; let a = "", q = false; for (let i = 0; i < l.length; i++) { const c = l[i]; if (c === '"') { if (q && l[i + 1] === '"') { a += c; i++; } else q = !q; } else if (c === sep && !q) { v.push(a); a = ""; } else a += c; } return [...v, a].map(x => x.trim()); };
  for (let i = 0; i < Math.min(ls.length, 15); i++) { // alguns bancos põem linhas de título antes do cabeçalho
    const sep = sepDe(ls[i]), cab = partes(ls[i], sep).map(c => semAcento(c).toLowerCase()), acha = (...n) => cab.findIndex(c => n.includes(c)), d = acha("date", "data"), v = acha("amount", "valor", "valor (r$)", "valor r$"), n = acha("title", "titulo", "descricao", "lancamento", "estabelecimento", "historico"), det = acha("detalhes"), op = acha("tipo lancamento", "tipo de lancamento", "tipo");
    if (d < 0 || n < 0 || v < 0) continue;
    return { conta: cab.some(c => ["tipo lancamento", "identificador", "dependencia origem", "data do balancete", "historico", "saldo"].includes(c)), brutos: ls.slice(i + 1).map(l => partes(l, sep)).map(p => {
      const lado = semAcento(p[op] || "") + " " + (/([DC])\s*$/i.exec(p[v] || "")?.[1] || ""), x = centavos(p[v] || "");
      return { id: "", data: dia(p[d] || ""), valor: /^sa[ií]da|^deb| D$/i.test(lado) ? -Math.abs(x) : /^entrada|^cred| C$/i.test(lado) ? Math.abs(x) : x, nome: limpo([p[n], det >= 0 && p[det]].filter(Boolean).join(" ")) };
    }) };
  }
  return { conta: false, brutos: [] };
}
const PAGOU = /^(pagamento (recebido|efetuado|da fatura|de fatura)|pagto|pgto)/i, PARCELA = /[\s\-–(]*(?:parcela|parc\.?)?\s*\b(\d{1,2})\s*(?:\/|de)\s*(\d{1,2})\)?\s*$/i, NO_MEIO = /[\s\-–(]*\bparc(?:ela)?\.?\s*(\d{1,2})\s*(?:\/|de)\s*(\d{1,2})\)?/i;
const SALDO = /^(saldo\b|s ?a ?l ?d ?o\b)/i;
export const BANCOS = { nu: "Nubank", bb: "Banco do Brasil" };
const bancoDe = (t, arq) => /NU PAGAMENTOS|NUBANK|<(?:FID|BANKID)>0*260\b/i.test(t) || /nubank|^nu[_-]/i.test(arq) ? "nu" : /BANCO DO BRASIL|<(?:FID|BANKID)>0*1\b/i.test(t) ? "bb" : "";
// {erro} ou {tipo: "cartao" | "conta", banco, itens, venc}. Em cada item, valor positivo é gasto e negativo é estorno ou dinheiro que entrou; parc é {k, n}.
export function ler(texto, nomeArquivo = "") {
  const t = texto.replace(/^\uFEFF/, "").trim(), ofx = /<OFX>/i.test(t);
  if (/^%PDF/.test(t)) return { erro: "Este arquivo é um PDF. No site ou no app do banco, exporte em OFX ou CSV." };
  const csv = ofx || !t ? null : lerCsv(t), conta = ofx ? /<BANKMSGSRSV1>|<STMTRS>/i.test(t) && !/<CREDITCARDMSGSRSV1>|<CCSTMTRS>/i.test(t) : !!csv?.conta;
  const brutos = (ofx ? lerOfx(t, conta) : csv?.brutos || []).filter(x => x.data && x.valor && x.nome && !SALDO.test(semAcento(x.nome)));
  if (!brutos.length) return { erro: "Não achei compras neste arquivo. Escolha a fatura ou o extrato em OFX ou CSV." };
  const uteis = conta ? brutos : brutos.filter(x => !PAGOU.test(semAcento(x.nome))), vistos = {};
  if (!uteis.length) return { erro: "Este arquivo só tem pagamentos da fatura, nenhuma compra." };
  const sinal = conta || uteis.filter(x => x.valor < 0).length > uteis.length / 2 ? -1 : 1; // no OFX a compra é negativa; no CSV do cartão, positiva
  const itens = uteis.map(x => {
    const p = conta ? null : PARCELA.exec(x.nome) || NO_MEIO.exec(x.nome), parc = p && +p[2] > 1 && +p[1] >= 1 && +p[1] <= +p[2] ? { k: +p[1], n: +p[2] } : null, nome = (parc ? limpo(x.nome.slice(0, p.index) + " " + x.nome.slice(p.index + p[0].length)) : x.nome) || x.nome;
    let id = `imp-${x.id ? x.id.replace(/[^\w-]/g, "").slice(0, 60) : resumir(x.nome + x.valor)}-${x.data}`; const n = vistos[id] = (vistos[id] || 0) + 1; if (n > 1) id += "-" + n;
    return { id, data: x.data, valor: x.valor * sinal, nome: nome.slice(0, 80), parc };
  });
  const noNome = /(\d{4}-\d{2}-\d{2})/.exec(nomeArquivo)?.[1], fim = dia(campo(t, "DTEND")) || itens.map(x => x.data).sort().at(-1);
  return { tipo: conta ? "conta" : "cartao", banco: bancoDe(t, nomeArquivo), itens, venc: noNome && dia(noNome) || addDias(fim, 7) };
}

// ---- categorias ---------------------------------------------------------------------------------
// No extrato, "Compra com Cartão - 05/12 LOJA" e "Pix - Enviado LOJA" valem pela LOJA.
const MODO = /^(COMPRA (COM|NO|DE) (CARTAO|DEBITO)( DE DEBITO)?|PIX (ENVIADO|RECEBIDO)|TRANSFERENCIA (ENVIADA|RECEBIDA)( PELO PIX)?|PAGAMENTO DE BOLETO( EFETUADO)?) (?=\S)/;
export const chaveLoja = nome => semAcento(nome).toUpperCase().replace(/[^A-Z]+/g, " ").trim().replace(MODO, "").slice(0, 28).trim() || semAcento(nome).toUpperCase().slice(0, 28);
export const idRegra = nome => "rg-" + chaveLoja(nome).replace(/ /g, "-");
const PALPITES = [
  ["g-cat-lanchonete", /IFOOD|IFD|LANCH|BURG|BURGUER|PADARIA|PANIF|PIZZ|RESTAUR|CAFE\b|CAFETERIA|SORVET|ACAI|DOCERIA|CONFEIT|CHURRASC|ESFIHA|PASTEL|MC ?DONALD|SUBWAY|RAPPI/],
  ["g-cat-saude", /FARMA|DROGA|DROGARIA|CLINICA|LABORAT|ODONTO|HOSPITAL|OTICA/],
  ["g-cat-transporte", /\bUBER\b|^POP\b|\bTAXI|POSTO\b|COMBUST|SHELL|IPIRANGA|PETROBRAS|ESTACION|PEDAGIO|SEM PARAR|PASSAGEN|ONIBUS|METRO\b/],
  ["g-cat-mercado", /SUPERM|ATACAD|HORTI|ACOUGUE|CARREFOUR|ASSAI|PAO DE ACUCAR|MERCEARIA|QUITANDA|MERCADINHO/],
  ["g-cat-diversao", /NETFLIX|SPOTIFY|CINEMA|CINEMARK|STEAM|PLAYSTATION|XBOX|NINTENDO|DISNEY|PRIME VIDEO|INGRESS|YOUTUBE/],
];
export const grupoDe = (db, x) => vivo(db, x.grupo) ? x.grupo : ""; // categoria apagada: a compra volta a ficar sem
// A categoria que você já escolheu para a loja vem antes do palpite pelo nome. Loja de compras variadas não recebe palpite.
export function categoria(db, nome) {
  const r = vivo(db, idRegra(nome)), serve = id => id && vivo(db, id) ? id : ""; if (r?.varia) return "";
  const p = PALPITES.find(([, re]) => re.test(chaveLoja(nome)))?.[0];
  return serve(r?.grupo) || serve(vivo(db, "palpite-" + p)?.para) || serve(p);
}
// O que lembrar de cada loja, olhando todas as compras dela.
export function aprender(db, nomes) {
  const cs = [...lista(db, "compra"), ...lista(db, "nota").filter(n => n.nome && !n.ajuste)];
  return [...new Set(nomes.map(chaveLoja))].flatMap(k => { const gs = [...new Set(cs.filter(x => chaveLoja(x.nome) === k).map(x => grupoDe(db, x)).filter(Boolean))]; return gs.length ? [{ id: idRegra(k), k: "regra", grupo: gs.length === 1 ? gs[0] : "", varia: gs.length > 1, del: undefined }] : []; });
}

// ---- importar -----------------------------------------------------------------------------------
// compra {banco, tipo, ym, data, valor, nome, parc?, grupo}. A fatura conta no mês em que vence; o extrato, no mês de cada lançamento.
// Importar de novo o mesmo período troca o que havia e mantém as categorias já escolhidas.
export function importar(db, { banco, tipo, venc, itens }) {
  const cartao = tipo === "cartao", ym = venc.slice(0, 7), dias = itens.map(x => x.data).sort();
  const velhas = lista(db, "compra").filter(c => c.banco === banco && c.tipo === tipo && (cartao ? c.ym === ym : c.data >= dias[0] && c.data <= dias.at(-1)));
  const igual = x => [x.data, x.valor, chaveLoja(x.nome)].join("|"), sobra = new Set(velhas), ids = new Set(), notas = new Set(cartao ? lista(db, "nota").filter(n => n.banco === banco && grupoDe(db, n)) : []);
  const herdadas = [], novas = itens.map(x => {
    const id = `cp-${banco}-${tipo}-${cartao ? ym + "-" : ""}${x.id}`, v = velhas.find(c => c.id === id) || velhas.find(c => sobra.has(c) && igual(c) === igual(x)), n = !x.parc || x.parc.k === 1 ? [...notas].find(n => mesmaCompra(x, n)) : null; sobra.delete(v); notas.delete(n); ids.add(id); if (n) herdadas.push(x.nome);
    return { id, k: "compra", banco, tipo, ym: cartao ? ym : x.data.slice(0, 7), data: x.data, valor: x.valor, nome: x.nome, ...(x.parc ? { parc: x.parc } : {}), grupo: v && grupoDe(db, v) || n?.grupo || categoria(db, x.nome), del: undefined };
  });
  return { ym: cartao ? ym : dias.at(-1).slice(0, 7), novas, herdadas, some: velhas.filter(c => !ids.has(c.id)).map(c => c.id) };
}

// ---- parcelas -----------------------------------------------------------------------------------
// As compras parceladas de uma fatura: o que falta depois dela e em que mês acaba.
export const parceladas = cs => cs.filter(c => c.parc && c.valor > 0).map(c => { const faltam = c.parc.n - c.parc.k; return { c, ...c.parc, faltam, resto: faltam * c.valor, ate: addMes(c.ym, faltam) }; }).sort((a, b) => b.resto - a.resto || b.c.valor - a.c.valor);
// A mesma compra volta em cada fatura com outro número de parcela: loja, total de parcelas e mês final é que não mudam. O valor pode variar centavos.
export const emContas = (db, p) => lista(db, "debito").find(d => d.cartao === p.c.banco && d.loja === chaveLoja(p.c.nome) && d.nCartao === p.n && d.ate === p.ate && Math.abs(d.vCartao - p.c.valor) <= 5) || null;
// O primeiro mês em que faz sentido separar: o da fatura ou o atual, e o seguinte se a fatura dele já teve check.
export function comecaEm(db, p, conta, atual) { const m = p.c.ym > atual ? p.c.ym : atual; return conta && vivo(db, `ok-${m}-${conta.id}`) ? addMes(m, 1) : m; }
export function separar(db, p, { nome, inicio, conta }) {
  const { banco, valor } = p.c, loja = chaveLoja(p.c.nome), outros = lista(db, "item").filter(x => x.banco === banco && x.id !== conta);
  return [{ id: `pc-${banco}-${loja.replace(/ /g, "-")}-${p.n}-${p.ate}-${valor}`, k: "debito", nome, valor, n: p.n, pagas: p.k - 1 + difMes(p.c.ym, inicio), inicio, cartao: banco, loja, ate: p.ate, nCartao: p.n, vCartao: valor, quitada: undefined, del: undefined },
    ...outros.map(x => ({ ...x, banco: undefined })), ...(conta ? [{ ...db[conta], banco }] : [])];
}

// ---- estudo -------------------------------------------------------------------------------------
export const compras = (db, banco, tipo, ym) => lista(db, "compra").filter(c => c.banco === banco && c.tipo === tipo && (!ym || c.ym === ym)).sort((a, b) => a.data === b.data ? (a.id < b.id ? -1 : 1) : a.data < b.data ? 1 : -1);
// No cartão, estorno desconta da categoria. No extrato, o que entrou fica de fora do estudo.
export function estudo(db, cs) {
  const conta = cs[0]?.tipo === "conta", uso = conta ? cs.filter(c => c.valor > 0) : cs, junta = (chave, nome) => { const g = new Map(); for (const c of uso) { const k = chave(c); if (!g.has(k)) g.set(k, { id: k, nome: nome(c, k), total: 0, itens: [] }); const x = g.get(k); x.total += c.valor; x.itens.push(c); } return [...g.values()].sort((a, b) => b.total - a.total || (a.nome < b.nome ? -1 : 1)); };
  const total = soma(uso, c => c.valor), grupos = junta(c => grupoDe(db, c), (_, k) => k ? db[k].nome : "Sem categoria").map(g => ({ ...g, parte: total > 0 ? g.total / total : 0 }));
  return { total, grupos, sem: uso.filter(c => !grupoDe(db, c)), lojas: junta(c => chaveLoja(c.nome), c => c.nome).filter(l => l.total > 0).slice(0, 5), parcelas: soma(uso.filter(c => c.parc), c => c.valor), velhas: soma(uso.filter(c => c.parc?.k > 1), c => c.valor), entrou: conta ? -soma(cs.filter(c => c.valor < 0), c => c.valor) : 0 };
}

// ---- contas por categoria -------------------------------------------------------------------------
// A categoria de uma conta ou dívida: a escolhida; sem isso, a de mesmo nome, a da compra que virou parcela ou o palpite pelo nome.
export function grupoConta(db, x) {
  if (vivo(db, x.grupo)) return x.grupo; const n = t => semAcento(t).toLowerCase().trim();
  return grupos(db).find(g => n(g.nome) === n(x.nome))?.id || x.loja && lista(db, "compra").find(c => chaveLoja(c.nome) === x.loja && grupoDe(db, c))?.grupo || categoria(db, x.nome);
}
export const ehFatura = (db, x) => !!x.banco || Object.keys(BANCOS).some(b => contaDaFatura(db, b)?.id === x.id);
// Para onde vai o dinheiro de Contas num mês. A fatura importada se divide pelas categorias das compras, sem as parcelas que já têm linha própria,
// e o que sobrar dela fica em "Fatura sem categoria". A soma é sempre a de Contas.
export function porCategoria(db, ym) {
  const gs = new Map(), sem = [], ls = linhas(db, ym, "contas").filter(x => x.valor > 0); let importar = false;
  const põe = (id, nome, valor, de) => { if (!valor) return; if (!gs.has(id)) gs.set(id, { id, nome, total: 0, itens: [] }); const g = gs.get(id); g.total += valor; g.itens.push({ nome: de, valor }); }, solta = (v, de) => põe("fatura", "Fatura sem categoria", v, de);
  for (const x of ls) {
    const r = db[x.id], fat = r.k === "item" && ehFatura(db, r), b = fat ? bancoDaConta(db, r) : "", cs = b ? compras(db, b, "cartao", ym) : [];
    const o = b && !x.pago ? orcamento(db, b, ym) : null;
    if (o?.ativo && !o.fechada) { // ainda sem a fatura: o limite de cada categoria, ou o gasto, se já passou
      let resto = x.valor; const da = (g, v, de) => { v = Math.min(v, resto); resto -= v; if (g) põe(g, db[g].nome, v, de); else solta(v, de); };
      for (const p of parceladas(o.velhas)) if (!emContas(db, p)) da(grupoDe(db, p.c), p.c.valor, `Parcela: ${p.c.nome}`);
      for (const g of o.grupos) da(g.id, Math.max(g.limite, g.gasto), g.id ? "Limite no cartão" : "Outros no cartão");
      solta(resto, "Resto da fatura"); continue;
    }
    if (cs.length) {
      const fora = new Set(parceladas(cs).filter(p => { const d = emContas(db, p); return d && calendario(db, d).some(c => c.ym === ym); }).map(p => p.c)), es = estudo(db, cs.filter(c => !fora.has(c))).grupos.filter(g => g.total > 0), base = soma(es, g => g.total), cabe = Math.min(1, x.valor / base);
      let resto = x.valor; for (const g of es) { const v = Math.floor(g.total * cabe); resto -= v; if (g.id) põe(g.id, g.nome, v, `${x.nome}: ${g.itens.length} ${g.itens.length === 1 ? "compra" : "compras"}`); else solta(v, "Compras sem categoria"); }
      solta(resto, "Resto da fatura"); continue;
    }
    const g = fat && !vivo(db, r.grupo) ? "" : grupoConta(db, r);
    if (g) põe(g, db[g].nome, x.valor, x.nome); else if (fat) { importar = true; solta(x.valor, x.nome); } else { sem.push(r); põe("", "Sem categoria", x.valor, x.nome); }
  }
  const total = soma(ls, x => x.valor); return { total, sem, importar, grupos: [...gs.values()].sort((a, b) => b.total - a.total || (a.nome < b.nome ? -1 : 1)).map(g => ({ ...g, parte: g.total / total })) };
}
