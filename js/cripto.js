// Cofre: uma chave aleatória (AES-GCM 256) embaralha os dados. Essa chave é guardada duas vezes, trancada pela senha e
// pelo código de recuperação (PBKDF2). Nem a senha nem o código saem do aparelho.
const S = globalThis.crypto.subtle, ITER = 600000;
const txt = new TextEncoder(), detxt = new TextDecoder();
const sorteia = n => crypto.getRandomValues(new Uint8Array(n));
export function b64(buf) { const u = new Uint8Array(buf); let s = ""; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); }
export const deB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

async function derivar(segredo, sal, iter) {
  const base = await S.importKey("raw", txt.encode(segredo.normalize("NFC")), "PBKDF2", false, ["deriveKey"]);
  return S.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt: sal, iterations: iter }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
export async function trancar(bruta, segredo) {
  const sal = sorteia(16), iv = sorteia(12), k = await derivar(segredo, sal, ITER);
  return { sal: b64(sal), iter: ITER, iv: b64(iv), ct: b64(await S.encrypt({ name: "AES-GCM", iv }, k, bruta)), u: Date.now() };
}
// Devolve a chave bruta, ou null se o segredo estiver errado.
export async function destrancar(t, segredo) {
  const k = await derivar(segredo, deB64(t.sal), t.iter);
  try { return new Uint8Array(await S.decrypt({ name: "AES-GCM", iv: deB64(t.iv) }, k, deB64(t.ct))); } catch { return null; }
}
export const novaBruta = () => sorteia(32);
export const chave = bruta => S.importKey("raw", bruta, "AES-GCM", false, ["encrypt", "decrypt"]); // não dá para extrair

export async function cifrar(k, obj) {
  const iv = sorteia(12);
  return { iv: b64(iv), ct: b64(await S.encrypt({ name: "AES-GCM", iv }, k, txt.encode(JSON.stringify(obj)))) };
}
export async function decifrar(k, c) { return JSON.parse(detxt.decode(await S.decrypt({ name: "AES-GCM", iv: deB64(c.iv) }, k, deB64(c.ct)))); }

// Código de recuperação: 24 letras e números sem os que se confundem (I, L, O, U, 0, 1), ~118 bits.
const LETRAS = "ABCDEFGHJKMNPQRSTVWXYZ23456789";
export function novoCodigo() {
  let s = "";
  while (s.length < 24) for (const b of sorteia(32)) if (b < 240 && s.length < 24) s += LETRAS[b % 30];
  return s.match(/.{4}/g).join("-");
}
export const normaCodigo = s => (String(s).toUpperCase().replace(/[^A-Z0-9]/g, "").match(/.{1,4}/g) || []).join("-");
export const pareceCodigo = s => /^([A-Z2-9]{4}-){5}[A-Z2-9]{4}$/.test(normaCodigo(s));
export async function abrirCofre(env, segredo) {
  return (await destrancar(env.senha, segredo)) || (pareceCodigo(segredo) ? destrancar(env.rec, normaCodigo(segredo)) : null);
}
