/* Guarda la app para abrirla sin conexión. Los artículos nuevos no pasan por aquí: los descarga y guarda datos.js. */
const CACHE = "trombosis-7534cd1706e3", ARCHIVOS = ["app.js", "citas.js", "config.js", "datos-iniciales.js", "datos.js", "estilo.css", "icono-180.png", "icono-192.png", "icono-512.png", "index.html", "manifest.webmanifest", "mio.js", "movil-web.js", "referencias.js", "source-sans-3-LICENSE.txt", "source-sans-3.woff2"];
self.addEventListener("install", e => e.waitUntil(caches.open(CACHE)
  .then(c => c.addAll(ARCHIVOS.map(u => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys()
  .then(ks => Promise.all(ks.filter(k => k.startsWith("trombosis-") && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request.mode === "navigate" ? "index.html" : e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
