// Guarda os dados no aparelho (IndexedDB), sempre embaralhados, e avisa quem quiser saber das mudanças.
import * as C from "./cripto.js";
import { PADRAO, juntar, iguais } from "./nucleo.js";

let bd;
const abrir = () => bd ||= new Promise((ok, erro) => {
  const r = indexedDB.open("the-eighth-wonder", 1);
  r.onupgradeneeded = () => r.result.createObjectStore("kv");
  r.onsuccess = () => ok(r.result); r.onerror = () => { bd = null; erro(r.error); };
});
async function op(modo, f) {
  const d = await abrir();
  return new Promise((ok, erro) => { const t = d.transaction("kv", modo), r = f(t.objectStore("kv")); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => erro(t.error); });
}
const ler = k => op("readonly", s => s.get(k));
const gravar = o => op("readwrite", s => { let r; for (const [k, v] of Object.entries(o)) r = v === undefined ? s.delete(k) : s.put(v, k); return r; });

export const D = { db: {}, env: null, k: null, sync: null }; // db: registros · env: cofre trancado · k: chave aberta · sync: nuvem
const ouvintes = new Set();
export const aoMudar = f => ouvintes.add(f);

export async function estado() {
  const env = await ler("env");
  if (!env) return "novo";
  D.env = env;
  const k = await ler("chave");
  if (!k) return "trancado";
  await carregar(k);
  return "aberto";
}
async function carregar(k) {
  const [d, s] = [await ler("dados"), await ler("sync")];
  D.db = d ? await C.decifrar(k, d) : {}; D.sync = s ? await C.decifrar(k, s) : null; D.k = k;
}

// Uma gravação por vez, sempre com o estado mais novo.
let fila = Promise.resolve();
export const persistir = () => fila = fila.catch(() => {}).then(async () => D.k && gravar({ env: D.env, dados: await C.cifrar(D.k, D.db), sync: D.sync ? await C.cifrar(D.k, D.sync) : undefined }));

export async function criar(senha, manter) {
  const bruta = C.novaBruta(), codigo = C.novoCodigo();
  D.env = { v: 1, senha: await C.trancar(bruta, senha), rec: await C.trancar(bruta, codigo) };
  D.k = await C.chave(bruta); D.db = Object.fromEntries(PADRAO.map(c => [c.id, c])); D.sync = null;
  await persistir(); await manterAberto(manter);
  navigator.storage?.persist?.().catch(() => {});
  return codigo;
}
export async function entrar(segredo, manter) {
  const bruta = await C.abrirCofre(D.env, segredo);
  if (!bruta) return false;
  await carregar(await C.chave(bruta)); await manterAberto(manter);
  return true;
}
export const manterAberto = sim => gravar({ chave: sim ? D.k : undefined });
export const ficaAberto = async () => !!(await ler("chave"));
export async function trocarSenha(atual, nova) {
  const bruta = await C.abrirCofre(D.env, atual);
  if (!bruta) return false;
  D.env = { ...D.env, senha: await C.trancar(bruta, nova) };
  await persistir(); ouvintes.forEach(f => f());
  return true;
}
export async function trocarCodigo(senha) {
  const bruta = await C.abrirCofre(D.env, senha);
  if (!bruta) return null;
  const codigo = C.novoCodigo();
  D.env = { ...D.env, rec: await C.trancar(bruta, codigo) };
  await persistir(); ouvintes.forEach(f => f());
  return codigo;
}
export async function apagarTudo() { await fila.catch(() => {}); D.k = null; await op("readwrite", s => s.clear()); }

// ---- registros
let ultimo = 0;
const agora = () => ultimo = Math.max(Date.now(), ultimo + 1);
export const novoId = p => p + "-" + Date.now().toString(36) + "-" + C.b64(crypto.getRandomValues(new Uint8Array(6))).replace(/[+/=]/g, "x");
export function por(...rs) {
  for (const r of rs) { const v = D.db[r.id], u = Math.max(agora(), (v?.u || 0) + 1); D.db[r.id] = { c: v?.c || u, ...r, u }; }
  const p = persistir(); ouvintes.forEach(f => f());
  return p;
}
// Registros criados pela conversão da versão 1: valem menos que qualquer edição, feita aqui ou no outro aparelho.
export function semear(rs) {
  for (const r of rs) if (!D.db[r.id]?.u) D.db[r.id] = { c: 1, ...r, u: 1 };
  const p = persistir(); ouvintes.forEach(f => f());
  return p;
}
export const tirar = (...ids) => por(...ids.filter(id => D.db[id]).map(id => ({ id, k: D.db[id].k, del: true })));

// ---- pacote que vai para a nuvem ou para o arquivo de backup: só conteúdo embaralhado
export const pacote = async () => ({ app: "the-eighth-wonder", ...D.env, dados: await C.cifrar(D.k, D.db) });
// Junta um pacote de fora. Precisa da senha só quando ele foi criado com outra chave (outro aparelho).
export async function receber(pac, segredo) {
  if (pac?.app !== "the-eighth-wonder" || !pac.dados) throw new Error("Este arquivo não é do The Eighth Wonder.");
  let fora, troca = false;
  if (D.k) try { fora = await C.decifrar(D.k, pac.dados); } catch { /* outra chave */ }
  if (!fora) {
    const bruta = segredo && await C.abrirCofre(pac, segredo);
    if (!bruta) throw Object.assign(new Error("A senha não abre esses dados."), { senha: true });
    const k = await C.chave(bruta);
    fora = await C.decifrar(k, pac.dados); troca = true;
    const aberto = D.k && await ficaAberto();
    D.k = k; D.env = { v: 1, senha: pac.senha, rec: pac.rec };
    if (aberto) await manterAberto(true);
  } else {
    const novo = c => (pac[c].u || 0) > (D.env[c].u || 0) ? pac[c] : D.env[c];
    D.env = { v: 1, senha: novo("senha"), rec: novo("rec") };
  }
  const antes = D.db;
  D.db = juntar(antes, fora);
  const mudou = !iguais(antes, D.db), envNovo = D.env.senha.u !== pac.senha.u || D.env.rec.u !== pac.rec.u, faltaLa = !iguais(fora, D.db) || envNovo;
  await persistir();
  return { mudou, faltaLa };
}
