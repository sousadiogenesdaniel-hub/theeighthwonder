// Nuvem: um arquivo embaralhado num repositório PRIVADO do GitHub do próprio dono. O GitHub nunca vê o conteúdo.
import { D, pacote, receber, persistir } from "./dados.js";
import { b64, deB64 } from "./cripto.js";

const ARQ = "cofre.json", API = "https://api.github.com/repos/";
export const status = { t: "parado", msg: "", quando: 0 };
let avisar = () => {};
export const aoSincronizar = f => { avisar = f; };
const marcar = (t, msg = "") => { status.t = t; status.msg = msg; if (t === "ok") status.quando = Date.now(); avisar(); };

const erro = m => Object.assign(new Error(m), { nosso: true });
async function gh(c, caminho, o = {}) {
  let r;
  try {
    r = await fetch(API + c.repo + caminho, { cache: "no-store", ...o, headers: { Authorization: "Bearer " + c.token, Accept: o.bruto ? "application/vnd.github.raw+json" : "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" } });
  } catch { throw erro("Sem internet agora. Tento de novo depois."); }
  if (r.status === 401) throw erro("O GitHub recusou o token: ele venceu ou foi apagado. Crie outro em Ajustes.");
  if (r.status === 403 || r.status === 429) throw erro("O GitHub não deixou: confira se o token tem permissão Contents: Read and write.");
  return r;
}
async function baixar(c) {
  const r = await gh(c, "/contents/" + ARQ);
  if (r.status === 404) return null;
  if (!r.ok) throw erro("O GitHub respondeu com erro " + r.status + ".");
  const j = await r.json();
  const t = j.content ? new TextDecoder().decode(deB64(j.content.replace(/\s/g, ""))) : await (await gh(c, "/contents/" + ARQ, { bruto: true })).text(); // acima de 1 MB
  try { return { sha: j.sha, pac: JSON.parse(t) }; } catch { throw erro("O arquivo na nuvem está danificado. Nada foi alterado."); }
}
async function enviar(c, sha) {
  const corpo = b64(new TextEncoder().encode(JSON.stringify(await pacote())));
  const r = await gh(c, "/contents/" + ARQ, { method: "PUT", body: JSON.stringify({ message: "sync", content: corpo, ...(sha ? { sha } : {}) }) });
  if (r.status === 409 || r.status === 422) return false; // outro aparelho gravou antes
  if (r.status === 404) throw erro("Não achei o repositório, ou o token não tem acesso a ele.");
  if (!r.ok) throw erro("O GitHub respondeu com erro " + r.status + ".");
  return true;
}
async function rodada(c, segredo) {
  for (let i = 0; i < 4; i++) {
    const la = await baixar(c), r = la ? await receber(la.pac, segredo) : { faltaLa: true, mudou: false };
    if (!r.faltaLa || await enviar(c, la?.sha)) return;
  }
  throw erro("Dois aparelhos gravaram ao mesmo tempo. Tento de novo depois.");
}

let rodando = null, outra = false, timer;
export function sincronizar() {
  if (!D.sync || !D.k) return Promise.resolve();
  if (rodando) { outra = true; return rodando; }
  marcar("indo");
  return rodando = rodada(D.sync).then(() => marcar("ok"), e => marcar("erro", e.nosso ? e.message : e.senha ? "Os dados da nuvem usam outra senha. Conecte de novo em Ajustes." : "Algo falhou ao sincronizar: " + e.message))
    .finally(() => { rodando = null; if (outra) { outra = false; agendar(300); } });
}
export function agendar(ms = 4000) { if (!D.sync) return; clearTimeout(timer); timer = setTimeout(sincronizar, ms); }

export const lerRepo = s => { const m = String(s).trim().replace(/\.git$/, "").match(/^(?:https?:\/\/github\.com\/)?([\w.-]+)\/([\w.-]+)\/?$/); return m ? m[1] + "/" + m[2] : null; };
// Confere o acesso, recusa repositório público, e faz a primeira sincronização. Só guarda o token se deu tudo certo.
export async function conectar(repo, token, segredo, precisaExistir) {
  const c = { repo: lerRepo(repo), token: token.trim() };
  if (!c.repo) throw erro("Escreva o repositório como usuario/nome.");
  const r = await gh(c, "");
  if (r.status === 404) throw erro("Não achei o repositório, ou o token não tem acesso a ele.");
  if (!r.ok) throw erro("O GitHub respondeu com erro " + r.status + ".");
  if (!(await r.json()).private) throw erro("Este repositório é público. Use um privado, só para isto.");
  if (precisaExistir) {
    const la = await baixar(c);
    if (!la) throw erro("Ainda não há dados aí. Conecte primeiro o aparelho que você já usa.");
    await receber(la.pac, segredo);
  } else await rodada(c, segredo);
  D.sync = c; await persistir(); marcar("ok");
}
export async function desconectar() { D.sync = null; clearTimeout(timer); await persistir(); marcar("parado"); }
