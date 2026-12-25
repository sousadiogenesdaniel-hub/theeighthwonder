// Percorre o app num navegador de verdade, com o GitHub simulado. Rodar: node test/e2e.cjs [pasta para as fotos]
const { chromium, firefox } = require("playwright"), http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert/strict");
const raiz = path.join(__dirname, ".."), fotos = process.argv[2], TIPO = { html: "text/html", js: "text/javascript", css: "text/css", png: "image/png", woff2: "font/woff2", webmanifest: "application/manifest+json" };
const srv = http.createServer((q, r) => { let f = path.join(raiz, decodeURIComponent(q.url.split("?")[0])); if (f.endsWith("/")) f += "index.html"; fs.readFile(f, (e, b) => e ? r.writeHead(404).end() : r.writeHead(200, { "content-type": TIPO[f.split(".").pop()] || "text/plain" }).end(b)); });
const nuvem = { arq: null, sha: 0, privado: true, puts: 0, conflito: 0 };
async function github(rota) {
  const q = rota.request(), u = new URL(q.url()), h = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" }, ok = (s, o) => rota.fulfill({ status: s, headers: h, contentType: "application/json", body: JSON.stringify(o) });
  if (q.method() === "OPTIONS") return rota.fulfill({ status: 204, headers: h });
  if (q.headers().authorization !== "Bearer tok") return ok(401, {});
  if (!u.pathname.includes("/contents/")) return ok(200, { private: nuvem.privado });
  if (q.method() === "GET") return nuvem.arq ? ok(200, { sha: String(nuvem.sha), content: nuvem.arq }) : ok(404, {});
  const b = q.postDataJSON(); if (nuvem.conflito-- > 0 || (nuvem.arq && b.sha !== String(nuvem.sha))) return ok(409, {});
  nuvem.arq = b.content; nuvem.sha++; nuvem.puts++; return ok(200, {});
}
(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`, b = await chromium.launch(), erros = [];
  const novo = async (o, quando = "2026-12-24T15:00:00") => { const c = await b.newContext({ locale: "pt-BR", timezoneId: "America/Sao_Paulo", serviceWorkers: "block", ...o }); await c.route("https://api.github.com/**", github); const p = await c.newPage(); p.setDefaultTimeout(5000); await p.clock.install({ time: new Date(quando + "-03:00") }); p.on("pageerror", e => erros.push(e.message)); p.on("console", m => m.type() === "error" && !/status of 4/.test(m.text()) && erros.push(m.text())); await p.goto(url); return p; };
  const foto = async (p, n) => { if (fotos) await p.screenshot({ path: path.join(fotos, n + ".png"), fullPage: !/hoje-mac/.test(n) }); };
  const semRolagem = async (p, n) => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "rolagem lateral em " + n);
  const tecla = async (p, s) => { for (const t of s) await p.locator(`[data-a="tecla"][data-v="${t}"]`).click(); };
  const txt = p => p.locator("#tela").innerText().then(s => s.replace(/\u00a0/g, " "));

  const tem = async (p, re) => { let s; for (let i = 0; i < 40; i++) { if (re.test(s = await txt(p))) return; await new Promise(r => setTimeout(r, 50)); } assert.match(s, re); };

  const p = await novo({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await p.fill('[name=senha]', "uma frase boa"); await p.fill('[name=de_novo]', "outra frase!"); await foto(p, "1-senha"); await p.click("text=Começar"); await p.waitForSelector("text=As duas senhas estão diferentes.");
  await p.fill('[name=de_novo]', "uma frase boa"); await p.click("text=Começar"); await p.waitForSelector("#codigo"); const codigo = await p.innerText("#codigo"); await foto(p, "2-codigo");
  await p.check("#guardei"); await p.click("text=Continuar");
  // primeiro plano, no meio de dezembro
  await tem(p, /Este é o primeiro passo/); await p.click("text=Calcular pelo contracheque"); for (const [c, v] of [["bruto", "7.000"], ["vale", "500"], ["ir", "900"], ["prev", "550"]]) await p.fill(`dialog [name=${c}]`, v); assert.match(await p.innerText("#cc-liquido"), /6\.050/); await p.fill("dialog [name=outros]", "50"); assert.match(await p.innerText("#cc-liquido"), /6\.000/); await foto(p, "27-contracheque-plano");
  await p.click("text=Usar no plano"); await p.waitForFunction(() => document.querySelector("#p-sal").value === "6.000"); await tem(p, /Bruto R\$ 7\.000, vale R\$ 500, descontos R\$ 1\.500/); assert.doesNotMatch(await txt(p), /que o salário anotado/); await p.fill("#p-disp", "1.400"); await p.locator("#p-disp").blur();
  await p.fill("#lim-cat-saude", "35"); await p.locator("#lim-cat-saude").blur(); await p.waitForTimeout(300); await p.reload(); await p.waitForFunction(() => document.querySelector("#lim-cat-saude")?.value === "35"); assert.equal(await p.inputValue("#p-sal"), "6.000"); assert.equal(await p.inputValue("#p-disp"), "1.400"); await foto(p, "28-plano-rascunho"); await semRolagem(p, "rascunho"); await p.fill("#lim-cat-saude", "0"); await p.locator("#lim-cat-saude").blur();
  await p.waitForFunction(() => document.querySelector("#lim-cat-doacao").value === "600");
  await p.click("text=Recebeu 13º, férias ou diárias?"); await p.fill("[name=valor]", "500"); await p.fill("[name=data]", "2026-12-18"); await p.click("text=Registrar entrada"); await p.waitForFunction(() => document.querySelector("#lim-cat-doacao").value === "650"); await tem(p, /13º salário\n+18 de dezembro/); assert.match(await p.innerText("#p-base"), /1\.400/); await foto(p, "23-plano-decimo"); await semRolagem(p, "plano com 13º");
  await p.click(".linha:has-text('13º salário')"); await p.click("dialog >> text=Apagar"); await p.waitForFunction(() => document.querySelector("#lim-cat-doacao").value === "600"); await p.click("text=Recebeu 13º, férias ou diárias?"); await p.click("dialog >> text=Cancelar");
  await p.click('#tela a[href="#dividas"]'); await p.click("text=Cadastrar dívida ou parcela"); await p.fill("[name=nome]", "Curso <b>"); await p.fill("[name=valor]", "250"); await p.fill("[name=n]", "3"); await p.click("dialog >> text=Cadastrar"); await p.waitForSelector("text=Tudo quitado em abril de 2027"); await foto(p, "3-dividas");
  await p.click("text=Voltar ao plano"); assert.equal(await p.inputValue("#p-sal"), "6.000");
  for (const [c, v] of [["mercado", 200], ["lanchonete", 150], ["diversao", 110], ["transporte", 90], ["imprevistos", 200]]) await p.fill(`#lim-cat-${c}`, String(v));
  await tem(p, /Faltam destinar R\$ 50\./); await foto(p, "4-plano"); await semRolagem(p, "plano");
  await p.fill("#lim-cat-imprevistos", "250"); await p.click("text=Confirmar o plano de dezembro");
  await p.waitForSelector("text=Posso gastar?"); 
  await tem(p, /Falta doar R\$ 600 de dezembro/); await tem(p, /até 4 de janeiro, R\$ 10 por dia/); await foto(p, "5-hoje"); await semRolagem(p, "hoje");
  await p.click('[data-a=valor][data-v="2000"]'); await tem(p, /Cabe\. Depois ficam R\$ 90/); await p.fill("#outro", "111"); await tem(p, /Não cabe\. Passaria R\$ 1 do limite/);
  // doação
  await p.click("text=Já doei"); await tem(p, /R\$ 600,00/); await foto(p, "6-doacao"); await p.click('[data-a=salvar]'); await p.waitForSelector("text=Posso gastar?"); assert.doesNotMatch(await txt(p), /Falta doar/);
  await p.click("text=Desfazer"); await tem(p, /Falta doar R\$ 600/); await p.click("text=Já doei"); await p.click('[data-a=salvar]');
  // lanchonete e compra parcelada
  await p.click("#menu .mais"); await tecla(p, ["3", "2", "5", "0"]); await p.click('[data-v="cat-lanchonete"]'); await tem(p, /sobram R\$ 117,50 em Lanchonete/); await p.fill("#reg-desc", "X-salada"); await foto(p, "7-registrar"); await semRolagem(p, "registrar"); await p.click('[data-a=salvar]');
  await p.click("#menu .mais"); await tecla(p, ["1", "0", "0", "00"]); await p.click('[data-v="cat-diversao"]'); await p.click("text=Crédito"); await p.selectOption("#reg-n", "3"); await tem(p, /sobram R\$ 76,66 em Diversão\. 3× de R\$ 33,33/); await p.click('[data-a=salvar]');
  await p.click("text=Fechar o dia, +10 de ouro"); await p.waitForTimeout(500); await foto(p, "8-ouro-subindo"); await p.waitForFunction(() => document.querySelector(".ouro").textContent.trim() === "10"); await tem(p, /Dia fechado/);
  await p.click('#menu a[href="#mes"]'); await tem(p, /X-salada/); await tem(p, /em 3×/); await foto(p, "9-mes"); await semRolagem(p, "mes");
  await p.click("text=X-salada"); await tem(p, /R\$ 32,50/); await p.click("text=Apagar este registro"); await p.waitForSelector("text=Registro apagado."); await p.click("text=Desfazer"); await tem(p, /X-salada/);
  await p.click("text=Entrou dinheiro"); await p.fill("[name=nome]", "13º"); await p.fill("[name=valor]", "1000"); await p.click("text=Registrar entrada"); await p.click('#menu a[href="#hoje"]'); await tem(p, /Falta doar R\$ 100 de dezembro/); await tem(p, /R\$ 1\.000 sem destino/);
  await p.click('#menu a[href="#dividas"]'); await tem(p, /Curso <b>/); await p.click('#menu a[href="#ouro"]'); await p.waitForSelector("text=Ouro da disciplina"); await foto(p, "10-ouro"); await semRolagem(p, "ouro");
  // continua aberto depois de recarregar
  await p.reload(); await p.waitForSelector("text=Ouro da disciplina");
  // nada legível no armazenamento
  const cru = await p.evaluate(() => new Promise(ok => { const r = indexedDB.open("the-eighth-wonder"); r.onsuccess = () => { const o = {}, c = r.result.transaction("kv").objectStore("kv").openCursor(); c.onsuccess = () => { const x = c.result; if (!x) return ok(JSON.stringify(o)); o[x.key] = x.value; x.continue(); }; }; }));
  assert.doesNotMatch(cru, /salada|Curso|"valor"/);
  // nuvem
  await p.click('#menu a[href="#hoje"]'); await p.click('[aria-label=Ajustes]'); await foto(p, "11-ajustes"); await p.click("text=Conectar a nuvem"); await foto(p, "12-nuvem");
  const con = async (pg, tok, senha) => { await pg.fill("[name=repo]", "https://github.com/eu/cofre"); await pg.fill("[name=token]", tok); await pg.fill("[name=senha]", senha); await pg.click("button:text-is('Conectar')"); };
  await con(p, "errado", "uma frase boa"); await p.waitForSelector("text=O GitHub recusou o token"); nuvem.privado = false; await con(p, "tok", "uma frase boa"); await p.waitForSelector("text=Este repositório é público"); nuvem.privado = true; assert.equal(nuvem.puts, 0);
  await con(p, "tok", "uma frase boa"); await p.waitForSelector("text=Nuvem conectada."); assert.doesNotMatch(Buffer.from(nuvem.arq, "base64").toString(), /salada|Curso|"tok"/);
  // o Mac entra com a mesma senha
  const m = await novo({ viewport: { width: 1280, height: 800 } }); await m.click("text=Já uso em outro aparelho"); await con(m, "tok", "senha errada!"); await m.waitForSelector("text=A senha não abre esses dados."); await con(m, "tok", "uma frase boa"); await m.waitForSelector("text=Posso gastar?"); await foto(m, "13-hoje-mac"); await semRolagem(m, "mac");
  await m.click('#menu a[href="#mes"]'); await tem(m, /X-salada/); await foto(m, "14-mes-mac");
  // os dois registram ao mesmo tempo, com um conflito no meio: nada se perde
  await m.click("#menu .mais"); await m.waitForSelector("#valor"); await m.keyboard.type("1200"); await tem(m, /R\$ 12,00/); await m.fill("#reg-desc", "Do mac"); await foto(m, "15-registrar-mac"); await m.click("[data-a=salvar]");
  await p.click("#menu .mais"); await tecla(p, ["5", "00"]); await p.fill("#reg-desc", "Do celular"); await p.click("[data-a=salvar]"); await p.waitForSelector("text=Posso gastar?");
  nuvem.conflito = 1; const vai = async pg => { await pg.evaluate(() => { location.hash = "ajustes"; }); await pg.click("text=Sincronizar agora"); await pg.waitForSelector("text=Sincronizado às"); await pg.evaluate(() => { location.hash = "mes"; }); await pg.waitForSelector("text=Planejado e gasto"); };
  await vai(m); await vai(p); await vai(m); for (const x of [p, m]) { await tem(x, /Do mac/); await tem(x, /Do celular/); }
  // trancar, senha errada, código de recuperação
  await m.evaluate(() => { location.hash = "ajustes"; }); await m.click("text=Trancar agora"); await m.waitForSelector("text=Digite sua senha para abrir."); await m.fill("[name=senha]", "nada disso!"); await m.click("button:text-is('Abrir')"); await m.waitForSelector("text=Senha errada."); await m.fill("[name=senha]", codigo.toLowerCase()); await m.click("button:text-is('Abrir')"); await m.waitForSelector("text=Posso gastar?");
  // backup restaurado num aparelho novo
  await p.evaluate(() => { location.hash = "ajustes"; }); const [dl] = await Promise.all([p.waitForEvent("download"), p.click("text=Baixar backup")]); const arq = await dl.path(); const n = await novo({ viewport: { width: 360, height: 740 } }); await n.click("text=Tenho um arquivo de backup"); await n.setInputFiles("[name=arq]", { name: "b.json", mimeType: "application/json", buffer: fs.readFileSync(arq) }); await n.fill("dialog [name=senha]", "uma frase boa"); await n.click("button:text-is('Restaurar')"); await n.waitForSelector("text=Posso gastar?"); for (const r of ["hoje", "registrar", "mes", "dividas", "ouro", "ajustes", "categorias"]) { await n.evaluate(x => { location.hash = x; }, r); await n.waitForTimeout(60); await semRolagem(n, r + " em 360"); }
  // virada: domingo abre a revisão; em janeiro a doação que falta de dezembro continua lá e o plano normal exige 10%
  const j = await novo({ viewport: { width: 390, height: 844 } }, "2027-01-04T09:00:00"); await j.click("text=Tenho um arquivo de backup"); await j.setInputFiles("[name=arq]", { name: "b.json", mimeType: "application/json", buffer: fs.readFileSync(arq) }); await j.fill("dialog [name=senha]", "uma frase boa"); await j.click("button:text-is('Restaurar')"); await j.waitForSelector("text=Caiu o salário de janeiro?"); await tem(j, /Falta doar R\$ 100 de dezembro/);
  await j.click("text=Revisar a semana"); await j.waitForSelector("text=Semana de 28 de dezembro a 3 de janeiro"); await j.click("text=Está tudo certo"); await j.waitForFunction(() => document.querySelector(".ouro").textContent.trim() === "40");
  await j.click("text=Planejar janeiro"); await j.fill("#p-sal", "6000"); await j.locator("#p-sal").blur(); await j.waitForFunction(() => document.querySelector("#lim-cat-doacao").value === "600"); assert.ok(await j.locator('[data-v="cat-doacao|-1"]').isDisabled()); await tem(j, /R\$ 283,33/);
  await j.fill("#lim-cat-doacao", "100"); await j.locator("#lim-cat-doacao").blur(); await j.waitForFunction(() => document.querySelector("#lim-cat-doacao").value === "600"); await foto(j, "16-plano-janeiro");
  await j.fill("#lim-cat-casa", "5116,67"); await j.click("text=Confirmar o plano de janeiro"); await j.waitForSelector("text=Falta doar R$ 600 de janeiro".replace("R$ ", "R$\u00a0"));
  // pagamentos do mês, em janeiro
  await j.waitForSelector("text=Posso gastar?");
  const add = async (nome, cat, valor, o = {}) => { await j.click("text=Adicionar conta"); await j.fill("dialog [name=nome]", nome); await j.selectOption("dialog [name=cat]", { label: cat }); await j.fill("dialog [name=valor]", valor); if (o.inicio) await j.selectOption("dialog [name=inicio]", o.inicio); await j.click("dialog >> button:text-is('Adicionar')"); if (!o.erro) await j.waitForFunction(() => !document.querySelector("dialog").open); };
  const caixa = n => j.locator(`[role=checkbox][aria-label^="${n},"]`), marcado = (n, v) => j.waitForFunction(([n, v]) => document.querySelector(`[role=checkbox][aria-label^="${n},"]`)?.getAttribute("aria-checked") === String(v), [n, v]);
  await add("Internet", "Casa", "100"); await add("ONG A", "Doação", "50"); await tem(j, /Falta doar R\$ 300 de janeiro/); await add("ONG B", "Doação", "60", { erro: true }); await j.waitForSelector("text=Aqui cabe até 50%."); await foto(j, "17-nova-conta"); await j.fill("dialog [name=valor]", "50"); await j.click("dialog >> button:text-is('Adicionar')");
  await add("Cartão <i>", "Fatura do cartão", "800"); await add("Academia", "Saúde", "90", { inicio: "2027-02" });
  await tem(j, /Ainda faltam R\$ 950 e a fatura de R\$ 800\./); await tem(j, /Falta doar R\$ 100 de dezembro/); assert.doesNotMatch(await txt(j), /Falta doar R\$ \d+ de janeiro/); await tem(j, /Casa\n+R\$ 5\.016,67/); await tem(j, /Academia/);
  await foto(j, "18-pagamentos"); await semRolagem(j, "pagamentos");
  await caixa("Internet").click(); await marcado("Internet", true); await tem(j, /Ainda faltam R\$ 850 e/); await tem(j, /Casa\n+R\$ 5\.016,67/); await caixa("Internet").click(); await marcado("Internet", false); await tem(j, /Ainda faltam R\$ 950 e/);
  for (const n of ["Internet", "ONG A", "ONG B", "Curso <b>", "Cartão <i>"]) { await caixa(n).click(); await marcado(n, true); } await tem(j, /Tudo pago\./);
  // mudar o valor só deste mês atualiza o registro já feito; fevereiro continua igual
  await j.click(".pg-nome:has-text('Internet') >> nth=0"); await j.fill("dialog [name=valor]", "120"); await j.click("dialog >> button:text-is('Salvar')"); await tem(j, /Casa\n+R\$ 4\.996,67/); await tem(j, /R\$ 120[\s\S]*R\$ 100/); await foto(j, "19-pagos");
  await j.click('#menu a[href="#mes"]'); await tem(j, /Já saiu\n+R\$ 1\.003,33\n+A pagar e doar\n+R\$ 0\n+Ainda livre\n+R\$ 4\.996,67/); await foto(j, "20-mes-pagos"); await semRolagem(j, "mes com pagamentos");
  // editar e apagar pelo registro mexe no mesmo check
  await j.click(".linha:has-text('conta do mês'):has-text('Internet')"); await tem(j, /R\$ 120,00/); await tecla(j, ["x"]); await tecla(j, ["5"]); await j.click("[data-a=salvar]"); await marcado("Internet", true); await tem(j, /R\$ 120,05/);
  await j.click(".linha:has-text('conta do mês'):has-text('Internet')"); await j.click("text=Apagar este registro"); await marcado("Internet", false);
  await j.click('#menu a[href="#hoje"]'); await j.click(".pg-nome:has-text('Internet') >> nth=0"); await j.click("text=Pular janeiro"); await j.waitForFunction(() => !document.querySelector('[role=checkbox][aria-label^="Internet,"]')); await j.click("text=Desfazer"); await marcado("Internet", false);
  await j.setViewportSize({ width: 1280, height: 800 }); await foto(j, "21-hoje-mac-pagamentos"); await semRolagem(j, "pagamentos no mac");
  // fevereiro: tudo volta desmarcado e a conta esquecida de janeiro continua à vista
  const [dl2] = await Promise.all([j.waitForEvent("download"), j.evaluate(() => { location.hash = "ajustes"; }).then(() => j.click("text=Baixar backup"))]), arq2 = await dl2.path();
  const f = await novo({ viewport: { width: 360, height: 740 } }, "2027-02-02T09:00:00"); await f.click("text=Tenho um arquivo de backup"); await f.setInputFiles("[name=arq]", { name: "b.json", mimeType: "application/json", buffer: fs.readFileSync(arq2) }); await f.fill("dialog [name=senha]", "uma frase boa"); await f.click("button:text-is('Restaurar')"); await tem(f, /Ficou de janeiro\n+Internet/); assert.doesNotMatch(await txt(f), /passou/);
  assert.equal(await f.locator('[role=checkbox][aria-checked="true"]').count(), 0); assert.ok(await f.locator('[aria-label^="ONG A,"]').isDisabled()); await f.locator('[role=checkbox][aria-label^="Internet,"]').first().click(); await f.waitForFunction(() => !/Ficou de janeiro/.test(document.body.innerText)); await foto(f, "22-fevereiro"); await semRolagem(f, "fevereiro");
  await f.click("text=Planejar fevereiro"); await tem(f, /contas do mês: R\$ 90/);
  // diárias com o mês já planejado: entram inteiras, contam nos 10% e a doação do plano sobe
  await j.click('#menu a[href="#mes"]'); await j.click("text=Entrou dinheiro"); await j.selectOption("[name=tipo]", "diarias"); await j.fill("[name=nome]", "Viagem <b>"); await j.fill("[name=valor]", "900"); await foto(j, "24-entrada"); await j.click("text=Registrar entrada"); await tem(j, /Viagem <b>\n+Diárias de viagem, 4 de janeiro/);
  await j.click('#menu a[href="#hoje"]'); await tem(j, /R\$ 900 sem destino/); await tem(j, /Falta doar R\$ 90 de janeiro/); await j.click("text=Ajustar o plano"); assert.equal(await j.inputValue("#lim-cat-doacao"), "690"); await tem(j, /Faltam destinar R\$ 810\./);
  await j.fill("#lim-cat-diversao", "810"); await j.click("text=Salvar o plano"); await j.waitForSelector("text=Posso gastar?");
  // contracheque opcional: compara com o salário e não mexe em nada
  await j.click('#menu a[href="#mes"]'); await tem(j, /Recebido\n+R\$ 6\.900/); await j.click("text=Anotar o contracheque"); await j.waitForSelector("text=Copiei os valores de dezembro"); assert.equal(await j.inputValue("[name=ir]"), "900"); await j.fill("[name=bruto]", "7500"); await j.fill("[name=ir]", "9500"); await j.click("dialog >> button:text-is('Salvar')"); await j.waitForSelector("text=Os descontos estão maiores"); await j.fill("[name=vale]", "1.000"); await j.fill("[name=ir]", "1.500"); await j.fill("[name=prev]", "1.000"); await j.fill("[name=outros]", "50,50"); await foto(j, "25-contracheque"); await j.click("dialog >> button:text-is('Salvar')");
  await tem(j, /descontos R\$ 2\.550,50 \(34% do bruto\)\. Líquido R\$ 5\.949,50: R\$ 50,50 a menos que o salário anotado/); await tem(j, /Recebido\n+R\$ 6\.900/); await j.setViewportSize({ width: 390, height: 844 }); await foto(j, "26-mes-entradas"); await semRolagem(j, "entradas");
  // sem internet: o app abre e registra
  const o = await novo({ viewport: { width: 390, height: 844 }, serviceWorkers: "allow" }); await o.evaluate(() => navigator.serviceWorker.ready); await o.reload(); await o.waitForFunction(() => navigator.serviceWorker.controller); await o.context().setOffline(true); await o.reload(); await o.waitForSelector("text=Crie sua senha"); assert.ok(await o.evaluate(() => document.fonts.load("16px Archivo").then(f => f.length > 0)));
  assert.deepEqual(erros, []); console.log("e2e ok"); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
