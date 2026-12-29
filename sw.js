// Deixa o app abrir sem internet. Ao publicar uma mudança, aumente VERSAO: é isso que faz os aparelhos baixarem a nova.
const VERSAO = "v17";
const ARQUIVOS = ["./", "index.html", "manifest.webmanifest", "css/app.css", "js/app.js", "js/nucleo.js", "js/fatura.js", "js/cripto.js", "js/dados.js", "js/sync.js", "js/antigo.js", "fonts/archivo.woff2", "icons/icon-192.png", "icons/icon-512.png", "icons/icon-mascara.png"];
const CACHE = "eighth-" + VERSAO;
self.addEventListener("install", e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQUIVOS.map(a => new Request(a, { cache: "reload" })))).then(() => self.skipWaiting())));
// Outros apps do mesmo endereço têm caches próprios: só apaga os deste.
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("eighth-") && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
