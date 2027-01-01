/* Capa de datos. La interfaz solo usa Datos.actual() y Datos.importar(texto) y Datos.descargar(url).
   Si cambia el formato del archivo semanal, se cambia aquí y en ningún otro sitio. */
const Datos = (() => {
  const CLAVE = "novedades-trombosis-datos";
  const txt = v => (typeof v === "string" || typeof v === "number") ? String(v).trim() : "";

  const SIN = "sin-clasificar", lista = v => Array.isArray(v) ? v.map(txt).filter(Boolean) : [];

  /* Resultado principal: todo son textos y "" significa que no consta. */
  function resultado(r) {
    if (!r || typeof r !== "object") return null;
    const o = {}; ["poblacion", "comparacion", "desenlace", "medida", "valor", "ic", "nivelIc", "p", "grupos", "rar", "nnt", "fuente"].forEach(k => { o[k] = txt(r[k]); });
    if (!["poblacion", "comparacion", "desenlace", "valor", "grupos", "rar", "nnt"].some(k => o[k])) return null;
    o.calculado = lista(r.calculado); return o;
  }
  function relacionado(r) {
    const pmid = txt(r && r.pmid), titulo = txt(r && r.titulo);
    return titulo && { pmid: /^\d+$/.test(pmid) ? pmid : "", id: txt(r.id), titulo, cita: txt(r.cita), relacion: txt(r.relacion), motivo: txt(r.motivo) };
  }

  /* Comentario en profundidad: apartados de texto, con un párrafo por línea. */
  const APARTADOS = ["contexto", "poblacion", "intervencion", "resultados", "seguridad", "limitaciones", "implicacion"];
  function detalle(v) {
    if (!v || typeof v !== "object") return null;
    const o = {}; APARTADOS.forEach(k => { const t = txt(v[k]); if (t) o[k] = t; });
    return Object.keys(o).length ? o : null;
  }
  function fuenteDetalle(f) {
    const titulo = txt(f && f.titulo), url = txt(f && f.url);
    return titulo && { titulo, url: /^https:\/\/\S+$/.test(url) ? url : "" };
  }

  function normalizar(bruto) {
    if (!bruto || !Array.isArray(bruto.articulos)) throw new Error("El archivo no contiene una lista de artículos.");
    if (bruto.version !== 1) throw new Error("Este archivo necesita una versión más nueva de la app.");
    const vistos = new Set();
    const articulos = bruto.articulos.map((a, i) => {
      a = a || {};
      const titular = txt(a.titular), revision = txt(a.revision), pmid = txt(a.pmid), doi = txt(a.doi);
      if (!titular || !/^\d{4}-\d{2}-\d{2}$/.test(revision)) throw new Error("El artículo " + (i + 1) + " no tiene titular o fecha de revisión válida.");
      const id = txt(a.id) || pmid || doi || titular;
      if (vistos.has(id)) throw new Error("El artículo " + id + " está repetido.");
      vistos.add(id);
      return { id, titular, revision,
        pmid: /^\d+$/.test(pmid) ? pmid : "", doi: /^10\.\S+$/.test(doi) ? doi : "",
        cita: txt(a.cita), diseno: txt(a.diseno), n: txt(a.n), mensaje: txt(a.mensaje), dato: txt(a.dato),
        ojo: txt(a.ojo), nota: txt(a.nota), fuente: txt(a.fuente), relevancia: txt(a.relevancia),
        temas: lista(a.categorias).length ? lista(a.categorias) : [SIN],
        subtemas: lista(a.subtemas), guia: a.guia === true || lista(a.temas).includes("guia"),
        resultado: resultado(a.resultado), relacionados: (Array.isArray(a.relacionados) ? a.relacionados : []).map(relacionado).filter(Boolean),
        detalle: detalle(a.detalle), detalleFuentes: (Array.isArray(a.detalleFuentes) ? a.detalleFuentes : []).map(fuenteDetalle).filter(Boolean),
        imprescindible: a.imprescindible === true, orden: Number.isFinite(a.orden) ? a.orden : null };
    });
    if (!articulos.length) throw new Error("El archivo no contiene ningún artículo.");
    const revisiones = {};
    (Array.isArray(bruto.revisiones) ? bruto.revisiones : []).forEach(r => {
      if (r && txt(r.fecha)) revisiones[txt(r.fecha)] = { titulo: txt(r.titulo), ventana: txt(r.ventana) };
    });
    const nombres = (o, f) => { const r = {}; Object.entries(o && typeof o === "object" ? o : {}).forEach(([c, v]) => { const n = f(v); if (n) r[c] = n; }); return r; };
    const temas = nombres(bruto.categorias, txt);
    if (articulos.some(a => a.temas[0] === SIN)) temas[SIN] = "Sin clasificar";
    /* Las subcategorías del archivo (CPNM, ICI) pertenecen a "cancer". */
    const subtemas = nombres(bruto.subtemas, v => txt(v) ? { nombre: txt(v), tema: "cancer" } : null);
    return { temas, subtemas, generado: txt(bruto.generado), revisiones, articulos };
  }

  function actual() {
    const inicial = normalizar(window.DATOS_INICIALES);
    try {
      const g = localStorage.getItem(CLAVE);
      if (g) { const d = normalizar(JSON.parse(g)); if (d.generado > inicial.generado) return d; }
    } catch (e) { /* copia guardada ilegible: se usan los datos incluidos */ }
    return inicial;
  }

  function importar(texto) {
    let bruto;
    try { bruto = JSON.parse(texto); } catch (e) { throw new Error("El archivo no es un JSON válido."); }
    const d = normalizar(bruto);
    if (!/^\d{4}-\d{2}-\d{2}/.test(d.generado)) throw new Error("El archivo no indica su fecha de generación.");
    if (d.generado <= actual().generado) throw new Error("Ya tienes estos datos u otros más recientes.");
    try { localStorage.setItem(CLAVE, texto); } catch (e) { throw new Error("No hay espacio para guardar los datos."); }
    return d;
  }
  /* Devuelve los datos nuevos, o null si ya se tenían los últimos. */
  async function descargar(url) {
    const corte = new AbortController(), reloj = setTimeout(() => corte.abort(), 20000);
    try {
      const r = await fetch(url, { cache: "no-cache", credentials: "omit", signal: corte.signal });
      if (!r.ok) throw new Error("El servidor ha respondido " + r.status + ".");
      const texto = await r.text();
      if (txt(JSON.parse(texto).generado) === actual().generado) return null;
      return importar(texto);
    } finally { clearTimeout(reloj); }
  }
  return { actual, importar, descargar };
})();
