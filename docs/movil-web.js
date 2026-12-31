/* Sustituye en la web a las funciones nativas de la app Android (window.Movil).
   Cada función devuelve "" si ha ido bien o el texto que hay que enseñar. Sin activarAvisos: la app oculta esa sección. */
window.Movil = (() => {
  const OTRA = "Ya está preparado. Toca el botón otra vez.";   // iOS exige que el toque sea reciente
  async function compartir(datos, sin) {
    if (!navigator.share || (datos.files && !(navigator.canShare && navigator.canShare(datos)))) return sin();
    try { await navigator.share(datos); return ""; }
    catch (e) { return e.name === "AbortError" ? "" : e.name === "NotAllowedError" ? OTRA : sin(); }
  }
  async function copiar(t) {
    try { await navigator.clipboard.writeText(t); return ""; }
    catch (e) { return e.name === "NotAllowedError" ? OTRA : "No se ha podido copiar."; }
  }
  function descargar(archivo) {
    const u = URL.createObjectURL(archivo), a = document.createElement("a");
    a.href = u; a.download = archivo.name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 60000); return "Archivo descargado: " + archivo.name;
  }
  return {
    copiar,
    compartir: (text, title) => compartir({ title, text }, async () => await copiar(text) || "Texto copiado."),
    compartirRis: (nombre, contenido) => {
      const f = new File([contenido], nombre, { type: "application/x-research-info-systems" });
      return compartir({ files: [f] }, () => descargar(f));
    },
    barra: color => { document.querySelector("meta[name=theme-color]").content = color; },
    revisionVista() {}
  };
})();
/* PubMed y DOI se abren fuera de la app. */
document.addEventListener("click", e => { const a = e.target.closest && e.target.closest('a[href^="https:"]'); if (a) a.target = "_blank"; }, true);
document.addEventListener("touchstart", () => {}, { passive: true });   // iOS: activa el estilo :active

/* Guía de instalación: solo en iPhone o iPad y si se abre en el navegador. */
(() => {
  const instalada = navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  document.getElementById("instalar").hidden = instalada || !ios;
  if (instalada && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
})();
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then(r => {
    document.addEventListener("visibilitychange", () => { if (!document.hidden) r.update().catch(() => {}); });
  }).catch(() => {});
}
