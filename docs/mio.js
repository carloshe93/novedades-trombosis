/* Marcas personales (favorito, leído, nota). Solo se guardan en este móvil. */
const Mio = (() => {
  const K = "novedades-trombosis-mio"; let m = {};
  try { m = JSON.parse(localStorage.getItem(K) || "{}") || {}; } catch (e) {}
  const de = id => Object.assign({ fav: false, leido: false, nota: "" }, m[id]);
  function poner(id, cambio) {
    const antes = m[id], v = Object.assign(de(id), cambio);
    if (v.fav || v.leido || v.nota) m[id] = v; else delete m[id];
    try { localStorage.setItem(K, JSON.stringify(m)); return true; }
    catch (e) { if (antes) m[id] = antes; else delete m[id]; return false; }
  }
  return { de, poner };
})();
