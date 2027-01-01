#!/usr/bin/env python3
"""Convierte el catálogo de trombosis en trombosis.json, el archivo que lee la app.

Uso: python3 -I exportar.py ARTICULOS REVISIONES SALIDA [--fecha AAAA-MM-DDTHH:MM:SSZ]
ARTICULOS y REVISIONES son los listados de db_list (un documento JSON por línea).
Copia los textos tal cual. Si algo no cuadra, termina con error y no toca SALIDA.
Si no hay novedades respecto a SALIDA, tampoco la toca.
"""
import argparse, collections, datetime, json, os, re, sys

VERSION = 1
# Mismos nombres que usa la página del catálogo.
TEMAS = {"cat": "Trombosis y cáncer", "ici": "ICI y terapias dirigidas", "cpnm": "CPNM",
         "anticoag": "Anticoagulación", "etev": "Otra ETEV / arterial", "guia": "Guías y consensos"}
CATEGORIAS = {"tep": "TEP", "tvp": "TVP y síndrome postrombótico", "cancer": "Trombosis y cáncer",
              "anticoagulantes": "Anticoagulantes y sangrado", "profilaxis": "Profilaxis y perioperatorio",
              "trombofilia": "Trombofilia, NMP y causas inusuales", "embarazo": "Embarazo y hormonas",
              "arterial": "Trombosis arterial e ictus"}
SUBTEMAS = {"cpnm": "CPNM", "ici": "ICI y terapias dirigidas"}  # se deducen de temas
TEXTOS = ["titular", "cita", "diseno", "n", "dato", "mensaje", "ojo", "nota", "doi"]
RELEVANCIA = {"alta", "media-alta", "media", "baja"}
FUENTE = {"abstract", "titulo", "sin-abstract", "secundaria"}
FECHA = re.compile(r"\d{4}-\d{2}-\d{2}$")
# Campos del catálogo que se dejan fuera a propósito, porque la app es también para compañeros.
OMITIDOS = {"paraMi"}
# Resultado principal: cifras copiadas del abstract o del texto completo; "" si el artículo no lo dice.
RESULTADO = ["poblacion", "comparacion", "desenlace", "medida", "valor", "ic", "nivelIc", "p", "grupos", "rar", "nnt"]
RELACION = {"confirma", "contradice", "matiza", "relacionado"}
RELACIONADO = ["pmid", "titulo", "cita", "relacion", "motivo"]
# Comentario en profundidad, en párrafos de texto separados por saltos de línea; "" si no hay nada que decir.
DETALLE = ["contexto", "poblacion", "intervencion", "resultados", "seguridad", "limitaciones", "implicacion"]
DETALLE_MINIMO = ["contexto", "resultados", "limitaciones", "implicacion"]
DETALLE_DESDE = "2027-01-01"  # a partir de esta revisión se avisa si falta en un artículo con abstract


def leer(ruta):
    with open(ruta, encoding="utf-8") as f:
        docs = [json.loads(l) for l in f if l.lstrip().startswith("{")]
    return [d for d in docs if "id" in d and "data" in d]


def resultado(v):
    """Devuelve (resultado, problema). Un resultado mal escrito se omite: no debe frenar la publicación."""
    if v is None: return None, None
    if not isinstance(v, dict): return None, "resultado no es un objeto"
    if set(v) - set(RESULTADO) - {"calculado", "fuente"}: return None, "resultado con campos desconocidos"
    if any(not isinstance(v.get(c, ""), str) for c in RESULTADO): return None, "resultado con valores que no son texto"
    if v.get("calculado"): return None, "resultado con cifras calculadas"
    if v.get("fuente") not in {"abstract", "texto completo"}: return None, "resultado sin fuente válida"
    if not v.get("poblacion") or not v.get("desenlace"): return None, "resultado sin población o desenlace"
    if not any(v.get(c) for c in ("valor", "grupos", "rar", "nnt")): return None, "resultado sin ninguna cifra"
    return {**{c: v.get(c, "") for c in RESULTADO}, "calculado": [], "fuente": v["fuente"]}, None


def relacionados(v, propio, ids):
    """Devuelve (lista, problemas). Las entradas mal escritas se omiten una a una."""
    if v is None: return [], []
    if not isinstance(v, list): return [], ["relacionados no es una lista"]
    sale, mal = [], []
    for x in v:
        if (not isinstance(x, dict) or any(not isinstance(x.get(c), str) or not x[c] for c in RELACIONADO)
                or not x["pmid"].isdigit() or x["pmid"] == propio or x["relacion"] not in RELACION
                or x["pmid"] in {y["pmid"] for y in sale}):
            mal.append(f"relacionado no válido: {str(x)[:80]}"); continue
        sale.append({"pmid": x["pmid"], "id": ids.get(x["pmid"], ""),
                     **{c: x[c] for c in RELACIONADO[1:]}})
    return sale, mal


def detalle(v, fuentes):
    """Devuelve (detalle, fuentes, problemas). Un comentario mal escrito se omite entero; una fuente mal escrita, solo ella."""
    if v is None: return None, [], []
    if not isinstance(v, dict): return None, [], ["detalle no es un objeto"]
    if set(v) - set(DETALLE): return None, [], [f"detalle con apartados desconocidos: {sorted(set(v) - set(DETALLE))}"]
    if any(not isinstance(x, str) for x in v.values()): return None, [], ["detalle con valores que no son texto"]
    faltan = [c for c in DETALLE_MINIMO if not v.get(c, "").strip()]
    if faltan: return None, [], [f"detalle sin {', '.join(faltan)}"]
    sale, mal = [], []
    if not isinstance(fuentes or [], list): fuentes, mal = [], ["detalleFuentes no es una lista"]
    for x in fuentes or []:
        if (not isinstance(x, dict) or not isinstance(x.get("titulo"), str) or not x["titulo"].strip()
                or not isinstance(x.get("url", ""), str) or not re.match(r"(https://\S+)?$", x.get("url", ""))):
            mal.append(f"fuente del detalle no válida: {str(x)[:80]}"); continue
        sale.append({"titulo": x["titulo"], "url": x.get("url", "")})
    if not sale: mal.append("detalle sin fuentes")
    return {c: v.get(c, "") for c in DETALLE}, sale, mal


def articulo(doc, errores, ids, avisos):
    i, d = doc["id"], doc["data"]
    def error(m): errores.append(f"artículo {i}: {m}")
    conocidos = set(TEXTOS) | OMITIDOS | {"pmid", "revision", "imprescindible", "orden", "relevancia", "fuente", "temas", "categorias",
                                          "resultado", "relacionados", "detalle", "detalleFuentes"}
    if set(d) - conocidos:
        error(f"campos nuevos sin describir: {sorted(set(d) - conocidos)}")
    pmid = d.get("pmid") or ""
    # Los artículos dados de alta sin PMID conservan su id de texto cuando lo reciben.
    if pmid and (not pmid.isdigit() or (i.isdigit() and pmid != i)): error("PMID no válido o distinto del id")
    if d.get("doi") and not re.match(r"10\.\d{4,}/\S+$", d["doi"]): error("DOI con formato no válido")
    if not d.get("titular") or not d.get("cita"): error("falta titular o cita")
    if not FECHA.match(d.get("revision") or ""): error("fecha de revisión no válida")
    if type(d.get("imprescindible")) is not bool: error("imprescindible no es verdadero/falso")
    if d.get("orden") is not None and type(d["orden"]) is not int: error("orden no es un número entero")
    if d.get("relevancia") not in RELEVANCIA: error(f"relevancia desconocida: {d.get('relevancia')}")
    if d.get("fuente") not in FUENTE: error(f"fuente desconocida: {d.get('fuente')}")
    temas = d.get("temas") or []
    if not temas or set(temas) - set(TEMAS): error(f"temas no válidos: {temas}")
    cats = d.get("categorias") or []
    if not isinstance(cats, list) or set(cats) - set(CATEGORIAS) or len(cats) > 3 or len(set(cats)) != len(cats):
        error(f"categorias no válidas: {cats}"); cats = []
    subtemas = [t for t in SUBTEMAS if t in temas]
    if cats and subtemas and "cancer" not in cats: error("lleva cpnm o ici, pero no la categoría cancer")
    sale = {"id": i, "pmid": pmid, "revision": d.get("revision"), "imprescindible": d.get("imprescindible"),
            "orden": d.get("orden"), "relevancia": d.get("relevancia"), "fuente": d.get("fuente"), "temas": temas,
            "categorias": cats, "subtemas": subtemas, "guia": "guia" in temas}
    for c in TEXTOS:
        v = d.get(c)
        if v is not None and not isinstance(v, str): error(f"{c} no es texto")
        sale[c] = v or ""
    sale["resultado"], mal = resultado(d.get("resultado"))
    if mal: avisos.append(f"AVISO: artículo {i}: {mal}; se publica sin resultado")
    sale["relacionados"], mal = relacionados(d.get("relacionados"), pmid, ids)
    avisos += [f"AVISO: artículo {i}: {m}; se omite" for m in mal]
    sale["detalle"], sale["detalleFuentes"], mal = detalle(d.get("detalle"), d.get("detalleFuentes"))
    avisos += [f"AVISO: artículo {i}: {m}" + ("; se publica sin comentario en profundidad" if sale["detalle"] is None else "") for m in mal]
    if d.get("detalle") is None and d.get("fuente") == "abstract" and (d.get("revision") or "") >= DETALLE_DESDE:
        avisos.append(f"AVISO: artículo {i}: falta el comentario en profundidad (detalle)")
    return sale


def main():
    p = argparse.ArgumentParser()
    p.add_argument("articulos"); p.add_argument("revisiones"); p.add_argument("salida"); p.add_argument("--fecha")
    a = p.parse_args()
    errores, avisos = [], []
    docs = leer(a.articulos)
    ids = {x["data"].get("pmid") or x["id"]: x["id"] for x in docs}  # PMID -> id del catálogo
    arts = [articulo(x, errores, ids, avisos) for x in docs]
    revs = [{"fecha": r["id"], "titulo": r["data"].get("titulo") or "", "ventana": r["data"].get("ventana") or ""}
            for r in leer(a.revisiones)]
    if not arts or not revs: errores.append("no hay artículos o no hay revisiones")
    for nombre, ids in (("artículo", [x["id"] for x in arts]), ("PMID", [x["pmid"] for x in arts if x["pmid"]]), ("revisión", [r["fecha"] for r in revs])):
        rep = [k for k, n in collections.Counter(ids).items() if n > 1]
        if rep: errores.append(f"{nombre} repetido: {rep}")
    huerfanos = {x["revision"] for x in arts} - {r["fecha"] for r in revs}
    if huerfanos: errores.append(f"artículos de revisiones que no existen: {sorted(map(str, huerfanos))}")
    previo = None
    if os.path.exists(a.salida):
        with open(a.salida, encoding="utf-8") as f: previo = json.load(f)
        perdidos = {x["id"] for x in previo["articulos"]} - {x["id"] for x in arts}
        if perdidos: errores.append(f"faltan artículos ya publicados (¿lectura incompleta?): {sorted(perdidos)}")
    if errores:
        print("NO se ha generado el archivo:", *errores, sep="\n- ", file=sys.stderr); return 1
    revs.sort(key=lambda r: r["fecha"], reverse=True)
    arts.sort(key=lambda x: (x["orden"] is None, x["orden"] or 0, x["id"]))
    arts.sort(key=lambda x: x["revision"], reverse=True)
    n = collections.Counter(x["revision"] for x in arts)
    for r in revs: r["total"] = n[r["fecha"]]
    ahora = a.fecha or datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    datos = {"version": VERSION, "generado": ahora, "temas": TEMAS, "categorias": CATEGORIAS,
             "subtemas": SUBTEMAS, "revisiones": revs, "articulos": arts}
    sin = [x["id"] for x in arts if not x["categorias"]]
    if sin: print(f"AVISO: {len(sin)} artículos sin categorias: {sin}")
    vacios = [x["id"] for x in arts if x["resultado"] is None and not x["relacionados"]
              and "resultado" not in next(d["data"] for d in docs if d["id"] == x["id"])]
    if vacios: print(f"AVISO: {len(vacios)} artículos sin el campo resultado: {vacios}")
    for m in avisos: print(m)
    if previo and {**previo, "generado": ahora} == datos:
        print("SIN CAMBIOS: el archivo se deja como estaba"); return 0
    tmp = a.salida + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(datos, f, ensure_ascii=False, indent=1); f.write("\n")
    os.replace(tmp, a.salida)
    print(f"{len(arts)} artículos, {len(revs)} revisiones, última {revs[0]['fecha']}, {os.path.getsize(a.salida)} bytes")
    return 0


if __name__ == "__main__":
    sys.exit(main())
