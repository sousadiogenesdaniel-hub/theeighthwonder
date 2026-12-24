import test from "node:test";
import assert from "node:assert/strict";
import * as C from "../js/cripto.js";

test("senha e código de recuperação abrem o mesmo cofre; segredo errado não abre", async () => {
  const bruta = C.novaBruta(), codigo = C.novoCodigo();
  assert.match(codigo, /^([A-Z2-9]{4}-){5}[A-Z2-9]{4}$/);
  const env = { senha: await C.trancar(bruta, "maçã com canela"), rec: await C.trancar(bruta, codigo) };
  assert.deepEqual(await C.abrirCofre(env, "maçã com canela"), bruta);
  assert.deepEqual(await C.abrirCofre(env, "maçã com canela".normalize("NFD")), bruta);
  assert.deepEqual(await C.abrirCofre(env, codigo.toLowerCase().replaceAll("-", " ")), bruta);
  assert.equal(await C.abrirCofre(env, "maca com canela"), null);
  assert.ok(!JSON.stringify(env).includes(codigo));
});
test("cifra e decifra; conteúdo adulterado é recusado", async () => {
  const k = await C.chave(C.novaBruta()), c = await C.cifrar(k, { nome: "Curso", valor: 25000 });
  assert.ok(!atob(c.ct).includes("25000"));
  assert.deepEqual(await C.decifrar(k, c), { nome: "Curso", valor: 25000 });
  const u = C.deB64(c.ct); u[3] ^= 1;
  await assert.rejects(C.decifrar(k, { ...c, ct: C.b64(u) }));
  assert.equal(k.extractable, false);
});
