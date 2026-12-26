// Telas. Cada tela devolve HTML; cliques passam por data-a (nome da ação) e data-v (valor).
import * as N from "./nucleo.js";
import * as B from "./dados.js";
import * as Y from "./sync.js";
import * as Fat from "./fatura.js";
import { pareceCodigo } from "./cripto.js";
import { ganhar } from "./fx.js";

const { D, por, tirar, novoId } = B, { brl, reais } = N;
const $ = s => document.querySelector(s), tela = $("#tela"), menu = $("#menu"), janela = $("#janela");
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");
const hoje = () => N.iso(new Date());
const db = () => D.db, cat = id => D.db[id], atual = () => N.cicloDe(hoje());
const ui = { cat: "cat-diversao", valor: 0, reg: null, ym: null, rasc: null, imp: null };
let dia = hoje(), fase = "";

// ---- pedaços ----------------------------------------------------------------------------------
const svg = d => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
const I = { hoje: "M4 11l8-7 8 7v9H4z", mes: "M5 4h14v16H5zM5 9h14M9 13h6M9 16h4", mais: "M12 5v14M5 12h14", dividas: "M5 20V6M10 20v-9M15 20v-6M20 20v-3", ouro: "M12 4a8 8 0 100 16 8 8 0 000-16zM12 8l3 4-3 4-3-4z", ajustes: "M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4", voltar: "M15 5l-7 7 7 7", frente: "M9 5l7 7-7 7", apaga: "M9 6h11v12H9l-5-6zM12 10l4 4M16 10l-4 4" };
const bt = (a, t, c = "", v = "", o = "") => `<button type="button" class="${c}" data-a="${a}" data-v="${esc(v)}" ${o}>${t}</button>`;
const ouroTopo = () => `<a class="ouro" href="#ouro" aria-label="Seu ouro: ${N.saldoOuro(db())}"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#f5b81f"/><path d="M12 6l4 6-4 6-4-6z" fill="#8a5c00"/></svg>${N.saldoOuro(db())}</a>`;
const trilho = (g, l, sep = 0) => `<span class="trilho"><i class="${g > l ? "passou" : ""}" style="width:${l ? Math.min(100, g / l * 100) : g ? 100 : 0}%"></i>${sep && l ? `<i class="sep" style="width:${Math.min(100, sep / l * 100)}%"></i>` : ""}</span>`;
// Ao virar sazonal, começa a guardar a partir deste mês.
const comecarPote = (c, jeito) => jeito === "sazonal" && (!c?.acumula || c.acumulou) ? { acumula: atual(), acumulou: undefined } : {};
const gastaveis = () => N.cats(db()).filter(c => c.tipo === "gasto");

let some;
function avisar(msg, desfazer) {
  const a = $("#aviso"); clearTimeout(some);
  a.innerHTML = `<div><span>${esc(msg)}</span>${desfazer ? `<button type="button">Desfazer</button>` : ""}</div>`;
  if (desfazer) a.querySelector("button").onclick = () => { a.innerHTML = ""; desfazer(); pintar(); };
  some = setTimeout(() => { a.innerHTML = ""; }, desfazer ? 7000 : 4000);
}
const copia = ids => { const v = ids.filter(id => db()[id]).map(id => ({ ...db()[id] })); return () => por(...v); };
function darOuro(id, q, motivo) {
  if (db()[id] && !db()[id].del) return false;
  por({ id, k: "ouro", data: hoje(), q, motivo, del: undefined }); ganhar(q);
  return true;
}
function abrir(html) { janela.innerHTML = html; if (!janela.open) janela.showModal(); }
const fechar = () => janela.open && janela.close();
janela.addEventListener("click", e => e.target === janela && fechar());

// ---- início -----------------------------------------------------------------------------------
const doJeito = j => gastaveis().filter(c => N.jeito(c) === j), maiuscula = t => t[0].toUpperCase() + t.slice(1);
// O valor por dia segue o que foi comprado no mês. Se a fatura já gastou o dinheiro desta categoria, avisa quanto há de verdade para o Pix.
const noPix = (c, ym, s) => { const p = N.livre(db(), c, ym); return N.cartao(db()) && s > 0 && p < s ? `. No Pix, ${p > 0 ? "só " + brl(p) : "nada: o resto é no cartão"}` : ""; };
function vereditoHtml() {
  const ym = atual(), v = ui.valor, dias = N.diasRestantes(hoje(), ym); if (!v) return "";
  return doJeito("livre").map(c => { const p = N.posso(N.curtir(db(), c, ym), v, dias); return `<p>${esc(c.nome)}: <strong>${{ nao: "não cabe.", aperta: "cabe, mas aperta.", cabe: "cabe." }[p.r]}</strong> ${p.r === "nao" ? `Passaria ${brl(p.depois)}.` : `Depois ficam ${brl(p.depois)}, ${brl(p.porDia)} por dia.`}</p>`; }).join("");
}
function situacaoHtml(ym) {
  const r = N.resumo(db(), ym), num = brl(r.tenho), credito = N.lancDo(db(), ym).some(l => l.meio === "Crédito") && (N.cartao(db()) ? "a fatura" : "o crédito");
  if (!N.plano(db(), ym)) return `<p class="rotulo">Já saiu em ${N.nomeMes(ym)}</p><div class="grande total">${brl(r.saiu)}</div>`;
  const partes = [["A pagar e doar", r.pagar, "#f2a48f"], ["A investir", r.investir, "#dcee9c"], ...(doJeito("sazonal").length ? [["Guardado nos sazonais", r.sazonal, "#f7d488"]] : []), [r.resto < 0 ? "Vai faltar" : "Para o resto do mês", r.resto, "#8fd0ee"]];
  return `<div class="situacao"><div><p class="rotulo">${r.tenho < 0 ? "Gastei além do que tinha" : "Ainda tenho"}</p><div class="grande total ${num.length > 12 ? "longo" : ""}">${num}</div><p>${N.plano(db(), ym).parcial ? "De" : "Entraram"} ${brl(r.base)}${r.veio ? `, vieram ${brl(r.veio)} guardados e` : N.plano(db(), ym).parcial ? "," : " e"} já saíram ${brl(r.saiu)}${credito ? `, contando ${credito}` : ""}</p></div>
    <div>${r.tenho > 0 && r.resto >= 0 ? `<div class="faixa" aria-hidden="true">${partes.filter(p => p[1] > 0).map(p => `<i style="flex-grow:${p[1]};background:${p[2]}"></i>`).join("")}</div>` : ""}<div class="legenda">${partes.map(([t, v, c]) => `<div><i style="background:${c}"></i><span>${t}</span><strong>${brl(v)}</strong></div>`).join("")}</div></div></div>`;
}
function linhaGasto(c, ym) {
  const g = N.gasto(db(), c, ym), l = N.limite(db(), c, ym), sep = N.reservado(db(), c, ym), s = l - g - sep;
  if (!N.plano(db(), ym)) return bt("verCat", `<span class="barra"><b>${esc(c.nome)}</b><span>${brl(g)}</span></span>`, "orc", c.id);
  return bt("verCat", `<span class="barra"><b>${esc(c.nome)}</b><span>${brl(g)} <span class="suave">de ${brl(l)}</span></span></span>${trilho(g, l, sep)}<small class="${s < 0 ? "alerta" : ""}">${s < 0 ? `Passou ${brl(s)}` : !l && !g ? "Sem valor no plano" : !g && !sep ? "Nada usado" : `Restam ${brl(s)}`}${sep ? `, com ${brl(sep)} já separados para pagar` : ""}</small>`, "orc", c.id);
}
// Sazonal: o que importa é quanto há para usar, juntando este mês com o que ficou dos outros.
function linhaPote(c, ym) {
  const p = N.pote(db(), c, ym), l = N.limite(db(), c, ym), g = N.gasto(db(), c, ym), car = N.jaNoCartao(db(), c, ym), s = N.disponivel(db(), c, ym), sep = N.reservado(db(), c, ym);
  const sub = [p ? `${brl(p)} de antes` : "", l ? `${brl(l)} deste mês` : "", g ? `usou ${brl(g)}` : "", sep ? `${brl(sep)} a pagar` : "", car ? `${brl(car)} no cartão` : ""].filter(Boolean).join(", ");
  return bt("verCat", `<span class="barra"><b>${esc(c.nome)}</b><strong class="${s < 0 ? "alerta" : ""}">${s < 0 ? "passou " : ""}${brl(s)}</strong></span><small>${sub || "Nada guardado ainda"}</small>`, "orc", c.id);
}
function dividasAbertas(ym) {
  const abertas = N.lista(db(), "divida").filter(d => !d.quitada && N.ultimaParcela(d) >= ym).sort((a, b) => N.ultimaParcela(a) < N.ultimaParcela(b) ? -1 : 1);
  return { abertas, fim: abertas.length ? N.ultimaParcela(abertas.at(-1)) : null, saldo: abertas.reduce((n, d) => n + N.saldoDivida(d, ym) - (N.parcelaEm(d, ym) && (d.compra && d.inicio === ym || N.parcelaPaga(db(), d, ym)) ? d.valor : 0), 0) };
}
function vHoje() {
  if (cat(ui.cat)?.arq || cat(ui.cat)?.tipo !== "gasto") ui.cat = "cat-diversao";
  const h = hoje(), ym = atual(), dias = N.diasRestantes(h, ym), { fim, prox } = N.intervalo(ym), inv = cat("cat-investimento"), dv = dividasAbertas(ym);
  const tem = N.plano(db(), ym), doMes = tem ? doJeito("mes") : gastaveis().filter(c => N.jeito(c) !== "sazonal" && N.gasto(db(), c, ym)), sazs = doJeito("sazonal"), livres = tem ? doJeito("livre") : [], fecha = N.diasParaFechar(db(), h), rev = N.semanaParaRevisar(db(), h), gastouHoje = N.lista(db(), "lanc").some(l => l.data === h);
  const pend = N.doacoesPendentes(db(), ym).filter(p => p.ym !== ym), sobra = tem ? N.basePlano(db(), ym) - N.cats(db()).reduce((n, x) => n + N.limite(db(), x, ym), 0) - N.gastoArquivado(db(), ym) : 0;
  return `<div class="topo"><div class="barra"><span class="suave">${maiuscula(N.nomeMes(ym))}, até ${N.diaMes(fim)}</span><span class="barra">${ouroTopo()}<a class="icone" href="#ajustes" aria-label="Ajustes">${svg(I.ajustes)}</a></span></div>${situacaoHtml(ym)}</div>
  <div class="corpo painel"><div class="pilha avisos">
    ${tem ? "" : `<div class="cartao"><h2>Caiu o salário de ${N.nomeMes(ym)}?</h2><p>O app já monta a sugestão. Você só confere e confirma.</p><a class="bt" href="#plano">Planejar ${N.nomeMes(ym)}</a></div>`}
    ${sobra ? `<div class="cartao"><h2>${sobra > 0 ? `${brl(sobra)} sem destino` : `O plano passou ${brl(sobra)}`}</h2><p class="suave">${sobra > 0 ? "Entrou dinheiro ou uma categoria mudou." : "Algum compromisso novo ocupou o espaço. Tire de outra categoria."}</p>${bt("verPlano", "Ajustar o plano", "bt", ym)}</div>` : ""}
    ${pend.map(p => `<div class="cartao"><h2>Falta doar ${brl(p.falta)} de ${N.nomeMes(p.ym)}</h2><p class="suave">Fica aqui até você doar.</p>${bt("doar", "Já doei", "bt", p.ym)}</div>`).join("")}
    ${tem ? gastaveis().filter(x => N.livre(db(), x, ym) < 0).slice(0, 3).map(x => { const fs = N.fontes(db(), x.id, ym); return `<div class="cartao"><h2>${esc(x.nome)} passou ${brl(N.livre(db(), x, ym))}</h2><p class="suave">${fs.length ? "Tudo bem, acontece. De onde você quer tirar?" : "Não há outra categoria com saldo para cobrir."}</p>${fs.map(f => bt("cobrir", `Tirar ${brl(f.valor)} de ${esc(f.c.nome)}`, "bt oco", x.id + "|" + f.c.id)).join("")}</div>`; }).join("") : ""}
    ${rev ? `<div class="cartao"><h2>A revisão da semana está aberta</h2><p class="suave">Leva 2 minutos e vale ${N.OURO.revisao} de ouro.</p>${bt("revisar", "Revisar a semana", "bt", rev)}</div>` : ""}</div>
    <section class="pags">${pagamentosHtml(ym, true)}</section>
    <div class="lado">${doMes.length ? `<section><h2>Gastos do mês</h2>${doMes.map(c => linhaGasto(c, ym)).join("")}</section>` : ""}
    ${livres.length ? `<section><h2>Diversão e extras</h2><div class="curtir">${livres.map(c => { const s = N.curtir(db(), c, ym); return bt("verCat", `<span class="barra"><b>${esc(c.nome)}</b><strong class="${s < 0 ? "alerta" : ""}">${s < 0 ? "passou " : ""}${brl(s)}</strong></span><small>${s < 0 ? "acima do planejado" : `${brl(Math.floor(s / dias))} por dia até ${N.diaMes(prox)}${noPix(c, ym, s)}`}</small>`, "", c.id); }).join("")}
      <h3>Posso gastar?</h3><div class="quanto" role="group" aria-label="Quanto você quer gastar">${[2000, 5000, 10000].map(v => bt("valor", brl(v), "ficha", v, `aria-pressed="${ui.valor === v}"`)).join("")}<input id="outro" inputmode="decimal" autocomplete="off" placeholder="outro" aria-label="Outro valor" value="${ui.valor && ![2000, 5000, 10000].includes(ui.valor) ? reais(ui.valor) : ""}"></div><div id="veredito" aria-live="polite">${vereditoHtml()}</div></div></section>` : ""}
    ${sazs.length ? `<section><h2>Sazonais</h2><p class="suave">O que não for usado fica guardado para os próximos meses.</p>${sazs.map(c => linhaPote(c, ym)).join("")}</section>` : ""}
    <section><h2>Cartão</h2>${cartaoHtml(h)}</section>
    ${previsaoResumo(N.addMes(ym, 1))}
    <section><h2>Investimento e parcelas</h2><div class="duo">${bt("verCat", `<small>Investido no mês</small><strong>${brl(N.gasto(db(), inv, ym))}</strong><small>${tem ? `de ${brl(N.limite(db(), inv, ym))}` : "sem plano ainda"}</small>`, "", inv.id)}<a href="#dividas"><small>Falta em parcelas</small><strong>${brl(dv.saldo)}</strong><small>${dv.fim ? `acaba em ${N.nomeMes(dv.fim)}${dv.fim.slice(0, 4) === ym.slice(0, 4) || N.difMes(ym, dv.fim) < 12 ? "" : " de " + dv.fim.slice(0, 4)}` : "nenhuma em aberto"}</small></a></div></section>
    <div class="pilha fecho">${fecha.includes(h) ? bt("fecharDia", gastouHoje ? "Fechar o dia, +10 de ouro" : "Não gastei nada hoje, +10 de ouro", "bt ouro-bt", h) : db().inicio ? `<p class="cartao"><strong>Dia fechado.</strong> Até amanhã!</p>` : ""}
    ${fecha.length && fecha[0] !== h ? bt("fecharDia", "Fechar ontem também", "bt oco", fecha[0]) : ""}</div></div></div>`;
}
// ---- previsão dos próximos meses -----------------------------------------------------------------
const partesPrev = p => [["Já comprometido", p.comprometido, "#f2a48f"], ["Previsto gastar", p.previsto, "#8fd0ee"], ["Para investir", Math.max(0, p.investir), "#dcee9c"]];
function previsaoResumo(ym) {
  const p = N.prever(db(), ym, hoje()); if (!p.renda) return "";
  return `<section><h2>Próximo mês</h2><a class="orc prev" href="#previsao"><span class="barra"><b>Previsão de ${N.nomeMes(ym)}</b><strong class="${p.investir < 0 ? "alerta" : ""}">${brl(p.investir)}</strong></span><small>${p.investir < 0 ? "vai faltar" : "para investir"}, com ${brl(p.comprometido)} já comprometidos</small></a></section>`;
}
function vPrevisao() {
  const min = N.addMes(atual(), 1), max = N.addMes(atual(), 11), ym = ui.prev = ui.prev >= min && ui.prev <= max ? ui.prev : min, p = N.prever(db(), ym, hoje()), v = p.renda && p.investir < 0;
  const li = (nome, valor, sub = "") => `<div class="linha"><span><b>${esc(nome)}</b>${sub ? `<small>${sub}</small>` : ""}</span><strong>${brl(valor)}</strong></div>`, pct = x => p.renda ? `, ${porCento(x / p.renda)} do salário` : "", soma = xs => xs.reduce((n, x) => n + x.valor, 0);
  const grupo = (nome, xs) => !xs.length ? "" : xs.length === 1 ? li(xs[0].nome, xs[0].valor, nome) : `<details class="abre"><summary><span><b>${nome}</b><small>${xs.length} no mês</small></span><strong>${brl(soma(xs))}</strong></summary>${xs.map(x => li(x.nome, x.valor)).join("")}</details>`;
  return `<div class="topo"><div class="barra">${bt("mesPrev", svg(I.voltar), "icone", -1, `aria-label="${ym === min ? "Voltar ao início" : "Mês anterior"}" style="margin-left:-12px"`)}<h1 style="font-size:22px">Previsão de ${N.mesAno(ym)}</h1>${bt("mesPrev", svg(I.frente), "icone", 1, `aria-label="Próximo mês" ${ym >= max ? "disabled hidden" : ""}`)}</div>
    <p class="rotulo" style="margin-top:8px">${v ? "Vai faltar" : "Deve sobrar para investir"}</p><div class="grande total">${brl(p.investir)}</div><p>De ${brl(p.renda)} de salário${v ? "" : pct(p.investir).replace(" do salário", "")} ${bt("renda", "Mudar o salário", "linkb", ym)}</p>
    ${v || !p.renda ? "" : `<div class="faixa" aria-hidden="true">${partesPrev(p).filter(x => x[1] > 0).map(x => `<i style="flex-grow:${x[1]};background:${x[2]}"></i>`).join("")}</div>`}<div class="legenda">${partesPrev(p).map(([t, n, c]) => `<div><i style="background:${c}"></i><span>${t}</span><strong>${brl(n)}</strong></div>`).join("")}</div></div>
  <div class="corpo largo pilha"><section><h2>Já comprometido</h2><p class="suave">${brl(p.comprometido)}${pct(p.comprometido)}</p>${li("Doação", p.doacao, "10% do salário")}${grupo("Contas", p.contas)}${grupo("Parcelas e dívidas", p.parcelas)}${p.fatura ? li("Fatura do cartão", p.fatura, "o que já foi comprado, com as parcelas") : ""}${p.guardado ? li("Sai do guardado dos sazonais", -p.guardado).replace("<strong>", "<strong>−") : ""}</section>
    <div class="pilha"><section><h2>Previsto gastar</h2><p class="suave">${brl(p.previsto)}${pct(p.previsto)}</p>${p.previstos.map(x => li(x.nome, x.valor, x.ja ? `além de ${brl(x.ja)} já comprometidos` : N.jeito(x.c) === "sazonal" ? "para guardar" : "")).join("") || '<p class="suave">Nada além do que já está comprometido.</p>'}</section>
    <p class="cartao">É uma estimativa: usa seu último plano e a média do que você gastou. Muda quando você registra uma compra, importa a fatura ou cadastra uma conta. 13º, férias e diárias ficam de fora.</p></div></div>`;
}
function jRenda(ym) {
  abrir(`<form class="pilha" data-f="renda"><h2>Salário a partir de ${N.mesAno(ym)}</h2><input type="hidden" name="ym" value="${ym}"><label class="campo">Quanto deve cair na conta<input name="valor" required inputmode="decimal" autocomplete="off" value="${reais(N.rendaPrevista(db(), ym))}"></label><p class="suave">Só o salário líquido, sem 13º nem diárias. Vale desse mês em diante, só na previsão.</p><p class="erro"></p><button class="bt">Salvar</button>${N.vivo(db(), "prev-" + ym) ? bt("tirarRenda", "Voltar ao último salário recebido", "bt oco", ym) : ""}${bt("fechar", "Cancelar", "bt oco")}</form>`);
}
const totalFatura = ym => N.totalFatura(db(), ym);
function cartaoHtml(h) {
  const v = N.vencimentoDe(db(), h); if (!v) return `<p class="suave" style="margin:4px 0 12px">Traga a fatura para ver para onde foi cada gasto.</p><a class="bt oco" href="#importar">Importar a fatura</a>`;
  const ym = N.cicloDe(v); return bt("verFatura", `<span class="barra"><b>Fatura de ${N.diaMes(v)}</b><strong>${brl(totalFatura(ym))}</strong></span><small>até agora, sai do salário de ${N.nomeMes(ym)}</small>`, "orc", ym) + `<div>${`<a class="linkb" style="display:inline-block;line-height:44px" href="#importar">Importar uma fatura</a>`}</div>`;
}
function jFatura(ym) {
  const f = N.vivo(db(), "fat-" + ym), ls = N.faturaDe(db(), ym), ps = N.parcelasNoCartao(db(), ym), soma = {}; for (const l of ls) soma[l.cat] = (soma[l.cat] || 0) + l.valor;
  const linhas = [...Object.entries(soma).map(([id, v]) => [cat(id)?.nome, v]), ...ps.map(x => [`${x.d.nome}, parcela ${(x.d.de || 1) + x.i} de ${(x.d.de || 1) - 1 + x.d.n}`, x.valor])].sort((a, b) => b[1] - a[1]);
  abrir(`<div class="pilha"><h2>Fatura que sai do salário de ${N.nomeMes(ym)}</h2><p>${f ? `${brl(f.valor)}, vencimento em ${N.diaMes(f.venc)}` : `${brl(totalFatura(ym))} até agora`}</p><div>${linhas.map(([n, v]) => `<div class="linha"><b>${esc(n)}</b><strong>${brl(v)}</strong></div>`).join("") || '<p class="suave">Nenhuma compra no crédito ainda.</p>'}</div>${f ? bt("tirarFatura", "Desfazer a importação", "bt perigo", ym) : ""}${bt("fechar", "Fechar", "bt oco")}</div>`);
}
// O que já foi registrado numa categoria no mês, com o caminho para registrar mais.
function jCat(id, ym = atual()) {
  const c = cat(id), ls = N.lista(db(), "lanc").filter(l => l.cat === id && (l.ref || N.cicloDe(l.data)) === ym).sort((a, b) => a.data === b.data ? b.c - a.c : a.data < b.data ? 1 : -1);
  const ps = N.parcelasDa(db(), id, ym);
  abrir(`<div class="pilha"><h2>${esc(c.nome)} em ${N.nomeMes(ym)}</h2><p>${brl(N.gasto(db(), c, ym))}${N.plano(db(), ym) ? ` de ${brl(N.limite(db(), c, ym))}${N.pote(db(), c, ym) ? `, mais ${brl(N.pote(db(), c, ym))} de antes` : ""}` : ""}</p><div>${ls.map(l => bt("editar", `<span><b>${esc(l.desc || c.nome)}</b><small>${N.diaMes(l.data)}, ${esc(l.meio)}</small></span><strong>${brl(l.valor)}</strong>`, "linha", l.id)).join("")}${ps.map(({ d, i, valor }) => bt("divida", `<span><b>${esc(d.nome)}</b><small>parcela ${(d.de || 1) + i} de ${(d.de || 1) - 1 + d.n}</small></span><strong>${brl(valor)}</strong>`, "linha", d.id)).join("")}${ls.length || ps.length ? "" : '<p class="suave">Nada registrado neste mês ainda.</p>'}</div>${ym === atual() ? bt("registrarEm", c.tipo === "investimento" ? "Registrar aporte" : c.tipo === "doacao" ? "Registrar doação" : "Registrar gasto", "bt", id) : ""}${N.plano(db(), ym) && ["gasto", "investimento"].includes(c.tipo) ? bt("mudarLimite", "Mudar o valor planejado", "bt oco", id + "|" + ym) : ""}${c.tipo === "gasto" && podeMover(id, ym).length ? bt("mover", "Passar compras para outra categoria", "bt oco", id + "|" + ym) : ""}${bt("fechar", "Fechar", "bt oco")}</div>`);
}
const podeMover = (id, ym) => N.lista(db(), "lanc").filter(l => l.cat === id && !l.conta && (l.ref || N.cicloDe(l.data)) === ym).sort((a, b) => b.valor - a.valor);
function jMover(v) {
  const [id, ym] = v.split("|"), c = cat(id), ls = podeMover(id, ym), fat = ls.some(l => l.fat);
  abrir(`<form class="pilha" data-f="mover"><h2>Passar compras de ${esc(c.nome)}</h2><input type="hidden" name="v" value="${esc(v)}"><label class="campo">Para onde<select name="para"><option value="+">Nova categoria</option>${gastaveis().filter(x => x.id !== id).map(x => `<option value="${x.id}">${esc(x.nome)}</option>`).join("")}</select></label><label class="campo" id="mover-nome">Nome da nova categoria<input name="nome" maxlength="24" autocomplete="off" value="${esc((c.nome.slice(0, 14).trim() + " no cartão"))}"></label>
    <div>${ls.map(l => `<label class="marca"><input type="checkbox" name="l:${esc(l.id)}" ${!fat || l.fat ? "checked" : ""}><span><b>${esc(l.desc || c.nome)}</b><br><span class="suave">${brl(l.valor)}, ${N.diaMes(l.data)}, ${esc(l.meio)}</span></span></label>`).join("")}</div>
    ${Fat.temPalpite(id) ? `<label class="marca"><input type="checkbox" name="sempre" checked><span><b>Fazer o mesmo nas próximas faturas</b><br><span class="suave">O que o app sugeriria como ${esc(c.nome)} passa a ir para lá.</span></span></label>` : ""}<p class="erro"></p><button class="bt">Passar</button>${bt("fechar", "Cancelar", "bt oco")}</form>`);
}
function jLimite(v) {
  const [id, ym] = v.split("|"), c = cat(id), p = N.plano(db(), ym); if (!p) return;
  abrir(`<form class="pilha" data-f="limite"><h2>${esc(c.nome)} em ${N.nomeMes(ym)}</h2><input type="hidden" name="v" value="${esc(v)}"><label class="campo">Valor planejado${N.emParcelas(db(), id, ym) ? `, além de ${brl(N.emParcelas(db(), id, ym))} em parcelas` : ""}<input name="valor" required inputmode="decimal" autocomplete="off" value="${reais(p.limites[id] || 0)}"></label>
    <label class="campo">A diferença<select name="outra">${N.cats(db()).filter(x => x.id !== id && (x.tipo === "gasto" || x.tipo === "investimento")).sort((a, b) => (b.tipo === "investimento") - (a.tipo === "investimento")).map(x => `<option value="${x.id}">${esc(x.nome)}</option>`).join("")}<option value="" ${c.tipo === "investimento" ? "selected" : ""}>Decidir depois</option></select></label><p class="suave">Se você aumentar, o dinheiro sai daí. Se diminuir, vai para lá.</p><p class="erro"></p><button class="bt">Salvar</button>${bt("fechar", "Cancelar", "bt oco")}</form>`);
}

// ---- pagamentos do mês --------------------------------------------------------------------------
function subPg(x) {
  const pagou = x.pago && x.em ? ` em ${N.diaMes(x.em)}` : "";
  if (x.tipo === "dizimo") return x.pago ? `doado${pagou}` : `${x.temDestino ? "ainda sem destino" : x.minimo ? "10% do que entrou" : "o que você planejou"}${x.ja && !x.temDestino ? `, já doou ${brl(x.ja)}` : ""}`;
  if (x.tipo === "doacao") return `Doação, ${reais(x.pct)}%${x.pago ? (x.fixo ? ", já doado" : `, doado${pagou}`) : ""}`;
  if (x.tipo === "fatura") return x.k === "fat" && pagou ? "paga" + pagou : "as compras já foram contadas";
  if (x.tipo === "divida") return x.fixo ? "quitada" : x.faltam === 1 ? x.n > 1 ? "última parcela" : "pagamento único" : `parcela, depois ${x.faltam === 2 ? "falta 1" : `faltam ${x.faltam - 1}`}`;
  return pagou ? "paga" + pagou : x.tipo === "plano" ? x.pago ? "já registrada" : x.divide ? "o resto do planejado" : "valor do seu plano" : esc(cat(x.cat)?.nome);
}
function linhaPg(x, ym, check = true) {
  const val = x.tipo === "doacao" && !x.valor ? reais(x.pct) + "%" : x.valor ? brl(x.valor) : "", v = ym + "|" + x.id, [a, av] = x.k === "divida" ? ["divida", x.id] : x.k === "conta" ? ["conta", v] : x.k === "fat" ? ["verFatura", ym] : x.k === "plano" && !x.pago ? ["pagarPlano", v] : x.pago ? ["verCat", x.cat + "|" + ym] : ["doar", ym];
  return `<div class="linha pg ${x.pago ? "feito" : ""}">${check ? bt("pagar", `<i>${x.pago ? svg("M5 12l5 5 9-10") : ""}</i>`, "check", v, `role="checkbox" aria-checked="${x.pago}" aria-label="${esc(x.nome)}, ${val}" ${x.fixo ? "disabled" : ""}`) : ""}${bt(a, `<b>${esc(x.nome)}</b><small>${subPg(x)}</small>`, "pg-nome", av)}<strong>${val}</strong></div>`;
}
// As que faltam vêm primeiro, mas a ordem só muda ao entrar na tela: marcar uma conta não pode trocar a próxima de lugar debaixo do dedo.
function emOrdem(ym, linhas) {
  const ids = linhas.map(x => x.id).sort().join(), o = ui.ordem;
  if (o?.ym !== ym || o.ids !== ids) ui.ordem = { ym, ids, v: [...linhas].sort((a, b) => a.pago - b.pago).map(x => x.id) };
  return ui.ordem.v.map(id => linhas.find(x => x.id === id));
}
function pagamentosHtml(ym, naHoje) {
  const linhas = emOrdem(ym, N.contasDoMes(db(), ym)), f = N.aPagar(db(), ym), agora = ym === atual(), ant = N.addMes(ym, -1), prox = N.addMes(ym, 1), pagas = linhas.filter(x => x.pago).length, valor = f.contas + f.semDestino;
  const velhas = naHoje && db().inicio && ant >= N.cicloDe(db().inicio.data) ? N.pagamentos(db(), ant).linhas.filter(x => !x.pago && x.tipo !== "doacao" && x.tipo !== "plano") : [], prx = agora ? N.pagamentos(db(), prox).linhas : [];
  const falta = [valor ? brl(valor) : "", f.fatura ? `a fatura de ${brl(f.fatura)}` : ""].filter(Boolean).join(" e ");
  if (!agora && !linhas.length) return "";
  return `<h2>${naHoje ? "Contas" : `Contas de ${N.nomeMes(ym)}`}</h2><p class="suave" aria-live="polite">${!linhas.length ? "Internet, plano de saúde, a parte da casa: cadastre uma vez e só marque quando pagar." : pagas === linhas.length ? "Tudo pago." : `${pagas} de ${linhas.length} ${linhas.length === 1 ? "paga" : "pagas"}.${falta ? ` ${/^a /.test(falta) ? "Falta" : "Faltam"} ${falta}.` : ""}`}</p>
    ${velhas.length ? `<p class="dia">Ficou de ${N.nomeMes(ant)}</p>${velhas.map(x => linhaPg(x, ant)).join("")}${linhas.length ? `<p class="dia">${maiuscula(N.nomeMes(ym))}</p>` : ""}` : ""}${linhas.map(x => linhaPg(x, ym)).join("")}
    ${prx.length ? `<details id="prox-pg" ${ui.verProx ? "open" : ""}><summary>${maiuscula(N.nomeMes(prox))}: ${prx.length} ${prx.length === 1 ? "pagamento" : "pagamentos"}</summary>${prx.map(x => linhaPg(x, prox, false)).join("")}</details>` : ""}
    ${agora ? bt("conta", "Adicionar conta", "bt oco", ym + "|", 'style="margin-top:14px"') : ""}`;
}
function pagar(v, valor) {
  const [ym, id] = v.split("|"), x = N.contasDoMes(db(), ym).find(l => l.id === id); let pid = N.pgId(ym, id); if (!x || x.fixo) return;
  if (x.tipo === "dizimo") { const ds = N.doacoesSoltas(db(), ym); if (x.pago) pid = ds.at(-1).id; else for (let n = 2; N.vivo(db(), pid); n++) pid = `${N.pgId(ym, id)}-${n}`; } // entrou mais dinheiro depois da primeira doação: vira outra
  if (x.k === "fat") { por({ ...db()[id], paga: x.pago ? undefined : hoje() }); return pintar(); }
  const fim = x.tipo === "divida" && x.n > 1 && x.faltam === 1;
  if (x.pago) { tirar(pid, ...(db()[pid].parc ? [db()[pid].parc] : []), ...(fim ? ["ouro-quitar-" + id] : [])); return pintar(); }
  const p = { id: pid, data: hoje(), ref: ym, conta: id, del: undefined };
  por(x.tipo === "divida" || x.tipo === "fatura" ? { ...p, k: "pago" } : { ...p, k: "lanc", valor: valor || x.valor, cat: x.cat, meio: "conta do mês", desc: x.nome });
  pintar();
  if (fim) darOuro("ouro-quitar-" + id, N.OURO.quitar, `Quitou ${x.nome}`);
  if (x.cat === "cat-investimento") premiarAporte(ym);
  if (fim || x.cat === "cat-investimento") pintar();
}
function premiarAporte(ym) { const c = cat("cat-investimento"), lim = N.limite(db(), c, ym); if (lim > 0 && N.gasto(db(), c, ym) >= lim) darOuro("ouro-aporte-" + ym, N.OURO.aporte, `Aporte de ${N.nomeMes(ym)}`); }
const AJUDA = {
  doacao: "Uma parte da doação do mês. O app calcula o valor quando o salário entra.",
  fatura: "O check só marca que você pagou: cada compra já contou no dia em que foi registrada. Se ainda não sabe o valor, deixe vazio.",
  conta: "Marcar o check já registra o gasto nesta categoria.",
};
const tipoCat = id => id === "cat-doacao" ? "doacao" : id === "fatura" ? "fatura" : "conta", rotuloValor = t => t === "doacao" ? "Porcentagem da doação" : "Valor";
function jConta(v) {
  const [ym, id] = v.split("|"), c = N.vivo(db(), id), x = c && N.pagamentos(db(), ym).linhas.find(l => l.id === id), t = tipoCat(c?.cat), mes = N.nomeMes(ym), prox = N.addMes(ym, 1), montando = !!(ui.rasc?.novo && ui.rasc.parcial), parcial = N.plano(db(), ym)?.parcial || montando;
  const cs = N.cats(db()).filter(k => k.tipo === "gasto" || k.tipo === "investimento"), op = [...cs, ...(c && t === "conta" && !cs.some(k => k.id === c.cat) ? [cat(c.cat)] : [])].map(k => [k.id, k.nome]);
  const ops = t === "doacao" ? [["cat-doacao", "Doação"]] : c ? [...op, ["fatura", "Fatura do cartão"]] : [...op, ["cat-doacao", "Doação"], ["fatura", "Fatura do cartão"]];
  const val = c ? t === "doacao" ? N.valorConta(db(), c, ym) : x?.valor : 0;
  abrir(`<form class="pilha" data-f="conta"><h2>${c ? "Mudar conta" : "Nova conta do mês"}</h2><input type="hidden" name="id" value="${esc(id)}"><input type="hidden" name="ym" value="${ym}">
    <label class="campo">Nome<input name="nome" required maxlength="40" autocomplete="off" placeholder="Internet, plano de saúde…" value="${esc(c?.nome)}"></label>
    <label class="campo">Categoria<select name="cat">${ops.map(([k, n]) => `<option value="${k}" ${k === (c?.cat || "cat-casa") ? "selected" : ""}>${esc(n)}</option>`).join("")}</select></label>
    <label class="campo"><span class="rotulo">${rotuloValor(t)}</span><input name="valor" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${val ? reais(val) : ""}"></label><p class="suave ajuda">${AJUDA[t]}</p>
    ${!c ? `<div class="dupla"><label class="campo">Começa em<select name="inicio">${[ym, prox, N.addMes(ym, 2)].map(m => `<option value="${m}" ${m === (parcial && !montando ? prox : ym) ? "selected" : ""}>${N.nomeMes(m)}</option>`).join("")}</select></label><label class="campo">Repete<select name="repete"><option value="sim">Todo mês</option><option value="nao">Uma vez só</option></select></label></div>${parcial ? `<p class="suave">Já pagou a de ${mes} antes de começar no app? Ponha para começar em ${N.nomeMes(prox)}: esse dinheiro já saiu da sua conta.</p>` : ""}`
      : c.fim === c.inicio ? '<input type="hidden" name="vale" value="sempre">' : `<label class="campo">${t === "doacao" ? "A nova porcentagem vale" : "O novo valor vale"}<select name="vale"><option value="so">Só em ${mes}</option><option value="sempre">De ${mes} em diante</option></select></label>`}
    <p class="erro"></p><button class="bt">${c ? "Salvar" : "Adicionar"}</button>${c ? `<div class="dupla">${x && !x.pago && c.fim !== c.inicio ? bt("pularConta", `Pular ${mes}`, "bt oco", v) : ""}${bt("tirarConta", "Tirar da lista", "bt perigo", v)}</div>` : ""}${bt("fechar", "Cancelar", "bt oco")}</form>`);
}
function jPagarPlano(v) {
  const [ym, id] = v.split("|"), x = N.contasDoMes(db(), ym).find(l => l.id === id); if (!x) return;
  abrir(`<form class="pilha" data-f="pagarPlano"><h2>${esc(x.nome)} em ${N.nomeMes(ym)}</h2><p>No plano: ${brl(x.valor)}. Se pagou outro valor, mude aqui.</p><input type="hidden" name="v" value="${esc(v)}"><label class="campo">Quanto pagou<input name="valor" required inputmode="decimal" autocomplete="off" value="${reais(x.valor)}"></label><p class="erro"></p><button class="bt">Marcar como paga</button>${bt("mudarLimite", "Mudar o valor planejado", "bt oco", id + "|" + ym)}${bt("fechar", "Cancelar", "bt oco")}</form>`);
}

// ---- registrar --------------------------------------------------------------------------------
const novoReg = (o = {}) => ({ q: "", cat: ui.cat, meio: "Pix", n: 1, data: hoje(), auto: true, desc: "", ref: null, id: null, ...o });
const refs = () => [...new Set([...N.doacoesPendentes(db(), atual()).map(p => p.ym), atual()])];
function vRegistrar() {
  const r = ui.reg ||= novoReg();
  if (r.auto) r.data = hoje();
  const total = Number(r.q || 0), c = cat(r.cat), velho = r.id && db()[r.id], pg = velho?.conta ? velho : null, ref = refCredito(r, c, velho), diaYm = N.cicloDe(r.data || hoje()), ym = pg?.ref || ref || diaYm, parc = r.meio === "Crédito" && r.n > 1 && c.tipo === "gasto", p = parc ? N.dividir(total, r.n) : { primeira: total };
  const saz = N.jeito(c) === "sazonal", solto = ref && (saz || N.jeito(c) === "livre"), ja = velho?.cat === r.cat && (pg || (solto ? N.cicloDe(velho.data) === diaYm : (velho.ref || N.cicloDe(velho.data)) === ym)) ? velho.valor : 0;
  const livre = (solto ? (saz ? N.disponivel : N.curtir)(db(), c, diaYm) : N.livre(db(), c, ym)) + ja - p.primeira, naFatura = ref ? ` Sai do salário de ${N.nomeMes(ref)}.` : "";
  if (c.tipo === "doacao" && !r.ref) r.ref = refs()[0];
  const efeito = c.tipo === "doacao" ? `Entra na doação de ${N.nomeMes(r.ref)}.` : c.tipo === "investimento" ? "Investir não conta como gasto." : ref && !solto && !N.plano(db(), ref) ? `Com esta, ${esc(c.nome)} soma ${brl(N.gasto(db(), c, ref) - ja + p.primeira)} na fatura.` : livre >= 0 ? `Depois desta compra, sobram ${brl(livre)} em ${esc(c.nome)}.` : `Passa ${brl(livre)} do limite de ${esc(c.nome)}.`;
  return `<div class="topo"><div class="barra" style="justify-content:flex-start"><a class="icone" style="margin-left:-12px" href="#${r.id ? "mes" : "hoje"}" aria-label="Voltar">${svg(I.voltar)}</a><h1 style="font-size:22px">${r.id ? "Editar registro" : "Registrar"}</h1></div>
    <div class="valor grande" id="valor" aria-live="polite">R$&nbsp;${reais(total, true)}</div><p class="efeito">${efeito}${naFatura}${parc ? ` ${r.n}× de ${brl(p.valor)}: as próximas já entram nos meses seguintes.` : ""}</p></div>
  <div class="corpo largo pilha reg"><div class="teclas">${["1", "2", "3", "4", "5", "6", "7", "8", "9", "00", "0", "x"].map(t => bt("tecla", t === "x" ? `<span class="icone">${svg(I.apaga)}</span>` : t, "", t, t === "x" ? 'aria-label="Apagar"' : "")).join("")}</div><div class="pilha reg-dados"><div class="fichas" role="group" aria-label="Categoria">${N.cats(db()).filter(x => x.tipo !== "dividas" || x.id === r.cat).map(x => bt("regCat", esc(x.nome), "ficha", x.id, `aria-pressed="${x.id === r.cat}"`)).join("")}</div>
    <div class="trio" role="group" aria-label="Forma de pagamento">${["Pix", "Débito", "Crédito", "Dinheiro"].map(m => bt("regMeio", m, "", m, `aria-pressed="${m === r.meio}"`)).join("")}</div>
    ${r.meio === "Crédito" && c.tipo === "gasto" ? `<label class="campo">Parcelas<select id="reg-n">${Array.from({ length: 24 }, (_, i) => `<option value="${i + 1}" ${r.n === i + 1 ? "selected" : ""}>${i ? `${i + 1}× de ${brl(Math.floor(total / (i + 1)))}` : "À vista"}</option>`).join("")}</select></label>` : ""}
    ${c.tipo === "doacao" && !pg ? `<label class="campo">Referente a<select id="reg-ref">${[...new Set([...refs(), r.ref])].map(x => `<option value="${x}" ${x === r.ref ? "selected" : ""}>${N.mesAno(x)}</option>`).join("")}</select></label>` : ""}
    <div class="dupla"><label class="campo">O que foi<input id="reg-desc" maxlength="60" autocomplete="off" placeholder="opcional" value="${esc(r.desc)}"></label><label class="campo">Quando<input id="reg-data" type="date" max="${hoje()}" value="${r.data}"></label></div></div>
  <div class="reg-fim"><div class="salvar">${bt("salvar", r.id ? "Salvar mudanças" : "Registrar", "bt", "", total ? "" : "disabled")}</div>${r.id ? bt("apagarLanc", "Apagar este registro", "bt perigo", r.id) : ""}</div></div>`;
}
// Com o cartão informado, a compra no crédito conta no mês em que a fatura é paga. A que veio de uma fatura fica no mês dela.
const refCredito = (r, c, velho) => r.meio !== "Crédito" || c.tipo !== "gasto" || velho?.conta ? null : velho?.fat ? velho.ref : N.refCartao(db(), r.data || hoje());
function salvar() {
  const r = ui.reg, total = Number(r.q || 0), c = cat(r.cat); if (!total) return;
  const velho = r.id && db()[r.id], id = r.id || novoId("l"), desc = r.desc.trim(), data = r.data || hoje();
  const l = { id, k: "lanc", data, valor: total, cat: r.cat, meio: r.meio, desc, del: undefined };
  const volta = velho ? copia([id, velho.parc].filter(Boolean)) : () => tirar(id, ...(l.parc ? [l.parc] : []));
  const muda = [], ref = refCredito(r, c, velho); if (ref) l.ref = ref;
  if (ref && velho?.fat) { l.fat = velho.fat; if (velho.imp) l.imp = velho.imp; l.loja = velho.loja || Fat.chaveLoja(velho.desc || ""); }
  if (r.meio === "Crédito" && r.n > 1 && c.tipo === "gasto") {
    const p = N.dividir(total, r.n), did = velho?.parc || novoId("d");
    l.valor = p.primeira; l.parc = did;
    muda.push({ id: did, k: "divida", nome: desc || c.nome, valor: p.valor, n: r.n, inicio: ref || N.cicloDe(data), compra: true, cat: c.id, del: undefined, ...(db()[did]?.de ? { de: db()[did].de } : {}) });
  } else if (velho?.parc) muda.push({ id: velho.parc, k: "divida", del: true });
  if (c.tipo === "doacao") l.ref = r.ref;
  if (velho?.conta) { l.conta = velho.conta; l.ref = velho.ref; } // continua sendo o check daquela conta
  por(l, ...muda); if (l.fat && velho.cat !== l.cat) aprender([l.loja]);
  ui.reg = null; if (c.tipo === "gasto") ui.cat = c.id;
  ir(velho ? "mes" : "hoje");
  avisar(`${velho ? "Salvo" : "Registrado"}: ${brl(total)} em ${c.nome}.`, volta);
  if (c.tipo === "investimento") premiarAporte(l.ref || N.cicloDe(data));
}
function editar(id) {
  const l = db()[id], d = l.parc && db()[l.parc];
  ui.reg = novoReg({ id, q: String(d && !d.del ? l.valor + d.valor * (d.n - 1) : l.valor), cat: l.cat, meio: l.meio, n: d && !d.del ? d.n : 1, data: l.data, auto: false, desc: l.desc || "", ref: l.ref || null });
  ir("registrar");
}

// ---- mês --------------------------------------------------------------------------------------
const linhaReg = l => { const dv = l.parc && db()[l.parc], de = dv?.de || 1; return bt("editar", `<span><b>${esc(l.desc || cat(l.cat)?.nome)}</b><small>${esc(cat(l.cat)?.nome)}, ${esc(l.meio)}${dv && !dv.del ? de > 1 ? `, parcela ${de} de ${de - 1 + dv.n}` : ` em ${dv.n}×` : ""}${l.ref && l.ref !== N.cicloDe(l.data) && !l.fat ? `, de ${N.nomeMes(l.ref)}` : ""}</small></span><strong>${brl(l.valor)}</strong>`, "linha", l.id); };
function vMes() {
  const ym = ui.ym ||= atual(), { ini, fim } = N.intervalo(ym), cs = N.cats(db()), res = N.resumo(db(), ym), ls = N.lancDo(db(), ym), prox = N.naProxima(db(), ym), es = N.entradas(db(), ym).sort((a, b) => a.data < b.data ? 1 : -1);
  const antigas = N.lista(db(), "cat").filter(c => c.arq && N.gasto(db(), c, ym));
  let d = "";
  return `<div class="topo"><div class="barra">${bt("mes", svg(I.voltar), "icone", -1, 'aria-label="Mês anterior" style="margin-left:-12px"')}<h1 style="font-size:22px">${N.mesAno(ym)[0].toUpperCase() + N.mesAno(ym).slice(1)}</h1>${bt("mes", svg(I.frente), "icone", 1, `aria-label="Próximo mês" ${ym >= atual() ? "disabled hidden" : ""}`)}${ym >= atual() ? '<span class="icone"></span>' : ""}</div>
    <p style="text-align:center">de ${N.diaMes(ini)} a ${N.diaMes(fim)}</p>
    <div class="quatro"><div><span>${N.plano(db(), ym)?.parcial ? "Para usar" : "Recebido"}</span><strong>${brl(res.base)}</strong></div><div><span>Já saiu</span><strong>${brl(res.saiu)}</strong></div><div><span>${res.tenho < 0 ? "Passou" : ym < atual() ? "Sobrou" : "Ainda tenho"}</span><strong>${brl(res.tenho)}</strong></div><div><span>A pagar e doar</span><strong>${brl(res.pagar)}</strong></div></div></div>
  <div class="corpo largo pilha"><div class="pilha"><h2>Planejado e gasto</h2><div>${[...cs, ...antigas].map(c => { const g = N.gasto(db(), c, ym), antes = N.pote(db(), c, ym), l = N.limite(db(), c, ym) + antes, fora = g > l && c.tipo === "gasto"; return `<div class="linha" style="display:block"><div class="barra" style="min-height:30px"><b>${esc(c.nome)}</b><span class="${fora ? "alerta" : ""}">${brl(g)} <span class="suave">de ${brl(l)}</span></span></div>${antes ? `<small class="suave">com ${brl(antes)} guardados de antes</small>` : ""}${c.tipo === "gasto" ? trilho(g, l, N.reservado(db(), c, ym)) : `<span class="trilho"><i style="width:${l ? Math.min(100, g / l * 100) : 0}%"></i></span>`}</div>`; }).join("")}</div>
    <div class="dupla">${bt("verPlano", N.plano(db(), ym) ? "Ajustar o plano" : "Fazer o plano", "bt", ym)}${bt("novaEntrada", "Entrou dinheiro", "bt oco")}</div>
    <section class="pags">${pagamentosHtml(ym)}</section>
    ${es.length || ym === atual() ? `<div><h2>Entradas</h2>${es.map(linhaEntrada).join("")}${contrachequeHtml(ym)}</div>` : ""}</div>
  <div><h2>Registros</h2>${prox.length ? `<details style="margin-top:8px"><summary>No cartão, conta na próxima fatura (${prox.length})</summary>${prox.map(linhaReg).join("")}</details>` : ""}${ls.length ? ls.map(l => { const cab = l.data !== d ? `<p class="dia">${N.diaSemana(l.data)}, ${N.diaMes(d = l.data)}</p>` : ""; return cab + linhaReg(l); }).join("") : `<p class="suave" style="margin-top:8px">Nada registrado neste mês ainda.</p>`}</div></div>`;
}

// ---- entradas e contracheque ------------------------------------------------------------------
const linhaEntrada = e => { const t = N.TIPOS[N.tipoEntrada(e)], nome = e.nome || t, sal = e.id.startsWith("sal-"), corpo = `<span><b>${esc(nome)}</b><small>${[nome === t || t === "Outros" ? "" : t, N.diaMes(e.data), e.doa ? "" : "fora dos 10%"].filter(Boolean).join(", ")}</small></span><strong>${brl(e.valor)}</strong>`; return sal ? `<div class="linha">${corpo}</div>` : bt("entrada", corpo, "linha", e.id); };
function jEntrada(id) {
  const e = id && N.vivo(db(), id), t = e ? N.tipoEntrada(e) : "decimo";
  abrir(`<form class="pilha" data-f="entrada"><h2>${e ? "Mudar entrada" : "Entrou dinheiro"}</h2><input type="hidden" name="id" value="${esc(e?.id)}"><label class="campo">Tipo<select name="tipo">${Object.entries(N.TIPOS).filter(([k]) => k !== "salario").map(([k, n]) => `<option value="${k}" ${k === t ? "selected" : ""}>${n}</option>`).join("")}</select></label>
    <label class="campo">O que foi<input name="nome" maxlength="40" autocomplete="off" placeholder="opcional" value="${esc(e?.nome)}"></label>
    <div class="dupla"><label class="campo">Valor<input name="valor" required inputmode="decimal" autocomplete="off" placeholder="0,00" value="${e ? reais(e.valor) : ""}"></label><label class="campo">Quando<input name="data" type="date" required max="${hoje()}" value="${e?.data || hoje()}"></label></div><p class="suave">Anote o que caiu na conta. O salário do mês vai no plano.</p>
    <label class="marca"><input type="checkbox" name="doa" ${!e || e.doa ? "checked" : ""}><span><b>Conta para os 10% de doação</b></span></label><p class="erro"></p><button class="bt">${e ? "Salvar" : "Registrar entrada"}</button>${e ? bt("apagarEntrada", "Apagar", "bt perigo", e.id) : ""}${bt("fechar", "Cancelar", "bt oco")}</form>`);
}
const porCento = x => (x * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + "%";
function contrachequeHtml(ym, convite = "Anotar o contracheque") {
  const c = N.contracheque(db(), ym); if (!c) return bt("contracheque", convite, "linkb", ym);
  const sal = ui.rasc?.ym === ym ? ui.rasc.sal : N.vivo(db(), "sal-" + ym)?.valor, dif = sal ? c.liquido - sal : 0;
  return bt("contracheque", `<span><b>Contracheque</b><small>Bruto ${brl(c.bruto)}${c.vale ? `, vale ${brl(c.vale)}` : ""}, descontos ${brl(c.descontos)} (${porCento(c.pct)} do bruto)${dif ? `. Líquido ${brl(c.liquido)}: ${brl(dif)} ${dif > 0 ? "a mais" : "a menos"} que o salário anotado` : ""}</small></span><span class="linkb" style="line-height:44px">Mudar</span>`, "linha", ym);
}
const liquidoHtml = v => { const n = (v?.bruto || 0) + (v?.vale || 0) - (v?.ir || 0) - (v?.prev || 0) - (v?.outros || 0); return `Líquido, o que cai na conta: <strong>${n < 0 ? "−" : ""}${brl(n)}</strong>`; };
const lerCc = f => Object.fromEntries(["bruto", "vale", "ir", "prev", "outros"].map(k => [k, N.lerValor(f[k])]));
function jContracheque(ym) {
  const c = N.contracheque(db(), ym), ant = c ? null : N.lista(db(), "contracheque").filter(x => x.ym < ym).sort((a, b) => a.ym < b.ym ? 1 : -1)[0], v0 = c || ant, v = v0 && { ...v0, outros: v0.descontos - (v0.ir || 0) - (v0.prev || 0) }, noPlano = ui.rasc?.ym === ym, campo = (n, t, req = "") => `<label class="campo">${t}<input name="${n}" ${req} inputmode="decimal" autocomplete="off" placeholder="0,00" value="${v?.[n] ? reais(v[n]) : ""}"></label>`;
  abrir(`<form class="pilha" data-f="contracheque"><h2>Contracheque pago em ${N.nomeMes(ym)}</h2><p>${noPlano ? "Copie os valores do contracheque: o app calcula o salário líquido." : "Só serve para acompanhar: não muda quanto você pode gastar."} Deixe o 13º de fora, ele é anotado à parte.</p>${ant ? `<p class="cartao">Copiei os valores de ${N.nomeMes(ant.ym)}. Confira antes de salvar.</p>` : ""}<input type="hidden" name="ym" value="${ym}">
    <div class="dupla">${campo("bruto", "Bruto, sem o vale", "required")}${campo("vale", "Vale-refeição")}</div><p class="suave">Se o vale vem num cartão separado, deixe vazio.</p>
    <div class="dupla">${campo("ir", "Imposto de renda")}${campo("prev", "Previdência")}</div>${campo("outros", "Outros descontos")}
    <p class="cartao" id="cc-liquido" aria-live="polite">${liquidoHtml(v)}</p><p class="erro"></p><button class="bt">${noPlano ? "Usar no plano" : "Salvar"}</button>${c ? bt("apagarContracheque", "Apagar", "bt perigo", ym) : ""}${bt("fechar", "Cancelar", "bt oco")}</form>`);
}

// ---- plano ------------------------------------------------------------------------------------
const CORES = ["#f2a48f", "#5fb38c", "#7cc7a3", "#e8efe9", "#dcee9c", "#9ad8b8", "#f7d488", "#5fb38c", "#7cc7a3", "#8fd0ee", "#c9d6cf"];
// r: {ym, novo, sal, disp, lim, parcial, passo, mexeu}. Enquanto você não mexe nos limites, eles são a sugestão automática.
function rascunho(ym) {
  const p = N.plano(db(), ym), { ini } = N.intervalo(ym), r = { ym, novo: !p, mexeu: !!p, sal: N.vivo(db(), "sal-" + ym)?.valor || 0, disp: p?.disponivel || 0, dispOk: !!p, lim: { ...p?.limites } };
  r.meio = p ? !!p.parcial || p.desde > ini : !db().inicio && N.difDias(ini, hoje()) > 2; // o app começou com o mês andando
  r.parcial = p ? !!p.parcial : r.meio;
  r.passo = p ? "fim" : "salario";
  if (!p) {
    r.sal ||= N.contracheque(db(), ym)?.liquido || N.rendaPrevista(db(), ym);
    const g = N.vivo(db(), "rasc-" + ym);
    if (g) Object.assign(r, { sal: g.sal, disp: g.disp, dispOk: g.dispOk ?? g.disp > 0, passo: passosPlano(r).includes(g.passo) ? g.passo : "salario", mexeu: !!g.passo && !!g.mexeu, lim: { ...g.lim } }, g.inteiro ? { parcial: false } : {});
  } else subirDoacao(r);
  return r;
}
const passosPlano = r => ["salario", ...(r.meio ? ["resta"] : []), "contas", "fim"];
function sugerir(r) { const k = contas(r), s = N.sugerir(db(), r.ym, { renda: r.sal, base: k.base - k.arq, min: k.min, parcial: r.parcial, hoje: hoje() }); r.lim = s.lim; r.nota = s; }
// Sair do app no meio do plano não pode perder o que já foi preenchido.
function guardarRascunho() {
  const r = ui.rasc; if (!r?.novo || !(r.sal || r.disp)) return;
  const id = "rasc-" + r.ym, campos = ["sal", "disp", "dispOk", "passo", "mexeu", "lim", "inteiro"], pega = o => Object.fromEntries(campos.map(c => [c, o[c]])), v = N.vivo(db(), id);
  r.inteiro = r.meio && !r.parcial;
  if (!v || !N.iguais(pega(r), pega(v))) por({ id, k: "rascunho", ...pega(r), lim: { ...r.lim }, del: undefined });
}
// Dinheiro novo entrou: a doação do plano sobe até o mínimo. No primeiro mês, só até onde há dinheiro sem destino.
function subirDoacao(r) { const k = contas(r), a = r.lim["cat-doacao"] || 0, mais = Math.min(k.min - a, r.parcial ? Math.max(0, k.falta) : Infinity); if (mais > 0) r.lim["cat-doacao"] = a + mais; }
const contas = r => {
  const sid = "sal-" + r.ym, p = N.plano(db(), r.ym), outras = N.entradas(db(), r.ym).filter(e => e.id !== sid), min = Math.ceil((r.sal + outras.reduce((n, e) => n + (e.doa ? e.valor : 0), 0)) * N.DIZIMO);
  const base = N.resgates(db(), r.ym) + (r.parcial ? r.disp + outras.reduce((n, e) => n + (p && N.somaNoPlano(p, e) ? e.valor : 0), 0) : r.sal + outras.reduce((n, e) => n + e.valor, 0));
  const val = c => (r.lim[c.id] || 0) + N.emParcelas(db(), c.id, r.ym);
  const arq = N.gastoArquivado(db(), r.ym), soma = N.cats(db()).reduce((n, c) => n + val(c), 0) + arq;
  return { outras, min, piso: r.parcial ? 0 : min, base, val, arq, soma, falta: base - soma };
};
function ajustaDoacao(r) { const k = contas(r); if (!r.parcial && (r.lim["cat-doacao"] || 0) < k.min) r.lim["cat-doacao"] = k.min; }
const DICA = { "cat-casa": "aluguel, luz, água, gás, internet", "cat-familia": "ajuda planejada", "cat-mercado": "sua parte", "cat-diversao": "o supérfluo, sem culpa", "cat-investimento": "reserva, metas, futuro" };
// A legenda de fábrica só vale enquanto a categoria tem o nome de fábrica. A que você escreve vale sempre.
const dicaDe = c => c.dica ?? (N.PADRAO.some(p => p.id === c.id && p.nome === c.nome) ? DICA[c.id] || "" : "");
// ui.pct: os campos do plano em porcentagem do que entra. O valor guardado é sempre em reais.
const campoPlano = (v, base) => ui.pct ? (base ? v / base * 100 : 0).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) : reais(v);
function subPlano(c, k) {
  const r = ui.rasc, v = c.tipo === "dividas" ? k.val(c) : r.lim[c.id] || 0, fx = N.contasNaCategoria(db(), c.id, r.ym), tem = N.pote(db(), c, r.ym), pc = c.tipo === "dividas" ? 0 : N.emParcelas(db(), c.id, r.ym);
  const resto = c.tipo === "dividas" ? "parcelas sem categoria" : c.tipo === "doacao" ? `mínimo ${brl(k.min)}` : [tem ? `já tem ${brl(tem)} guardados` : "", fx ? `contas do mês: ${brl(fx)}` : "", pc ? `mais ${brl(pc)} em parcelas` : ""].filter(Boolean).join(", ") || esc(dicaDe(c));
  return [v && k.base ? ui.pct && c.tipo !== "dividas" ? brl(v) : `${porCento(v / k.base)} do que ${r.parcial ? "resta" : "entra"}` : "", resto].filter(Boolean).join("<br>");
}
const lerPlano = t => ui.pct || /%/.test(t) ? Math.round(contas(ui.rasc).base * N.lerValor(t.replace("%", "")) / 10000) : N.lerValor(t);
function mudarLim(id, v) {
  const r = ui.rasc; r.lim[id] = Math.max(id === "cat-doacao" ? contas(r).piso : 0, v);
  if (!ui.pct) return; // em porcentagem sobram centavos do arredondamento: eles se ajustam sozinhos
  const f = contas(r).falta, a = id === "cat-doacao" ? "cat-investimento" : id; if (f && Math.abs(f) <= 20 && (r.lim[a] || 0) + f >= 0) r.lim[a] = (r.lim[a] || 0) + f;
}
const topoPlano = (r, titulo, sub) => { const ps = passosPlano(r), i = ps.indexOf(r.passo); return `<div class="topo"><div class="barra" style="justify-content:flex-start">${i ? bt("passoPlano", svg(I.voltar), "icone", ps[i - 1], 'aria-label="Voltar um passo" style="margin-left:-12px"') : db().inicio ? `<a class="icone" style="margin-left:-12px" href="#mes" aria-label="Voltar">${svg(I.voltar)}</a>` : ""}<span class="suave" style="font-size:16px">Plano de ${N.nomeMes(r.ym)}, passo ${i + 1} de ${ps.length}</span></div><h1 class="grande" style="font-size:30px;margin-top:4px">${titulo}</h1>${sub ? `<p style="margin-top:8px">${sub}</p>` : ""}</div>`; };
const continuar = (r, ok) => `<div class="fixo">${bt("passoPlano", "Continuar", "bt", passosPlano(r)[passosPlano(r).indexOf(r.passo) + 1], `id="continuar" ${ok ? "" : "disabled"}`)}</div>`;
const PASSOS = {
  salario: r => { const k = contas(r); return `${topoPlano(r, "Quanto você recebeu?", db().inicio ? "" : "São só algumas perguntas, e o app monta o plano. Pode sair e voltar: fica guardado.")}
  <div class="corpo"><div class="estreito pilha"><label class="campo">Salário líquido que caiu em ${N.nomeMes(r.ym)}<input id="p-sal" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${r.sal ? reais(r.sal) : ""}"></label>${contrachequeHtml(r.ym, "Calcular pelo contracheque")}
    ${k.outras.length ? `<div><h2>Entrou além do salário</h2>${k.outras.map(linhaEntrada).join("")}</div>` : ""}<div>${bt("novaEntrada", k.outras.length ? "Anotar outra entrada" : "Recebeu 13º, férias ou diárias?", "linkb")}</div>${continuar(r, r.sal)}</div></div>`; },
  resta: r => { const { prox } = N.intervalo(r.ym), mes = N.nomeMes(r.ym); return !r.parcial ? `${topoPlano(r, `${maiuscula(mes)} inteiro`, "O plano conta tudo o que entrou e tudo o que já saiu no mês.")}
  <div class="corpo"><div class="estreito pilha"><p>Para a conta fechar, registre também o que já pagou: marque as contas, a doação e importe a fatura do cartão.</p>${bt("inteiro", "Prefiro contar só o que ainda resta", "linkb", "")}${continuar(r, true)}</div></div>` : `${topoPlano(r, "Quanto ainda resta?", `O mês já começou, então o plano divide só o que você ainda tem até ${N.diaMes(prox)}.`)}
  <div class="corpo"><div class="estreito pilha"><label class="campo">Dinheiro para usar até ${N.diaMes(prox)}<input id="p-disp" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${r.dispOk ? reais(r.disp) : ""}"></label><p>Some o que está na conta, incluindo o dinheiro da doação que ainda não fez. Deixe de fora o que já está guardado ou investido.</p>${bt("inteiro", `Prefiro contar ${mes} inteiro, com o que já paguei`, "linkb", "1")}${continuar(r, r.dispOk)}</div></div>`; },
  contas: r => {
    const prox = N.addMes(r.ym, 1), ls = N.pagamentos(db(), r.ym).linhas.filter(x => x.tipo !== "plano"), px = N.pagamentos(db(), prox).linhas.filter(x => !ls.some(y => y.id === x.id)), bloco = (t, v, m) => v.length ? `<div><h2>${t}</h2>${v.map(x => linhaPg(x, m, false)).join("")}</div>` : "";
    return `${topoPlano(r, r.parcial ? "O que ainda vai pagar?" : "Quais são as contas do mês?", "O app separa esse dinheiro antes de sugerir o resto.")}
  <div class="corpo"><div class="estreito pilha">${ls.length || px.length ? "" : `<p>Cadastre uma vez: internet, plano de saúde, a parte da casa, parcelas. Nos próximos meses já vem tudo pronto.</p>`}${r.parcial ? `<p class="suave">Se já pagou a conta de ${N.nomeMes(r.ym)}, cadastre começando em ${N.nomeMes(prox)}.</p>` : ""}
    ${bloco(`Em ${N.nomeMes(r.ym)}`, ls, r.ym)}${bloco(`Só a partir de ${N.nomeMes(prox)}`, px, prox)}
    ${bt("conta", "Adicionar conta fixa", "bt oco", r.ym + "|")}${bt("divida", "Adicionar parcela ou dívida", "bt oco")}<h2 style="padding-top:8px">Cartão de crédito</h2><p class="suave">${N.cartao(db()) ? `Vence dia ${N.cartao(db()).venc}. A compra conta no mês em que a fatura é paga.` : "A compra no crédito conta no mês em que a fatura é paga. Importe a última fatura paga, ou só informe o dia do vencimento."}</p><a class="bt oco" href="#importar">Importar a fatura</a>${bt("cartao", N.cartao(db()) ? "Mudar o vencimento" : "Informar o vencimento", "linkb")}${continuar(r, true)}</div></div>`;
  },
  fim: r => {
    const k = contas(r), cs = N.cats(db()), { prox } = N.intervalo(r.ym);
    return `<div class="topo"><div class="barra" style="justify-content:flex-start">${r.novo ? bt("passoPlano", svg(I.voltar), "icone", "contas", 'aria-label="Voltar um passo" style="margin-left:-12px"') : `<a class="icone" style="margin-left:-12px" href="#mes" aria-label="Voltar">${svg(I.voltar)}</a>`}<h1 style="font-size:22px">Plano de ${N.nomeMes(r.ym)}</h1></div>
    <div class="grande" id="p-base" style="font-size:46px;margin-top:4px">${brl(k.base)}</div><p>${r.novo ? "Esta é a sugestão do app. Mude só o que quiser." : "Cada real ganha um destino antes de virar gasto."}</p>
    <div class="faixa" id="p-faixa" aria-hidden="true">${faixaPlano()}</div></div>
  <div class="corpo largo pilha"><div class="pilha"><div id="p-areas">${areasPlano()}</div><p class="cartao" id="p-nota">${notaPlano()}</p>
    <div class="dupla">${bt("ressugerir", "Refazer a sugestão", "bt oco", "", r.mexeu ? "" : "hidden")}${bt("passoPlano", "Rever as respostas", "bt oco", "salario")}</div></div>
  <div><div class="trio" role="group" aria-label="Mostrar os valores em">${bt("emPct", "Em reais", "", "", `aria-pressed="${!ui.pct}"`)}${bt("emPct", "Em porcentagem", "", "1", `aria-pressed="${!!ui.pct}"`)}</div>${cs.map((c, i) => { const v = c.tipo === "dividas" ? k.val(c) : r.lim[c.id] || 0, cor = `<i style="background:${CORES[i % CORES.length]}"></i>`, sub = `<small data-sub="${c.id}">${subPlano(c, k)}</small>`;
    if (c.tipo === "dividas") return `<div class="plano">${cor}<div>${esc(c.nome)}${sub}</div><a href="#dividas">${brl(v)}</a></div>`;
    const piso = c.tipo === "doacao" ? k.piso : 0;
    return `<div class="plano">${cor}<label for="lim-${c.id}">${esc(c.nome)}${sub}</label>${bt("passo", "−", "", c.id + "|-1", `aria-label="Diminuir ${esc(c.nome)}" ${v <= piso ? "disabled" : ""}`)}<input id="lim-${c.id}" data-lim="${c.id}" inputmode="decimal" autocomplete="off" value="${campoPlano(v, k.base)}">${bt("passo", "+", "", c.id + "|1", `aria-label="Aumentar ${esc(c.nome)}"`)}</div>`; }).join("")}
    ${k.arq ? `<p class="suave" style="margin-top:8px">Mais ${brl(k.arq)} já gastos em categorias arquivadas.</p>` : ""}<p style="margin-top:8px"><a href="#categorias" class="linkb" style="display:inline-block;line-height:44px">Mudar as categorias</a></p></div>
  <div class="fixo pilha" id="resumo">${resumoPlano()}</div></div>`;
  },
};
function vPlano() {
  const r = ui.rasc ||= rascunho(ui.planoYm || atual());
  if (r.passo === "fim" && !r.mexeu) sugerir(r);
  return PASSOS[r.passo](r);
}
const NOMES_AREA = { essencial: "Essencial, contas e parcelas", investimento: "Investimento", livre: "Diversão e extras", doacao: "Doação" };
function areasPlano() {
  const r = ui.rasc, a = N.areas(db(), r.lim, r.ym), t = Object.values(a).reduce((n, v) => n + v, 0);
  return Object.entries(NOMES_AREA).map(([k, n]) => `<div class="linha"><span><b>${n}</b>${r.parcial ? "" : `<small>${t ? Math.round(a[k] / t * 100) : 0}% do mês, meta ${N.META[k] * 100}%</small>`}</span><strong>${brl(a[k])}</strong></div>`).join("");
}
function notaPlano() {
  const r = ui.rasc, k = contas(r), a = N.areas(db(), r.lim, r.ym), falta = k.min - (r.lim["cat-doacao"] || 0);
  if (r.virou) return `<strong>${maiuscula(N.nomeMes(r.ym))} agora conta o mês inteiro.</strong> ${r.virou === "fatura" ? "A fatura já entrou nas categorias. " : ""}Confira os valores e registre o que já pagou, inclusive a doação.`;
  if (r.parcial) return `Separei a doação e as contas, e dividi o que sobrou até ${N.diaMes(N.intervalo(r.ym).prox)}. ${falta > 0 ? `Da doação, ${brl(falta)} não couberam e continuam pendentes. ` : ""}A meta 50/20/20/10 começa em ${N.nomeMes(N.addMes(r.ym, 1))}.`;
  if (r.nota?.apertado && !r.mexeu) return "<strong>As contas e a doação passam do que entrou.</strong> Veja se alguma conta pode ser adiada ou renegociada.";
  if (r.nota?.liberado && !r.mexeu) return `<strong>Acabaram parcelas de ${brl(r.nota.liberado)}.</strong> A maior parte desse dinheiro foi para o investimento.`;
  if (!N.contasDe(db(), r.ym).some(c => c.cat !== "cat-doacao")) return "Nenhuma conta fixa cadastrada ainda. Com elas, a sugestão fica bem mais certeira.";
  if (k.base && a.investimento / k.base < N.META.investimento - .005) return `O investimento ainda está abaixo da meta de 20%.${N.comprometido(db(), r.ym) ? " Quando as parcelas acabarem, ele sobe." : " Ele sobe quando o essencial pesar menos."}`;
  return "Seu mês cabe na meta: pelo menos 20% para o futuro.";
}
const faixaPlano = () => { const k = contas(ui.rasc); return N.cats(db()).map((c, i) => `<i style="flex-grow:${k.val(c)};background:${CORES[i % CORES.length]}"></i>`).join("") + `<i style="flex-grow:${Math.max(0, k.falta)}"></i>`; };
// De "só o que resta" para o mês inteiro: nenhum limite pode ficar abaixo do que já foi gasto.
function paraInteiro(r, motivo) { r.parcial = false; r.virou = motivo; if (r.mexeu) for (const c of N.cats(db())) if (c.tipo === "gasto" || c.tipo === "investimento") r.lim[c.id] = Math.max(r.lim[c.id] || 0, N.jaUsado(db(), c, r.ym)); subirDoacao(r); }
// Atualiza só os totais: trocar os campos enquanto se digita fecharia o teclado do celular.
function totaisPlano() {
  const r = ui.rasc, k = contas(r);
  $("#p-base").textContent = brl(k.base); $("#p-faixa").innerHTML = faixaPlano(); $("#p-areas").innerHTML = areasPlano(); $("#p-nota").innerHTML = notaPlano(); for (const e of document.querySelectorAll("[data-sub]")) e.innerHTML = subPlano(cat(e.dataset.sub), k); $('[data-a="ressugerir"]').hidden = !r.mexeu;
  const antes = ultimoResumo, novo = resumoPlano(); if (novo !== antes) $("#resumo").innerHTML = novo; // trocar o botão durante o toque perderia o clique
}
let ultimoResumo = "";
const mudouEntrada = () => { const r = ui.rasc; if (r) { if (r.mexeu) subirDoacao(r); guardarRascunho(); } };
function resumoPlano() {
  const r = ui.rasc, k = contas(r), mes = N.nomeMes(r.ym);
  return ultimoResumo = `<p aria-live="polite" class="${k.falta < 0 ? "alerta" : ""}"><strong>${k.falta === 0 ? "Todo o dinheiro tem destino." : k.falta > 0 ? `Faltam destinar ${brl(k.falta)}.` : `Passou ${brl(k.falta)} do que você tem.`}</strong></p>${k.falta ? bt("acertar", k.falta > 0 ? "Pôr no investimento" : "Tirar dos extras e do investimento", "bt oco") : ""}
    ${bt("confirmarPlano", N.plano(db(), r.ym) ? "Salvar o plano" : `Confirmar o plano de ${mes}`, "bt", "", r.sal && k.falta === 0 ? "" : "disabled")}`;
}
function confirmarPlano() {
  const r = ui.rasc, k = contas(r), p = N.plano(db(), r.ym); if (!r.sal || k.falta) return;
  if ((r.lim["cat-doacao"] || 0) < k.piso) { ajustaDoacao(r); return pintar(); }
  const { ini } = N.intervalo(r.ym), lim = Object.fromEntries(N.cats(db()).filter(c => c.tipo !== "dividas").map(c => [c.id, r.lim[c.id] || 0]));
  const primeiro = !db().inicio;
  por({ id: "sal-" + r.ym, k: "entrada", nome: "Salário", data: ini, valor: r.sal, doa: true, del: undefined },
    { id: "plano-" + r.ym, k: "plano", ym: r.ym, limites: lim, parcial: r.parcial, disponivel: r.parcial ? r.disp : 0, desde: p?.desde || (r.meio ? hoje() : ini), del: undefined },
    ...(primeiro ? [{ id: "inicio", k: "inicio", data: hoje() }] : []));
  if (db()["rasc-" + r.ym]) tirar("rasc-" + r.ym);
  ui.rasc = null; ir("hoje"); avisar(primeiro ? "Plano pronto. Agora é só registrar cada gasto." : `Plano de ${N.nomeMes(r.ym)} salvo.`);
}

// ---- dívidas ----------------------------------------------------------------------------------
function vDividas() {
  const ym = atual(), ms = Array.from({ length: 8 }, (_, i) => N.addMes(ym, i)), tot = ms.map(m => N.comprometido(db(), m)), max = Math.max(...tot, 1);
  const { abertas, saldo, fim: ult } = dividasAbertas(ym), fim = ult && N.addMes(ult, 1), velhas = N.lista(db(), "divida").filter(d => !abertas.includes(d)).sort((a, b) => N.ultimaParcela(a) < N.ultimaParcela(b) ? -1 : 1);
  const linha = d => { const i = Math.max(0, N.difMes(d.inicio, ym)), f = d.n - i - (i >= 0 && N.parcelaEm(d, ym) && N.parcelaPaga(db(), d, ym) ? 1 : 0); return `<div class="linha"><span><b>${esc(d.nome)}</b><small>${esc(cat(N.catDaParcela(db(), d)).nome)}, ${d.quitada ? "quitada em " + N.diaMes(d.quitada) : N.ultimaParcela(d) < ym ? "acabou em " + N.nomeMes(N.ultimaParcela(d)) : !f ? "última parcela paga" : `${f === 1 ? "última parcela" : `faltam ${f}, última`} em ${N.mesAno(N.ultimaParcela(d))}`}</small></span><span class="barra"><strong>${brl(d.valor)}</strong>${bt("divida", "Abrir", "linkb", d.id, `aria-label="Abrir ${esc(d.nome)}"`)}</span></div>`; };
  return `<div class="topo"><h1 style="font-size:22px;line-height:44px">Parcelas</h1><div class="grande" style="font-size:32px">${fim ? `Tudo quitado em ${N.mesAno(fim)}` : "Nenhuma parcela em aberto"}</div>
    ${fim ? `<p style="margin-top:6px">Faltam ${brl(saldo)} no total</p><div class="colunas" role="img" aria-label="Comprometido por mês: ${ms.map((m, i) => `${N.nomeMes(m)} ${brl(tot[i])}`).join(", ")}">${ms.map((m, i) => `<div>${reais(Math.round(tot[i] / 100) * 100)}<i style="height:${Math.max(3, tot[i] / max * 130)}px"></i><span>${N.nomeMes(m).slice(0, 3)}</span></div>`).join("")}</div>` : ""}</div>
  <div class="corpo largo pilha"><div>${abertas.map(linha).join("") || `<p>Cadastre aqui seus cursos, a fatura que já está aberta e cada compra parcelada. Cada parcela conta na categoria dela, e o app já separa o dinheiro dos próximos meses.</p>`}</div>
    <div class="pilha">${bt("divida", "Cadastrar parcela ou dívida", "bt")}${ui.rasc ? `<a class="bt oco" href="#plano">Voltar ao plano</a>` : ""}${velhas.length ? `<details><summary>Encerradas (${velhas.length})</summary>${velhas.map(linha).join("")}</details>` : ""}</div></div>`;
}
function jDivida(id) {
  const d = db()[id], ym = atual(), op = [...new Set([...(d ? [d.inicio] : []), ...Array.from({ length: 13 }, (_, i) => N.addMes(ym, i))])].sort();
  if (d?.compra) return abrir(`<div class="pilha"><h2>${esc(d.nome)}</h2><p>${(d.de || 1) - 1 + d.n}× de ${brl(d.valor)}, em ${esc(cat(N.catDaParcela(db(), d)).nome)}. ${d.de > 1 ? `Entrou no app na parcela ${d.de}, em` : "Primeira parcela em"} ${N.mesAno(d.inicio)}. Para mudar ou apagar, abra o registro da compra na tela Mês.</p>${d.quitada ? "" : bt("quitar", "Adiantei e quitei", "bt", id)}${bt("fechar", "Fechar", "bt oco")}</div>`);
  abrir(`<form class="pilha" data-f="divida"><h2>${d ? "Editar" : "Nova parcela ou dívida"}</h2><input type="hidden" name="id" value="${esc(id)}"><label class="campo">Nome<input name="nome" required maxlength="40" autocomplete="off" placeholder="Curso, fatura de janeiro…" value="${esc(d?.nome)}"></label>
    <div class="dupla"><label class="campo">Valor da parcela<input name="valor" required inputmode="decimal" autocomplete="off" placeholder="0,00" value="${d ? reais(d.valor) : ""}"></label><label class="campo">${d ? "Total de parcelas" : "Quantas faltam"}<input name="n" required type="number" min="1" max="480" value="${d?.n || 1}"></label></div>
    <label class="campo">Categoria<select name="cat"><option value="cat-dividas">${esc(cat("cat-dividas").nome)}</option>${gastaveis().map(c => `<option value="${c.id}" ${d && N.catDaParcela(db(), d) === c.id ? "selected" : ""}>${esc(c.nome)}</option>`).join("")}</select></label><p class="suave">Todo mês, a parcela conta nessa categoria até acabar.</p>
    <label class="campo">${d ? "Primeira parcela" : "A próxima sai do salário de"}<select name="inicio">${op.map(m => `<option value="${m}" ${m === (d?.inicio || (ui.rasc?.novo && !ui.rasc.parcial ? ui.rasc.ym : N.addMes(ym, 1))) ? "selected" : ""}>${N.mesAno(m)}</option>`).join("")}</select></label><label class="marca"><input type="checkbox" name="cartao" ${d?.cartao ? "checked" : ""}><span><b>Vem dentro da fatura do cartão</b><br><span class="suave">Conta no mês, mas não aparece separada na lista de pagamentos.</span></span></label><p class="erro"></p>
    <button class="bt">${d ? "Salvar" : "Cadastrar"}</button>${d && !d.quitada ? bt("quitar", d.n > 1 ? `Quitei, +${N.OURO.quitar} de ouro` : "Já paguei", "bt ouro-bt", id) : ""}${d ? bt("apagarDivida", "Apagar", "bt perigo", id) : ""}${bt("fechar", "Cancelar", "bt oco")}</form>`);
}

// ---- importar a fatura ----------------------------------------------------------------------------
function jCartao() {
  abrir(`<form class="pilha" data-f="cartao"><h2>Cartão de crédito</h2><label class="campo">Dia do vencimento da fatura<input name="venc" required type="number" min="1" max="31" inputmode="numeric" value="${N.cartao(db())?.venc || ""}"></label><p class="suave">Cada compra no crédito passa a contar no mês em que a fatura dela é paga.</p><p class="erro"></p><button class="bt">Salvar</button>${bt("fechar", "Cancelar", "bt oco")}</form>`);
}
// ui.imp.um: a categoria de cada compra. ui.imp.sep: lojas mostradas compra por compra. O que você escolhe fica guardado até importar.
const catImp = x => ui.imp.um[x.id], aprender = chaves => por(...[...new Set(chaves)].map(k => Fat.memoria(db(), k)).filter(Boolean));
// Antes da primeira fatura o app não sabe o dia do cartão: aqui ele já olha como vai ficar.
const comCartao = () => N.cartao(db()) ? db() : { ...db(), ...Object.fromEntries(N.ligarCartao(db(), +ui.imp.venc.slice(8)).map(r => [r.id, r])) };
const conferir = () => Fat.analisar(comCartao(), ui.imp.itens, N.cicloDe(ui.imp.venc), ui.imp.mesma);
const opSobra = l => ui.imp.sobra[l.id] || (l.data > ui.imp.itens.reduce((m, x) => x.data > m ? x.data : m, "") ? "prox" : "fica");
const itensDe = chave => conferir().novos.filter(x => Fat.chaveLoja(x.nome) === chave);
function escolher(ids, c) {
  const m = ui.imp; for (const id of ids) { m.um[id] = c; m.prov.delete(id); m.esc[id] = c; }
  por({ id: "escolhas", k: "escolhas", um: { ...m.esc }, sep: { ...m.sep }, mesma: { ...m.mesma }, sobra: { ...m.sobra }, del: undefined });
}
function duvidaHtml({ x, l, sim }) {
  const nome = l.desc && l.desc !== cat(l.cat).nome ? `, “${esc(l.desc)}”` : "", onde = esc(cat(l.cat).nome);
  if (sim !== undefined) return `<div class="linha"><span><b>${esc(x.nome)}</b><small>${sim ? `fica uma só: ${brl(l.conta ? l.valor : x.valor)} em ${onde}` : `outra compra: a sua de ${brl(l.valor)} também conta`}</small></span>${bt("mudarMesma", "Mudar", "linkb", x.id, `aria-label="Mudar a resposta sobre ${esc(x.nome)}"`)}</div>`;
  return `<div class="cartao"><p>${l.conta ? "Você marcou a conta" : "Você anotou"} <b>${brl(l.valor)}</b> em ${onde}${nome}${l.conta || l.meio === "Crédito" ? "" : `, no <b>${esc(l.meio)}</b>`}, ${N.diaMes(l.data)}.</p><p>A fatura traz <b>${brl(x.valor)}</b> em ${esc(x.nome)}, ${N.diaMes(x.data)}.</p><div class="dupla">${bt("mesma", "É a mesma", "bt", x.id + "|" + l.id)}${bt("outra", "É outra", "bt oco", x.id + "|" + l.id)}</div></div>`;
}
function responder(v, sim) { const i = v.lastIndexOf("|"), x = v.slice(0, i); ui.imp.mesma[x] = { l: v.slice(i + 1), sim }; escolher([], ""); pintar(); }
function vImportar() {
  const m = ui.imp, volta = ui.rasc ? "plano" : "hoje", topo = (t, p) => `<div class="topo"><div class="barra" style="justify-content:flex-start"><a class="icone" style="margin-left:-12px" href="#${volta}" aria-label="Voltar">${svg(I.voltar)}</a><h1 style="font-size:22px">${t}</h1></div>${p}</div>`;
  if (!m) return `${topo("Importar a fatura", "<p>Veja para onde foi cada gasto do cartão.</p>")}<div class="corpo"><div class="estreito pilha"><p>Peça a fatura no app do banco em <b>OFX</b> ou <b>CSV</b>, salve no aparelho e escolha o arquivo aqui.</p><label class="bt" for="imp-arq">Escolher o arquivo</label><input id="imp-arq" class="so-leitor" type="file" aria-label="Arquivo da fatura"><p class="erro" id="imp-erro" role="alert">${esc(ui.impErro)}</p><p class="suave">O arquivo é lido neste aparelho e não vai para nenhum site. O PDF não serve.</p></div></div>`;
  const ref = N.cicloDe(m.venc), a = conferir(), gs = Fat.porLoja(a.novos).sort((x, y) => m.ordem.indexOf(x.chave) - m.ordem.indexOf(y.chave)), p = N.plano(db(), ref), man = Fat.manual(db(), ref), ops = gastaveis();
  const escolha = (attr, v) => `<select ${attr}><option value="">Escolher…</option>${ops.map(c => `<option value="${c.id}" ${v === c.id ? "selected" : ""}>${esc(c.nome)}</option>`).join("")}<option value="+">Nova categoria…</option></select>`;
  const parcela = x => x.parc ? `, parcela ${x.parc.k} de ${x.parc.n}` : "", uma = x => `<label class="linha loja item"><span><b>${brl(x.valor)}</b><small>${N.diaMes(x.data)}${parcela(x)}</small></span>${escolha(`data-item="${esc(x.id)}"`, catImp(x))}</label>`;
  const linha = g => g.itens.length === 1 ? `<label class="linha loja"><span><b>${esc(g.nome)}</b><small>${brl(g.total)}, ${N.diaMes(g.itens[0].data)}${parcela(g.itens[0])}</small></span>${escolha(`data-loja="${esc(g.chave)}"`, catImp(g.itens[0]))}</label>`
    : m.sep[g.chave] ? `<div class="grupo-loja"><div class="linha loja"><span><b>${esc(g.nome)}</b><small>${brl(g.total)}, ${g.itens.length} compras</small></span>${bt("juntarLoja", "Juntar", "linkb", g.chave, `aria-label="Juntar as compras de ${esc(g.nome)}"`)}</div>${g.itens.map(uma).join("")}</div>`
    : `<div class="grupo-loja"><label class="linha loja"><span><b>${esc(g.nome)}</b><small>${brl(g.total)}, ${g.itens.length} compras</small></span>${escolha(`data-loja="${esc(g.chave)}"`, catImp(g.itens[0]))}</label>${bt("separarLoja", `Separar as ${g.itens.length} compras`, "linkb", g.chave, `aria-label="Separar as ${g.itens.length} compras de ${esc(g.nome)}"`)}</div>`;
  return `${topo("Conferir a fatura", `<div class="grande" style="font-size:40px">${brl(a.total)}</div><p>${a.novos.length} ${a.novos.length === 1 ? "compra nova" : "compras novas"}${a.ja.length ? `, ${a.ja.length} já ${a.ja.length === 1 ? "estava" : "estavam"} no app` : ""}</p>`)}
  <div class="corpo"><div class="estreito pilha"><label class="campo">Quando ela foi paga, ou vence<input id="imp-venc" type="date" value="${m.venc}"></label><p class="cartao">Entra no salário de <strong>${N.mesAno(ref)}</strong>.${p?.parcial && m.venc < p.desde ? ` O plano passa a contar o mês inteiro, porque essa fatura foi paga antes de você começar no app.` : ""}</p>
    ${man.length ? `<label class="marca"><input type="checkbox" id="imp-manual" ${m.tirar ? "checked" : ""}><span><b>Tirar "${esc(man[0].nome)}" das parcelas</b><br><span class="suave">Você tinha cadastrado ${brl(man[0].valor)} à mão. Assim não conta duas vezes.</span></span></label>` : ""}
    ${a.estornos || a.soltos.length ? `<p class="suave">${a.estornos ? `${a.estornos === 1 ? "Uma compra foi estornada" : `${a.estornos} compras foram estornadas`} e não entra${a.estornos === 1 ? "" : "m"}. ` : ""}${a.soltos.length ? `Há ${brl(-a.soltos.reduce((n, x) => n + x.valor, 0))} em estornos de compras de outra fatura: entram só no total.` : ""}</p>` : ""}
    ${a.duvidas.length ? `<div class="pilha" id="imp-duv"><h2>É a mesma compra?</h2>${a.duvidas.map(duvidaHtml).join("")}</div>` : ""}
    ${gs.length ? `<div><h2>Em que categoria entra?</h2><p class="suave">Comprou coisas diferentes na mesma loja? Toque em Separar. Se sair no meio, é só abrir o arquivo de novo: suas escolhas ficam guardadas.</p>${gs.map(linha).join("")}</div>` : a.duvidas.some(d => d.sim === undefined) ? "" : `<p>Todas as compras desta fatura já estão no app.</p>`}
    ${a.sobras.length ? `<div id="imp-sobra"><h2>Anotadas no crédito, mas fora da fatura</h2><p class="suave">Pode ser que venham na próxima, ou que você tenha juntado compras que a fatura traz separadas.</p>${a.sobras.map(l => `<label class="linha loja"><span><b>${esc(l.desc || cat(l.cat).nome)}</b><small>${brl(l.valor)}, ${esc(cat(l.cat).nome)}, ${N.diaMes(l.data)}</small></span><select data-sobra="${esc(l.id)}">${[["fica", "Deixar aqui"], ["prox", "Vem na próxima"], ["tirar", "Repetida, tirar"]].map(([v, t]) => `<option value="${v}" ${opSobra(l) === v ? "selected" : ""}>${t}</option>`).join("")}</select></label>`).join("")}</div>` : ""}
    ${temImprevistos() ? bt("restoImp", `Pôr o que falta em ${esc(cat("cat-imprevistos").nome)}`, "bt oco", "", lojasSemCat() ? "" : "hidden") : ""}<div class="fixo pilha" id="imp-fim">${fimImportar()}</div></div></div>`;
}
const temImprevistos = () => !cat("cat-imprevistos").arq, lojasSemCat = () => new Set(conferir().novos.filter(x => !catImp(x)).map(x => Fat.chaveLoja(x.nome))).size;
function fimImportar() {
  const falta = lojasSemCat(), perg = conferir().duvidas.filter(d => d.sim === undefined).length;
  return `<p aria-live="polite"><strong>${perg ? `${perg === 1 ? "Falta responder 1 pergunta" : `Faltam responder ${perg} perguntas`}${falta ? ` e escolher ${falta} ${falta === 1 ? "loja" : "lojas"}` : ""}.` : falta ? `${falta === 1 ? "Falta 1 loja" : `Faltam ${falta} lojas`}.` : "Tudo com categoria."}</strong></p>${bt("importar", "Importar", "bt", "", falta || perg ? "disabled" : "")}`;
}
async function abrirFatura(arq) {
  if (!arq) return; let f; try { f = arq.size > 5e6 ? { erro: "Este arquivo é grande demais para ser uma fatura." } : Fat.ler(Fat.decodificar(await arq.arrayBuffer()), arq.name); } catch { f = { erro: "Não consegui ler este arquivo." }; }
  if (f.erro) { ui.impErro = f.erro; return pintar(); }
  const g = N.vivo(db(), "escolhas"), um = {}, sep = {}, esc = { ...g?.um }, lojas = Fat.porLoja(f.itens); for (const x of f.itens) um[x.id] = serveCat(esc[x.id]) || Fat.categoria(db(), x.nome);
  for (const l of lojas) sep[l.chave] = g?.sep?.[l.chave] ?? (Fat.varia(db(), l.nome) || new Set(l.itens.map(x => um[x.id])).size > 1);
  const pronta = l => l.itens.every(x => um[x.id]);
  ui.impErro = ""; ui.imp = { itens: f.itens, venc: f.venc, um, sep, esc, mesma: { ...g?.mesma }, sobra: { ...g?.sobra }, prov: new Set(), tirar: true, ordem: lojas.sort((a, b) => pronta(a) - pronta(b)).map(l => l.chave) }; pintar(true);
}
const serveCat = id => gastaveis().some(c => c.id === id) ? id : "";
function importar() {
  const m = ui.imp, ref = N.cicloDe(m.venc), eraCartao = N.cartao(db()), p = N.plano(db(), ref), antes = { ...db() };
  const visto = conferir(); if (visto.novos.some(x => !catImp(x)) || visto.duvidas.some(d => d.sim === undefined)) return pintar();
  const sobras = visto.sobras.map(l => [l.id, opSobra(l)]);
  if (!eraCartao) por(...N.ligarCartao(db(), +m.venc.slice(8)));
  const a = conferir(), rs = Fat.registros(db(), a, catImp, ref, m.venc, m.venc <= hoje() ? m.venc : null);
  for (const [id, op] of sobras) rs.push(...Fat.mover(db(), db()[id], op, ref));
  if (m.tirar) rs.push(...Fat.manual(db(), ref).map(d => ({ id: d.id, k: "divida", del: true })));
  const virar = p?.parcial && m.venc < p.desde; if (virar) rs.push({ ...p, parcial: false, disponivel: 0 });
  if (N.vivo(db(), "escolhas")) rs.push({ id: "escolhas", k: "escolhas", del: true });
  por(...rs); aprender(a.novos.filter(x => !m.prov.has(x.id)).map(x => Fat.chaveLoja(x.nome))); ui.imp = null; // o que foi para Imprevistos de uma vez é provisório e não ensina
  if (ui.rasc?.ym === ref && ui.rasc.novo && ui.rasc.parcial && m.venc < hoje()) { paraInteiro(ui.rasc, "fatura"); guardarRascunho(); }
  if (virar) { ui.planoYm = ref; ui.rasc = rascunho(ref); ui.rasc.meio = true; paraInteiro(ui.rasc, "fatura"); }
  ir(ui.rasc ? "plano" : "hoje");
  const n = a.novos.length, mudou = Object.keys(db()).filter(id => db()[id] !== antes[id]);
  avisar(n ? `${n} ${n === 1 ? "compra entrou" : "compras entraram"} em ${N.nomeMes(ref)}.` : "Fatura conferida. Nada novo.", () => { por(...mudou.filter(id => antes[id]).map(id => ({ ...antes[id] }))); tirar(...mudou.filter(id => !antes[id])); if (virar) { ui.rasc = null; ir("hoje"); } });
}
function tirarFatura(ym) {
  const { some, volta } = Fat.desfazer(db(), ym), v = copia([...some, ...volta.map(r => r.id)]);
  por(...volta); tirar(...some); fechar(); pintar(); avisar("Importação desfeita.", v);
}

// ---- ouro -------------------------------------------------------------------------------------
function vOuro() {
  const s = N.semana(db(), N.segunda(hoje())), hist = N.lista(db(), "ouro").sort((a, b) => b.c - a.c).slice(0, 30), li = (t, q) => `<div class="linha" style="min-height:50px"><span>${t}</span><strong>+${q}</strong></div>`;
  return `<div class="topo dourado"><div class="barra"><div><h1 style="font-size:17px;font-weight:600">Ouro da disciplina</h1><div class="grande" style="font-size:72px;line-height:1">${N.saldoOuro(db())}</div></div><svg class="moeda" aria-hidden="true" viewBox="0 0 120 120"><circle cx="60" cy="64" r="54" fill="#a86f00"/><circle cx="60" cy="58" r="54" fill="#ffc940"/><circle cx="60" cy="58" r="43" fill="none" stroke="#a86f00" stroke-width="2.5" stroke-dasharray="3 4"/><path d="M60 28l20 30-20 30-20-30z" fill="#a86f00"/><path d="M60 28l20 30H40z" fill="#ffe08a"/><path d="M60 28v60l-20-30z" fill="#d18f08"/></svg></div></div>
  <div class="corpo largo pilha"><div><div class="barra"><h2>Esta semana</h2><strong>${s.ouro} de 150</strong></div><span class="trilho" style="height:12px;border-radius:6px"><i style="width:${Math.min(100, s.ouro / 1.5)}%;background:#f5b81f"></i></span>
    ${li(`Fechar o dia <span class="suave">${s.fechados} de 7</span>`, "10 por dia")}${li(`Semana no ritmo da Diversão <span class="suave" style="display:block">${brl(s.gastou)} gastos; até domingo o ritmo é ${brl(s.ritmo)}. Precisa de ${N.OURO.diasMin} dias fechados.</span>`, 50)}${li(`Revisar a semana <span class="suave">de domingo a quarta</span>`, 30)}
    <h2 style="margin-top:18px">Mais raros</h2>${li("Fazer o aporte planejado do mês", 100)}${li("Quitar uma dívida parcelada", 200)}
    <p class="cartao" style="margin-top:16px">Seu ouro fica guardado aqui. O envio para O Sistema entra quando o jogo aprender a resgatar.</p></div>
  <div><h2>Histórico</h2>${hist.map(o => `<div class="linha" style="min-height:48px"><span><b>${esc(o.motivo)}</b><small>${N.diaMes(o.data)}</small></span><strong>+${o.q}</strong></div>`).join("") || `<p class="suave" style="margin-top:8px">Feche seu primeiro dia para começar.</p>`}</div></div>`;
}
function jRevisar(seg) {
  const s = N.semana(db(), seg), ls = N.lista(db(), "lanc").filter(l => l.data >= seg && l.data <= s.dom), cs = [...new Set(ls.map(l => l.cat))].map(id => [cat(id)?.nome, ls.filter(l => l.cat === id).reduce((n, l) => n + l.valor, 0)]).sort((a, b) => b[1] - a[1]);
  abrir(`<div class="pilha"><h2>Semana de ${N.diaMes(seg)} a ${N.diaMes(s.dom)}</h2>${cs.length ? `<div>${cs.map(([n, v]) => `<div class="linha" style="min-height:44px"><span>${esc(n)}</span><strong>${brl(v)}</strong></div>`).join("")}</div>` : "<p>Nada registrado nesta semana. Foi isso mesmo?</p>"}
    <p>${s.premio ? `<strong>Diversão no ritmo.</strong> São mais ${N.OURO.semana} de ouro.` : s.noRitmo ? `Diversão no ritmo, mas só ${s.fechados} dias fechados. Com ${N.OURO.diasMin}, vêm mais ${N.OURO.semana} de ouro.` : "A Diversão passou do ritmo. Você não perde ouro por isso: a próxima semana é nova."}</p><p>Faltou anotar alguma coisa? Registre antes de concluir.</p>${bt("revisado", "Está tudo certo", "bt ouro-bt", seg)}${bt("fechar", "Ainda não", "bt oco")}</div>`);
}

// ---- ajustes ----------------------------------------------------------------------------------
let aberto = true;
function vAjustes() {
  const s = Y.status, on = !!D.sync;
  return `<div class="topo"><div class="barra" style="justify-content:flex-start"><a class="icone" style="margin-left:-12px" href="#hoje" aria-label="Voltar">${svg(I.voltar)}</a><h1 style="font-size:22px">Ajustes</h1></div></div>
  <div class="corpo largo pilha"><section class="pilha"><h2>Celular e computador</h2>${on ? `<p>${s.t === "erro" ? `<span class="erro">${esc(s.msg)}</span>` : s.t === "indo" ? "Sincronizando…" : s.quando ? `Sincronizado às ${new Date(s.quando).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}.` : "Conectado."}</p><p class="suave">Repositório ${esc(D.sync.repo)}</p><div class="dupla">${bt("sincronizar", "Sincronizar agora", "bt")}${bt("desconectar", "Desconectar", "bt oco")}</div>` : `<p>Conecte uma nuvem sua para usar os mesmos dados nos dois aparelhos. Só vai para lá conteúdo já embaralhado.</p>${bt("conectar", "Conectar a nuvem", "bt")}`}
    <h2 style="padding-top:12px">Backup</h2><p class="suave">O arquivo sai embaralhado e só abre com sua senha ou com o código de recuperação.</p><div class="dupla">${bt("backup", "Baixar backup", "bt oco")}${bt("restaurar", "Restaurar", "bt oco")}</div></section>
  <section class="pilha"><h2>Organização</h2><a class="bt oco" href="#categorias">Categorias</a><div class="dupla"><a class="bt oco" href="#importar">Importar fatura</a>${bt("cartao", N.cartao(db()) ? `Cartão: vence dia ${N.cartao(db()).venc}` : "Vencimento do cartão", "bt oco")}</div>
    <h2 style="padding-top:12px">Segurança</h2><label class="marca"><input type="checkbox" id="manter" ${aberto ? "checked" : ""}><span><b>Manter aberto neste aparelho</b><br><span class="suave">Desligado, o app pede a senha toda vez que abrir.</span></span></label><div class="dupla">${bt("trocarSenha", "Trocar a senha", "bt oco")}${bt("trancar", "Trancar agora", "bt oco")}</div>${bt("novoCodigo", "Gerar outro código de recuperação", "bt oco")}
    ${bt("apagarTudo", "Apagar tudo deste aparelho", "linkb alerta")}</section></div>`;
}
const passos = `<ol class="passos"><li>No GitHub, <a href="https://github.com/new" target="_blank" rel="noopener">crie um repositório</a> <b>privado</b>, só para isto. Sugestão de nome: <b>eighth-wonder-cofre</b>.</li><li>Abra <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">criar token</a>. Em <b>Repository access</b>, marque <b>Only select repositories</b> e escolha esse repositório.</li><li>Em <b>Permissions</b>, adicione <b>Contents</b> com <b>Read and write</b>. Gere o token e cole aqui.</li></ol>`;
const formNuvem = (f, t) => `<form class="pilha" data-f="${f}"><h2>${t}</h2><details ${f === "conectar" ? "open" : ""}><summary>Como preparar</summary>${passos}</details><label class="campo">Repositório<input name="repo" required autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="usuario/eighth-wonder-cofre"></label><label class="campo">Token<input name="token" type="password" required autocomplete="off" placeholder="github_pat_…"></label><label class="campo">Senha do app<input name="senha" type="password" required autocomplete="current-password"></label>${f === "entrarNuvem" ? manterHtml : ""}<p class="erro"></p><button class="bt">Conectar</button>${f === "conectar" ? bt("fechar", "Cancelar", "bt oco") : bt("inicio", "Voltar", "bt oco")}</form>`;
const manterHtml = `<label class="marca"><input type="checkbox" name="manter" checked><span><b>Manter aberto neste aparelho</b><br><span class="suave">Mais rápido no dia a dia: quem protege é o bloqueio de tela. Desmarque se outras pessoas usam este aparelho.</span></span></label>`;

function vCategorias() {
  const cs = N.cats(db()), arq = N.lista(db(), "cat").filter(c => c.arq);
  return `<div class="topo"><div class="barra" style="justify-content:flex-start"><a class="icone" style="margin-left:-12px" href="#${ui.rasc ? "plano" : "ajustes"}" aria-label="Voltar">${svg(I.voltar)}</a><h1 style="font-size:22px">Categorias</h1></div></div>
  <div class="corpo pilha estreito"><div>${cs.map((c, i) => `<div class="linha"><span><b>${esc(c.nome)}</b>${c.tipo === "gasto" ? `<small>${[N.JEITOS[N.jeito(c)], esc(dicaDe(c))].filter(Boolean).join(", ")}</small>` : ""}</span><span class="barra">${bt("sobe", "↑", "icone", c.id, `aria-label="Subir ${esc(c.nome)}" ${i ? "" : "disabled hidden"}`)}${bt("editarCat", "Mudar", "linkb", c.id, `aria-label="Mudar ${esc(c.nome)}"`)}</span></div>`).join("")}</div>${bt("editarCat", "Nova categoria", "bt")}
  ${arq.length ? `<details><summary>Arquivadas (${arq.length})</summary>${arq.map(c => `<div class="linha"><b>${esc(c.nome)}</b>${bt("voltarCat", "Usar de novo", "linkb", c.id)}</div>`).join("")}</details>` : ""}</div>`;
}

// ---- primeira vez e tela de senha ---------------------------------------------------------------
const capa = (t, p, corpo) => `<div class="entrada"><div class="topo" style="padding-top:calc(48px + env(safe-area-inset-top));padding-bottom:28px"><h1 class="grande" style="font-size:36px">${t}</h1><p style="margin-top:8px">${p}</p></div><div class="corpo"><div class="estreito pilha">${corpo}</div></div></div>`;
const FASES = {
  novo: () => capa("The Eighth Wonder", "Seus dados ficam embaralhados neste aparelho. Nenhum banco é conectado.", `<form class="pilha" data-f="criar"><h2>Crie sua senha</h2><p>Use pelo menos 10 caracteres. Uma frase curta funciona bem.</p><label class="campo">Senha<input name="senha" type="password" minlength="10" required autocomplete="new-password"></label><label class="campo">Repita a senha<input name="de_novo" type="password" minlength="10" required autocomplete="new-password"></label>${manterHtml}<p class="erro"></p><button class="bt">Começar</button></form>${bt("jaUso", "Já uso em outro aparelho", "linkb")}<br>${bt("restaurar", "Tenho um arquivo de backup", "linkb")}`),
  codigo: () => capa("Guarde este código", "Se você esquecer a senha, só ele abre seus dados. Ninguém consegue recuperar por você.", `<p class="codigo" id="codigo">${ui.codigo}</p>${bt("copiarCodigo", "Copiar", "bt oco")}<p>Anote no papel ou num gerenciador de senhas. Ele não vai aparecer de novo.</p><label class="marca"><input type="checkbox" id="guardei"><b>Já guardei o código em um lugar seguro</b></label>${bt("guardado", "Continuar", "bt", "", "disabled")}`),
  nuvem: () => capa("Entrar neste aparelho", "Use o mesmo repositório e a mesma senha do outro aparelho.", formNuvem("entrarNuvem", "Sua nuvem")),
  trancado: () => capa("The Eighth Wonder", "Digite sua senha para abrir.", `<form class="pilha" data-f="entrar"><label class="campo">Senha ou código de recuperação<input name="senha" type="password" required autocomplete="current-password" autofocus></label>${manterHtml.replace("checked", "")}<p class="erro"></p><button class="bt">Abrir</button></form>`),
};

// ---- rotas e pintura --------------------------------------------------------------------------
const ROTAS = { hoje: vHoje, registrar: vRegistrar, mes: vMes, plano: vPlano, dividas: vDividas, ouro: vOuro, ajustes: vAjustes, categorias: vCategorias, importar: vImportar, previsao: vPrevisao };
const rota = () => { const r = location.hash.slice(1); return !db().inicio && !["dividas", "categorias", "ajustes", "importar"].includes(r) ? "plano" : ROTAS[r] ? r : "hoje"; };
const ir = r => { if (location.hash === "#" + r) pintar(true); else location.hash = r; };
let ultima = "", devendo = false;
function pintar(topo) {
  const foco = document.activeElement, sel = foco && tela.contains(foco) ? foco.id ? "#" + CSS.escape(foco.id) : foco.dataset.a ? `[data-a="${foco.dataset.a}"][data-v="${CSS.escape(foco.dataset.v || "")}"]` : null : null;
  if (fase) { menu.hidden = true; document.body.classList.add("sem-menu"); tela.innerHTML = FASES[fase](); scrollTo(0, 0); return; }
  if (db()["cat-dividas"]?.nome === "Dívidas e parcelas") por({ ...db()["cat-dividas"], nome: "Outras parcelas" }); // nome antigo
  const r = rota(), semMenu = !db().inicio;
  menu.hidden = semMenu; document.body.classList.toggle("sem-menu", semMenu); document.body.classList.toggle("registrando", r === "registrar");
  menu.innerHTML = [["hoje", "Início"], ["mes", "Mês"], ["registrar", "Registrar"], ["dividas", "Parcelas"], ["ouro", "Ouro"]].map(([k, t]) => `<a href="#${k}" class="${k === "registrar" ? "mais" : ""}" ${k === r ? 'aria-current="page"' : ""}>${svg(I[k === "registrar" ? "mais" : k])}${t}</a>`).join("");
  tela.innerHTML = ROTAS[r]();
  if (topo || r !== ultima) scrollTo(0, 0); else if (sel) tela.querySelector(sel)?.focus({ preventScroll: true });
  ultima = r; devendo = false;
}
// Mudança vinda da nuvem não pode apagar o que está sendo digitado.
const pintarComCuidado = () => { if (fase) return; if (tela.contains(document.activeElement) && /INPUT|SELECT/.test(document.activeElement.tagName) && document.activeElement.type !== "checkbox") devendo = true; else pintar(); };
// Pintar entre o apertar e o soltar trocaria o botão de lugar e o toque se perderia: espera o dedo sair.
let apertado = false;
addEventListener("pointerdown", () => { apertado = true; }, true);
for (const t of ["pointerup", "pointercancel"]) addEventListener(t, () => setTimeout(() => { apertado = false; }, 0), true);
const depois = f => setTimeout(() => apertado ? depois(f) : f(), apertado ? 30 : 0);
tela.addEventListener("focusout", () => depois(() => devendo && pintarComCuidado()));
addEventListener("hashchange", () => { fechar(); if (fase) return; const r = rota(); if (r === "registrar") $("#aviso").innerHTML = ""; ui.ordem = null; if (r !== "registrar" && ultima === "registrar") ui.reg = null; if (r === "mes" && ultima !== "registrar") ui.ym = null; if (r !== "importar") { ui.imp = null; ui.impErro = ""; } if (!["plano", "dividas", "categorias", "importar"].includes(r)) { ui.rasc = null; ui.planoYm = null; } pintar(true); });

// ---- ações ------------------------------------------------------------------------------------
const A = {
  fechar, inicio: () => { fase = "novo"; pintar(); }, jaUso: () => { fase = "nuvem"; pintar(); },
  valor: v => { ui.valor = ui.valor === +v ? 0 : +v; pintar(); }, verCat: v => jCat(...v.split("|")), registrarEm: id => { ui.reg = novoReg({ cat: id }); ir("registrar"); }, pagarPlano: jPagarPlano, mudarLimite: jLimite, mover: jMover, verFatura: jFatura, tirarFatura, cartao: jCartao, importar: () => importar(),
  restoImp: () => { const m = ui.imp; for (const x of conferir().novos) if (!m.um[x.id]) { m.um[x.id] = "cat-imprevistos"; m.prov.add(x.id); } pintar(); },
  mesma: v => responder(v, true), outra: v => responder(v, false), mudarMesma: id => { delete ui.imp.mesma[id]; escolher([], ""); pintar(); },
  separarLoja: k => { ui.imp.sep[k] = true; escolher([], ""); pintar(); },
  juntarLoja: k => { const xs = itensDe(k), cs = new Set(xs.map(catImp)); ui.imp.sep[k] = false; escolher(xs.map(x => x.id), cs.size === 1 ? [...cs][0] : ""); pintar(); },
  inteiro: v => { const r = ui.rasc; if (v) paraInteiro(r, "escolha"); else { r.parcial = true; r.virou = null; } guardarRascunho(); pintar(true); },
  fecharDia: d => { if (darOuro("ouro-dia-" + d, N.OURO.dia, d === hoje() ? "Dia fechado" : `Dia ${N.diaMes(d)} fechado`)) { por({ ...db()["ouro-dia-" + d], data: d }); pintar(); } },
  doar: ym => { const p = N.doacoesPendentes(db(), atual()).find(x => x.ym === ym); ui.reg = novoReg({ cat: "cat-doacao", ref: ym, q: String(ym === atual() ? N.aPagar(db(), ym).semDestino : p.falta) }); ir("registrar"); },
  revisar: jRevisar,
  revisado: seg => { const s = N.semana(db(), seg); fechar(); if (db()["ouro-revisao-" + seg]) return; const q = N.OURO.revisao + (s.premio ? N.OURO.semana : 0); por({ id: "ouro-revisao-" + seg, k: "ouro", data: s.dom, q: N.OURO.revisao, motivo: "Semana revisada" }, ...(s.premio ? [{ id: "ouro-semana-" + seg, k: "ouro", data: s.dom, q: N.OURO.semana, motivo: "Diversão no ritmo da semana" }] : [])); pintar(); ganhar(q); },
  tecla: t => { const r = ui.reg ||= novoReg(); r.q = t === "x" ? r.q.slice(0, -1) : (r.q + t).replace(/^0+/, "").slice(0, 9); pintar(); },
  regCat: v => { ui.reg.cat = v; pintar(); }, regMeio: v => { ui.reg.meio = v; pintar(); }, salvar, editar,
  apagarLanc: id => { const l = db()[id], ids = [id, l.parc].filter(Boolean), v = copia(ids); tirar(...ids); ui.reg = null; ir("mes"); avisar("Registro apagado.", v); },
  mes: d => { ui.ym = N.addMes(ui.ym, +d); pintar(true); },
  verPlano: ym => { ui.planoYm = ym; ui.rasc = null; ir("plano"); },
  novaEntrada: () => jEntrada(), entrada: jEntrada, contracheque: jContracheque,
  apagarEntrada: id => { const v = copia([id]); tirar(id); fechar(); mudouEntrada(); pintar(); avisar("Entrada apagada.", () => { v(); mudouEntrada(); }); },
  apagarContracheque: ym => { const v = copia(["cc-" + ym]); tirar("cc-" + ym); fechar(); pintar(); avisar("Contracheque apagado.", v); },
  renda: jRenda, tirarRenda: ym => { tirar("prev-" + ym); fechar(); pintar(); }, mesPrev: n => { const m = N.addMes(ui.prev, +n); if (m <= atual()) return ir("hoje"); ui.prev = m; pintar(true); },
  emPct: v => { ui.pct = !!v; pintar(); },
  passo: v => {
    const [id, s] = v.split("|"), r = ui.rasc, b = contas(r).base, a = r.lim[id] || 0, x = ui.pct ? b && Math.round(a / b * 10000) / 100 : a / 1000, n = Math.max(0, s === "1" ? Math.floor(x) + 1 : Math.ceil(x) - 1); // de 1% em 1%, ou de 10 em 10 reais
    mudarLim(id, ui.pct ? Math.round(b * n / 100) : n * 1000); r.mexeu = true; r.ultimo = id; guardarRascunho(); pintar();
  },
  passoPlano: p => { ui.rasc.passo = p; guardarRascunho(); pintar(true); },
  ressugerir: () => { const r = ui.rasc, antes = { ...r.lim }; r.mexeu = false; pintar(true); r.mexeu = !r.novo; guardarRascunho(); avisar("Sugestão refeita. Confira e salve.", () => { r.lim = antes; r.mexeu = true; guardarRascunho(); }); },
  acertar: () => { const r = ui.rasc; r.lim = N.acertar(db(), r.ym, r.lim, contas(r).falta, r.ultimo); r.mexeu = true; guardarRascunho(); pintar(); },
  cobrir: v => {
    const [id, de] = v.split("|"), ym = atual(), p = N.plano(db(), ym), f = N.fontes(db(), id, ym).find(x => x.c.id === de); if (!f) return pintar();
    const lim = p.limites[de] || 0, doMes = N.jeito(f.c) === "sazonal" ? Math.min(f.valor, lim) : f.valor, pid = N.poteId(ym, de), v1 = copia([p.id, pid]), novo = doMes < f.valor && !db()[pid]; // num sazonal, o que faltar sai do guardado
    por({ ...p, limites: { ...p.limites, [id]: (p.limites[id] || 0) + f.valor, [de]: lim - doMes } }, ...(doMes < f.valor ? [N.resgatar(db(), f.c, ym, f.valor - doMes)] : []));
    pintar(); avisar(`${brl(f.valor)} saíram de ${f.c.nome} para ${cat(id).nome}.`, () => { v1(); if (novo) tirar(pid); });
  },
  confirmarPlano, divida: jDivida, pagar, conta: jConta,
  pularConta: v => { const [ym, id] = v.split("|"), aj = N.ajId(ym, id), volta = db()[aj] ? copia([aj]) : () => tirar(aj); por({ id: aj, k: "ajuste", pula: true, del: undefined }); fechar(); pintar(); avisar(`${db()[id].nome}: fora de ${N.nomeMes(ym)}.`, volta); },
  tirarConta: v => { const [ym, id] = v.split("|"), volta = copia([id]); por({ ...db()[id], fim: N.vivo(db(), N.pgId(ym, id)) ? ym : N.addMes(ym, -1) }); fechar(); pintar(); avisar("Conta tirada da lista.", volta); },
  quitar: id => { const d = db()[id]; por({ ...d, quitada: hoje() }); fechar(); pintar(); if (d.n > 1 && !d.compra) darOuro("ouro-quitar-" + id, N.OURO.quitar, `Quitou ${d.nome}`); pintar(); },
  apagarDivida: id => { const v = copia([id]); tirar(id); fechar(); pintar(); avisar("Parcela apagada.", v); },
  conectar: () => abrir(formNuvem("conectar", "Conectar a nuvem")), sincronizar: () => Y.sincronizar(), desconectar: async () => { await Y.desconectar(); pintar(); },
  backup: async () => { const u = URL.createObjectURL(new Blob([JSON.stringify(await B.pacote())], { type: "application/json" })), a = Object.assign(document.createElement("a"), { href: u, download: `eighth-wonder-${hoje()}.json` }); a.click(); setTimeout(() => URL.revokeObjectURL(u), 9e3); },
  restaurar: () => abrir(`<form class="pilha" data-f="restaurar"><h2>Restaurar backup</h2><p>O backup é somado ao que já está neste aparelho. Em caso de conflito, fica a versão mais nova.</p><label class="campo">Arquivo<input name="arq" type="file" accept=".json,application/json" required></label><label class="campo">Senha ou código de recuperação<input name="senha" type="password" required autocomplete="current-password"></label><p class="erro"></p><button class="bt">Restaurar</button>${bt("fechar", "Cancelar", "bt oco")}</form>`),
  trocarSenha: () => abrir(`<form class="pilha" data-f="trocarSenha"><h2>Trocar a senha</h2><label class="campo">Senha atual ou código de recuperação<input name="atual" type="password" required autocomplete="current-password"></label><label class="campo">Senha nova<input name="nova" type="password" minlength="10" required autocomplete="new-password"></label><label class="campo">Repita a senha nova<input name="de_novo" type="password" minlength="10" required autocomplete="new-password"></label><p class="erro"></p><button class="bt">Trocar</button>${bt("fechar", "Cancelar", "bt oco")}</form>`),
  novoCodigo: () => abrir(`<form class="pilha" data-f="novoCodigo"><h2>Outro código de recuperação</h2><p>O código antigo deixa de valer.</p><label class="campo">Senha<input name="senha" type="password" required autocomplete="current-password"></label><p class="erro"></p><button class="bt">Gerar código</button>${bt("fechar", "Cancelar", "bt oco")}</form>`),
  trancar: async () => { await B.persistir(); await B.manterAberto(false); location.hash = ""; location.reload(); },
  apagarTudo: () => abrir(`<div class="pilha"><h2>Apagar tudo deste aparelho?</h2><p>${D.sync ? "Os dados continuam na nuvem e no outro aparelho." : "<strong>Não há nuvem conectada.</strong> Sem um backup, você perde tudo."}</p>${bt("apagarMesmo", "Apagar", "bt perigo")}${bt("fechar", "Cancelar", "bt")}</div>`),
  apagarMesmo: async () => { await B.apagarTudo(); location.hash = ""; location.reload(); },
  copiarCodigo: async () => { try { await navigator.clipboard.writeText(ui.codigo); avisar("Código copiado."); } catch { avisar("Não consegui copiar. Anote à mão."); } },
  guardado: () => { ui.codigo = null; fase = ""; pintar(true); },
  sobe: id => { const cs = N.cats(db()), i = cs.findIndex(c => c.id === id); [cs[i - 1], cs[i]] = [cs[i], cs[i - 1]]; por(...cs.map((c, ordem) => ({ ...c, ordem })).filter(c => c.ordem !== db()[c.id].ordem)); pintar(); },
  editarCat: id => { const c = db()[id]; abrir(`<form class="pilha" data-f="cat"><h2>${c ? "Mudar categoria" : "Nova categoria"}</h2><input type="hidden" name="id" value="${esc(id)}"><label class="campo">Nome<input name="nome" required maxlength="24" autocomplete="off" value="${esc(c?.nome)}"></label><label class="campo">Legenda, se quiser<input name="dica" maxlength="40" autocomplete="off" value="${esc(c ? dicaDe(c) : "")}"></label>${!c || c.tipo === "gasto" ? `<label class="campo">Como funciona<select name="jeito">${Object.entries(N.JEITOS).map(([k, t]) => `<option value="${k}" ${k === (c ? N.jeito(c) : "mes") ? "selected" : ""}>${t}</option>`).join("")}</select></label><p class="suave">Conta: paga de uma vez, com check. Gasto do mês: quanto usou do planejado. Diversão: quanto resta por dia. Sazonal: não é todo mês, e o que sobra fica guardado para os próximos.</p>` : ""}<p class="erro"></p><button class="bt">Salvar</button>${c && !N.FIXAS.includes(id) ? bt("arquivar", "Arquivar", "bt perigo", id) + `<p class="suave">Ela some das telas, mas os gastos antigos continuam nos meses passados.</p>` : ""}${bt("fechar", "Cancelar", "bt oco")}</form>`); },
  arquivar: id => {
    const pid = N.poteId(atual(), id), novo = !db()[pid], v1 = copia([id, pid]), rs = N.encerrarPote(db(), db()[id], atual()), v = () => { v1(); if (novo && db()[pid]) tirar(pid); };
    por(...rs); por({ ...db()[id], arq: true }); if (ui.rasc) delete ui.rasc.lim[id]; fechar(); pintar(); avisar("Categoria arquivada.", v); },
  voltarCat: id => { por({ ...db()[id], arq: false, ...comecarPote(db()[id], N.jeito(db()[id])) }); pintar(); },
};
document.addEventListener("click", async e => {
  const b = e.target.closest("[data-a]"); if (!b || b.disabled) return;
  try { await A[b.dataset.a]?.(b.dataset.v); } catch (x) { console.error(x); avisar("Algo deu errado: " + x.message); }
});

// Formulários: devolver um texto mostra o erro e mantém a janela aberta.
const F = {
  criar: async f => { if (f.senha !== f.de_novo) return "As duas senhas estão diferentes."; aberto = !!f.manter; ui.codigo = await B.criar(f.senha, aberto); fase = "codigo"; pintar(); },
  entrar: async f => { aberto = !!f.manter; if (!await B.entrar(f.senha, aberto)) return pareceCodigo(f.senha) ? "Este código não abre seus dados." : "Senha errada."; fase = ""; comecar(); },
  entrarNuvem: async f => { await Y.conectar(f.repo, f.token, f.senha, true); aberto = !!f.manter; await B.manterAberto(aberto); fase = ""; pintar(true); },
  conectar: async f => { await Y.conectar(f.repo, f.token, f.senha); fechar(); pintar(); avisar("Nuvem conectada."); Y.agendar(); },
  restaurar: async f => { const eraNovo = !D.k; let p; try { p = JSON.parse(await f.arq.text()); } catch { return "Não consegui ler este arquivo."; } await B.receber(p, f.senha); if (eraNovo) await B.manterAberto(aberto = true); fechar(); fase = ""; pintar(true); avisar("Backup restaurado."); Y.agendar(); },
  trocarSenha: async f => { if (f.nova !== f.de_novo) return "As duas senhas novas estão diferentes."; if (!await B.trocarSenha(f.atual, f.nova)) return "A senha atual está errada."; fechar(); avisar("Senha trocada. Ela vale também no outro aparelho depois de sincronizar."); },
  novoCodigo: async f => { const c = await B.trocarCodigo(f.senha); if (!c) return "Senha errada."; ui.codigo = c; fechar(); fase = "codigo"; pintar(); },
  divida: async f => { const valor = N.lerValor(f.valor), n = Math.round(+f.n); if (!valor) return "Escreva o valor da parcela."; if (!(n >= 1)) return "Escreva quantas parcelas."; por({ ...(db()[f.id] || {}), id: f.id || novoId("d"), k: "divida", nome: f.nome.trim(), valor, n, inicio: f.inicio, cat: f.cat, cartao: !!f.cartao, del: undefined }); fechar(); pintar(); },
  cartao: async f => { const d = Math.round(+f.venc); if (!(d >= 1 && d <= 31)) return "Escreva um dia de 1 a 31."; por(...N.ligarCartao(db(), d)); fechar(); pintar(); avisar("Vencimento salvo."); },
  renda: async f => { const valor = N.lerValor(f.valor); if (!valor) return "Escreva o valor."; por({ id: "prev-" + f.ym, k: "previsao", ym: f.ym, valor, del: undefined }); fechar(); pintar(); },
  mover: async f => {
    const [id, ym] = f.v.split("|"), ls = podeMover(id, ym).filter(l => f["l:" + l.id]), nome = (f.nome || "").trim(), nova = f.para === "+"; if (!ls.length) return "Marque pelo menos uma compra.";
    if (nova && !nome) return "Escreva um nome."; if (nova && N.cats(db()).some(c => c.nome.toLowerCase() === nome.toLowerCase())) return "Já existe uma categoria com esse nome. Escolha na lista.";
    const antes = { ...db() }, para = nova ? novoId("cat") : f.para;
    por(...(nova ? [{ id: para, k: "cat", nome, tipo: "gasto", jeito: "mes", ordem: Math.max(...N.lista(db(), "cat").map(c => c.ordem)) + 1 }] : []), ...ls.flatMap(l => [{ ...l, cat: para }, ...(N.vivo(db(), l.parc) ? [{ ...db()[l.parc], cat: para }] : [])]), ...(f.sempre ? [{ id: Fat.idDesvio(id), k: "desvio", para, del: undefined }] : []));
    aprender(ls.filter(l => l.fat).map(l => l.loja || Fat.chaveLoja(l.desc))); const mudou = Object.keys(db()).filter(x => db()[x] !== antes[x]);
    fechar(); if (ym === atual()) ir("hoje"); else pintar();
    avisar(`${ls.length} ${ls.length === 1 ? "compra passou" : "compras passaram"} para ${cat(para).nome}.`, () => { por(...mudou.filter(x => antes[x]).map(x => ({ ...antes[x] }))); tirar(...mudou.filter(x => !antes[x])); });
  },
  limite: async f => {
    const [id, ym] = f.v.split("|"), p = N.plano(db(), ym), n = N.lerValor(f.valor), dif = n - (p.limites[id] || 0), lim = { ...p.limites, [id]: n }, o = f.outra; if (!dif) { fechar(); return; }
    if (o) { const tem = Math.max(0, (lim[o] || 0) - N.jaUsado(db(), cat(o), ym)); if (dif > tem) return `Em ${cat(o).nome} dá para tirar até ${brl(tem)}.`; lim[o] = (lim[o] || 0) - dif; }
    const v = copia([p.id]); por({ ...p, limites: lim }); fechar(); pintar(); avisar(`${cat(id).nome}: ${brl(n)} no plano.`, v);
  },
  pagarPlano: async f => { const n = N.lerValor(f.valor); if (!n) return "Escreva quanto pagou."; fechar(); pagar(f.v, n); },
  conta: async f => {
    const velho = N.vivo(db(), f.id), valor = N.lerValor(f.valor), t = tipoCat(f.cat), id = f.id || novoId("k"), mes = velho ? f.ym : f.inicio, nome = f.nome.trim(), aj = N.ajId(mes, id), pg = velho && N.vivo(db(), N.pgId(mes, id));
    if (!nome) return "Escreva um nome.";
    if (!valor && t !== "fatura") return t === "doacao" ? "Escreva a porcentagem." : "Escreva o valor.";
    if (t === "doacao") { const outros = N.contasDe(db(), mes).filter(c => c.cat === f.cat && c.id !== id).reduce((n, c) => n + N.valorConta(db(), c, mes), 0); if (outros + valor > 10000) return outros ? `As outras já somam ${reais(outros)}%. Aqui cabe até ${reais(10000 - outros)}%.` : "O máximo é 100%."; }
    if (pg && tipoCat(velho.cat) !== t) return "Desmarque o pagamento antes de mudar para esta categoria.";
    const so = velho && f.vale === "so";
    if (!so && db()[aj]) tirar(aj);
    por({ ...velho, id, k: "conta", nome, cat: f.cat, valor: so ? velho.valor : valor, inicio: velho?.inicio || f.inicio, fim: velho ? velho.fim : f.repete === "nao" ? f.inicio : undefined, del: undefined },
      ...(so && valor !== N.valorConta(db(), velho, mes) ? [{ id: aj, k: "ajuste", valor, del: undefined }] : []),
      ...(pg?.k === "lanc" ? [{ ...pg, desc: nome, cat: f.cat, valor: t === "doacao" ? pg.valor : valor }] : []));
    if (!velho && f.inicio > atual()) ui.verProx = f.inicio === N.addMes(atual(), 1);
    fechar(); pintar(); avisar(velho ? "Conta salva." : f.inicio > atual() ? `Conta salva. Começa em ${N.nomeMes(f.inicio)}.` : ui.rasc ? "Conta adicionada." : "Conta na lista. Marque quando pagar.");
  },
  entrada: async f => {
    const valor = N.lerValor(f.valor); if (!valor) return "Escreva o valor.";
    const id = f.id || novoId("e"); por({ id, k: "entrada", tipo: f.tipo, nome: f.nome.trim(), valor, data: f.data, doa: !!f.doa, del: undefined });
    const ym = N.cicloDe(f.data), p = N.plano(db(), ym), soma = N.somaNoPlano(p, db()[id]);
    mudouEntrada(); fechar(); pintar();
    avisar(f.id ? "Entrada salva." : ym !== atual() ? `Entrada anotada em ${N.nomeMes(ym)}.` : !p ? "Entrada anotada." : soma ? "Entrada registrada. Dê um destino a ela no plano." : `Entrada anotada. Já estava no que restava em ${N.diaMes(p.desde)}, então só entra na conta da doação.`);
  },
  contracheque: async f => {
    const { bruto, vale, ir, prev, outros } = lerCc(f), descontos = ir + prev + outros, r = ui.rasc?.ym === f.ym ? ui.rasc : null; if (!bruto) return "Escreva o valor bruto."; if (descontos > bruto + vale) return "Os descontos estão maiores que o bruto. Confira os valores.";
    por({ id: "cc-" + f.ym, k: "contracheque", ym: f.ym, bruto, vale, descontos, ir, prev, del: undefined });
    if (r) { r.sal = bruto + vale - descontos; mudouEntrada(); }
    fechar(); pintar(); avisar(r ? "Salário calculado pelo contracheque." : "Contracheque salvo.");
  },
  // Sem mexer na legenda, a de fábrica some quando o nome muda.
  cat: async f => { const nome = f.nome.trim(); if (!nome) return "Escreva um nome."; if (N.cats(db()).some(c => c.id !== f.id && c.nome.toLowerCase() === nome.toLowerCase())) return "Já existe uma categoria com esse nome."; const gr = f.jeito ? { jeito: f.jeito, grupo: undefined } : {}, dica = f.dica.trim(); if (dica !== (f.id ? dicaDe(db()[f.id]) : "")) gr.dica = dica; const id = f.id || novoId("cat"), velha = db()[f.id]; if (velha && f.jeito && f.jeito !== "sazonal" && N.jeito(velha) === "sazonal") por(...N.encerrarPote(db(), velha, atual())); Object.assign(gr, comecarPote(velha, f.jeito)); por(f.id ? { ...db()[f.id], nome, ...gr } : { id, k: "cat", nome, tipo: "gasto", ...gr, ordem: Math.max(...N.lista(db(), "cat").map(c => c.ordem)) + 1 }); if (!f.id && ui.imp?.espera) { escolher(ui.imp.espera, id); ui.imp.espera = null; } fechar(); pintar(); },
};
document.addEventListener("submit", async e => {
  e.preventDefault(); const el = e.target, b = el.querySelector("button.bt:not([type=button])"), er = el.querySelector(".erro"), t = b.textContent;
  if (b.disabled) return; b.disabled = true; b.textContent = "Um instante…"; er.textContent = "";
  let m; try { m = await F[el.dataset.f](Object.fromEntries(new FormData(el))); } catch (x) { m = x.message; if (!x.nosso && !x.senha) console.error(x); }
  if (el.isConnected) { b.disabled = false; b.textContent = t; if (m) er.textContent = m; }
});
document.addEventListener("input", e => {
  const t = e.target;
  if (t.id === "outro") { ui.valor = N.lerValor(t.value); $("#veredito").innerHTML = vereditoHtml(); document.querySelectorAll('[data-a="valor"]').forEach(b => b.setAttribute("aria-pressed", +b.dataset.v === ui.valor)); }
  if (t.id === "reg-desc") ui.reg.desc = t.value;
  if (t.form?.dataset.f === "mover" && t.name === "para") $("#mover-nome").hidden = t.value !== "+";
  if (t.form?.dataset.f === "contracheque") $("#cc-liquido").innerHTML = liquidoHtml(lerCc(Object.fromEntries(new FormData(t.form))));
  if (ui.rasc && t.dataset.lim) { ui.rasc.mexeu = true; ui.rasc.ultimo = t.dataset.lim; ui.rasc.lim[t.dataset.lim] = lerPlano(t.value); totaisPlano(); }
  if (ui.rasc && (t.id === "p-sal" || t.id === "p-disp")) { const v = N.lerValor(t.value), sal = t.id === "p-sal"; ui.rasc[sal ? "sal" : "disp"] = v; if (!sal) ui.rasc.dispOk = /\d/.test(t.value); $("#continuar").disabled = sal ? !v : !ui.rasc.dispOk; }
  if (t.id === "guardei") $('[data-a="guardado"]').disabled = !t.checked;
});
document.addEventListener("change", async e => {
  const t = e.target, r = ui.rasc;
  if (t.id === "reg-n") { ui.reg.n = +t.value; pintar(); }
  else if (t.id === "reg-ref") { ui.reg.ref = t.value; pintar(); }
  else if (t.id === "reg-data") { ui.reg.data = t.value && t.value <= hoje() ? t.value : hoje(); ui.reg.auto = !t.value || t.value === hoje(); pintar(); }
  else if (t.id === "p-sal" || t.id === "p-disp") { const v = N.lerValor(t.value); if (v || t.id === "p-sal") t.value = v ? reais(v) : ""; if (r.mexeu) subirDoacao(r); guardarRascunho(); }
  else if (t.dataset.lim) { const id = t.dataset.lim, piso = id === "cat-doacao" ? contas(r).piso : 0, v = lerPlano(t.value); if (v < piso) avisar(`A doação não pode ficar abaixo de ${brl(piso)}.`); mudarLim(id, v); t.value = campoPlano(r.lim[id], contas(r).base); totaisPlano(); guardarRascunho(); }
  else if (t.name === "cat" && t.form?.dataset.f === "conta") { const k = tipoCat(t.value); t.form.querySelector(".rotulo").textContent = rotuloValor(k); t.form.querySelector(".ajuda").textContent = AJUDA[k]; t.form.valor.placeholder = k === "doacao" ? "50" : "0,00"; }
  else if (t.id === "imp-arq") await abrirFatura(t.files[0]);
  else if (t.id === "imp-venc") { if (t.value) ui.imp.venc = t.value; pintar(); }
  else if (t.dataset.sobra) { ui.imp.sobra[t.dataset.sobra] = t.value; escolher([], ""); }
  else if (t.id === "imp-manual") ui.imp.tirar = t.checked;
  else if (t.dataset.loja || t.dataset.item) {
    const ids = t.dataset.item ? [t.dataset.item] : itensDe(t.dataset.loja).map(x => x.id); ui.imp.espera = null;
    if (t.value === "+") { t.value = ui.imp.um[ids[0]] || ""; ui.imp.espera = ids; return A.editarCat(""); }
    escolher(ids, t.value); $("#imp-fim").innerHTML = fimImportar(); const b = $('[data-a="restoImp"]'); if (b) b.hidden = !lojasSemCat(); }
  else if (t.id === "manter") { aberto = t.checked; await B.manterAberto(aberto); }
});
tela.addEventListener("toggle", e => { if (e.target.id === "prox-pg") ui.verProx = e.target.open; }, true);
// select() num campo já deixado roubaria o foco do seguinte.
document.addEventListener("focusin", e => { if (e.target.dataset?.lim || e.target.id === "outro") setTimeout(() => document.activeElement === e.target && e.target.select?.(), 0); });
document.addEventListener("keydown", e => { if (e.key === "Enter" && /^p-(sal|disp)$/.test(e.target.id)) { e.target.blur(); $("#continuar")?.click(); } });
document.addEventListener("keydown", e => {
  if (fase || rota() !== "registrar" || janela.open || e.ctrlKey || e.metaKey || e.altKey || /INPUT|SELECT/.test(e.target.tagName)) return;
  if (/^\d$/.test(e.key)) A.tecla(e.key); else if (e.key === "Backspace") { e.preventDefault(); A.tecla("x"); } else if (e.key === "Enter" && e.target.tagName !== "BUTTON" && e.target.tagName !== "A") salvar();
});

// ---- partida ----------------------------------------------------------------------------------
B.aoMudar(() => Y.agendar());
Y.aoSincronizar(() => pintarComCuidado());
function voltou() { if (document.visibilityState !== "visible") { if (!fase && D.k) guardarRascunho(); if (D.sync) Y.sincronizar(); return; } if (fase || !D.k) return; if (hoje() !== dia) { dia = hoje(); pintarComCuidado(); } Y.sincronizar(); }
document.addEventListener("visibilitychange", voltou);
addEventListener("online", () => Y.sincronizar());
setInterval(() => { if (document.visibilityState === "visible") voltou(); }, 3e5);
function comecar() { pintar(true); Y.sincronizar(); }

(async () => {
  try {
    const e = await B.estado(); aberto = e === "aberto";
    fase = e === "aberto" ? "" : e; if (fase) pintar(); else comecar();
  } catch (x) { console.error(x); tela.innerHTML = `<p class="espera">Não consegui abrir os dados neste navegador. Se estiver em janela anônima, use uma janela normal.</p>`; }
  if ("serviceWorker" in navigator) {
    const tinha = !!navigator.serviceWorker.controller; let ja = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => { if (!tinha || ja) return; ja = true; const livre = () => document.visibilityState === "hidden" && !janela.open && location.reload(); document.addEventListener("visibilitychange", livre); avisar("Há uma versão nova. Ela entra quando você reabrir o app."); });
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
})();
