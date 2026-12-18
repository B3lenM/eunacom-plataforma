# Fase 5 · Temario ordenado y coherente (temas ↔ PDFs ↔ videos ↔ resúmenes)

Script: **`tools/mejorar_temario.cjs`** (dry-run por defecto; `--apply` escribe con backup en
`backups/temario/<timestamp>/`). Informe completo de videos: `docs/TEMARIO_VIDEOS.md`.

## Qué se corrigió
| Problema detectado | Corrección |
|---|---|
| Secciones en orden arbitrario (`diabetes, respiratorio…`) | Orden **canónico** de `clases-v3-index.json` (módulo → especialidad): `cardio → gastro → respiratorio → nefro → diabetes → endocrino → hemato → infecto → reuma → neuro → geriatría → cxyanestesia → trauma → uro → otorrino → oftalmo → dermato → psiquiatría → pediatría → obstetricia → ginecologia → saludpública → fundamentos`. Cada sección guarda `orden`, `modulo`, `especialidad` |
| 6 secciones con capítulos no ordenados por `orden` | Reordenados + `orden` renumerado 0..n-1 |
| `libros.json`: **20/20 capítulos con los PDFs desordenados** (`[10..19,1,20]`) | `pdfs` ordenados por `tema`; `n` = nº real |
| **97 PDFs con título corrupto** (`Neumot rax`, `N dulo Pulmonar`, `C ncer de Mama`) | `pdf.titulo` = título del tema correspondiente (por `capDir/file`); `tema.pdf.titulo` alineado |
| **~68 videos mal asignados** (p. ej. *Amigdalitis Aguda* ← *Edema Pulmonar Aguda*; *Manejo del EPOC* ← *Manejo SBO*) | Re-mapeo conservador por similitud de términos clínicos dentro de la **misma especialidad**: 432 mantenidos · 40 quitados · 33 puestos → **450 temas con video** (antes 457) y 94 sin video. Lo que no casa vuelve a `general.videos` (nada se pierde) |
| **332 resúmenes sin H1** y **100 con encabezado distinto** al título del tema | La H1 de `clase.art` pasa a ser **el título del tema** (se añade si falta) |
| Resumen sin referencia a su video/PDF | Línea al inicio: `**Video de este tema:** … **PDF:** Tema X.Y — …` (544/544 resúmenes) |
| UI sin blindaje de orden | `loadSecciones()` ordena secciones/capítulos/temas (`orden`, `lesson`) y `loadLibros()` módulos/capítulos/pdfs (`tema`) al cargar |

## Verificación
```bash
node tools/mejorar_temario.cjs            # dry-run: informe sin escribir
node tools/test_temario_orden.cjs         # E2E: orden canónico, PDFs ordenados, títulos, videos y resúmenes
```
Backup para revertir: `backups/temario/<timestamp>/{secciones.json,libros.json}` (copia encima y listo).

## Pendiente / límites
- 94 temas quedan **sin video** y hay 316 videos en `general.videos` sin tema claro (listados en `docs/TEMARIO_VIDEOS.md`).
- 3 PDFs del libro no pertenecen a ningún tema (sin cambios).
- El re-mapeo de videos es heurístico: revisa `docs/TEMARIO_VIDEOS.md` y si algún caso no te cuadra se corrige en `tema.videos`.
