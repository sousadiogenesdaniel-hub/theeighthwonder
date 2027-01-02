// Telas. Cada tela devolve HTML; cliques passam por data-a (nome da ação) e data-v (valor).
import * as N from "./nucleo.js";
import * as B from "./dados.js";
import * as Y from "./sync.js";
import * as Fat from "./fatura.js";
import * as V1 from "./antigo.js";
import { pareceCodigo } from "./cripto.js";

const { D, por, tirar, novoId } = B, { reais } = N;
// Modo oculto: todo valor mostrado passa por brl, então basta trocar aqui. A escolha fica guardada só neste aparelho.
let oculto = false; try { oculto = localStorage.getItem("eighth-oculto") === "1"; } catch { /* sem armazenamento local: começa à vista */ }
const brl = v => oculto ? "R$\u00a0••••" : N.brl(v);
const $ = s => document.querySelector(s), tela = $("#tela"), menu = $("#menu"), janela = $("#janela");
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");
const hoje = () => N.iso(new Date()), atual = () => hoje().slice(0, 7);
const db = () => D.db, vivo = id => N.vivo(db(), id);
const ui = { ym: atual(), banco: "nu", tipo: "", fym: "", imp: null, impErro: "", abertos: new Set(["notas"]), aym: "", aj: null, pym: "", volta: "faturas", codigo: null };
let dia = hoje(), fase = "", aberto = false;

// ---- pedaços ----------------------------------------------------------------------------------
const svg = d => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
const I = { contas: "M4 6l1.5 1.5L8 5M4 12l1.5 1.5L8 11M4 18l1.5 1.5L8 17M12 6h8M12 12h8M12 18h8", receitas: "M12 4v11M7 10l5 5 5-5M5 20h14", dividas: "M5 20V6M10 20v-9M15 20v-6M20 20v-3", faturas: "M3 6h18v12H3zM3 10h18M7 15h4", ajustes: "M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4", previsao: "M4 17l5-5 4 3 7-8M15 7h5v5", olho: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 100 6 3 3 0 000-6z", fechado: "M4 4l16 16M10 5.3A9 9 0 0112 5c6 0 10 7 10 7a17 17 0 01-3 3.7M6.5 6.8A16 16 0 002 12s4 7 10 7a9 9 0 004.5-1.3M9.9 9.9a3 3 0 004.2 4.2", voltar: "M15 5l-7 7 7 7", frente: "M9 5l7 7-7 7", check: "M5 12l5 5 9-10", x: "M6 6l12 12M18 6L6 18" };
const bt = (a, t, c = "", v = "", o = "") => `<button type="button" class="${c}" data-a="${a}" data-v="${esc(v)}" ${o}>${t}</button>`;
const maiuscula = t => t[0].toUpperCase() + t.slice(1), plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const porCento = x => (x * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + "%";
const opcoes = (ps, v) => ps.map(([k, t]) => `<option value="${esc(k)}" ${k === v ? "selected" : ""}>${esc(t)}</option>`).join("");
const cancelar = bt("fechar", "Cancelar", "bt oco");
const total = v => `<div class="grande total ${brl(v).length > 12 ? "longo" : ""}">${brl(v)}</div>`;
// Setas de mês, iguais em Contas e Receitas: as duas telas andam juntas.
const topoMes = () => `<div class="barra">${bt("mes", svg(I.voltar), "icone", -1, 'aria-label="Mês anterior" style="margin-left:-12px"')}<h1 style="font-size:20px">${maiuscula(N.mesAno(ui.ym))}</h1><span class="barra" style="gap:0;margin-right:-12px">${bt("mes", svg(I.frente), "icone", 1, 'aria-label="Próximo mês"')}<a class="icone" href="#ajustes" aria-label="Ajustes">${svg(I.ajustes)}</a></span></div>${ui.ym === atual() ? "" : bt("mes", `Voltar para ${N.nomeMes(atual())}`, "linkb", 0)}`;
const olho = () => bt("olho", svg(oculto ? I.fechado : I.olho), "icone olho", "", `aria-pressed="${oculto}" aria-label="${oculto ? "Mostrar os valores" : "Ocultar os valores"}"`);
const rotulo = t => `<div class="rot"><p class="rotulo">${t}</p>${olho()}</div>`;
const topoSimples = (t, volta) => `<div class="barra" style="justify-content:flex-start"><a class="icone" style="margin-left:-12px" href="#${volta}" aria-label="Voltar">${svg(I.voltar)}</a><h1 style="font-size:22px">${t}</h1></div>`;

let some;
function avisar(msg, desfazer) {
  const a = $("#aviso"); clearTimeout(some);
  a.innerHTML = `<div><span>${esc(msg)}</span>${desfazer ? `<button type="button">Desfazer</button>` : ""}</div>`;
  if (desfazer) a.querySelector("button").onclick = () => { a.innerHTML = ""; desfazer(); pintar(); };
  some = setTimeout(() => { a.innerHTML = ""; }, desfazer ? 7000 : 4000);
}
const copia = ids => { const v = ids.filter(id => db()[id]).map(id => ({ ...db()[id] })), novos = ids.filter(id => !db()[id]); return () => { por(...v); tirar(...novos); }; };
function abrir(html) { janela.innerHTML = html; if (!janela.open) janela.showModal(); }
const fechar = () => janela.open && janela.close();
janela.addEventListener("click", e => e.target === janela && fechar());

// ---- contas e outros ----------------------------------------------------------------------------
const CORES = { investimento: "#f5b81f", doacao: "#c9b8f0", outro: "#8f9f97", contas: "#ee7a63", falta: "#8fd0ee", depois: "#dcee9c" };
const GRUPOS = [["investimento", "Investimentos"], ["doacao", "Doações"], ["outro", "Outros"]];
// Investimentos, doações e outros, um por um, só os que existem no mês.
const porDestino = ls => GRUPOS.map(([k, t]) => [t, ls.filter(x => x.destino === k), CORES[k]]).filter(g => g[1].length);
// O resumo do placar. A porcentagem é sobre o que entra; sem receita, não há sobre o que calcular.
const legendaHtml = (partes, entra) => `<div class="legenda ${entra ? "com-pct" : ""}">${partes.map(([t, v, c]) => `<div><i style="background:${c}"></i><span>${t}</span><strong>${brl(v)}</strong>${entra ? `<small>${porCento(v / entra)}</small>` : ""}</div>`).join("")}</div>`;
// O quanto vai para investimento fica sempre à vista no topo, com ou sem check.
function investeHtml(outros, entra, previsto) {
  const ls = outros.filter(x => x.destino === "investimento"), v = N.soma(ls, x => x.valor), feito = N.soma(ls.filter(x => x.pago), x => x.valor);
  const diz = [!v ? "nada separado neste mês" : previsto && !feito ? "" : feito === v ? "já investido" : feito ? `${brl(feito)} já investidos` : "ainda sem check", v && entra ? `${porCento(v / entra)} do que ${previsto ? "deve entrar" : "entrou"}` : ""].filter(Boolean).join(", ");
  return `<div class="investe"><i></i><span><b>Investimentos</b><small>${diz}</small></span><strong>${brl(v)}</strong></div>`;
}
function sub(x) {
  if (x.quitada) return "quitada";
  const fat = x.sep && x.bruto ? `${x.aprox ? "cerca de" : "fatura de"} ${brl(x.bruto)}, menos ${brl(x.sep)} em parcelas separadas` : "";
  const pagou = x.pago ? `${x.k === "debito" || x.lista === "contas" ? "paga" : "feito"}${x.em ? ` em ${N.diaMes(x.em)}` : ""}` : "", parc = x.k === "debito" ? x.n === 1 ? "pagamento único" : x.parc === x.n ? `última parcela, ${x.n} de ${x.n}` : `parcela ${x.parc} de ${x.n}` : "";
  return [parc, x.cartao ? "no cartão" : "", fat, x.anotado ? `${brl(x.anotado)} já anotados` : "", pagou || (x.real ? "valor da fatura que chegou" : x.limites ? x.previsto != null ? "já passou dos limites" : "soma das parcelas e dos limites" : x.previsto != null ? "já passou do previsto, pelas compras anotadas" : x.aprox ? x.valor || x.sep ? x.pelaFatura ? "estimativa pela última fatura" : "varia: este foi o último valor" : "varia: toque para pôr o valor" : x.tipo === "variavel" ? "varia" : x.tipo === "unica" ? "só neste mês" : parc ? "" : "todo mês")].filter(Boolean).join(", ");
}
const linhaPg = x => `<div class="linha pg ${x.pago ? "feito" : ""}">${bt("marcar", `<i>${x.pago ? svg(I.check) : ""}</i>`, "check", x.id, `role="checkbox" aria-checked="${x.pago}" aria-label="${esc(x.nome)}, ${brl(x.valor)}"`)}${bt("mudar", `<b>${esc(x.nome)}</b><small>${sub(x)}</small>`, "pg-nome", x.id)}<strong>${x.aprox ? x.valor ? `<span class="aprox">≈ ${brl(x.valor)}</span>` : "" : brl(x.valor)}</strong></div>`;
function outrosHtml(ls) { // uma lista só, separada pelo que cada um é
  const gs = porDestino(ls);
  return `<section class="outros">${gs.length ? gs.map(([t, l]) => { const falta = l.filter(x => !x.pago); return `<div><h2>${t}</h2><p class="suave">${falta.length ? `${l.length - falta.length} de ${l.length} ${t === "Doações" ? "feitas" : "feitos"}. ${falta.length === 1 ? "Falta" : "Faltam"} ${brl(N.soma(falta, x => x.valor))}.` : "Tudo feito."}</p>${l.map(x => linhaPg({ ...x, lista: "outros" })).join("")}</div>`; }).join("") : '<h2>Investimentos e doações</h2><p class="suave">Cadastre aqui o que você separa todo mês e marque quando fizer.</p>'}${bt("novoItem", "Adicionar investimento ou doação", "bt oco", "outros", 'style="margin-top:14px"')}</section>`;
}
function listaHtml(qual, titulo, vazio, add, fora = []) {
  const tudo = N.linhas(db(), ui.ym, qual).filter(x => !fora.includes(x.id)).map(x => ({ ...x, lista: qual })), ls = tudo.filter(x => !x.avulso), soltas = tudo.filter(x => x.avulso).sort((a, b) => a.em < b.em ? 1 : -1), falta = ls.filter(x => !x.pago);
  return `<section><h2>${titulo}</h2><p class="suave" aria-live="polite">${!ls.length ? vazio : falta.length ? `${ls.length - falta.length} de ${ls.length} ${qual === "contas" ? "pagas" : "feitos"}. ${falta.length === 1 ? "Falta" : "Faltam"} ${brl(N.soma(falta, x => x.valor))}.` : qual === "contas" ? "Tudo pago." : "Tudo feito."}</p>${ls.map(linhaPg).join("")}${soltas.length ? abre("pix", `<span><b>Compras no Pix e débito</b><small>${plural(soltas.length, "compra", "compras")}</small></span><strong>${brl(N.soma(soltas, x => x.valor))}</strong>`, () => soltas.map(x => linhaNota({ ...x, data: x.em })).join("")) : ""}${bt("novoItem", add, "bt oco", qual, 'style="margin-top:14px"')}</section>`;
}

// ---- cartão por categoria -----------------------------------------------------------------------
// Em Contas a fatura vira categorias. O mês atual mostra também a fatura que está recebendo compras, que só se paga depois (sem l, a linha do check).
function cartoesDe(ym) {
  const ls = N.linhas(db(), ym, "contas");
  return Object.keys(Fat.BANCOS).flatMap(b => {
    const cfg = vivo("fecha-" + b), m = cfg && N.faturaDe(db(), b, hoje()), o = N.orcamento(db(), b, ym), l = ls.find(x => x.id === N.contaDaFatura(db(), b)?.id && N.bancoDe(db(), db()[x.id]) === b), r = [];
    if (m && ym === atual() && m !== ym) r.push({ b, ym: m, o: N.orcamento(db(), b, m) });
    if (l && (o.ativo || o.fechada || m === ym)) r.push({ b, ym, o, l, aberta: m === ym }); return r;
  });
}
function grupoHtml(g, o, chave, encerrou) {
  const passou = g.limite != null && g.gasto > g.limite, perto = !passou && g.limite > 0 && g.gasto >= g.limite * .85, resta = g.limite - g.gasto;
  const diz = g.limite == null ? plural(g.itens.length, "compra", "compras") : passou ? `Passou ${brl(-resta)}` : encerrou ? `Ficou ${brl(resta)} abaixo do limite` : perto ? `Quase no limite: ${resta ? `restam ${brl(resta)}` : "não cabe mais nada"}` : `Restam ${brl(resta)}`;
  return abre(chave + g.id, `<span class="cat"><span class="barra"><b>${esc(g.nome)}</b><strong>${brl(g.gasto)}${g.limite == null ? "" : ` <small>de ${brl(g.limite)}</small>`}</strong></span><span class="trilho"><i class="${passou ? "passou" : perto ? "perto" : ""}" style="width:${g.limite == null ? Math.max(0, g.gasto / Math.max(1, o.gasto) * 100) : passou ? 100 : g.limite ? Math.max(0, g.gasto / g.limite * 100) : 0}%"></i></span><small class="${passou ? "alerta" : ""}">${diz}</small></span>`,
    () => g.itens.length ? [...g.itens].sort((a, b) => a.data < b.data ? 1 : -1).map(x => x.k === "nota" ? linhaNota(x) : `<div class="linha"><span><b>${esc(x.nome)}</b><small>${N.diaMes(x.data)}</small></span><strong>${brl(x.valor)}</strong></div>`).join("") : '<p class="suave linha">Nenhuma compra ainda.</p>');
}
function cartaoSecao({ b, ym, o, l, aberta }) {
  const mes = N.nomeMes(ym), nome = `Cartão${b === "nu" ? "" : " do BB"}`, c = N.ciclo(db(), b, ym), de = N.ciclo(db(), b, N.addMes(ym, -1)).fecha, sep = l?.sep || N.linhas(db(), ym, "contas").find(x => x.id === N.contaDaFatura(db(), b)?.id)?.sep || 0, corre = !l || aberta, encerrou = o.fechada || vivo("fecha-" + b) && hoje() >= c.fecha, chave = `c|${b}${ym}|`;
  return `<section class="cartoes"><h2>${nome}, para pagar em ${mes}</h2><p class="suave">${corre ? `Compras de ${N.diaMes(de)} a ${N.diaMes(N.addDias(c.fecha, -1))}. ` : ""}${o.ativo ? o.gasto > o.plano ? `Passou ${brl(o.gasto - o.plano)} do total.` : `${brl(o.gasto)} de ${brl(o.plano)}.` : o.fechada ? `A fatura deu ${brl(o.gasto)}.` : ""}${encerrou && !o.fechada ? ` Esta fatura já fechou. <a href="#faturas">Importe em Faturas</a> para ver o valor certo.` : ""}</p>
    ${o.ativo || o.fechada || o.gasto ? o.grupos.map(g => grupoHtml(g, o, chave, encerrou)).join("") + (o.parcelas ? `<div class="linha"><span><b>Parcelas</b><small>de compras anteriores, valor certo${sep ? `. ${brl(sep)} têm check próprio` : ""}</small></span><strong>${brl(o.parcelas)}</strong></div>` : "") : ""}
    ${!o.ativo && !o.fechada ? `<div class="cartao" style="margin-top:12px"><p><b>Ponha um limite em cada categoria</b></p><p class="suave">Aí você vê onde está gastando e onde parar. O app sugere pelos gastos da última fatura.</p>${bt("limites", "Definir limites", "bt", `${b}|${ym}`)}</div>` : ""}
    ${l ? linhaPg({ ...l, lista: "contas", nome: "Pagar a fatura" }) : ""}
    <div class="acoes">${o.ativo ? bt("limites", "Mudar limites", "linkb", `${b}|${ym}`) : ""}${corre && vivo("fecha-" + b) ? bt("conferir", "Conferir com o banco", "linkb", b) : ""}</div></section>`;
}
// A última fatura fechada antes de um mês, sem as parcelas antigas: é a base para sugerir limites.
function baseLimites(b, ym) { const m = N.lista(db(), "compra").filter(c => c.banco === b && c.tipo === "cartao" && c.ym < ym && N.fechada(db(), b, c.ym)).reduce((a, c) => c.ym > a ? c.ym : a, ""), g = new Map(); if (m) for (const x of Fat.compras(db(), b, "cartao", m)) if (!(x.parc?.k > 1)) { const k = Fat.grupoDe(db(), x); g.set(k, (g.get(k) || 0) + x.valor); } return { m, g }; }
function jLimites(b, ym) {
  const lim = N.limites(db(), b, ym), { m, g } = baseLimites(b, ym), cheio = v => Math.ceil(v / 1000) * 1000, mais = [...g].filter(([k, v]) => k && v > 0).sort((a, b) => b[1] - a[1]), top = new Map(mais.slice(0, 5)), resto = N.soma([...g].filter(([k, v]) => !top.has(k) && v > 0), x => x[1]);
  const val = id => lim.size ? lim.get(id) : id ? top.has(id) ? cheio(top.get(id)) : null : cheio(resto), gs = [...N.grupos(db())].sort((a, b) => (val(b.id) ?? -1) - (val(a.id) ?? -1)), mes = N.nomeMes(ym);
  const campo = (id, nome) => `<label class="linha aj"><span><b>${esc(nome)}</b>${m ? `<small>${g.get(id) > 0 ? `${brl(g.get(id))} em ${N.nomeMes(m)}` : `nada em ${N.nomeMes(m)}`}</small>` : ""}</span><input name="l|${esc(id)}" inputmode="decimal" autocomplete="off" aria-label="${esc(nome)}" placeholder="sem limite" value="${val(id) == null ? "" : reais(val(id))}"></label>`;
  abrir(`<form class="pilha" data-f="limites"><h2>Limites do cartão em ${mes}</h2><input type="hidden" name="banco" value="${b}"><input type="hidden" name="ym" value="${ym}"><p class="suave">${!lim.size && m ? `Sugeri pelo que você gastou na fatura de ${N.nomeMes(m)}. Mude à vontade. ` : ""}Deixe vazio o que não precisa de limite próprio: ele conta em Outros.</p><div>${gs.map(x => campo(x.id, x.nome)).join("")}${campo("", "Outros")}</div>
    <p id="lim-total" class="cartao"></p>${lim.size ? `<label class="campo">Os limites novos valem<select name="vale">${opcoes([["frente", `De ${mes} em diante`], ["so", `Só em ${mes}`]], "frente")}</select></label>` : ""}<p class="suave">Falta alguma? <a href="#categorias">Crie em Categorias</a>.</p><p class="erro"></p><button class="bt">Salvar limites</button>${lim.size ? bt("semLimites", "Tirar os limites", "bt perigo", `${b}|${ym}`) : ""}${cancelar}</form>`);
  somaLimites(janela.querySelector("form"));
}
function somaLimites(form) { const f = Object.fromEntries(new FormData(form)), p = N.orcamento(db(), f.banco, f.ym).parcelas, v = N.soma(Object.entries(f).filter(([k]) => k.startsWith("l|")), x => N.lerValor(x[1])); $("#lim-total").innerHTML = `${p ? `Limites ${brl(v)} e parcelas ${brl(p)}. ` : ""}A fatura deve dar até <strong>${brl(v + p)}</strong>.`; }
// A conferência da semana: o total que o banco mostra agora contra o que o app sabe.
function jConferir(b) {
  const a = N.fatura(db(), b, N.faturaDe(db(), b, hoje()));
  abrir(`<form class="pilha" data-f="conferir"><h2>Conferir com o banco</h2><input type="hidden" name="banco" value="${b}"><p>Abra o app do ${Fat.BANCOS[b]} e veja o total da fatura aberta, para pagar em ${N.nomeMes(a.ym)}. Aqui está ${brl(a.base + a.anotado)}, com as parcelas.</p><label class="campo">Total no banco<input name="valor" required inputmode="decimal" autocomplete="off" placeholder="0,00"></label><p id="conf-diz" class="cartao" aria-live="polite" hidden></p><p class="erro"></p><button class="bt">Anotar a diferença</button>${cancelar}</form>`);
  dizConferir(janela.querySelector("form"));
}
function dizConferir(form) {
  const f = Object.fromEntries(new FormData(form)), a = N.fatura(db(), f.banco, N.faturaDe(db(), f.banco, hoje())), v = N.lerValor(f.valor), d = v - a.base - a.anotado, e = $("#conf-diz"); e.hidden = !v; form.querySelector("button.bt").hidden = !v || d <= 0;
  e.innerHTML = !d ? "<b>Bateu!</b> Está tudo anotado." : d > 0 ? `<b>Faltam ${brl(d)} para anotar.</b> Se lembrar das compras, anote uma a uma. Se não, anote só a diferença: ela vai para Outros até a fatura chegar.` : `<b>Aqui há ${brl(-d)} a mais que no banco.</b> Pode ser uma compra que ainda não apareceu lá, ou um valor anotado errado.`;
}
// Na aba Faturas, depois de importar: limite, anotado e o que veio de verdade.
function compararHtml(b, ym) {
  const c = N.comparar(db(), b, ym); if (!c.ativo && !c.notou) return "";
  return `<section><h2>Comparar com o que anotei</h2><p class="suave">Sem as parcelas de compras anteriores${c.parcelas ? `, que deram ${brl(c.parcelas)}` : ""}.</p>${c.grupos.filter(g => g.gasto || g.anotado || g.limite).map(g => `<div class="linha"><span><b>${esc(g.nome)}</b><small class="${g.limite != null && g.gasto > g.limite ? "alerta" : ""}">${[g.limite == null ? "" : `limite ${brl(g.limite)}`, `anotei ${brl(g.anotado)}`, g.limite != null && g.gasto > g.limite ? `passou ${brl(g.gasto - g.limite)}` : ""].filter(Boolean).join(", ")}</small></span><strong>${brl(g.gasto)}</strong></div>`).join("")}
    ${c.notou && c.esquecidas.length ? abre("esq|" + ym, `<span><b>Não anotadas</b><small>${plural(c.esquecidas.length, "compra", "compras")}</small></span><strong>${brl(N.soma(c.esquecidas, x => x.valor))}</strong>`, () => c.esquecidas.map(x => `<div class="linha"><span><b>${esc(x.nome)}</b><small>${N.diaMes(x.data)}</small></span><strong>${brl(x.valor)}</strong></div>`).join("")) : ""}</section>`;
}

// O que já foi anotado no cartão, à vista no topo de Contas e da Previsão. Toque leva à lista das compras.
function cartaoHtml(ym) {
  return Object.keys(Fat.BANCOS).filter(b => vivo("fecha-" + b)).map(b => {
    const aberta = N.faturaDe(db(), b, hoje()), m = ym === atual() ? aberta : ym, a = N.fatura(db(), b, m), v = a.anotado + (a.importada ? a.base : 0); if (!v && (m !== aberta || b !== "nu")) return "";
    return bt("verAberta", `<i style="background:${CORES.falta}"></i><span><b>${a.importada ? "Gasto" : "Anotado"} no cartão${b === "nu" ? "" : " do BB"}</b><small>para pagar em ${N.nomeMes(m)}. ${esc(quantoCabe(a, b))}</small></span><strong>${brl(v)}</strong>`, "investe", b);
  }).join("");
}

// ---- anotar compra ------------------------------------------------------------------------------
const linhaNota = n => bt("nota", `<span><b>${esc(n.nome || "Compra")}</b><small>${N.diaMes(n.data)}${(g => g ? `, ${esc(db()[g].nome)}` : "")(n.k === "nota" ? Fat.grupoDe(db(), n) || (n.nome ? Fat.categoria(db(), n.nome) : "") : "")}</small></span><strong>${brl(n.valor)}</strong>`, "linha", n.id);
const MODOS = [["nu", "Cartão Nubank"], ["pix", "Pix, débito ou dinheiro"], ["bb", "Cartão do Banco do Brasil"]];
const camposFecha = (c, v) => `<div class="dupla fim"><label class="campo">Vence no dia<input name="vence" inputmode="numeric" autocomplete="off" value="${c?.vence ?? v ?? ""}"></label><label class="campo">Fecha quantos dias antes<input name="antes" inputmode="numeric" autocomplete="off" value="${c?.antes ?? 7}"></label></div>`;
// O dia em que a pessoa costuma pagar a fatura serve de sugestão para o vencimento.
const diaPago = banco => { const c = N.contaDaFatura(db(), banco), f = c && N.lista(db(), "feito").filter(f => f.item === c.id && f.data).sort((a, b) => a.data < b.data ? 1 : -1)[0]; return f ? Number(f.data.slice(8)) : ""; };
function lerFecha(f, banco) { const vence = Math.round(+f.vence), antes = Math.round(+f.antes); return vence >= 1 && vence <= 31 && antes >= 1 && antes <= 20 ? { id: "fecha-" + banco, k: "fecha", banco, vence, antes, del: undefined } : null; }
function dizNota(f) {
  const pix = f.modo === "pix", data = f.data || hoje(); if (pix) return `Sai do placar de ${N.nomeMes(data)} na hora. Se ela já faz parte de uma conta, como o mercado, marque o check em Contas em vez de anotar aqui.`;
  const cfg = vivo("fecha-" + f.modo) || lerFecha(f, f.modo); if (!cfg) return "Diga quando a fatura vence. É só nesta vez.";
  const d = { ...db(), [cfg.id]: cfg }, ym = N.faturaDe(d, f.modo, data), { venc, fecha } = N.ciclo(d, f.modo, ym); return `Entra na fatura de ${N.nomeMes(ym)}, que fecha em ${N.diaMes(fecha)} e vence em ${N.diaMes(venc)}.`;
}
function jNota(id, banco) {
  const x = vivo(id), pix = x?.avulso, ok = pix && vivo(N.idFeito(x.inicio, id)), modo = x ? pix ? "pix" : x.banco : banco || "nu", dia = pix ? ok?.data || x.inicio + "-01" : x?.data || hoje(), semFecha = modo !== "pix" && !vivo("fecha-" + modo);
  abrir(`<form class="pilha" data-f="nota"><h2>${x ? "Mudar a compra" : "Anotar compra"}</h2><input type="hidden" name="id" value="${esc(x ? id : "")}">
    <label class="campo">Valor<input name="valor" required inputmode="decimal" autocomplete="off" placeholder="0,00" value="${x ? reais(pix ? ok?.valor ?? x.valor : x.valor) : ""}"></label>
    <label class="campo">Como pagou<select name="modo">${opcoes(MODOS, modo)}</select></label>
    <label class="campo">Onde foi (opcional)<input name="nome" maxlength="40" autocomplete="off" value="${esc(x?.nome)}"></label><div class="fichas" id="nota-locais"></div>
    ${campoGrupo(x ? Fat.grupoDe(db(), x) || (x.nome ? Fat.categoria(db(), x.nome) : "") : "")}
    <label class="campo">Dia<input name="data" type="date" required max="${hoje()}" value="${dia}"></label>
    <div id="nota-fecha" ${semFecha ? "" : "hidden"}>${camposFecha(null, diaPago(modo === "pix" ? "nu" : modo))}</div>
    <p class="suave" id="nota-diz"></p><p class="suave" id="nota-parc" ${modo === "pix" ? "hidden" : ""}>Parcelou? Anote o valor de uma parcela. As outras entram quando você importar a fatura.</p><p class="erro"></p><button class="bt">${x ? "Salvar" : "Anotar"}</button>${x ? bt("tirarNota", "Apagar", "bt perigo", id) : ""}${cancelar}</form>`);
  ui.locais = N.locais(db(), Fat.chaveLoja); if (x && Fat.grupoDe(db(), x)) janela.querySelector("[name=grupo]").dataset.escolhido = 1; refazerNota(janela.querySelector("form"));
}
// Locais que combinam com o que está sendo escrito; sem nada escrito, os mais usados.
const simples = t => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
function sugerir(t) { const s = simples(t); return (s ? ui.locais.filter(l => simples(l).includes(s) && simples(l) !== s).sort((a, b) => simples(b).startsWith(s) - simples(a).startsWith(s)) : ui.locais).slice(0, s && ui.locais.some(l => simples(l) === s) ? 0 : 4); }
function refazerNota(form) { const g = form.elements.grupo; if (!g.dataset.escolhido) g.value = form.elements.nome.value ? Fat.categoria(db(), form.elements.nome.value) : ""; const f = Object.fromEntries(new FormData(form)), pix = f.modo === "pix"; $("#nota-fecha").hidden = pix || !!vivo("fecha-" + f.modo); $("#nota-parc").hidden = pix; $("#nota-diz").textContent = dizNota(f); $("#nota-locais").innerHTML = sugerir(f.nome).map(l => bt("local", esc(l), "ficha", l)).join(""); }
const idsNota = x => x ? x.avulso ? [x.id, N.idFeito(x.inicio, x.id)] : [x.id] : [];
const quantoCabe = (a, b) => b && N.orcamento(db(), b, a.ym).passou.length ? `Passou do limite em ${N.orcamento(db(), b, a.ym).passou.map(g => g.nome).join(", ")}.` : !a.previsto || a.pago ? "" : a.cabe >= 0 ? `Ainda cabem ${brl(a.cabe)}.` : `Passou ${brl(-a.cabe)} do previsto.`;
// Depois de anotar: o que resta na categoria da compra ou, sem limites, na fatura.
function dizCabe(b, n) { const g = N.orcamento(db(), b, n.ym), c = g.ativo && g.grupos.find(x => x.itens.some(i => i.id === n.id)); return c ? c.gasto > c.limite ? `${c.nome} passou ${brl(c.gasto - c.limite)} do limite.` : `Restam ${brl(c.limite - c.gasto)} em ${c.nome}.` : quantoCabe(N.fatura(db(), b, n.ym)); }
// A fatura que está recebendo compras agora, as anotadas de outras e as que não vieram na importada.
function abertaHtml(banco) {
  const cfg = vivo("fecha-" + banco), soltas = N.notasSoltas(db(), banco); if (banco !== "nu" && !cfg && !soltas.length) return "";
  if (!cfg) return `<section class="pilha"><div><h2>Fatura aberta</h2><p class="suave">Anote a compra na hora e veja quanto ainda cabe na próxima fatura.</p></div>${bt("anotar", "Anotar compra", "bt", banco)}</section>`;
  const ym = N.faturaDe(db(), banco, hoje()), a = N.fatura(db(), banco, ym), mes = N.nomeMes(ym), de = N.ciclo(db(), banco, N.addMes(ym, -1)).fecha, partes = [[a.importada ? "já na fatura importada" : "parcelas", a.base], ["anotado", a.anotado]];
  const outras = [...new Set(soltas.map(n => n.ym))].filter(m => m !== ym && m >= N.addMes(atual(), -1)).sort().map(m => N.fatura(db(), banco, m));
  return `<section class="pilha"><div class="cartao aberta"><p class="suave">Fatura aberta, para pagar em ${mes}</p><p class="grande ${a.cabe < 0 && a.previsto ? "alerta" : ""}">${!a.previsto ? `${brl(a.base + a.anotado)} até agora` : a.cabe >= 0 ? `Ainda cabem ${brl(a.cabe)}` : `Passou ${brl(-a.cabe)} do previsto`}</p>
    <p>${a.previsto ? `Previsto ${brl(a.previsto)}, ` : ""}${partes.map(([t, v]) => `${t} ${brl(v)}`).join(", ")}.</p><p class="suave">Compras de ${N.diaMes(de)} a ${N.diaMes(N.addDias(a.fecha, -1))}. Vence em ${N.diaMes(a.venc)}. ${bt("fecha", "Mudar", "linkb", banco, 'aria-label="Mudar vencimento e fechamento"')}</p></div>
    ${bt("anotar", "Anotar compra", "bt", banco)}${a.notas.length ? abre("notas", `<span><b>Compras anotadas</b><small>${plural(a.notas.length, "compra", "compras")}</small></span><strong>${brl(a.anotado)}</strong>`, () => a.notas.toReversed().map(linhaNota).join("")) : ""}
    ${outras.map(o => o.importada ? `<div><h3>Não vieram na fatura de ${N.nomeMes(o.ym)}</h3><p class="suave">Você anotou, mas não achei na fatura importada. Confira o valor, ou se ela caiu na seguinte.</p>${o.notas.map(n => linhaNota(n) + `<div class="acoes">${bt("notaProxima", `Vai em ${N.nomeMes(N.addMes(o.ym, 1))}`, "linkb", n.id)}${bt("tirarNota", "Apagar", "linkb alerta", n.id)}</div>`).join("")}</div>` : abre("notas|" + o.ym, `<span><b>Anotadas na fatura de ${N.nomeMes(o.ym)}</b><small>${o.ym < ym ? `fechou em ${N.diaMes(o.fecha)}` : "ainda não abriu"}</small></span><strong>${brl(o.anotado)}</strong>`, () => o.notas.map(linhaNota).join(""))).join("")}</section>`;
}
function vContas() {
  const p = N.placar(db(), ui.ym), mes = N.nomeMes(ui.ym), saiu = p.contas + p.outros, pend = ui.ym === atual() ? N.pendentes(db(), ui.ym) : [], outros = N.linhas(db(), ui.ym, "outros"), cartoes = cartoesDe(ui.ym);
  const partes = [...porDestino(outros).map(([t, ls, c]) => [`${t} ${t === "Doações" ? "feitas" : "feitos"}`, N.soma(ls.filter(x => x.pago), x => x.valor), c]), ["Contas pagas", p.contas, CORES.contas], ["Ainda sem check", p.falta, CORES.falta], [p.depois >= 0 ? "Sobra depois de tudo" : p.entrou ? "Vai faltar" : "Vai precisar de", Math.abs(p.depois), CORES.depois]], boas = vivo("versao2") && !db().versao2.visto;
  return `<div class="topo">${topoMes()}<div class="situacao"><div>${rotulo(p.sobra < 0 ? "Já passou do que entrou" : `Sobra em ${mes}`)}${total(p.sobra)}<p>${p.entrou ? `Entraram ${brl(p.entrou)}, já saíram ${brl(saiu)}` : `Nenhuma receita em ${mes}. <a href="#receitas">Cadastrar</a>`}</p>${investeHtml(outros, p.entrou)}${cartaoHtml(ui.ym)}${bt("anotar", "Anotar compra", "bt claro")}</div>
    <div>${p.entrou && p.depois >= 0 ? `<div class="faixa" aria-hidden="true">${partes.filter(x => x[1] > 0).map(x => `<i style="flex-grow:${x[1]};background:${x[2]}"></i>`).join("")}</div>` : ""}${legendaHtml(partes, p.entrou)}</div></div></div>
  <div class="corpo painel"><div class="avisos">${boas ? `<div class="cartao"><p><b>App novo, com os seus dados.</b> Suas contas, dívidas, receitas e a fatura já vieram para cá. O que você registrou antes está em Ajustes, para consulta.</p><div class="dupla"><a class="bt oco" href="#antigo">Ver os antigos</a>${bt("visto", "Entendi", "bt")}</div></div>` : ""}${pend.length ? `<div class="cartao"><p><b>Ficou sem check</b></p>${pend.map(x => bt("irMes", `${maiuscula(N.nomeMes(x.ym))}: ${plural(x.n, "item", "itens")}`, "linkb", x.ym)).join(" ")}</div>` : ""}</div>
    ${cartoes.filter(c => !c.l).map(c => cartaoSecao(c)).join("")}${listaHtml("contas", "Contas", "Internet, luz, a parte da casa: cadastre uma vez e só marque quando pagar.", "Adicionar conta", cartoes.map(c => c.l?.id))}${cartoes.filter(c => c.l).map(c => cartaoSecao(c)).join("")}${outrosHtml(outros)}${pizzaHtml()}</div>`;
}
// Pizza: as 5 maiores categorias com cor e o resto numa fatia cinza. A lista embaixo tem todas, com valor e porcentagem.
const FATIAS = ["#00855a", "#e39a1c", "#3b7dd8", "#d1553a", "#8a5cc7"], CINZA = "#a9b5af";
function pizzaSvg(gs, tot) {
  const nGrande = gs.length > 6 ? 5 : gs.length, fs = gs.slice(0, nGrande).map((g, i) => ({ ...g, cor: FATIAS[i] || CINZA })); if (gs.length > 6) fs.push({ id: null, nome: "Outras", total: N.soma(gs.slice(5), g => g.total), cor: CINZA });
  const pt = (a, r) => `${(120 + r * Math.sin(a)).toFixed(1)} ${(120 - r * Math.cos(a)).toFixed(1)}`; let a = 0;
  return `<svg class="pizza" viewBox="0 0 240 240" role="img" aria-label="${esc(fs.map(f => `${f.nome} ${porCento(f.total / tot)}`).join(", "))}">${fs.map(f => {
    const parte = f.total / tot, b = a + parte * 2 * Math.PI, meio = (a + b) / 2, d = fs.length === 1 ? '<circle cx="120" cy="120" r="92"' : `<path d="M120 120L${pt(a, 92)}A92 92 0 ${b - a > Math.PI ? 1 : 0} 1 ${pt(b, 92)}Z"`, [x, y] = pt(meio, 107).split(" "); a = b;
    return `${d} fill="${f.cor}" data-a="fatia" data-v="${esc(f.id ?? "outras")}"><title>${esc(f.nome)}: ${brl(f.total)}, ${porCento(parte)}</title>${fs.length === 1 ? "</circle>" : "</path>"}${parte >= .05 && fs.length > 1 ? `<text x="${x}" y="${y}">${Math.round(parte * 100)}%</text>` : ""}`; }).join("")}</svg>`;
}
function pizzaHtml() {
  const mes = N.nomeMes(ui.ym), e = Fat.porCategoria(db(), ui.ym); if (!e.total) return "";
  return `<section class="gastos" id="gastos"><div><h2>Para onde vai o dinheiro</h2><p class="suave">As Contas de ${mes}, com e sem check: ${brl(e.total)}. Investimentos e doações ficam fora.</p>${pizzaSvg(e.grupos, e.total)}
    ${e.importar ? `<p class="suave">Importe a fatura de ${mes} em <a href="#faturas">Faturas</a> para ela se dividir pelas categorias das compras.</p>` : ""}</div>
    <div>${e.sem.length ? `<p class="suave"><b>${e.sem.length === 1 ? "Falta a categoria de 1 conta" : `Faltam as categorias de ${e.sem.length} contas`}.</b> Escolha uma vez só: vale para todos os meses.</p>${e.sem.map(x => `<div class="linha loja"><span><b>${esc(x.nome)}</b></span>${escolha(x, "")}</div>`).join("")}` : ""}
    ${e.grupos.map((g, i) => abre("z|" + g.id, `<i class="cor" style="background:${i < 5 ? FATIAS[i] : CINZA}"></i><span><b>${esc(g.nome)}</b><small>${porCento(g.parte)}</small></span><strong>${brl(g.total)}</strong>`, () => g.itens.map(x => `<div class="linha"><span><b>${esc(x.nome)}</b></span><strong>${brl(x.valor)}</strong></div>`).join(""))).join("")}<a class="linkb espaco" href="#categorias">Mudar as categorias</a></div></section>`;
}
// Campo de categoria dos formulários; criar uma nova abre o nome ali mesmo, sem perder o que já foi digitado.
const campoGrupo = sel => `<label class="campo">Categoria<select name="grupo">${opcoes([["", "Escolher depois"], ...nomesGrupo(), [NOVA, "Criar categoria"]], sel)}</select></label><label class="campo" id="grupo-novo" hidden>Nome da categoria nova<input name="grupo_novo" maxlength="30" autocomplete="off"></label>`;
function lerGrupo(f) { // {erro} ou {grupo, rs: registros a gravar}
  if (f.grupo !== NOVA) return { grupo: f.grupo || undefined, rs: [] }; const nome = f.grupo_novo.trim(); if (!nome) return { erro: "Escreva o nome da categoria nova." };
  const igual = N.grupos(db()).find(g => g.nome.toLowerCase() === nome.toLowerCase()), id = igual?.id || novoId("g"); return { grupo: id, rs: igual ? [] : [{ id, k: "grupo", nome, ordem: 99, del: undefined }] };
}
// Na conta da fatura, o que se digita é sempre o total dela.
const total1 = x => x && { ...x, valor: x.bruto ?? x.valor }, ajudaSep = x => x?.sep ? `<p class="suave">Escreva o total da fatura. O app tira sozinho ${brl(x.sep)}, que já aparece separado em Contas.</p>` : "";
function jItem(id, qual) {
  const it = vivo(id), ym = ui.ym, mes = N.nomeMes(ym), ln = total1(it && N.linhas(db(), ym, it.lista).find(l => l.id === id)), x = ln?.previsto != null ? { ...ln, valor: ln.previsto } : ln, tipo = it?.tipo || (qual === "outros" ? "variavel" : "fixa"), q = it?.lista || qual;
  abrir(`<form class="pilha" data-f="item"><h2>${it ? "Mudar" : q === "contas" ? "Nova conta" : "Novo investimento ou doação"}</h2><input type="hidden" name="id" value="${esc(it ? id : "")}"><input type="hidden" name="ym" value="${ym}">
    <label class="campo">Nome<input name="nome" required maxlength="40" autocomplete="off" placeholder="${q === "contas" ? "Internet, luz, aluguel…" : "Investimento, doação…"}" value="${esc(it?.nome)}"></label>
    <label class="campo">Como funciona<select name="tipo">${opcoes(Object.entries(N.TIPOS_ITEM), tipo)}</select></label>
    <label class="campo">Valor em ${mes}<input name="valor" inputmode="decimal" autocomplete="off" placeholder="${x?.aprox && x.valor ? (x.pelaFatura ? "cerca de " : "último: ") + reais(x.valor) : "0,00"}" value="${x && !x.aprox && x.valor ? reais(x.valor) : ""}"></label>${ajudaSep(x)}
    ${it ? `<label class="campo" id="vale" ${tipo === "fixa" ? "" : "hidden"}>O valor novo vale<select name="vale">${opcoes([["frente", `De ${mes} em diante`], ["so", `Só em ${mes}`]], "frente")}</select></label>` : ""}
    ${q !== "contas" ? "" : it && Fat.ehFatura(db(), it) ? '<p class="suave">A fatura se divide pelas categorias das compras, escolhidas em Faturas.</p>' : campoGrupo(it ? Fat.grupoConta(db(), it) : "")}
    <label class="campo" id="campo-destino" ${q === "contas" ? "hidden" : ""}>Categoria<select name="destino">${opcoes(Object.entries(N.DESTINOS), it ? N.destino(db(), it) : "outro")}</select></label>
    <label class="campo">Aparece em<select name="lista">${opcoes([["contas", "Contas"], ["outros", "Investimentos e doações"]], q)}</select></label>
    <p class="suave" id="ajuda-tipo">${AJUDA[tipo]}</p><p class="erro"></p><button class="bt">${it ? "Salvar" : "Adicionar"}</button>${it ? `${it.tipo === "unica" ? "" : bt("pular", `Não tem em ${mes}`, "bt oco", id)}${bt("apagarItem", it.tipo === "unica" ? "Apagar" : `Apagar de ${mes} em diante`, "bt perigo", id)}` : ""}${cancelar}</form>`);
}
const AJUDA = { fixa: "Todo mês ela volta sem check, com o mesmo valor.", variavel: "Todo mês ela volta sem check. Se ainda não sabe o valor, deixe vazio: o app pergunta quando você marcar.", unica: "Não volta no mês que vem." };
function jValor(id, marcar) { // valor deste mês: de uma variável na hora do check, ou de uma parcela
  const x = total1([...N.linhas(db(), ui.ym, "contas"), ...N.linhas(db(), ui.ym, "outros")].find(l => l.id === id)), mes = N.nomeMes(ui.ym), d = x.k === "debito";
  abrir(`<form class="pilha" data-f="valor"><h2>${esc(x.nome)} em ${mes}</h2>${x.limites ? `<p>Pelos limites e pelo que já gastou, deve dar ${brl(x.valor)}. Escreva o total que veio.</p>` : x.previsto != null ? `<p>Parcelas e compras anotadas já somam ${brl(x.valor)}. Escreva o total que veio.</p>` : x.aprox && x.valor ? `<p>${x.pelaFatura ? `Pela última fatura, estimei ${brl(x.valor)}. Escreva o total que veio.` : `O último valor foi ${brl(x.valor)}. Mude se veio diferente.`}</p>` : ""}<input type="hidden" name="id" value="${esc(id)}"><input type="hidden" name="ym" value="${ui.ym}"><input type="hidden" name="marcar" value="${marcar ? 1 : ""}"><label class="campo">Valor<input name="valor" required inputmode="decimal" autocomplete="off" value="${x.valor ? reais(x.valor) : ""}"></label>${ajudaSep(x)}<p class="erro"></p><button class="bt">${marcar ? "Marcar com este valor" : "Salvar"}</button>${d && !marcar ? `${bt("debito", x.cartao ? "Mudar a parcela" : "Mudar a dívida", "bt oco", id)}${x.pago || x.cartao ? "" : bt("pular", `Não vou pagar em ${mes}`, "bt oco", id) + '<p class="suave">Se não pagar neste mês, a dívida termina um mês depois.</p>'}` : ""}${cancelar}</form>`);
}
function marcar(id) {
  const ym = ui.ym, x = [...N.linhas(db(), ym, "contas"), ...N.linhas(db(), ym, "outros")].find(l => l.id === id), ok = N.idFeito(ym, id); if (!x) return;
  if (x.pago) { if (x.quitada) por({ ...db()[id], quitada: undefined }); tirar(ok); return pintar(); }
  if (x.aprox || x.previsto != null) return jValor(id, true);
  por({ id: ok, k: "feito", ym, item: id, valor: x.bruto ?? x.valor, data: hoje(), del: undefined }); pintar();
  if (x.k === "debito" && !N.situacao(db(), db()[id]).falta) avisar(`${x.nome}: acabou! Ela não aparece mais em Contas.`);
}

// ---- receitas ---------------------------------------------------------------------------------
const nomeReceita = r => r.nome || N.TIPOS[r.tipo];
function vReceitas() {
  const ym = ui.ym, mes = N.nomeMes(ym), rs = N.receitas(db(), ym), bruto = N.soma(rs, r => r.bruto), desc = N.soma(rs, N.descontos), rep = N.aRepetir(db(), ym);
  return `<div class="topo">${topoMes()}${rotulo(`Entrou em ${mes}`)}${total(bruto - desc)}<p>${desc ? `Bruto de ${brl(bruto)}. Impostos e taxas levaram ${brl(desc)}, ${porCento(desc / bruto)}.` : rs.length ? "Sem impostos ou taxas anotados." : "Nada cadastrado ainda."}</p></div>
  <div class="corpo estreito pilha">${rep.length ? `<div class="cartao"><p><b>Caiu de novo em ${mes}?</b> Repita e ajuste se veio diferente.</p>${rep.map(r => bt("repetir", `Repetir ${esc(nomeReceita(r))}, ${brl(N.liquido(r))}`, "bt oco", r.id)).join("")}</div>` : ""}
    <div>${rs.map(r => bt("receita", `<span><b>${esc(nomeReceita(r))}</b><small>${[[r.nome && N.TIPOS[r.tipo] !== r.nome ? N.TIPOS[r.tipo] : "", r.data ? N.diaMes(r.data) : ""].filter(Boolean).join(", "), N.descontos(r) ? `${brl(r.bruto)} menos ${brl(N.descontos(r))} de descontos` : ""].filter(Boolean).join("<br>")}</small></span><strong>${brl(N.liquido(r))}</strong>`, "linha", r.id)).join("") || '<p class="suave">Salário, 13º, férias, diárias ou outra que você quiser. O valor entra no placar de Contas.</p>'}</div>${bt("receita", "Adicionar receita", "bt")}</div>`;
}
const linhaDesc = (nome = "", valor = 0) => `<div class="desc"><input name="dnome" maxlength="40" autocomplete="off" placeholder="Imposto ou taxa" aria-label="Nome do desconto" value="${esc(nome)}"><input name="dvalor" inputmode="decimal" autocomplete="off" placeholder="0,00" aria-label="Valor do desconto" value="${valor ? reais(valor) : ""}">${bt("tirarDesc", svg(I.x), "icone", "", 'aria-label="Tirar desconto"')}</div>`;
function lerReceita(form) { const d = [...form.querySelectorAll(".desc")].map(l => ({ nome: l.children[0].value.trim() || "Desconto", valor: N.lerValor(l.children[1].value) })).filter(d => d.valor); return { bruto: N.lerValor(form.bruto.value), descontos: d }; }
const liquidoHtml = r => `Entra na conta: <strong>${brl(N.liquido(r))}</strong>`;
function jReceita(id) {
  const r = vivo(id), ds = r ? r.descontos : [{ nome: "Imposto de renda" }, { nome: "Previdência" }], ym = r?.ym || ui.ym;
  abrir(`<form class="pilha" data-f="receita"><h2>${r ? "Mudar receita" : "Nova receita"}</h2><input type="hidden" name="id" value="${esc(r ? id : "")}">
    <label class="campo">Tipo<select name="tipo">${opcoes(Object.entries(N.TIPOS).map(([k, t]) => [k, k === "outros" ? "Outra: eu digo o que é" : t]), r?.tipo || "salario")}</select></label>
    <label class="campo">Nome<input name="nome" maxlength="40" autocomplete="off" placeholder="se quiser: de onde veio" value="${esc(r?.nome)}"></label>
    <label class="campo">Valor bruto<input name="bruto" required inputmode="decimal" autocomplete="off" placeholder="0,00" value="${r ? reais(r.bruto) : ""}"></label>
    <div><p class="campo">Impostos e taxas</p><div id="descontos">${ds.map(d => linhaDesc(d.nome, d.valor)).join("")}</div>${bt("maisDesc", "Adicionar desconto", "linkb")}</div>
    <p class="cartao" id="liquido" aria-live="polite">${liquidoHtml(r || { bruto: 0, descontos: [] })}</p>
    <label class="campo">Conta em<select name="ym">${opcoes([-2, -1, 0, 1, 2].map(n => N.addMes(ym, n)).map(m => [m, N.mesAno(m)]), ym)}</select></label><label class="campo">Dia em que caiu, se quiser<input name="data" type="date" value="${r?.data || ""}"></label>
    <p class="erro"></p><button class="bt">${r ? "Salvar" : "Adicionar"}</button>${r ? bt("apagar", "Apagar", "bt perigo", id) : ""}${cancelar}</form>`);
}

// ---- dívidas ------------------------------------------------------------------------------------
function vDividas() {
  const ds = N.lista(db(), "debito").sort((a, b) => a.c - b.c || (a.id < b.id ? -1 : 1)).map(d => ({ d, s: N.situacao(db(), d) })), ab = ds.filter(x => x.s.falta), fim = ds.filter(x => !x.s.falta), falta = N.soma(ab, x => x.s.falta);
  const ms = Array.from({ length: 8 }, (_, i) => N.addMes(atual(), i)), porMes = ms.map(m => N.soma(ab, x => N.calendario(db(), x.d).some(c => c.ym === m) ? N.valorDe(db(), x.d, m) : 0)), max = Math.max(...porMes, 1);
  const linha = ({ d, s }) => bt("debito", `<span class="barra"><b>${esc(d.nome)}</b><strong>${s.falta ? brl(s.falta) : "Paga"}</strong></span><span class="trilho"><i style="width:${s.pagas / d.n * 100}%"></i></span><small>${s.falta ? `${d.cartao ? "no cartão, " : ""}${s.pagas} de ${d.n} pagas, ${brl(d.valor)} por mês, até ${N.mesAno(s.fim)}` : plural(d.n, "parcela", "parcelas")}</small>`, "orc", d.id);
  return `<div class="topo"><div class="barra"><h1 style="font-size:20px">Dívidas</h1><a class="icone" style="margin-right:-12px" href="#ajustes" aria-label="Ajustes">${svg(I.ajustes)}</a></div>${rotulo("Ainda devo")}${total(falta)}${falta ? `<p>Parcelas de cada mês</p><div class="colunas">${ms.map((m, i) => `<div><span>${oculto ? "••" : porMes[i] ? Math.round(porMes[i] / 100).toLocaleString("pt-BR") : "0"}</span><i style="height:${Math.round(porMes[i] / max * 110) + 2}px"></i>${N.nomeMes(m).slice(0, 3)}</div>`).join("")}</div>` : `<p>${ds.length ? "Tudo quitado. Parabéns!" : "Nenhuma dívida cadastrada."}</p>`}</div>
  <div class="corpo estreito pilha"><div>${ab.map(linha).join("") || '<p class="suave">Cadastre aqui o que você paga em parcelas. Cada uma aparece em Contas todo mês e some quando acabar.</p>'}</div>${bt("debito", "Adicionar dívida", "bt")}<p class="suave">Compra parcelada no cartão já vem dentro da fatura. Para ver uma delas aqui e em Contas, abra Faturas e toque em <b>Levar para Contas</b>.</p>${fim.length ? `<details><summary>Finalizadas (${fim.length})</summary>${fim.map(linha).join("")}</details>` : ""}</div>`;
}
function jDebito(id) {
  const d = vivo(id), s = d && N.situacao(db(), d), m = atual(), meses = [...new Set([...(d ? [d.inicio] : []), ...Array.from({ length: 13 }, (_, i) => N.addMes(m, i))])].sort();
  const cart = d?.cartao;
  abrir(`<form class="pilha" data-f="debito"><h2>${cart ? "Parcela do cartão" : d ? "Mudar dívida" : "Nova dívida"}</h2><input type="hidden" name="id" value="${esc(d ? id : "")}">
    <label class="campo">Nome<input name="nome" required maxlength="40" autocomplete="off" placeholder="Empréstimo, curso…" value="${esc(d?.nome)}"></label>
    <label class="campo">Valor da parcela<input name="valor" required inputmode="decimal" autocomplete="off" placeholder="0,00" value="${d ? reais(d.valor) : ""}"></label>
    <div class="dupla"><label class="campo">Total de parcelas<input name="n" type="number" min="1" max="600" required inputmode="numeric" value="${d?.n || ""}"></label><label class="campo">${d ? "Pagas antes do app" : "Quantas já pagou"}<input name="pagas" type="number" min="0" max="599" required inputmode="numeric" value="${d?.pagas || 0}"></label></div>
    <label class="campo">${d ? "1ª parcela no app" : "Próxima parcela em"}<select name="inicio">${opcoes(meses.map(x => [x, N.mesAno(x)]), d?.inicio || m)}</select></label>
    ${campoGrupo(d ? Fat.grupoConta(db(), d) : "")}
    <p class="erro"></p><button class="bt">${d ? "Salvar" : "Adicionar"}</button>${d ? `${s.falta ? bt("jQuitar", "Quitar de uma vez", "bt oco", id) : ""}${cart ? bt("juntar", "Devolver para a fatura", "bt oco", id) + `<p class="suave">Ela sai de Contas e volta a contar dentro da fatura. O total do mês não muda.</p>` : bt("apagar", "Apagar dívida", "bt perigo", id)}` : ""}${cancelar}</form>`);
}

// ---- previsão -----------------------------------------------------------------------------------
const PARTES = [["parcelas", "Dívidas e parcelas", CORES.contas], ["fixas", "Contas fixas", "#f7d488"], ["variam", "Contas que variam", CORES.falta]];
function vPrevisao() {
  const ms = Array.from({ length: 12 }, (_, i) => N.prever(db(), N.addMes(atual(), i + 1))), n = Math.max(0, ms.findIndex(x => x.ym === ui.pym)), p = ms[n], mes = N.nomeMes(p.ym), v = l => N.soma(l, x => x.valor), falta = p.sobra < 0;
  const partes = [...porDestino(p.outros).map(([t, l, c]) => [t, v(l), c]), ...PARTES.map(([k, t, c]) => [t, v(p[k]), c]), [falta ? p.entra ? "Vai faltar" : "Vai precisar de" : "Sobra", Math.abs(p.sobra), CORES.depois]], maior = Math.max(1, ...ms.map(x => Math.abs(x.sobra)));
  return `<div class="topo"><div class="barra">${bt("mesPym", svg(I.voltar), "icone", -1, `aria-label="Mês anterior" style="margin-left:-12px" ${n ? "" : "disabled"}`)}<h1 class="dois"><small>Previsão</small>${maiuscula(N.mesAno(p.ym))}</h1><span class="barra" style="gap:0;margin-right:-12px">${bt("mesPym", svg(I.frente), "icone", 1, `aria-label="Próximo mês" ${n < 11 ? "" : "disabled"}`)}<a class="icone" href="#ajustes" aria-label="Ajustes">${svg(I.ajustes)}</a></span></div>${n ? bt("mesPym", `Voltar para ${N.nomeMes(ms[0].ym)}`, "linkb", 0) : ""}<div class="situacao"><div>${rotulo(falta ? `Vai faltar em ${mes}` : `Deve sobrar em ${mes}`)}${total(Math.abs(p.sobra))}<p>${p.entra ? `Devem entrar ${brl(p.entra)} e sair ${brl(p.sai)}` : "Falta dizer quanto você deve receber."}</p>${investeHtml(p.outros, p.entra, true)}${cartaoHtml(p.ym)}${p.entra ? bt("mesPrev", `Ajustar ${mes}`, "bt claro", p.ym) : bt("salarioPrev", "Mudar o salário previsto", "linkb", p.ym)}</div>
    <div>${p.entra && !falta ? `<div class="faixa" aria-hidden="true">${partes.filter(x => x[1] > 0).map(x => `<i style="flex-grow:${x[1]};background:${x[2]}"></i>`).join("")}</div>` : ""}${legendaHtml(partes, p.entra)}</div></div></div>
  <div class="corpo"><h2>Mês a mês</h2><p class="suave">Toque em um mês para ver e mudar os valores dele.</p><div class="meses">${ms.map(x => bt("mesPrev", `<span class="barra"><b>${maiuscula(N.mesAno(x.ym))}</b><strong class="${x.sobra < 0 ? "alerta" : ""}">${brl(x.sobra)}</strong></span><span class="trilho"><i class="${x.sobra < 0 ? "passou" : ""}" style="width:${Math.abs(x.sobra) / maior * 100}%"></i></span><small>${brl(x.certo)} já comprometidos${(i => i ? `, ${brl(i)} para investir` : "")(v(x.outros.filter(o => o.destino === "investimento")))}${x.anotado ? `, ${brl(x.anotado)} já anotados no cartão` : ""}${x.acabam.length ? `. Acaba: ${esc(x.acabam.join(", "))}` : ""}</small>`, "orc", x.ym)).join("")}</div>
    <p class="cartao" style="margin-top:14px">Somando os 12 meses: <strong>${brl(N.soma(ms, x => x.sobra))}</strong></p><p class="suave" style="margin-top:10px">As contas que variam repetem o último valor. 13º, férias e diárias só entram depois que você cadastrar em Receitas.</p></div>`;
}

// ---- ajustar um mês -----------------------------------------------------------------------------
// ui.aj {ym, novos: {id: texto digitado}, vale}. É uma simulação: nada muda até salvar. Campo vazio vale o que já estava.
const novoAjuste = ym => ({ ym, novos: {}, vale: "so" });
function contaAjuste() {
  const { ym, novos, vale } = ui.aj, cent = Object.fromEntries(Object.entries(novos).filter(([, t]) => /\d/.test(t)).map(([id, t]) => [id, N.lerValor(t)])), rs = N.ajustar(db(), ym, cent, vale), ndb = { ...db(), ...Object.fromEntries(rs.map(r => [r.id, r])) };
  return { rs, cent, antes: N.prever(db(), ym), p: N.prever(ndb, ym), doa: N.linhas(ndb, ym, "outros").filter(x => x.destino === "doacao") };
}
function linhasAjuste(ym) { // o que dá para mexer, do maior para o menor, e o que já está comprometido
  const cs = N.linhas(db(), ym, "contas"), os = N.linhas(db(), ym, "outros"), mexe = x => !x.pago && !x.real && !x.limites && x.k === "item" && x.tipo !== "fixa", tot = x => x.bruto ?? x.valor;
  const cartao = cs.filter(x => x.limites).flatMap(x => { // com limites, o que se ajusta é cada categoria
    const b = N.bancoDe(db(), db()[x.id]), o = N.orcamento(db(), b, ym), alem = N.soma(o.passou, g => g.gasto - g.limite), fixo = (nome, valor) => valor > 0 ? [{ id: `${b}|${nome}`, nome, valor, fixo: true }] : [];
    return [...o.grupos.map(g => ({ id: `lim|${b}|${g.id}`, k: "item", nome: `${g.nome} no cartão`, valor: g.limite, gasto: g.gasto, min: Math.min(g.limite, Math.max(0, g.gasto)) })), ...fixo("Parcelas do cartão", o.parcelas - (x.sep || 0)), ...fixo("Já passou dos limites do cartão", alem)];
  });
  const livres = [...cs.filter(mexe), ...os.filter(x => !x.pago)].map(x => { const b = N.bancoDe(db(), db()[x.id]), ja = b ? N.jaGasto(db(), b, ym) || N.parcelasNaFatura(db(), b, ym) || 0 : 0; return { ...x, valor: tot(x), min: Math.min(tot(x), Math.max(ja, x.sep || 0)) }; }).concat(cartao.filter(x => !x.fixo)).sort((a, b) => b.valor - a.valor);
  return { livres, presas: [...cartao.filter(x => x.fixo), ...cs.filter(x => !mexe(x) && !x.limites).map(x => x.real ? { ...x, fixo: true } : x), ...os.filter(x => x.pago)].map(x => ({ ...x, valor: tot(x) === x.valor || x.pago || x.fixo ? x.valor : tot(x), presa: true })) };
}
const topoAjuste = ({ antes, p, rs }) => { const mes = N.nomeMes(p.ym); return `${rotulo(p.sobra < 0 ? `Faltam para fechar ${mes}` : p.sobra ? `Sobram em ${mes}` : `${maiuscula(mes)} fechou`)}<div class="grande">${brl(Math.abs(p.sobra))}</div><p>${rs.length ? `Antes: ${antes.sobra < 0 ? "faltavam" : "sobravam"} ${brl(Math.abs(antes.sobra))}` : p.entra ? `Devem entrar ${brl(p.entra)} e sair ${brl(p.sai)}` : "Falta dizer quanto você deve receber."}</p><p>Investimentos: <b>${brl(N.soma(p.outros.filter(x => x.destino === "investimento"), x => x.valor))}</b></p>`; };
function acoesAjuste(x, { cent, p }) {
  const v = cent[x.id] ?? x.valor, tira = x.presa ? 0 : Math.min(-p.sobra, v - x.min);
  return `${tira > 0 ? bt("tirarDaqui", `Tirar ${brl(tira)}`, "linkb", x.id) : ""}${v !== x.valor ? bt("voltarValor", `Voltar para ${brl(x.valor)}`, "linkb", x.id) : ""}`;
}
const linhaAjuste = (x, c) => x.k === "debito" || x.pago || x.fixo ? `<div class="linha"><span><b>${esc(x.nome)}</b><small>${x.k ? sub(x) : ""}</small></span><strong>${brl(x.valor)}</strong></div>`
  : `<div class="linha aj" data-linha="${esc(x.id)}"><span><b>${esc(x.nome)}</b>${x.gasto != null ? `<small>limite${x.gasto > 0 ? `; ${brl(x.gasto)} já gastos` : ""}</small>` : x.min || x.sep ? `<small>o total da fatura; ${brl(x.min || x.sep)} ${N.bancoDe(db(), db()[x.id]) && N.jaGasto(db(), N.bancoDe(db(), db()[x.id]), ui.aj.ym) ? "já são parcelas e compras anotadas" : "são parcelas"}</small>` : ""}<span class="acoes">${acoesAjuste(x, c)}</span></span><input id="aj-${esc(x.id)}" data-aj="${esc(x.id)}" inputmode="decimal" autocomplete="off" aria-label="${esc(x.nome)}" placeholder="${reais(x.valor)}" value="${esc(ui.aj.novos[x.id] ?? reais(x.valor))}"></div>`;
function dicaAjuste({ p, doa }) {
  const mes = N.nomeMes(p.ym), dado = N.soma(doa, x => x.valor), min = Math.ceil(p.entra / 10), guardado = p.sobra < 0 && p.ym === N.addMes(atual(), 1) ? N.placar(db(), atual()).depois : 0, ant = N.nomeMes(atual());
  return `${doa.length && dado < min ? `<p class="cartao"><b>Doação abaixo de 10%.</b> Em ${mes} ela soma ${brl(dado)}, e 10% do que entra são ${brl(min)}.</p>` : ""}${guardado > 0 ? `<p class="cartao">Pelas suas Contas, ${ant} termina com ${brl(guardado)}. A previsão não leva essa sobra para ${mes}. Se ela ficar guardada, ${guardado >= -p.sobra ? "já cobre o que falta" : "cobre uma parte"}.</p>` : ""}`;
}
function vAjustar() {
  ui.aj ||= novoAjuste(N.addMes(atual(), 1)); const { ym, vale } = ui.aj, mes = N.nomeMes(ym), c = contaAjuste(), { livres, presas } = linhasAjuste(ym);
  return `<div class="topo preso">${topoSimples(maiuscula(N.mesAno(ym)), "previsao")}<div id="aj-topo" aria-live="polite">${topoAjuste(c)}</div></div>
  <div class="corpo pilha estreito"><div id="aj-dica" class="pilha">${dicaAjuste(c)}</div><section><h2>Dá para mexer</h2><p class="suave">${livres.length ? "Mude os valores ou toque em Tirar. Nada muda até você salvar." : `Nenhuma conta que varia em ${mes}.`}</p>${livres.map(x => linhaAjuste(x, c)).join("")}</section>
    ${presas.length ? abre("aj", `<span><b>Já comprometido</b><small>Dívidas, parcelas e contas fixas</small></span><strong>${brl(N.soma(presas, x => x.valor))}</strong>`, () => presas.map(x => linhaAjuste(x, c)).join("")) : ""}
    <div class="linha"><span><b>Deve entrar</b><small>${c.p.estimada ? "salário previsto" : "o que está em Receitas"}</small>${c.p.estimada ? bt("salarioPrev", "Mudar o salário previsto", "linkb", ym) : ""}</span><strong>${brl(c.p.entra)}</strong></div>
    <label class="campo">Os valores novos valem<select id="aj-vale">${opcoes([["so", `Só em ${mes}`], ["frente", `De ${mes} em diante`]], vale)}</select></label>
    ${bt("salvarAjuste", "Salvar", "bt", "", c.rs.length ? "" : "disabled")}<a class="bt oco" href="#previsao">Sair sem salvar</a></div>`;
}
function refazerAjuste() { // sem redesenhar os campos, para não perder o cursor
  const c = contaAjuste(), { livres, presas } = linhasAjuste(ui.aj.ym); $("#aj-topo").innerHTML = topoAjuste(c); $("#aj-dica").innerHTML = dicaAjuste(c); $('[data-a="salvarAjuste"]').disabled = !c.rs.length;
  for (const x of [...livres, ...presas]) { const l = tela.querySelector(`[data-linha="${CSS.escape(x.id)}"] .acoes`); if (l) l.innerHTML = acoesAjuste(x, c); }
}
function porAjuste(id, valor) { ui.aj.novos[id] = reais(valor); $("#aj-" + CSS.escape(id)).value = reais(valor); refazerAjuste(); }
const linhaDe = id => { const { livres, presas } = linhasAjuste(ui.aj.ym); return [...livres, ...presas].find(x => x.id === id); };
function jSalario(ym) {
  const v = N.salarioPrevisto(db(), ym);
  abrir(`<form class="pilha" data-f="salarioPrev"><h2>Salário previsto a partir de ${N.mesAno(ym)}</h2><input type="hidden" name="ym" value="${ym}"><label class="campo">Quanto deve cair na conta<input name="valor" required inputmode="decimal" autocomplete="off" value="${v ? reais(v) : ""}"></label><p class="suave">O líquido, só do salário. Vale desse mês em diante e só na previsão: não muda Receitas nem o placar.</p><p class="erro"></p><button class="bt">Salvar</button>${vivo("prev-" + ym) ? bt("tirarSalario", "Voltar ao último salário", "bt oco", ym) : ""}${cancelar}</form>`);
}

// ---- faturas ------------------------------------------------------------------------------------
const NOVA = "+", nomesGrupo = () => N.grupos(db()).map(g => [g.id, g.nome]);
const escolha = (c, sel = Fat.grupoDe(db(), c)) => `<select data-compra="${esc(c.id)}" aria-label="Categoria de ${esc(c.nome)}">${opcoes([["", "Categoria…"], ...nomesGrupo(), [NOVA, "Criar categoria"]], sel)}</select>`;
const linhaCompra = c => `<div class="linha loja"><span><b>${esc(c.nome)}</b><small>${N.diaMes(c.data)}, ${brl(c.valor)}${c.parc ? `, parcela ${c.parc.k} de ${c.parc.n}` : ""}</small></span>${escolha(c)}</div>`;
const abre = (id, cab, corpo) => `<details class="abre" data-g="${esc(id)}" ${ui.abertos.has(id) ? "open" : ""}><summary>${cab}</summary>${corpo()}</details>`;
function vistaFatura() {
  const todas = N.lista(db(), "compra").filter(c => c.banco === ui.banco), tipos = ["cartao", "conta"].filter(t => todas.some(c => c.tipo === t)), tipo = tipos.includes(ui.tipo) ? ui.tipo : tipos[0] || "cartao";
  const meses = [...new Set(todas.filter(c => c.tipo === tipo).map(c => c.ym))].sort(), ym = meses.includes(ui.fym) ? ui.fym : meses.at(-1);
  return { tipos, tipo, meses, ym, cs: ym ? Fat.compras(db(), ui.banco, tipo, ym) : [] };
}
function vFaturas() {
  const { tipos, tipo, meses, ym, cs } = vistaFatura(), e = Fat.estudo(db(), cs), conta = tipo === "conta", i = meses.indexOf(ym), a = e.grupos.find(g => g.id && g.total > 0), ant = i > 0 ? Fat.estudo(db(), Fat.compras(db(), ui.banco, tipo, meses[i - 1])) : null;
  const importar = cs => `<div><label class="bt ${cs ? "oco" : ""}" for="imp-arq">Importar ${ui.banco === "nu" ? "fatura" : "fatura ou extrato"}</label><input class="so-leitor" id="imp-arq" type="file"></div>`;
  const mudou = g => { if (!ant) return ""; const v = g.total - (ant.grupos.find(x => x.id === g.id)?.total || 0); return v ? `, ${brl(Math.abs(v))} ${v > 0 ? "a mais" : "a menos"} que em ${N.nomeMes(meses[i - 1])}` : ""; };
  const fatos = !cs.length ? [] : [a ? `Você mais gastou com <b>${esc(a.nome)}</b>: ${brl(a.total)}, ${porCento(a.parte)} do total.` : "", e.lojas[0] ? `O lugar que mais pesou foi <b>${esc(e.lojas[0].nome)}</b>: ${brl(e.lojas[0].total)} em ${plural(e.lojas[0].itens.length, "compra", "compras")}.` : "", e.parcelas ? `<b>${brl(e.parcelas)}</b> são parcelas${e.velhas ? `, e ${brl(e.velhas)} vieram de compras de meses anteriores` : ""}.` : "", ant ? `No total, ${brl(Math.abs(e.total - ant.total))} ${e.total >= ant.total ? "a mais" : "a menos"} que em ${N.nomeMes(meses[i - 1])}.` : ""].filter(Boolean);
  return `<div class="topo"><div class="barra"><h1 style="font-size:20px">Faturas</h1><span class="barra" style="gap:0;margin-right:-12px">${olho()}<a class="icone" href="#ajustes" aria-label="Ajustes">${svg(I.ajustes)}</a></span></div>
    <div class="trio" role="group" aria-label="Banco">${Object.entries(Fat.BANCOS).map(([k, t]) => bt("banco", t, "", k, `aria-pressed="${k === ui.banco}"`)).join("")}</div>
    ${tipos.length > 1 ? `<div class="fichas" style="margin-top:10px">${tipos.map(t => bt("tipoFat", t === "conta" ? "Conta" : "Cartão", "ficha", t, `aria-pressed="${t === tipo}"`)).join("")}</div>` : ""}
    ${ym ? `<div class="barra" style="margin-top:8px">${bt("mesFat", svg(I.voltar), "icone", meses[i - 1] || "", `aria-label="Mês anterior" style="margin-left:-12px" ${i ? "" : "disabled"}`)}<p class="rotulo">${conta ? "Saiu da conta em" : "Fatura de"} ${N.mesAno(ym)}</p>${bt("mesFat", svg(I.frente), "icone", meses[i + 1] || "", `aria-label="Próximo mês" style="margin-right:-12px" ${meses[i + 1] ? "" : "disabled"}`)}</div>${total(e.total)}<p>${plural(cs.filter(c => c.valor > 0).length, "gasto", "gastos")}${conta && e.entrou ? `. Entraram ${brl(e.entrou)}` : ""}</p>` : `<p style="margin-top:16px">Nada importado do ${Fat.BANCOS[ui.banco]} ainda.</p>`}</div>
  <div class="corpo ${ym ? "painel" : "estreito pilha"}">${ui.impErro ? `<p class="erro avisos">${esc(ui.impErro)}</p>` : ""}${abertaHtml(ui.banco)}${!ym ? `<p>No site ou no app do banco, exporte ${ui.banco === "nu" ? "a fatura" : "a fatura do cartão ou o extrato da conta"} em <b>OFX</b> (ou CSV) e escolha o arquivo aqui. Ele é lido neste aparelho e serve só para consulta: não muda Contas nem o placar.</p>${importar()}` : `
    ${e.sem.length ? `<section><h2>Falta a categoria</h2><p class="suave">${plural(e.sem.length, "compra que o app não reconheceu", "compras que o app não reconheceu")}. A sua escolha vale também para as próximas da mesma loja.</p>${e.sem.map(linhaCompra).join("")}</section>` : ""}
    <section><h2>O que a fatura mostra</h2><ul class="fatos">${fatos.map(f => `<li>${f}</li>`).join("")}</ul></section>
    ${conta ? "" : compararHtml(ui.banco, ym)}${parcelasHtml(cs)}
    <section><h2>Gastos por categoria</h2><p class="suave">Toque para ver as compras ou trocar a categoria.</p>${e.grupos.map(g => abre("g|" + g.id, `<span class="cat"><span class="barra"><b>${esc(g.nome)}</b><strong>${brl(g.total)}</strong></span><span class="trilho"><i style="width:${Math.max(0, g.total / Math.max(1, e.grupos[0].total) * 100)}%"></i></span><small>${porCento(g.parte)}, ${plural(g.itens.length, "compra", "compras")}${mudou(g)}</small></span>`, () => g.itens.map(linhaCompra).join(""))).join("")}</section>
    <section><h2>Onde mais pesou</h2>${e.lojas.map(l => `<div class="linha"><span><b>${esc(l.nome)}</b><small>${plural(l.itens.length, "compra", "compras")}</small></span><strong>${brl(l.total)}</strong></div>`).join("")}</section>
    <section class="pilha">${importar(cs)}<a class="bt oco" href="#categorias">Categorias</a>${bt("tirarFatura", `Apagar ${conta ? "o extrato" : "a fatura"} de ${N.nomeMes(ym)}`, "linkb alerta")}</section>`}</div>`;
}
function parcelasHtml(cs) {
  const ps = Fat.parceladas(cs); if (!ps.length) return "";
  const resto = N.soma(ps, p => p.resto);
  return `<section><h2>Compras parceladas</h2><p class="suave">${brl(N.soma(ps, p => p.c.valor))} nesta fatura. ${resto ? `Depois dela, ainda ${ps.reduce((n, p) => n + p.faltam, 0) === 1 ? "falta" : "faltam"} ${brl(resto)}.` : "Todas acabam nela."}</p>${ps.map(p => {
    const d = Fat.emContas(db(), p), pode = p.ate >= Fat.comecaEm(db(), p, N.contaDaFatura(db(), p.c.banco), atual());
    return `<div class="orc parc"><span class="barra"><b>${esc(p.c.nome)}</b><strong>${brl(p.c.valor)}</strong></span><span class="trilho"><i style="width:${p.k / p.n * 100}%"></i></span><small>Parcela ${p.k} de ${p.n}. ${p.faltam ? `${p.faltam === 1 ? "Falta 1" : `Faltam ${p.faltam}`}: ${brl(p.resto)}, até ${N.mesAno(p.ate)}` : "É a última"}</small>${d ? bt("debito", `Já está em Contas${d.nome !== p.c.nome ? ` como ${esc(d.nome)}` : ""}`, "linkb", d.id) : pode ? bt("levar", "Levar para Contas", "linkb", p.c.id, `aria-label="Levar ${esc(p.c.nome)} para Contas"`) : ""}</div>`; }).join("")}</section>`;
}
const parcelaDe = id => Fat.parceladas([db()[id]])[0];
function jLevar(id) {
  const p = parcelaDe(id), conta = N.contaDaFatura(db(), p.c.banco), ini = Fat.comecaEm(db(), p, conta, atual()), meses = []; for (let m = p.c.ym; m <= p.ate && meses.length < 12; m = N.addMes(m, 1)) meses.push(m);
  const itens = N.lista(db(), "item").filter(x => x.lista === "contas" && (!x.fim || x.fim >= ini) && x.tipo !== "unica");
  abrir(`<form class="pilha" data-f="levar"><h2>Levar para Contas</h2><input type="hidden" name="id" value="${esc(id)}"><p>${esc(p.c.nome)}: ${brl(p.c.valor)} por mês, até ${N.mesAno(p.ate)}. Depois some sozinha.</p>
    <label class="campo">Nome em Contas<input name="nome" required maxlength="40" autocomplete="off" placeholder="Celular, bicicleta…" value="${esc(p.c.nome.slice(0, 40))}"></label>
    <label class="campo">Aparece a partir de<select name="inicio">${opcoes(meses.map(m => [m, N.mesAno(m)]), ini)}</select></label>
    <label class="campo">Qual conta é a fatura do ${Fat.BANCOS[p.c.banco]}?<select name="conta">${opcoes([...itens.map(x => [x.id, x.nome]), ["", "Nenhuma: ela não está em Contas"]], conta?.id || "")}</select></label>
    <p class="suave">O app desconta esta parcela da conta da fatura. As duas juntas dão o total que você paga, sem contar duas vezes.</p><p class="erro"></p><button class="bt">Levar para Contas</button>${cancelar}</form>`);
}
async function lerArquivo(arq) {
  if (!arq) return; let r; ui.impErro = "";
  try { r = arq.size > 2e7 ? { erro: "Este arquivo é grande demais para ser uma fatura." } : Fat.ler(Fat.decodificar(new Uint8Array(await arq.arrayBuffer())), arq.name); } catch { r = { erro: "Não consegui ler este arquivo." }; }
  if (r.erro) { ui.impErro = r.erro; return pintar(true); }
  const banco = r.banco || ui.banco, conta = r.tipo === "conta"; ui.imp = r; pintar();
  const ds = r.itens.map(x => x.data).sort();
  abrir(`<form class="pilha" data-f="importar"><h2>${conta ? "Extrato da conta" : "Fatura do cartão"}</h2><p>${plural(r.itens.length, conta ? "lançamento" : "compra", conta ? "lançamentos" : "compras")}, de ${N.diaMes(ds[0])} a ${N.diaMes(ds.at(-1))}. ${conta ? "Saídas" : "Total"}: <strong>${brl(N.soma(r.itens.filter(x => !conta || x.valor > 0), x => x.valor))}</strong></p>
    <label class="campo">Banco<select name="banco">${opcoes(Object.entries(Fat.BANCOS), banco)}</select></label>${conta ? `<input type="hidden" name="venc" value="${r.venc}">` : `<label class="campo">Vencimento da fatura<input name="venc" type="date" required value="${r.venc}"></label>`}
    <p class="suave">Se você já importou este período, o app troca pelo novo e mantém as categorias que escolheu.</p><p class="erro"></p><button class="bt">Importar</button>${cancelar}</form>`);
}
// A escolha vale para a compra e para as outras da mesma loja que ainda estão sem categoria.
function classificar(id, grupo) {
  const c = vivo(id); if (!c) return;
  if (c.k !== "compra") { const volta = copia([id]); por({ ...c, grupo: grupo || undefined }); pintar(); if (grupo) avisar(`${c.nome}: ${db()[grupo].nome}.`, volta); return; }
  const k = Fat.chaveLoja(c.nome), irmas = grupo ? N.lista(db(), "compra").filter(x => x.id !== id && !Fat.grupoDe(db(), x) && Fat.chaveLoja(x.nome) === k) : [], volta = copia([id, ...irmas.map(x => x.id), Fat.idRegra(c.nome)]);
  por(...[c, ...irmas].map(x => ({ ...x, grupo }))); por(...Fat.aprender(db(), [c.nome])); pintar();
  if (grupo) avisar(`${c.nome}: ${db()[grupo].nome}${irmas.length ? `, com outras ${irmas.length}` : ""}.`, volta);
}
function jGrupo(id, compra = "") {
  const g = vivo(id);
  abrir(`<form class="pilha" data-f="grupo"><h2>${g ? "Mudar categoria" : "Nova categoria"}</h2><input type="hidden" name="id" value="${esc(g ? id : "")}"><input type="hidden" name="compra" value="${esc(compra)}"><label class="campo">Nome<input name="nome" required maxlength="30" autocomplete="off" value="${esc(g?.nome)}"></label><p class="erro"></p><button class="bt">Salvar</button>${g ? bt("apagarGrupo", "Apagar", "bt perigo", id) + '<p class="suave">O que estava nela volta a ficar sem categoria.</p>' : ""}${cancelar}</form>`);
}
function vCategorias() {
  const n = new Map(); for (const c of N.lista(db(), "compra")) n.set(c.grupo, (n.get(c.grupo) || 0) + 1);
  const nc = new Map(); for (const x of [...N.lista(db(), "item").filter(x => x.lista === "contas" && !Fat.ehFatura(db(), x)), ...N.lista(db(), "debito")]) { const g = Fat.grupoConta(db(), x); nc.set(g, (nc.get(g) || 0) + 1); }
  return `<div class="topo">${topoSimples("Categorias", ui.volta)}</div><div class="corpo pilha estreito"><p class="suave">São as mesmas em Contas e em Faturas.</p><div>${N.grupos(db()).map(g => `<div class="linha"><span><b>${esc(g.nome)}</b><small>${plural(nc.get(g.id) || 0, "conta", "contas")}, ${plural(n.get(g.id) || 0, "compra", "compras")}</small></span>${bt("grupo", "Mudar", "linkb", g.id, `aria-label="Mudar ${esc(g.nome)}"`)}</div>`).join("")}</div>${bt("grupo", "Nova categoria", "bt")}</div>`;
}

// ---- consulta da versão antiga --------------------------------------------------------------------
const temArquivo = () => ["entrada", "lanc"].some(k => N.lista(db(), k).length);
function vAntigo() {
  const todos = V1.arquivo(db(), hoje()), meses = [...new Set(todos.map(x => x.ym))].sort(), ym = meses.includes(ui.aym) ? ui.aym : meses.filter(m => m <= atual()).at(-1) || meses[0], i = meses.indexOf(ym), ls = todos.filter(x => x.ym === ym), rec = ls.filter(x => x.tipo === "Receita"), gas = ls.filter(x => x.tipo === "Gasto"), cs = new Map();
  for (const g of gas) cs.set(g.cat, [...(cs.get(g.cat) || []), g]);
  const linha = x => `<div class="linha"><span><b>${esc(x.nome)}</b><small>${[x.data ? N.diaMes(x.data) : "", esc(x.meio)].filter(Boolean).join(", ")}</small></span><strong>${brl(x.valor)}</strong></div>`, soma = v => N.soma(v, x => x.valor);
  if (!ym) return `<div class="topo">${topoSimples("Versão antiga", "ajustes")}</div><div class="corpo"><p>Não há registros da versão antiga.</p></div>`;
  return `<div class="topo">${topoSimples("Versão antiga", "ajustes")}${olho()}<div class="barra">${bt("mesAnt", svg(I.voltar), "icone", meses[i - 1] || "", `aria-label="Mês anterior" style="margin-left:-12px" ${i ? "" : "disabled"}`)}<p class="rotulo">${maiuscula(N.mesAno(ym))}</p>${bt("mesAnt", svg(I.frente), "icone", meses[i + 1] || "", `aria-label="Próximo mês" style="margin-right:-12px" ${meses[i + 1] ? "" : "disabled"}`)}</div>
    <div class="legenda"><div><i style="background:${CORES.depois}"></i><span>Receitas</span><strong>${brl(soma(rec))}</strong></div><div><i style="background:${CORES.contas}"></i><span>Gastos</span><strong>${brl(soma(gas))}</strong></div></div></div>
  <div class="corpo largo pilha"><section><h2>Receitas</h2>${rec.map(linha).join("") || '<p class="suave">Nenhuma neste mês.</p>'}</section><section><h2>Gastos</h2>${[...cs].sort((a, b) => soma(b[1]) - soma(a[1])).map(([c, v]) => abre("a|" + c, `<span><b>${esc(c)}</b><small>${plural(v.length, "registro", "registros")}</small></span><strong>${brl(soma(v))}</strong>`, () => v.map(linha).join(""))).join("") || '<p class="suave">Nenhum neste mês.</p>'}</section>
    <section class="pilha">${bt("csv", "Baixar tudo em planilha", "bt oco")}<p class="suave">O arquivo abre no Excel ou no Google Planilhas. Ele sai sem senha: guarde em um lugar seu.</p></section></div>`;
}
function baixar(nome, texto, tipo) { const u = URL.createObjectURL(new Blob([texto], { type: tipo })), a = Object.assign(document.createElement("a"), { href: u, download: nome }); a.click(); setTimeout(() => URL.revokeObjectURL(u), 9e3); }
function csvAntigo() {
  const cel = t => { const s = String(t); return `"${(/^[=+\-@\t]/.test(s) ? "'" + s : s).replace(/"/g, '""')}"`; }; // nome que começa com = viraria fórmula
  return "\ufeff" + [["Mês", "Data", "Tipo", "Nome", "Categoria", "Valor", "Forma"].map(cel).join(";"), ...V1.arquivo(db(), hoje()).map(x => [cel(x.ym), cel(x.data && x.data.split("-").reverse().join("/")), cel(x.tipo), cel(x.nome), cel(x.cat), (x.valor / 100).toFixed(2).replace(".", ","), cel(x.meio)].join(";"))].join("\r\n");
}

// ---- ajustes ------------------------------------------------------------------------------------
function vAjustes() {
  const s = Y.status, on = !!D.sync;
  return `<div class="topo"><div class="barra" style="justify-content:flex-start"><a class="icone" style="margin-left:-12px" href="#contas" aria-label="Voltar">${svg(I.voltar)}</a><h1 style="font-size:22px">Ajustes</h1></div></div>
  <div class="corpo largo pilha"><section class="pilha"><h2>Celular e computador</h2>${on ? `<p>${s.t === "erro" ? `<span class="erro">${esc(s.msg)}</span>` : s.t === "indo" ? "Sincronizando…" : s.quando ? `Sincronizado às ${new Date(s.quando).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}.` : "Conectado."}</p><p class="suave">Repositório ${esc(D.sync.repo)}</p><div class="dupla">${bt("sincronizar", "Sincronizar agora", "bt")}${bt("desconectar", "Desconectar", "bt oco")}</div>` : `<p>Conecte uma nuvem sua para usar os mesmos dados nos dois aparelhos. Só vai para lá conteúdo já embaralhado.</p>${bt("conectar", "Conectar a nuvem", "bt")}`}
    <h2 style="padding-top:12px">Backup</h2><p class="suave">O arquivo sai embaralhado e só abre com sua senha ou com o código de recuperação.</p><div class="dupla">${bt("backup", "Baixar backup", "bt oco")}${bt("restaurar", "Restaurar", "bt oco")}</div></section>
  <section class="pilha">${temArquivo() ? `<h2>Versão antiga</h2><p class="suave">Tudo o que você registrou antes continua guardado, só para consulta.</p><a class="bt oco" href="#antigo">Ver receitas e gastos antigos</a>` : ""}<h2 style="padding-top:12px">Segurança</h2><label class="marca"><input type="checkbox" id="manter" ${aberto ? "checked" : ""}><span><b>Manter aberto neste aparelho</b><br><span class="suave">Desligado, o app pede a senha toda vez que abrir.</span></span></label><div class="dupla">${bt("trocarSenha", "Trocar a senha", "bt oco")}${bt("trancar", "Trancar agora", "bt oco")}</div>${bt("novoCodigo", "Gerar outro código de recuperação", "bt oco")}
    ${bt("apagarTudo", "Apagar tudo deste aparelho", "linkb alerta")}</section></div>`;
}
const passos = `<ol class="passos"><li>No GitHub, <a href="https://github.com/new" target="_blank" rel="noopener">crie um repositório</a> <b>privado</b>, só para isto. Sugestão de nome: <b>eighth-wonder-cofre</b>.</li><li>Abra <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">criar token</a>. Em <b>Repository access</b>, marque <b>Only select repositories</b> e escolha esse repositório.</li><li>Em <b>Permissions</b>, adicione <b>Contents</b> com <b>Read and write</b>. Gere o token e cole aqui.</li></ol>`;
const formNuvem = (f, t) => `<form class="pilha" data-f="${f}"><h2>${t}</h2><details ${f === "conectar" ? "open" : ""}><summary>Como preparar</summary>${passos}</details><label class="campo">Repositório<input name="repo" required autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="usuario/eighth-wonder-cofre"></label><label class="campo">Token<input name="token" type="password" required autocomplete="off" placeholder="github_pat_…"></label><label class="campo">Senha do app<input name="senha" type="password" required autocomplete="current-password"></label>${f === "entrarNuvem" ? manterHtml : ""}<p class="erro"></p><button class="bt">Conectar</button>${f === "conectar" ? bt("fechar", "Cancelar", "bt oco") : bt("inicio", "Voltar", "bt oco")}</form>`;
const manterHtml = `<label class="marca"><input type="checkbox" name="manter" checked><span><b>Manter aberto neste aparelho</b><br><span class="suave">Mais rápido no dia a dia: quem protege é o bloqueio de tela. Desmarque se outras pessoas usam este aparelho.</span></span></label>`;

// ---- primeira vez e tela de senha ---------------------------------------------------------------
const capa = (t, p, corpo) => `<div class="entrada"><div class="topo" style="padding-top:calc(48px + env(safe-area-inset-top));padding-bottom:28px"><h1 class="grande" style="font-size:36px">${t}</h1><p style="margin-top:8px">${p}</p></div><div class="corpo"><div class="estreito pilha">${corpo}</div></div></div>`;
const FASES = {
  novo: () => capa("The Eighth Wonder", "Seus dados ficam embaralhados neste aparelho. Nenhum banco é conectado.", `<form class="pilha" data-f="criar"><h2>Crie sua senha</h2><p>Use pelo menos 10 caracteres. Uma frase curta funciona bem.</p><label class="campo">Senha<input name="senha" type="password" minlength="10" required autocomplete="new-password"></label><label class="campo">Repita a senha<input name="de_novo" type="password" minlength="10" required autocomplete="new-password"></label>${manterHtml}<p class="erro"></p><button class="bt">Começar</button></form>${bt("jaUso", "Já uso em outro aparelho", "linkb")}<br>${bt("restaurar", "Tenho um arquivo de backup", "linkb")}`),
  codigo: () => capa("Guarde este código", "Se você esquecer a senha, só ele abre seus dados. Ninguém consegue recuperar por você.", `<p class="codigo" id="codigo">${ui.codigo}</p>${bt("copiarCodigo", "Copiar", "bt oco")}<p>Anote no papel ou num gerenciador de senhas. Ele não vai aparecer de novo.</p><label class="marca"><input type="checkbox" id="guardei"><b>Já guardei o código em um lugar seguro</b></label>${bt("guardado", "Continuar", "bt", "", "disabled")}`),
  nuvem: () => capa("Entrar neste aparelho", "Use o mesmo repositório e a mesma senha do outro aparelho.", formNuvem("entrarNuvem", "Sua nuvem")),
  trancado: () => capa("The Eighth Wonder", "Digite sua senha para abrir.", `<form class="pilha" data-f="entrar"><label class="campo">Senha ou código de recuperação<input name="senha" type="password" required autocomplete="current-password" autofocus></label>${manterHtml.replace("checked", "")}<p class="erro"></p><button class="bt">Abrir</button></form>`),
};

// ---- rotas e pintura --------------------------------------------------------------------------
const ROTAS = { contas: vContas, receitas: vReceitas, dividas: vDividas, faturas: vFaturas, previsao: vPrevisao, ajustar: vAjustar, categorias: vCategorias, ajustes: vAjustes, antigo: vAntigo };
const rota = () => { const r = location.hash.slice(1); return Object.hasOwn(ROTAS, r) ? r : "contas"; };
// O atalho no ícone do app abre direto a anotação. "registrar" é o endereço que já está nos aparelhos.
const atalho = () => ["#anotar", "#registrar"].includes(location.hash) && (history.replaceState(null, "", "#contas"), true);
let ultima = "", devendo = false, pronto = false;
function pintar(topo) {
  const foco = document.activeElement, sel = foco && tela.contains(foco) ? foco.id ? "#" + CSS.escape(foco.id) : foco.dataset.a ? `[data-a="${foco.dataset.a}"][data-v="${CSS.escape(foco.dataset.v || "")}"]` : null : null;
  if (fase) { menu.hidden = true; document.body.classList.add("sem-menu"); tela.innerHTML = FASES[fase](); scrollTo(0, 0); return; }
  const r = rota(); menu.hidden = false; document.body.classList.remove("sem-menu");
  menu.innerHTML = [["contas", "Contas"], ["receitas", "Receitas"], ["dividas", "Dívidas"], ["faturas", "Faturas"], ["previsao", "Previsão"]].map(([k, t]) => `<a href="#${k}" ${k === (r === "ajustar" ? "previsao" : r) ? 'aria-current="page"' : ""}>${svg(I[k])}${t}</a>`).join("");
  document.body.classList.toggle("oculto", oculto); tela.innerHTML = ROTAS[r]();
  if (topo || r !== ultima) scrollTo(0, 0); else if (sel) tela.querySelector(sel)?.focus({ preventScroll: true });
  ultima = r; devendo = false;
}
// Mudança vinda da nuvem não pode apagar o que está sendo digitado.
const pintarComCuidado = () => { if (fase || !pronto) return; if (tela.contains(document.activeElement) && /INPUT|SELECT/.test(document.activeElement.tagName) && document.activeElement.type !== "checkbox") devendo = true; else pintar(); };
// Pintar entre o apertar e o soltar trocaria o botão de lugar e o toque se perderia: espera o dedo sair.
let apertado = false;
addEventListener("pointerdown", () => { apertado = true; }, true);
for (const t of ["pointerup", "pointercancel"]) addEventListener(t, () => setTimeout(() => { apertado = false; }, 0), true);
const depois = f => setTimeout(() => apertado ? depois(f) : f(), apertado ? 30 : 0);
tela.addEventListener("focusout", () => depois(() => devendo && pintarComCuidado()));
addEventListener("hashchange", () => { fechar(); if (fase) return; ui.impErro = ""; if (rota() === "categorias" && ["contas", "faturas"].includes(ultima)) ui.volta = ultima; if (ultima === "ajustar" && rota() !== "ajustar" && ui.aj) { if (contaAjuste().rs.length) avisar(`Você saiu sem salvar: ${N.nomeMes(ui.aj.ym)} ficou como estava.`); ui.aj = null; } const quer = atalho(); pintar(true); if (quer) jNota(""); });

// ---- ações ------------------------------------------------------------------------------------
const A = {
  fechar, inicio: () => { fechar(); fase = "novo"; pintar(); }, jaUso: () => { fase = "nuvem"; pintar(); },
  mes: n => { ui.ym = +n ? N.addMes(ui.ym, +n) : atual(); pintar(true); }, irMes: m => { ui.ym = m; pintar(true); }, visto: () => { por({ ...db().versao2, visto: true }); pintar(); },
  fatia: id => { if (id !== "outras") { ui.abertos.add("z|" + id); pintar(); } ($(`[data-g="${CSS.escape("z|" + id)}"]`) || $("#gastos details:nth-last-of-type(1)")).scrollIntoView({ block: "center", behavior: "smooth" }); },
  limites: v => jLimites(...v.split("|")), conferir: jConferir,
  semLimites: v => { const [b, ym] = v.split("|"), rs = [...N.limites(db(), b, ym).keys()].flatMap(g => N.mudarLimite(db(), b, g, ym, null, "frente")), volta = copia(rs.map(r => r.id)); por(...rs); fechar(); pintar(); avisar("Limites tirados.", volta); },
  olho: () => { oculto = !oculto; try { localStorage.setItem("eighth-oculto", oculto ? "1" : ""); } catch { /* vale até fechar o app */ } $("#aviso").innerHTML = ""; pintar(); },
  local: nome => { const f = janela.querySelector("form"); f.elements.nome.value = nome; refazerNota(f); },
  verAberta: b => { ui.banco = b; ui.abertos.add("notas"); location.hash = "faturas"; },
  anotar: b => jNota("", b), nota: id => jNota(id),
  tirarNota: id => { const ids = idsNota(vivo(id)), volta = copia(ids); tirar(...ids); fechar(); pintar(); avisar("Compra apagada.", volta); },
  notaProxima: id => { const n = N.notasSoltas(db(), vivo(id).banco).find(n => n.id === id); por({ ...vivo(id), para: N.addMes(n.ym, 1) }); pintar(); },
  fecha: b => abrir(`<form class="pilha" data-f="fecha"><h2>Fatura do ${Fat.BANCOS[b]}</h2><input type="hidden" name="banco" value="${b}">${camposFecha(vivo("fecha-" + b))}<p class="suave">Veja no app do banco o dia do vencimento e o do fechamento. Compra feita no dia em que fecha já vai para a fatura seguinte.</p><p class="erro"></p><button class="bt">Salvar</button>${cancelar}</form>`),
  marcar, novoItem: q => jItem("", q), mudar: id => db()[id].k === "debito" ? jValor(id) : N.linhas(db(), ui.ym, "contas").some(l => l.id === id && l.limites) ? jLimites(N.bancoDe(db(), db()[id]), ui.ym) : jItem(id),
  pular: id => { const ym = ui.ym, v = N.idValor(ym, id), volta = copia([v, N.idFeito(ym, id)]); por({ ...(db()[v] || {}), id: v, k: "valor", ym, item: id, pula: true, del: undefined }); tirar(N.idFeito(ym, id)); fechar(); pintar(); avisar(`${db()[id].nome}: fora de ${N.nomeMes(ym)}.`, volta); },
  apagarItem: id => { const it = db()[id], volta = copia([id]); if (it.inicio >= ui.ym) tirar(id); else por({ ...it, fim: N.addMes(ui.ym, -1) }); fechar(); pintar(); avisar(`${it.nome}: apagado.`, volta); },
  mesPym: v => { const um = N.addMes(atual(), 1); ui.pym = +v ? N.addMes(ui.pym > um ? ui.pym : um, +v) : um; pintar(); },
  mesPrev: m => { ui.pym = m; ui.aj = novoAjuste(m); location.hash = "ajustar"; }, voltarValor: id => porAjuste(id, linhaDe(id).valor),
  tirarDaqui: id => { const x = linhaDe(id), { cent, p } = contaAjuste(), v = cent[id] ?? x.valor; porAjuste(id, v - Math.max(0, Math.min(-p.sobra, v - x.min))); },
  salvarAjuste: () => { const { rs, p } = contaAjuste(), volta = copia(rs.map(r => r.id)), mes = maiuscula(N.nomeMes(p.ym)); if (!rs.length) return; por(...rs); ui.aj = null; location.hash = "previsao"; avisar(p.sobra < 0 ? `${mes}: ainda faltam ${brl(-p.sobra)}.` : p.sobra ? `${mes}: sobram ${brl(p.sobra)}.` : `${mes} fechou.`, volta); },
  salarioPrev: jSalario, tirarSalario: m => { tirar("prev-" + m); fechar(); pintar(); },
  receita: jReceita, maisDesc: () => { $("#descontos").insertAdjacentHTML("beforeend", linhaDesc()); $("#descontos").lastElementChild.children[0].focus(); },
  repetir: id => { const r = N.repetida(db()[id], ui.ym); por(r); pintar(); avisar(`${nomeReceita(r)} repetido em ${N.nomeMes(ui.ym)}.`, () => tirar(r.id)); },
  apagar: id => { const volta = copia([id]), nome = nomeReceita(db()[id]); tirar(id); fechar(); pintar(); avisar(`${nome}: apagado.`, volta); },
  levar: jLevar, juntar: id => { const volta = copia([id]), nome = db()[id].nome; tirar(id); fechar(); pintar(); avisar(`${nome}: de volta na fatura.`, volta); },
  debito: jDebito, jQuitar: id => { const d = db()[id], s = N.situacao(db(), d); abrir(`<form class="pilha" data-f="quitar"><h2>Quitar ${esc(d.nome)}</h2><input type="hidden" name="id" value="${esc(id)}"><p>O valor sai do placar de ${N.nomeMes(atual())}, e a dívida não aparece mais nos próximos meses.</p><label class="campo">Quanto você pagou para quitar<input name="valor" required inputmode="decimal" autocomplete="off" value="${reais(s.falta)}"></label><p class="erro"></p><button class="bt">Quitar</button>${cancelar}</form>`); },
  banco: b => { ui.banco = b; ui.fym = ui.tipo = ui.impErro = ""; pintar(true); }, tipoFat: t => { ui.tipo = t; pintar(true); }, mesFat: m => { ui.fym = m; pintar(true); }, mesAnt: m => { ui.aym = m; pintar(true); },
  tirarFatura: () => { const { cs, ym } = vistaFatura(), ids = cs.map(c => c.id), volta = copia(ids); tirar(...ids); pintar(true); avisar(`Importação de ${N.nomeMes(ym)} apagada.`, volta); },
  grupo: id => jGrupo(id), apagarGrupo: id => { const g = db()[id], volta = copia([id]); tirar(id); fechar(); pintar(); avisar(`${g.nome}: apagada.`, volta); },
  csv: () => baixar(`eighth-wonder-antigo-${hoje()}.csv`, csvAntigo(), "text/csv;charset=utf-8"),
  conectar: () => abrir(formNuvem("conectar", "Conectar a nuvem")), sincronizar: () => Y.sincronizar(), desconectar: async () => { await Y.desconectar(); pintar(); },
  backup: async () => baixar(`eighth-wonder-${hoje()}.json`, JSON.stringify(await B.pacote()), "application/json"),
  restaurar: () => abrir(`<form class="pilha" data-f="restaurar"><h2>Restaurar backup</h2><p>O backup é somado ao que já está neste aparelho. Em caso de conflito, fica a versão mais nova.</p><label class="campo">Arquivo<input name="arq" type="file" accept=".json,application/json" required></label><label class="campo">Senha ou código de recuperação<input name="senha" type="password" required autocomplete="current-password"></label><p class="erro"></p><button class="bt">Restaurar</button>${bt("fechar", "Cancelar", "bt oco")}</form>`),
  trocarSenha: () => abrir(`<form class="pilha" data-f="trocarSenha"><h2>Trocar a senha</h2><label class="campo">Senha atual ou código de recuperação<input name="atual" type="password" required autocomplete="current-password"></label><label class="campo">Senha nova<input name="nova" type="password" minlength="10" required autocomplete="new-password"></label><label class="campo">Repita a senha nova<input name="de_novo" type="password" minlength="10" required autocomplete="new-password"></label><p class="erro"></p><button class="bt">Trocar</button>${bt("fechar", "Cancelar", "bt oco")}</form>`),
  novoCodigo: () => abrir(`<form class="pilha" data-f="novoCodigo"><h2>Outro código de recuperação</h2><p>O código antigo deixa de valer.</p><label class="campo">Senha<input name="senha" type="password" required autocomplete="current-password"></label><p class="erro"></p><button class="bt">Gerar código</button>${bt("fechar", "Cancelar", "bt oco")}</form>`),
  trancar: async () => { await B.persistir(); await B.manterAberto(false); location.hash = ""; location.reload(); },
  apagarTudo: () => abrir(`<div class="pilha"><h2>Apagar tudo deste aparelho?</h2><p>${D.sync ? "Os dados continuam na nuvem e no outro aparelho." : "<strong>Não há nuvem conectada.</strong> Sem um backup, você perde tudo."}</p>${bt("apagarMesmo", "Apagar", "bt perigo")}${bt("fechar", "Cancelar", "bt")}</div>`),
  apagarMesmo: async () => { await B.apagarTudo(); location.hash = ""; location.reload(); },
  copiarCodigo: async () => { try { await navigator.clipboard.writeText(ui.codigo); avisar("Código copiado."); } catch { avisar("Não consegui copiar. Anote à mão."); } },
  guardado: () => { ui.codigo = null; fase = ""; pronto = true; pintar(true); },
};
document.addEventListener("click", async e => {
  const b = e.target.closest("[data-a]"); if (!b || b.disabled) return;
  if (b.dataset.a === "tirarDesc") { const f = b.form; b.parentElement.remove(); $("#liquido").innerHTML = liquidoHtml(lerReceita(f)); return; }
  try { await A[b.dataset.a]?.(b.dataset.v); } catch (x) { console.error(x); avisar("Algo deu errado: " + x.message); }
});

// Formulários: devolver um texto mostra o erro e mantém a janela aberta.
const F = {
  criar: async f => { if (f.senha !== f.de_novo) return "As duas senhas estão diferentes."; aberto = !!f.manter; ui.codigo = await B.criar(f.senha, aberto); fase = "codigo"; pintar(); },
  entrar: async f => { aberto = !!f.manter; if (!await B.entrar(f.senha, aberto)) return pareceCodigo(f.senha) ? "Este código não abre seus dados." : "Senha errada."; fase = ""; await comecar(); },
  entrarNuvem: async f => { await Y.conectar(f.repo, f.token, f.senha, true); aberto = !!f.manter; await B.manterAberto(aberto); fase = ""; await comecar(); },
  conectar: async f => { await Y.conectar(f.repo, f.token, f.senha); fechar(); await converter(); pintar(); avisar("Nuvem conectada."); Y.agendar(); },
  restaurar: async f => { const eraNovo = !D.k; let p; try { p = JSON.parse(await f.arq.text()); } catch { return "Não consegui ler este arquivo."; } await B.receber(p, f.senha); if (eraNovo) await B.manterAberto(aberto = true); fechar(); fase = ""; pronto = true; await converter(); pintar(true); avisar("Backup restaurado."); Y.agendar(); },
  trocarSenha: async f => { if (f.nova !== f.de_novo) return "As duas senhas novas estão diferentes."; if (!await B.trocarSenha(f.atual, f.nova)) return "A senha atual está errada."; fechar(); avisar("Senha trocada. Ela vale também no outro aparelho depois de sincronizar."); },
  novoCodigo: async f => { const c = await B.trocarCodigo(f.senha); if (!c) return "Senha errada."; ui.codigo = c; fechar(); fase = "codigo"; pintar(); },
  item: f => {
    const v = N.lerValor(f.valor), velho = vivo(f.id), { ym, tipo } = f, id = f.id || novoId("it"), nome = f.nome.trim(); if (!nome) return "Escreva o nome."; if (!v && tipo !== "variavel") return "Escreva o valor.";
    const cg = f.grupo == null ? { grupo: velho?.grupo, rs: [] } : lerGrupo(f); if (cg.erro) return cg.erro;
    const antes = velho && N.valorDe(db(), velho, ym), ok = velho && vivo(N.idFeito(ym, id)), rs = [...cg.rs], vm = N.idValor(ym, id);
    const it = { ...(velho || {}), id, k: "item", nome, tipo, grupo: cg.grupo, lista: f.lista, destino: f.lista === "outros" ? f.destino : velho?.destino, inicio: velho?.inicio || ym, fim: tipo === "unica" ? ym : velho?.tipo === "unica" ? undefined : velho?.fim, del: undefined };
    if (!velho && tipo !== "variavel") it.valor = v;
    else if (tipo === "variavel" || tipo === "unica" || (f.vale === "so" && velho.tipo === "fixa")) { if (v ? v !== antes : antes != null) rs.push({ id: vm, k: "valor", ym, item: id, valor: v || undefined, del: undefined }); }
    else if (v !== antes || velho.tipo !== "fixa") { rs.push({ id: N.idDesde(ym, id), k: "desde", ym, item: id, valor: v, del: undefined }); if (vivo(vm)) tirar(vm); }
    if (ok && v && v !== ok.valor) rs.push({ ...ok, valor: v });
    por(it, ...rs); fechar(); pintar();
  },
  valor: f => {
    const v = N.lerValor(f.valor), ok = N.idFeito(f.ym, f.id), x = db()[f.id]; if (!v) return "Escreva o valor.";
    por({ ...(vivo(N.idValor(f.ym, f.id)) || {}), id: N.idValor(f.ym, f.id), k: "valor", ym: f.ym, item: f.id, valor: v, del: undefined }, ...(f.marcar ? [{ id: ok, k: "feito", ym: f.ym, item: f.id, valor: v, data: hoje(), del: undefined }] : vivo(ok) ? [{ ...db()[ok], valor: v }] : []));
    fechar(); pintar(); if (f.marcar) avisar(`${x.nome}: ${brl(v)}.`);
  },
  receita: (f, form) => {
    const r = lerReceita(form); if (!r.bruto) return "Escreva o valor bruto."; if (N.liquido(r) < 0) return "Os descontos estão maiores que o valor bruto."; if (f.tipo === "outros" && !f.nome.trim()) return "Diga o que é esta receita.";
    por({ ...(vivo(f.id) || {}), id: f.id || novoId("rc"), k: "receita", tipo: f.tipo, nome: f.nome.trim(), ym: f.ym, data: f.data || undefined, ...r, del: undefined }); ui.ym = f.ym; fechar(); pintar();
  },
  debito: f => {
    const valor = N.lerValor(f.valor), n = Math.round(+f.n), pagas = Math.round(+f.pagas), nome = f.nome.trim(); if (!nome) return "Escreva o nome."; if (!valor) return "Escreva o valor da parcela."; if (!(n >= 1)) return "Escreva o total de parcelas."; if (!(pagas >= 0 && pagas < n)) return "As já pagas precisam ser menos que o total.";
    const cg = lerGrupo(f); if (cg.erro) return cg.erro;
    por(...cg.rs, { ...(vivo(f.id) || {}), id: f.id || novoId("db"), k: "debito", nome, valor, n, pagas, inicio: f.inicio, grupo: cg.grupo, del: undefined }); fechar(); pintar(); if (!f.id) avisar(`${nome}: já está em Contas.`);
  },
  limites: f => {
    const { banco, ym } = f, lim = N.limites(db(), banco, ym), ps = Object.entries(f).filter(([k]) => k.startsWith("l|")).map(([k, t]) => [k.slice(2), /\d/.test(t) ? N.lerValor(t) : null]); if (!ps.some(([, v]) => v != null)) return "Ponha pelo menos um limite.";
    const rs = ps.map(([g, v]) => [g, g ? v : v || 0]).filter(([g, v]) => v !== (lim.get(g) ?? null)).flatMap(([g, v]) => N.mudarLimite(db(), banco, g, ym, v, f.vale || "frente"));
    if (!N.contaDaFatura(db(), banco)) rs.push({ id: novoId("it"), k: "item", nome: "Fatura do cartão", lista: "contas", tipo: "variavel", inicio: ym, banco, del: undefined });
    const volta = copia(rs.map(r => r.id)); por(...rs); fechar(); pintar(); avisar(`Limites de ${N.nomeMes(ym)} salvos.`, volta);
  },
  conferir: f => {
    const a = N.fatura(db(), f.banco, N.faturaDe(db(), f.banco, hoje())), valor = N.lerValor(f.valor) - a.base - a.anotado; if (valor <= 0) return "Não há diferença para anotar.";
    const id = novoId("nt"), volta = copia([id]); por({ id, k: "nota", banco: f.banco, valor, nome: "Não lembro onde", data: hoje(), ajuste: true, del: undefined }); fechar(); pintar(); avisar(`${brl(valor)} anotados em Outros.`, volta);
  },
  fecha: f => { const r = lerFecha(f, f.banco); if (!r) return "Confira os dias: o vencimento vai de 1 a 31, e o fechamento é de 1 a 20 dias antes."; por(r); fechar(); pintar(); },
  nota: f => {
    const valor = N.lerValor(f.valor), pix = f.modo === "pix", velho = vivo(f.id), nome = f.nome.trim(), ym = f.data.slice(0, 7), fecha = pix || vivo("fecha-" + f.modo) ? null : lerFecha(f, f.modo);
    if (!valor) return "Escreva o valor."; if (!f.data || f.data > hoje()) return "Escolha o dia da compra, até hoje."; if (!pix && !fecha && !vivo("fecha-" + f.modo)) return "Diga o dia em que a fatura vence, de 1 a 31, e quantos dias antes ela fecha.";
    const mesma = velho && !!velho.avulso === pix, id = mesma ? f.id : novoId(pix ? "it" : "nt"), cg = lerGrupo(f); if (cg.erro) return cg.erro; const rs = [...(fecha ? [fecha] : []), ...cg.rs];
    if (pix) rs.push({ ...(mesma ? velho : {}), id, k: "item", nome: nome || "Compra", lista: "contas", tipo: "unica", avulso: true, grupo: cg.grupo, inicio: ym, fim: ym, valor, del: undefined }, { id: N.idFeito(ym, id), k: "feito", ym, item: id, valor, data: f.data, del: undefined });
    else rs.push({ id, k: "nota", banco: f.modo, valor, nome, data: f.data, grupo: cg.grupo, ...(mesma && velho.data === f.data && velho.para ? { para: velho.para } : {}), del: undefined });
    const novos = rs.map(r => r.id), fora = idsNota(velho).filter(i => !novos.includes(i)), volta = copia([...novos.filter(i => !i.startsWith("fecha-")), ...fora]);
    tirar(...fora); por(...rs); if (!pix && nome && cg.grupo) por(...Fat.aprender(db(), [nome])); fechar(); if (pix) ui.ym = ym; pintar();
    if (pix) avisar(`${brl(valor)} saiu de ${N.nomeMes(ym)}.`, volta);
    else { const n = N.notasSoltas(db(), f.modo).find(n => n.id === id); avisar(n ? `${brl(valor)} na fatura de ${N.nomeMes(n.ym)}. ${dizCabe(f.modo, n)}` : `${brl(valor)}: essa compra já está na fatura importada.`, volta); }
  },
  salarioPrev: f => { const valor = N.lerValor(f.valor); if (!valor) return "Escreva o valor."; por({ id: "prev-" + f.ym, k: "previsao", ym: f.ym, valor, del: undefined }); fechar(); pintar(); avisar(`Salário previsto: ${brl(valor)} a partir de ${N.nomeMes(f.ym)}.`); },
  levar: f => {
    const p = parcelaDe(f.id), nome = f.nome.trim(); if (!nome) return "Escreva o nome.";
    const rs = Fat.separar(db(), p, { ...f, nome }), volta = copia(rs.map(r => r.id)); por(...rs); fechar(); pintar(); avisar(`${nome}: em Contas a partir de ${N.nomeMes(f.inicio)}.`, volta);
  },
  quitar: f => {
    const v = N.lerValor(f.valor), ym = atual(), ok = N.idFeito(ym, f.id), volta = copia([f.id, ok]); if (!v) return "Escreva o valor.";
    por({ ...db()[f.id], quitada: ym }, { id: ok, k: "feito", ym, item: f.id, valor: v + (vivo(ok)?.valor || 0), data: hoje(), del: undefined }); fechar(); pintar(); avisar(`${db()[f.id].nome}: quitada!`, volta);
  },
  importar: f => {
    if (!ui.imp || !f.venc) return "Escreva o vencimento."; const r = Fat.importar(db(), { ...ui.imp, banco: f.banco, venc: f.venc });
    const cfg = vivo("fecha-" + f.banco), chegou = ui.imp.tipo === "cartao" ? [{ id: `fat-${f.banco}-${r.ym}`, k: "fat", banco: f.banco, ym: r.ym, fechada: !cfg || hoje() >= N.ciclo(db(), f.banco, r.ym).fecha, del: undefined }] : [];
    if (r.some.length) tirar(...r.some); por(...r.novas, ...chegou); if (r.herdadas.length) por(...Fat.aprender(db(), r.herdadas)); Object.assign(ui, { banco: f.banco, tipo: ui.imp.tipo, fym: r.ym, imp: null, impErro: "" }); fechar(); pintar(true);
    const falta = r.novas.filter(c => !c.grupo && (c.tipo === "cartao" || c.valor > 0)).length; avisar(falta ? `Importado. ${falta === 1 ? "Falta" : "Faltam"} ${plural(falta, "categoria", "categorias")}.` : "Importado.");
  },
  grupo: f => {
    const nome = f.nome.trim(), igual = N.grupos(db()).find(g => g.id !== f.id && g.nome.toLowerCase() === nome.toLowerCase()); if (!nome) return "Escreva o nome."; if (igual) return "Já existe uma categoria com esse nome.";
    const id = f.id || novoId("g"); por({ ...(db()[id] || {}), id, k: "grupo", nome, ordem: db()[id]?.ordem ?? 99, del: undefined }); fechar(); if (f.compra) classificar(f.compra, id); else pintar();
  },
};
document.addEventListener("submit", async e => {
  e.preventDefault(); const el = e.target, b = el.querySelector("button.bt:not([type=button])"), er = el.querySelector(".erro"), t = b.textContent;
  if (b.disabled) return; b.disabled = true; b.textContent = "Um instante…"; er.textContent = "";
  let m; try { m = await F[el.dataset.f](Object.fromEntries(new FormData(el)), el); } catch (x) { m = x.message; if (!x.nosso && !x.senha) console.error(x); }
  if (el.isConnected) { b.disabled = false; b.textContent = t; if (m) er.textContent = m; }
});
document.addEventListener("input", e => {
  if (e.target.dataset.aj) { ui.aj.novos[e.target.dataset.aj] = e.target.value; refazerAjuste(); return; }
  const t = e.target, er = t.form?.querySelector(".erro"); if (er) er.textContent = "";
  if (t.name === "nome" && t.form?.dataset.f === "item" && !t.form.elements.id.value) { const d = t.form.elements.destino; if (!d.dataset.escolhido) d.value = N.destinoPeloNome(t.value); }
  if (t.name === "grupo") t.dataset.escolhido = 1; // antes de refazer: o palpite não troca a escolha da pessoa
  if (t.form?.dataset.f === "nota") refazerNota(t.form);
  if (t.form?.dataset.f === "limites") somaLimites(t.form);
  if (t.form?.dataset.f === "conferir") dizConferir(t.form);
  if (t.form?.dataset.f === "receita") $("#liquido").innerHTML = liquidoHtml(lerReceita(t.form));
  if (t.id === "guardei") $('[data-a="guardado"]').disabled = !t.checked;
});
document.addEventListener("change", async e => {
  const t = e.target;
  if (t.name === "grupo" && $("#grupo-novo")) { const n = $("#grupo-novo"); n.hidden = t.value !== NOVA; if (!n.hidden) n.querySelector("input").focus(); }
  else if (t.name === "tipo" && t.form?.dataset.f === "item") { $("#ajuda-tipo").textContent = AJUDA[t.value]; const v = $("#vale"); if (v) v.hidden = t.value !== "fixa"; }
  else if (t.name === "destino") t.dataset.escolhido = 1;
  else if (t.name === "lista" && t.form?.dataset.f === "item") { const fora = t.value === "outros", g = t.form.elements.grupo, d = t.form.elements.destino; $("#campo-destino").hidden = !fora; if (g) { g.closest("label").hidden = fora; $("#grupo-novo").hidden = fora || g.value !== NOVA; if (fora) g.value = g.value === NOVA ? "" : g.value; } if (!d.dataset.escolhido && !vivo(t.form.elements.id.value)) d.value = N.destinoPeloNome(t.form.elements.nome.value); }
  else if (t.id === "aj-vale") ui.aj.vale = t.value;
  else if (t.id === "imp-arq") { const a = t.files[0]; t.value = ""; await lerArquivo(a); }
  else if (t.dataset.compra) { if (t.value === NOVA) { t.value = ""; jGrupo("", t.dataset.compra); } else { t.blur(); classificar(t.dataset.compra, t.value); } }
  else if (t.id === "manter") { aberto = t.checked; await B.manterAberto(aberto); }
});
tela.addEventListener("toggle", e => { const g = e.target.dataset?.g; if (g) ui.abertos[e.target.open ? "add" : "delete"](g); }, true);

// ---- partida ----------------------------------------------------------------------------------
B.aoMudar(() => Y.agendar());
Y.aoSincronizar(() => pintarComCuidado());
function voltou() {
  if (document.visibilityState !== "visible") { if (D.sync) Y.sincronizar(); return; }
  if (fase || !D.k) return;
  if (hoje() !== dia) { if (ui.ym === dia.slice(0, 7)) ui.ym = atual(); dia = hoje(); pintarComCuidado(); }
  Y.sincronizar();
}
document.addEventListener("visibilitychange", voltou);
addEventListener("online", () => Y.sincronizar());
setInterval(() => { if (document.visibilityState === "visible") voltou(); }, 3e5);
// Dados da versão 1 viram contas, dívidas, receitas e faturas da versão 2. Os registros antigos ficam como estavam.
async function converter() { const rs = V1.migrar(db(), hoje()); if (rs.length) await B.semear(rs); }
async function comecar() {
  if (!db().versao2 && D.sync) { // o outro aparelho pode já ter convertido e mudado algo: busca antes
    tela.innerHTML = '<p class="espera">Buscando seus dados…</p>'; await Promise.race([Y.sincronizar(), new Promise(r => setTimeout(r, 6000))]);
  }
  await converter(); pronto = true; const quer = atalho(); pintar(true); if (quer) jNota(""); Y.sincronizar();
}

(async () => {
  try {
    const e = await B.estado(); aberto = e === "aberto";
    fase = e === "aberto" ? "" : e; if (fase) pintar(); else await comecar();
  } catch (x) { console.error(x); tela.innerHTML = `<p class="espera">Não consegui abrir os dados neste navegador. Se estiver em janela anônima, use uma janela normal.</p>`; }
  if ("serviceWorker" in navigator) {
    const tinha = !!navigator.serviceWorker.controller; let ja = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => { if (!tinha || ja) return; ja = true; const livre = () => document.visibilityState === "hidden" && !janela.open && location.reload(); document.addEventListener("visibilitychange", livre); avisar("Há uma versão nova. Ela entra quando você reabrir o app."); });
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
})();
