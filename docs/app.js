(() => {
  let TEMAS = {}, SUBS = {};   // nombres: vienen en el archivo de datos
  const REL = {alta:"Relevancia alta", "media-alta":"Relevancia media-alta", media:"Relevancia media", baja:"Relevancia baja"};
  const RANGO = {alta:0, "media-alta":1, media:2, baja:3};
  const FUENTE = {
    abstract:"Datos tomados del resumen (abstract) del artículo.",
    secundaria:"Datos tomados de una fuente secundaria, no del artículo.",
    "sin-abstract":"El artículo no tiene abstract disponible.",
    titulo:"Solo se han verificado el título y la cita."};
  const MESES = ["ene","feb","mar","abr","may","jun","jul","ago","sep","oct","nov","dic"];
  const $ = id => document.getElementById(id);
  const el = (t, c, s) => { const e = document.createElement(t); if (c) e.className = c; if (s != null) e.textContent = s; return e; };
  const fecha = s => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s); return m ? +m[3] + " " + MESES[m[2] - 1] + " " + m[1] : s; };
  const norm = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const orden = (a, b) => (b.imprescindible - a.imprescindible) || ((a.orden == null ? 99 : a.orden) - (b.orden == null ? 99 : b.orden)) || ((a.relevancia in RANGO ? RANGO[a.relevancia] : 9) - (b.relevancia in RANGO ? RANGO[b.relevancia] : 9));

  const TIPOS = {guia:"Guías y consensos", eca:"Ensayos aleatorizados", sec:"Análisis secundarios de ensayos", rs:"Revisiones sistemáticas y metaanálisis", otro:"Otros diseños"};
  /* Tipo de estudio: la marca "guia" del archivo o, si no, lo que diga el campo "diseno". Lo dudoso va a "Otros diseños". */
  function deducirTipo(a) {
    const d = norm(a.diseno);
    if (a.guia) return "guia";
    if (/^(analisis (secundario|post hoc|de fragilidad)|subanalisis|subestudio|carta).*(eca\b|ensayo)/.test(d)) return "sec";
    if (/^(eca\b|ensayo\b.*\baleatorizad)/.test(d) && !/no aleatorizad/.test(d)) return "eca";
    if (/^(revision sistematica|metaanalisis)/.test(d)) return "rs";
    return "otro";
  }
  /* Nombres cortos y color de las categorías conocidas. Si el archivo cambia un nombre, se usa el nuevo. */
  const CORTO = {
    tep:["TEP","TEP","TEP",0], tvp:["TVP y síndrome postrombótico","TVP","TVP",1], cancer:["Trombosis y cáncer","Cáncer","CA",2],
    anticoagulantes:["Anticoagulantes y sangrado","Anti\u00adcoag.","ACO",3], profilaxis:["Profilaxis y perioperatorio","Profilaxis","PRO",4],
    trombofilia:["Trombofilia, NMP y causas inusuales","Trombo\u00adfilia","TRF",5], embarazo:["Embarazo y hormonas","Embarazo","EMB",6], arterial:["Trombosis arterial e ictus","Arterial","ART",7]};
  const conocida = k => CORTO[k] && CORTO[k][0] === TEMAS[k];
  const corto = k => conocida(k) ? CORTO[k][1] : TEMAS[k] || k;
  const sigla = k => conocida(k) ? CORTO[k][2] : (TEMAS[k] || k).slice(0, 3).toUpperCase();
  const color = k => "var(--c" + (CORTO[k] ? CORTO[k][3] : (Object.keys(TEMAS).indexOf(k) + 8) % 8) + ")";
  const revista = a => (window.REFERENCIAS && REFERENCIAS[a.pmid] && REFERENCIAS[a.pmid].source) || a.cita;
  const svg = d => { const t = document.createElement("template"); t.innerHTML = '<svg viewBox="0 0 24 24">' + d + "</svg>"; return t.content.firstChild; };
  let reloj;
  const avisar = t => { const a = $("aviso"); clearTimeout(reloj); a.textContent = t; a.hidden = !t; if (t) reloj = setTimeout(() => { a.hidden = true; }, 5000); };
  const M = window.Movil || null;
  let D, porId, sucio = false;
  let vista = "rev", pintada = "", F = {q:"", rev:"", imp:false, nuevo:false, tema:"", subs:[], tipo:""};
  const VACIO = JSON.stringify(F);
  try { const g = JSON.parse(sessionStorage.getItem("filtros") || "{}"); Object.keys(F).forEach(k => { if (typeof g[k] === typeof F[k]) F[k] = g[k]; }); } catch (e) {}

  function usar(d) {
    D = d; TEMAS = d.temas; SUBS = d.subtemas;
    porId = new Map(d.articulos.map(a => [a.id, a]));
    d.articulos.forEach(a => { a.tipo = deducirTipo(a); });
    d.articulos.forEach(a => { a.busca = norm([a.titular,a.mensaje,a.dato,a.ojo,a.cita,a.diseno,a.pmid,a.doi,a.nota].concat(a.resultado ? [a.resultado.poblacion, a.resultado.comparacion, a.resultado.desenlace] : [], a.detalle ? Object.values(a.detalle) : []).join(" ")); });
    const revs = Array.from(new Set(d.articulos.map(a => a.revision))).sort().reverse();
    D.revs = revs;
    if (!revs.includes(F.rev)) F.rev = "";
    const s = $("rev"); s.textContent = "";
    s.appendChild(new Option("Todas las fechas", ""));
    revs.forEach(r => s.appendChild(new Option(fecha(r) + " · " + nombre(r), r)));
    s.value = F.rev;
    const c = $("chips"); c.textContent = "";
    const chip = (t, on, f) => { const b = el("button", null, t); b.type = "button"; b.setAttribute("aria-pressed", on()); b.onclick = () => { f(); b.setAttribute("aria-pressed", on()); pintar(); }; c.appendChild(b); };
    chip("Imprescindibles", () => F.imp, () => { F.imp = !F.imp; });
    chip("Sin leer", () => F.nuevo, () => { F.nuevo = !F.nuevo; });
    const lista = (id, todo, dic, clave, tiene) => {
      const s = $(id); s.textContent = ""; s.appendChild(new Option(todo, ""));
      Object.keys(dic).forEach(k => { const n = d.articulos.filter(a => tiene(a, k)).length; if (n) s.appendChild(new Option(dic[k] + " (" + n + ")", k)); });
      s.value = F[clave]; if (s.selectedIndex < 0) { F[clave] = ""; s.value = ""; }
    };
    if (!(F.tema in TEMAS)) F.tema = "";
    lista("tipo", "Todo estudio", TIPOS, "tipo", (a, k) => a.tipo === k);
    pintarSubs();
    $("resumen").textContent = d.articulos.length + " artículos en " + revs.length + " revisiones. Última: " + fecha(revs[0]) + ".";
    $("origen").textContent = "Datos generados el " + fecha(d.generado) + ".";
    if (M) M.revisionVista(revs[0]);
    pintar();
  }
  /* Subcategorías: solo se ven dentro de su categoría. */
  function pintarSubs() {
    const c = $("subs"); c.textContent = "";
    const ks = Object.keys(SUBS).filter(k => SUBS[k].tema === F.tema && D.articulos.some(a => a.subtemas.includes(k)));
    F.subs = F.subs.filter(k => ks.includes(k)); c.hidden = !ks.length;
    ks.forEach(k => {
      const b = el("button", null, SUBS[k].nombre); b.type = "button"; b.setAttribute("aria-pressed", F.subs.includes(k));
      b.onclick = () => { F.subs = F.subs.includes(k) ? F.subs.filter(x => x !== k) : F.subs.concat(k); b.setAttribute("aria-pressed", F.subs.includes(k)); pintar(); };
      c.appendChild(b);
    });
  }
  const etiquetas = a => a.temas.map(t => TEMAS[t] || t).concat(a.subtemas.map(t => SUBS[t] ? SUBS[t].nombre : t));
  const nombre = r => (D.revisiones[r] && D.revisiones[r].titulo) || "Revisión";

  function tarjeta(a) {
    const x = el("a", "art"); x.href = "#/a/" + encodeURIComponent(a.id);
    const k = F.tema || a.temas[0], yo = Mio.de(a.id);
    x.style.setProperty("--c", color(k));
    const b = el("div", "bl", sigla(k)); b.title = TEMAS[k] || k; x.appendChild(b);
    const c = el("div"); x.appendChild(c); c.appendChild(el("h3", null, a.titular));
    c.appendChild(el("div", "sm", [revista(a), vista === "pra" ? "" : a.diseno.split(/[,(;]/)[0].trim(), REL[a.relevancia] || a.relevancia, vista === "rev" ? "" : fecha(a.revision)].filter(Boolean).join(" · ")));
    if (vista === "pra") [["Diseño: ", a.diseno], ["Limitaciones: ", a.ojo || "sin limitaciones anotadas en el catálogo"]].forEach(([t, v]) => { if (v) { const p = el("p"); p.appendChild(el("b", null, t)); p.appendChild(document.createTextNode(v)); c.appendChild(p); } });
    const marcas = [vista !== "rev" && a.imprescindible && "Imprescindible", yo.leido && "Leído", yo.fav && vista !== "fav" && "Favorito", yo.nota && "Con nota"].filter(Boolean).join(" · ");
    if (marcas) c.appendChild(el("div", "sm marca", marcas));
    return x;
  }

  function pintarMapa(base) {
    const m = $("mapa"); m.textContent = ""; m.classList.toggle("elegido", !!F.tema);
    Object.keys(TEMAS).forEach(k => {
      const n = base.filter(a => a.temas.includes(k)).length, b = el("button", null, corto(k));
      b.type = "button"; b.style.setProperty("--c", color(k)); b.setAttribute("aria-pressed", F.tema === k); b.setAttribute("aria-label", TEMAS[k] + ": " + n);
      b.disabled = !n && F.tema !== k; b.appendChild(el("b", null, n));
      b.onclick = () => { F.tema = F.tema === k ? "" : k; F.subs = []; pintarSubs(); pintar(); };
      m.appendChild(b);
    });
  }

  function pintar() {
    try { sessionStorage.setItem("filtros", JSON.stringify(F)); } catch (e) {}
    sucio = false; pintada = vista;
    $("titulo").classList.toggle("largo", vista === "pra");
    $("titulo").textContent = {rev:"Trombosis", pra:"Qué cambia en mi práctica", fav:"Favoritos"}[vista] || "Trombosis";
    const pal = norm(F.q).split(/\s+/).filter(Boolean);
    const mios = vista === "fav" ? D.articulos.filter(a => Mio.de(a.id).fav) : D.articulos;
    /* Los recuadros cuentan lo que queda con los demás filtros. */
    const base = mios.filter(a => (!F.rev || a.revision === F.rev) && (!F.imp || a.imprescindible) && (!F.nuevo || !Mio.de(a.id).leido) &&
      (!F.tipo || a.tipo === F.tipo) && pal.every(p => a.busca.includes(p) || norm(Mio.de(a.id).nota).includes(p)));
    const L = base.filter(a => (!F.tema || a.temas.includes(F.tema)) && (!F.subs.length || a.subtemas.some(t => F.subs.includes(t))));
    $("mapa").hidden = !mios.length; pintarMapa(base);
    const filtrado = JSON.stringify(F) !== VACIO;
    $("verF").classList.toggle("punto", !!(F.rev || F.tipo || F.imp || F.nuevo));
    $("limpiar").hidden = !filtrado || !mios.length;
    $("cuenta").textContent = filtrado && mios.length ? (F.tema ? TEMAS[F.tema] + ": " : "") + L.length + (L.length === 1 ? " artículo" : " artículos") : "";
    const g = $("grupos"); g.textContent = "";
    if (!mios.length) { g.appendChild(el("p", "vacio", "Todavía no tienes favoritos. Abre un artículo y toca el marcador de arriba para guardarlo aquí.")); return; }
    if (vista === "fav" && M && mios.some(a => a.pmid)) {
      const c = el("div", "caja"), b = el("button", null, "Exportar todos a RIS (Zotero)"); b.type = "button"; b.onclick = exportarFavoritos; c.style.paddingTop = "14px"; c.appendChild(b); g.appendChild(c);
    }
    if (!L.length) { g.appendChild(el("p", "vacio", "Ningún artículo coincide. Quita algún filtro o cambia la búsqueda.")); return; }
    const cab = (t, d) => { const h = el("div", "h"); h.appendChild(el("h2", null, t)); if (d) h.appendChild(el("span", null, d)); return h; };
    if (vista === "fav") { L.slice().sort((a, b) => b.revision.localeCompare(a.revision) || orden(a, b)).forEach(a => g.appendChild(tarjeta(a))); return; }
    if (vista === "pra") {
      g.appendChild(el("p", "exp", "Primero, guías y ensayos aleatorizados. El orden depende del tipo de estudio, no valora si debes cambiar tu práctica."));
      Object.entries(TIPOS).forEach(([k, t]) => {
        const it = L.filter(a => a.tipo === k).sort((a, b) => b.revision.localeCompare(a.revision) || orden(a, b)); if (!it.length) return;
        const s = el("section"); s.appendChild(cab(t, it.length)); it.forEach(a => s.appendChild(tarjeta(a))); g.appendChild(s);
      });
      return;
    }
    D.revs.forEach(r => {
      const it = L.filter(a => a.revision === r).sort(orden); if (!it.length) return;
      const s = el("section"), imp = it.filter(a => a.imprescindible), resto = it.filter(a => !a.imprescindible);
      const v = D.revisiones[r] && D.revisiones[r].ventana;
      const plural = (n, u, v) => n + " " + (n === 1 ? u : v);
      [[imp, plural(imp.length, "imprescindible", "imprescindibles")], [resto, imp.length ? plural(resto.length, "más de interés", "más de interés") : plural(resto.length, "artículo", "artículos")]].forEach(([p, t]) => {
        if (!p.length) return;
        const primero = !s.childNodes.length;
        s.appendChild(cab(t, primero ? fecha(r) : ""));
        if (primero) s.appendChild(el("p", "ven", nombre(r) + (v ? ". Periodo: " + v : "")));
        p.forEach(a => s.appendChild(tarjeta(a)));
      });
      g.appendChild(s);
    });
  }

  /* Resultado principal, siempre con las mismas filas. Lo que falta se dice con palabras, nunca con un cero. */
  const num = t => /^[-−]?\d+([.,]\d+)?$/.test(t) ? Number(t.replace("−", "-").replace(",", ".")) : NaN;
  const MEDIDA = {DR:"Diferencia de riesgos", DM:"Diferencia de medias"};
  function intervalo(r) {
    const m = /^(\d+(?:[.,]\d+)?)\s*(?:-|–|a)\s*(\d+(?:[.,]\d+)?)$/.exec(r.ic), v = num(r.valor);
    if (!m || !/^(HR|RR|OR|sHR|aHR|aRR|aOR|IRR|SIR)$/i.test(r.medida)) return null;
    const lo = num(m[1]), hi = num(m[2]);
    return lo > 0 && lo <= v && v <= hi ? { lo, v, hi } : null;
  }
  function bloqueResultado(r) {
    const s = el("section", "res"); s.appendChild(el("h2", null, "Resultado principal"));
    if (r.valor) {
      const e = el("div", "efecto"); e.appendChild(el("b", r.valor.length > 9 ? "largo" : "", (r.medida ? (MEDIDA[r.medida] ? "" : r.medida + " ") : "") + r.valor));
      const d = [MEDIDA[r.medida], r.ic && "IC " + (r.nivelIc || "") + ": " + r.ic, r.p && (/^[<>=≤≥]/.test(r.p) ? "p " + r.p : "p = " + r.p)].filter(Boolean).join(" · ").replace("IC :", "IC:");
      e.appendChild(el("span", null, [d, !r.ic && "Intervalo de confianza: no consta"].filter(Boolean).join(" · "))); s.appendChild(e);
      const i = intervalo(r);
      if (i) {
        const a = Math.log(Math.min(i.lo, .5) / 1.15), z = Math.log(Math.max(i.hi, 2) * 1.15), x = n => (Math.log(n) - a) / (z - a) * 100 + "%";
        const g = el("div", "ic"); g.setAttribute("role", "img");
        const frase = i.lo > 1 || i.hi < 1 ? "El intervalo no incluye el 1." : i.lo === 1 || i.hi === 1 ? "Un extremo del intervalo es 1, con cifras redondeadas." : "El intervalo incluye el 1" + (/^95/.test(r.nivelIc) && !/credib/.test(r.nivelIc) ? ": la diferencia no es estadísticamente significativa." : ".");
        g.setAttribute("aria-label", frase);
        const uno = el("i", "uno"); uno.style.left = x(1); g.appendChild(uno);
        const l = el("i", "lin"); l.style.left = x(i.lo); l.style.right = "calc(100% - " + x(i.hi) + ")"; g.appendChild(l);
        const p = el("i", "pun"); p.style.left = x(i.v); g.appendChild(p);
        const t = el("span", null, "1"); t.style.left = x(1); g.appendChild(t);
        s.appendChild(g); s.appendChild(el("p", "sm", frase));
      }
    }
    const dl = el("dl", "filas"), prop = k => r.calculado.includes(k) ? " (cálculo propio, no figura en el artículo)" : "";
    [["Población", r.poblacion], ["Comparación", r.comparacion], ["Desenlace", r.desenlace], ["Por grupos", r.grupos], ["Efecto", r.valor ? null : ""],
     ["Reducción absoluta", r.rar && r.rar + prop("rar")], ["NNT", r.nnt && r.nnt + prop("nnt")]].forEach(([t, v]) => {
      if (v === null) return;
      dl.appendChild(el("dt", null, t)); dl.appendChild(el("dd", v ? "" : "falta", v || "No consta"));
    });
    s.appendChild(dl);
    s.appendChild(el("p", "sm", r.fuente ? "Datos tomados del " + (r.fuente === "abstract" ? "resumen (abstract)" : r.fuente) + ". «No consta» significa que no aparece ahí, no que el resultado sea cero." : "«No consta» significa que no aparece en la fuente, no que el resultado sea cero."));
    return s;
  }

  const APARTADO = {contexto:"Por qué importa", poblacion:"A quién se estudió", intervencion:"Qué se hizo", resultados:"Qué se encontró", seguridad:"Seguridad", limitaciones:"Limitaciones", implicacion:"Qué hacer con esto"};
  function bloqueDetalle(a) {
    const s = el("section", "res det"); s.appendChild(el("h2", null, "En profundidad"));
    Object.keys(APARTADO).forEach(k => {
      if (!a.detalle[k]) return;
      s.appendChild(el("h3", null, APARTADO[k]));
      a.detalle[k].split(/\n+/).forEach(t => { if (t.trim()) s.appendChild(el("p", null, t.trim())); });
    });
    if (a.detalleFuentes.length) {
      s.appendChild(el("h3", null, "Fuentes")); const ul = el("ul");
      a.detalleFuentes.forEach(f => { const li = el("li"), x = el(f.url ? "a" : "span", null, f.titulo); if (f.url) { x.href = f.url; x.rel = "noopener"; } li.appendChild(x); ul.appendChild(li); });
      s.appendChild(ul);
    }
    return s;
  }

  const RELACION = {confirma:["Confirma", "Lo confirma"], contradice:["Contradice", "Lo contradice"], matiza:["Matiza", "Lo matiza"], relacionado:["Relacionado", "Relacionado"]};
  function bloqueRelacionados(a) {
    const suyos = a.relacionados, vistos = new Set(suyos.map(r => r.id || r.pmid));
    const inversos = [];
    D.articulos.forEach(b => { if (b !== a && !vistos.has(b.id) && !(b.pmid && vistos.has(b.pmid))) b.relacionados.forEach(r => { if (r.id === a.id || (a.pmid && r.pmid === a.pmid)) inversos.push({ id: b.id, pmid: b.pmid, titulo: b.titular, cita: b.cita, relacion: r.relacion, motivo: r.motivo }); }); });
    if (!suyos.length && !inversos.length) return null;
    const s = el("section", "rel");
    const grupo = (t, L, i) => {
      if (!L.length) return;
      s.appendChild(el("h2", null, t));
      Object.keys(RELACION).concat("").forEach(k => L.filter(r => (r.relacion in RELACION ? r.relacion : "") === k).forEach(r => {
        const dentro = porId.get(r.id) || (r.pmid && D.articulos.find(x => x.pmid === r.pmid));
        const x = el(dentro || r.pmid ? "a" : "div", "vinc");
        if (dentro) x.href = "#/a/" + encodeURIComponent(dentro.id); else if (r.pmid) { x.href = "https://pubmed.ncbi.nlm.nih.gov/" + r.pmid + "/"; x.rel = "noopener"; }
        x.appendChild(el("span", "tipo " + (k || "relacionado"), RELACION[k || "relacionado"][i]));
        x.appendChild(el("strong", null, dentro ? dentro.titular : r.titulo));
        if (r.motivo) x.appendChild(el("p", null, r.motivo));
        x.appendChild(el("div", "sm", [r.cita, dentro ? "Abrir ficha" : r.pmid && "Abrir en PubMed"].filter(Boolean).join(" · ")));
        s.appendChild(x);
      }));
    };
    grupo("Frente a estudios previos", suyos, 0); grupo("Qué dicen otros estudios del catálogo", inversos, 1);
    s.appendChild(el("p", "sm", "La relación entre estudios es una valoración hecha con IA a partir de los resúmenes, no una conclusión de los autores."));
    return s;
  }

  function ficha(a) {
    const f = $("ficha"); f.textContent = "";
    const k = a.temas[0], h = el("div", "fh"); h.style.setProperty("--c", color(k));
    const barra = el("div", "barra"), der = el("div");
    const ico = (c, t, d, fn) => { const b = el("button", "ico"); b.type = "button"; b.setAttribute("aria-label", t); b.appendChild(svg(d)); b.onclick = fn; c.appendChild(b); return b; };
    ico(barra, "Volver", '<path d="M15 5l-7 7 7 7"/>', () => { if (history.length > 1) history.back(); else location.hash = "#/"; });
    const fav = ico(der, "Favorito", '<path d="M6 3h12v18l-6-4.5L6 21z"/>', () => {
      if (!Mio.poner(a.id, { fav: !Mio.de(a.id).fav })) { avisar("No hay espacio para guardar."); return; }
      sucio = true; const si = Mio.de(a.id).fav; fav.setAttribute("aria-pressed", si); avisar(si ? "Guardado en Favoritos." : "Quitado de Favoritos.");
    });
    fav.setAttribute("aria-pressed", Mio.de(a.id).fav);
    if (M) ico(der, "Compartir", '<path d="M12 15V3M8 7l4-4 4 4M5 13v7h14v-7"/>', async () => { const t = await M.compartir(textoCompartir(a), a.titular); if (t) avisar(t); });
    barra.appendChild(der); h.appendChild(barra);
    h.appendChild(el("div", "k", etiquetas(a).join(" · "))); h.appendChild(el("h1", null, a.titular)); f.appendChild(h);
    const fr = el("div", "fr"), dato = (t, v) => { const d = el("div"); d.appendChild(el("b", null, t)); d.appendChild(document.createTextNode(v)); fr.appendChild(d); };
    dato("Estudio", a.diseno || "Sin datos");
    const rel = (REL[a.relevancia] || a.relevancia).replace(/^Relevancia /, ""); dato("Relevancia", (rel ? rel[0].toUpperCase() + rel.slice(1) : "Sin datos") + (a.imprescindible ? ", imprescindible" : ""));
    f.appendChild(fr);
    const c = el("div", "cu"); f.appendChild(c);
    if (a.mensaje) c.appendChild(el("p", "l", a.mensaje));
    if (a.ojo) { const l = el("dl"); l.appendChild(el("dt", null, "Limitaciones")); l.appendChild(el("dd", null, a.ojo)); c.appendChild(l); }
    if (a.resultado) c.appendChild(bloqueResultado(a.resultado));
    if (a.detalle) c.appendChild(bloqueDetalle(a));
    const otros = bloqueRelacionados(a); if (otros) c.appendChild(otros);
    const dl = el("dl");
    [[a.resultado ? "Más datos" : "Dato clave", a.resultado && /^no verificado/i.test(a.dato) ? "" : a.dato], ["Muestra", a.n], ["Nota", a.nota], ["Cita", a.cita], ["PMID", a.pmid], ["DOI", a.doi],
     ["Revisión", nombre(a.revision) + ", " + fecha(a.revision)]].forEach(([t, v]) => { if (v) { dl.appendChild(el("dt", null, t)); dl.appendChild(el("dd", null, v)); } });
    c.appendChild(dl);
    c.appendChild(el("p", "verif", "Resumen hecho con ayuda de IA. Contrástalo con el artículo original antes de tomar una decisión clínica." + (a.fuente ? " " + (FUENTE[a.fuente] || a.fuente) : "")));
    const e = el("div", "enl"); const enl = (t, u) => { const x = el("a", null, t); x.href = u; x.rel = "noopener"; e.appendChild(x); };
    if (a.pmid) enl("Abrir en PubMed", "https://pubmed.ncbi.nlm.nih.gov/" + a.pmid + "/");
    if (a.doi) enl("Abrir por DOI", "https://doi.org/" + encodeURI(a.doi).replace(/#/g, "%23").replace(/\?/g, "%3F"));
    if (e.childNodes.length) c.appendChild(e);
    acciones(c, a);
  }

  /* En Android las funciones de Movil no devuelven nada; en la web devuelven un aviso si algo no ha ido bien. */
  const copiar = async (t, bien) => avisar(await M.copiar(t) || bien);
  function acciones(f, a) {
    const av = { set textContent(t) { avisar(t); } };
    const boton = (c, t, fn) => { const b = el("button", null, t); b.type = "button"; b.onclick = fn; c.appendChild(b); return b; };
    const g1 = el("div", "acc");
    [["leido", "Leído"]].forEach(([k, t]) => {
      const b = boton(g1, t, () => { if (Mio.poner(a.id, { [k]: !Mio.de(a.id)[k] })) sucio = true; else av.textContent = "No hay espacio para guardar."; b.setAttribute("aria-pressed", Mio.de(a.id)[k]); });
      b.setAttribute("aria-pressed", Mio.de(a.id)[k]);
    });
    f.appendChild(g1);
    if (M) {
      const g2 = g1;
      const con = async (fn, sin) => { try { if (a.pmid) { av.textContent = "Preparando la cita…"; await Citas.preparar([a.pmid]); } } catch (e) {} av.textContent = ""; const c = a.pmid ? Citas.vancouver(a.pmid) : ""; if (c) fn(c); else sin(); };
      boton(g2, "Copiar cita Vancouver", () => con(c => copiar(c, "Cita copiada."),
        () => { if (a.pmid) av.textContent = "No se han podido obtener los datos de PubMed. Inténtalo con conexión."; else copiar(a.cita, "Este artículo no tiene PMID. Se ha copiado la cita del catálogo, que puede estar incompleta."); }));
      if (a.pmid) boton(g2, "Exportar RIS (Zotero)", () => con(async () => { const t = await M.compartirRis("PMID-" + a.pmid + ".ris", Citas.ris(a.pmid)); if (t) avisar(t); }, () => { av.textContent = "No se han podido obtener los datos de PubMed. Inténtalo con conexión."; }));
    }
    const l = el("label", null, "Mi nota"); l.htmlFor = "nota"; f.appendChild(l);
    const t = el("textarea"); t.id = "nota"; t.value = Mio.de(a.id).nota;
    const pie = el("p", "ayuda", "Se guarda solo en este móvil y no se comparte. No escribas datos de pacientes.");
    t.oninput = () => { if (Mio.poner(a.id, { nota: t.value.trim() ? t.value : "" })) sucio = true; else pie.textContent = "No hay espacio para guardar la nota."; };
    f.appendChild(t); f.appendChild(pie);
  }
  function textoCompartir(a) {
    return [a.titular, a.mensaje, a.dato && "Dato clave: " + a.dato, a.ojo && "Limitaciones: " + a.ojo, a.cita,
      a.pmid ? "https://pubmed.ncbi.nlm.nih.gov/" + a.pmid + "/" : a.doi && "https://doi.org/" + a.doi,
      "Resumen hecho con ayuda de IA: contrástalo con el artículo original."].filter(Boolean).join("\n\n");
  }

  /* Rutas: #/ · #/practica · #/favoritos · #/ajustes · #/a/ID */
  const VISTAS = {"#/practica":"pra", "#/favoritos":"fav", "#/ajustes":"aju"}, pos = {};
  let enLista = false, ultima_ = "";
  function barraSistema() {
    if (!M || !M.barra) return;
    const h = document.querySelector("#ficha:not([hidden]) .fh"), c = getComputedStyle(h || document.body).backgroundColor;
    const n = (c.match(/\d+/g) || [0, 0, 0]).slice(0, 3).map(Number);
    M.barra("#" + n.map(x => x.toString(16).padStart(2, "0")).join(""), n[0] + n[1] + n[2] > 500);
  }
  function ruta() {
    const m = /^#\/a\/(.+)$/.exec(location.hash); const a = m && porId.get(decodeURIComponent(m[1]));
    enLista = false; document.body.classList.remove("escribe");
    if (!a) vista = VISTAS[location.hash] || "rev";
    if (a) ficha(a); else if (vista !== "aju" && (sucio || pintada !== vista)) pintar();
    $("ficha").hidden = !a; $("ajustes").hidden = !!a || vista !== "aju"; $("lista").hidden = !!a || vista === "aju";
    document.querySelectorAll("nav a").forEach(x => { if (!a && x.dataset.v === vista) x.setAttribute("aria-current", "page"); else x.removeAttribute("aria-current"); });
    scrollTo(0, a ? 0 : pos[vista] || 0); enLista = !a; ultima_ = location.hash; barraSistema();
  }
  addEventListener("scroll", () => { if (enLista && location.hash === ultima_) pos[vista] = scrollY; }, {passive:true});
  document.querySelector("nav").addEventListener("click", e => { const x = e.target.closest("a"); if (x && x.hasAttribute("aria-current")) { e.preventDefault(); scrollTo(0, 0); } });
  const escribe = e => { const si = e.type === "focusin" && e.target.matches("textarea,input[type=search]"); document.body.classList.toggle("escribe", si); };
  addEventListener("focusin", escribe); addEventListener("focusout", escribe);
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  addEventListener("hashchange", ruta);

  $("q").value = F.q;
  $("q").addEventListener("input", e => { F.q = e.target.value; pintar(); });
  $("q").addEventListener("keydown", e => { if (e.key === "Enter") e.target.blur(); });
  $("rev").addEventListener("change", e => { F.rev = e.target.value; pintar(); });
  const abrir = (bot, caja, si) => { $(caja).hidden = !si; $(bot).setAttribute("aria-expanded", si); };
  abrir("verQ", "buscador", !!F.q);
  $("verQ").onclick = () => { const si = $("buscador").hidden; abrir("verQ", "buscador", si); if (si) { scrollTo(0, 0); $("q").focus(); } else if (F.q) { F.q = $("q").value = ""; pintar(); } };
  $("verF").onclick = () => { abrir("verF", "panel", $("panel").hidden); if (!$("panel").hidden) scrollTo(0, 0); };
  const limpiar = () => { F = JSON.parse(VACIO); $("q").value = ""; abrir("verQ", "buscador", false); abrir("verF", "panel", false); usar(D); };
  $("limpiar").onclick = limpiar;
  $("tipo").addEventListener("change", e => { F.tipo = e.target.value; pintar(); });
  $("cargar").onclick = () => $("archivo").click();
  $("archivo").addEventListener("change", e => {
    const a = e.target.files[0]; e.target.value = ""; if (!a) return;
    const r = new FileReader();
    r.onerror = () => { avisar("No se ha podido leer el archivo."); };
    r.onload = () => { try { const d = Datos.importar(r.result); usar(d); avisar("Datos actualizados: " + d.articulos.length + " artículos."); } catch (x) { avisar(x.message + " No se ha cambiado nada."); } };
    r.readAsText(a, "utf-8");
  });
  let ultima = 0, ocupada = false;
  async function buscar(manual) {
    if (!window.URL_DATOS || ocupada || (!manual && Date.now() - ultima < 36e5)) return;
    ocupada = true; if (manual) avisar("Buscando novedades…");
    try {
      const d = await Datos.descargar(window.URL_DATOS); ultima = Date.now();
      if (d) usar(d);
      avisar(d ? "Novedades descargadas." : (manual ? "Ya tienes la última revisión." : ""));
    } catch (e) { ultima = Date.now() - 33e5; avisar("No se han podido buscar novedades. Se muestran los últimos datos guardados."); }
    ocupada = false;
  }
  async function exportarFavoritos() {
    const ps = D.articulos.filter(a => a.pmid && Mio.de(a.id).fav).map(a => a.pmid);
    const sinPmid = D.articulos.filter(a => !a.pmid && Mio.de(a.id).fav).length;
    try { await Citas.preparar(ps); } catch (e) {}
    const rs = ps.map(Citas.ris).filter(Boolean), faltan = ps.length - rs.length + sinPmid;
    const t = rs.length ? await M.compartirRis("favoritos-trombosis.ris", rs.join("\r\n")) : "";
    avisar([t, faltan && "Favoritos sin exportar por falta de datos de PubMed: " + faltan + "."].filter(Boolean).join(" "));
  }
  /* Avisos: solo existen dentro de la app y con una dirección de datos. */
  window.pintarAvisos = () => {
    const puede = M && M.activarAvisos && window.URL_DATOS, on = puede && M.avisosActivos();
    $("secAvisos").hidden = !puede; $("avisos").textContent = on ? "Desactivar avisos" : "Activar avisos";
    $("avisosTxt").textContent = on ? "Activados. Te avisaremos de cada revisión nueva." : "Recibe un aviso con los imprescindibles de cada revisión nueva.";
    $("oferta").hidden = !puede || on || !!localStorage.getItem("oferta-vista");
  };
  window.avisosDenegados = () => { avisar("Android tiene bloqueadas las notificaciones de esta app. Actívalas en los ajustes del móvil."); };
  const activar = () => M.activarAvisos(window.URL_DATOS);
  $("avisos").onclick = () => { if (M.avisosActivos()) M.desactivarAvisos(); else activar(); };
  $("ofSi").onclick = () => { localStorage.setItem("oferta-vista", "1"); activar(); pintarAvisos(); };
  $("ofNo").onclick = () => { localStorage.setItem("oferta-vista", "1"); pintarAvisos(); };
  window.abrirNovedades = () => { limpiar(); pos.rev = 0; location.hash = "#/"; ruta(); buscar(true); };
  pintarAvisos();
  $("actualizar").hidden = !window.URL_DATOS;
  $("actualizar").onclick = () => buscar(true);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) buscar(false); });
  vista = VISTAS[location.hash] || "rev";
  usar(Datos.actual()); ruta(); buscar(false);
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", barraSistema);
})();
