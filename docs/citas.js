/* Citas en formato Vancouver y RIS con los datos bibliográficos de PubMed.
   Si un artículo no está en referencias.js, se piden sus datos a PubMed (solo se envía el PMID). Nunca se completan datos a mano. */
const Citas = (() => {
  const K = "novedades-trombosis-referencias"; let extra = {};
  try { extra = JSON.parse(localStorage.getItem(K) || "{}") || {}; } catch (e) {}
  const MES = {Jan:"01",Feb:"02",Mar:"03",Apr:"04",May:"05",Jun:"06",Jul:"07",Aug:"08",Sep:"09",Oct:"10",Nov:"11",Dec:"12"};
  const limpio = s => (new DOMParser().parseFromString(s || "", "text/html").body.textContent || "").trim();
  const doiDe = r => ((r.articleids || []).find(x => x.idtype === "doi") || {}).value || "";
  const local = p => (window.REFERENCIAS || {})[p] || extra[p];

  async function preparar(pmids) {
    const faltan = pmids.filter(p => p && !local(p)); if (!faltan.length) return;
    const corte = new AbortController(), reloj = setTimeout(() => corte.abort(), 20000);
    try {
      const r = await fetch("https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&retmode=json&id=" + faltan.join(","), { credentials: "omit", signal: corte.signal });
      if (!r.ok) throw new Error("PubMed " + r.status);
      const j = (await r.json()).result || {};
      faltan.forEach(p => { const x = j[p]; if (x && !x.error && x.title) { const { references, history, ...util } = x; extra[p] = util; } });
      try { localStorage.setItem(K, JSON.stringify(extra)); } catch (e) {}
    } finally { clearTimeout(reloj); }
  }

  function vancouver(p) {
    const r = local(p); if (!r) return "";
    const au = (r.authors || []).filter(a => a.authtype === "Author" || a.authtype === "CollectiveName").map(a => limpio(a.name));
    const t = limpio(r.title), doi = doiDe(r);
    let s = au.length ? au.slice(0, 6).join(", ") + (au.length > 6 ? ", et al" : "") + ". " : "";
    s += t + (/[.?!]$/.test(t) ? " " : ". ") + limpio(r.source) + ". ";
    if (r.volume) s += r.pubdate.slice(0, 4) + ";" + r.volume + (r.issue ? "(" + r.issue + ")" : "") + (r.pages ? ":" + r.pages : "") + ".";
    else s += r.pubdate + (r.pages ? ":" + r.pages : "") + ".";
    if (doi) s += " doi: " + doi + ".";
    if (!r.volume && String(r.pubstatus) === "10") s += " Epub ahead of print.";
    return s + " PMID: " + p + ".";
  }

  function ris(p) {
    const r = local(p); if (!r) return "";
    const L = ["TY  - JOUR"], add = (k, v) => { if (v) L.push(k + "  - " + String(v).replace(/\s+/g, " ")); };
    (r.authors || []).forEach(a => {
      const n = limpio(a.name), m = a.authtype === "Author" && /^(.+) ([A-ZÀ-Þ-]{1,5})(?: (Jr|Sr|2nd|3rd|4th))?$/.exec(n);
      if (a.authtype === "Author" || a.authtype === "CollectiveName") add("AU", m ? m[1] + ", " + m[2].split("").filter(c => c !== "-").join(".") + "." + (m[3] ? ", " + m[3] : "") : n);
    });
    add("TI", limpio(r.title).replace(/\.$/, "")); add("JO", limpio(r.source)); add("T2", limpio(r.fulljournalname));
    const f = /^(\d{4})(?: ([A-Z][a-z]{2}))?(?: (\d{1,2}))?/.exec(r.pubdate || "");
    if (f) { add("PY", f[1]); if (MES[f[2]]) add("DA", f[1] + "/" + MES[f[2]] + "/" + (f[3] ? f[3].padStart(2, "0") : "")); }
    add("VL", r.volume); add("IS", r.issue);
    const g = /^([^-]+)-([^-]+)$/.exec(r.pages || "");
    if (g) { add("SP", g[1]); add("EP", g[2].length < g[1].length ? g[1].slice(0, g[1].length - g[2].length) + g[2] : g[2]); } else add("SP", r.pages);
    add("SN", r.essn || r.issn); add("DO", doiDe(r)); add("AN", p); add("DB", "PubMed"); add("UR", "https://pubmed.ncbi.nlm.nih.gov/" + p + "/");
    L.push("ER  - "); return L.join("\r\n") + "\r\n";
  }
  return { preparar, vancouver, ris };
})();
