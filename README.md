# novedades-trombosis

Colección de artículos de novedades en trombosis, en un archivo de datos que lee la app «Novedades de trombosis».

- `trombosis.json`: artículos y revisiones, con referencia, PMID, DOI y resumen en español.
- `exportar.py`: programa que genera y valida ese archivo.

El archivo se actualiza de forma automática tras cada revisión semanal.

**Aviso.** Los resúmenes están redactados con ayuda de inteligencia artificial y pueden contener errores. El campo `fuente` indica si proceden del abstract. No sustituyen la lectura del artículo original ni el juicio clínico.

## Resultado y artículos relacionados

Cada artículo puede llevar `resultado` (población, comparación, efecto, intervalo de confianza, reducción absoluta y NNT) y `relacionados` (estudios previos). Las cifras se copian del abstract; lo que el artículo no indica queda vacío y no se calcula nada. La relación con cada estudio previo (`confirma`, `contradice`, `matiza` o `relacionado`) es una valoración hecha con IA a partir de los abstracts, no una afirmación de los autores.

## Comentario en profundidad

Desde la revisión del 14 de diciembre de 2026, los artículos con resumen disponible llevan `detalle`: `contexto`, `poblacion`, `intervencion`, `resultados`, `seguridad`, `limitaciones` e `implicacion`, en texto. `detalleFuentes` enumera lo que se ha leído para escribirlo (título y enlace). Las cifras proceden de esas fuentes; las limitaciones y la implicación práctica incluyen valoraciones hechas con IA. En los artículos anteriores, y en los que no tienen resumen, `detalle` es `null`.

## Versión web

`docs/` contiene la app en forma de web instalable, publicada con GitHub Pages. Lee los artículos de `trombosis.json`. Los favoritos y las notas se guardan solo en el móvil de cada persona.
