# Banco de preguntas v2 · esquema e importador

## Esquema v2 (petición de Fase 1)

| Campo | Tipo | Obligatorio | Nota |
|---|---|---|---|
| `enunciado` | texto | ✔ | ≥ 20 caracteres |
| `alternativas` | `a..e` (texto) o `[{letra,texto}]` en JSON | ✔ | **5 alternativas** (A–E) |
| `correcta` | `a`–`e` | ✔ | debe existir entre las alternativas |
| `explicacion` | texto | ✔ | de la alternativa correcta (≥ 15 car.) |
| `explicaciones` | `{a..e}` | recomendado | explicación de cada alternativa → si falta alguna, el importador avisa |
| `area` | `mi · ped · obgyn · cir · psq · esp · sp` o una sección (`cardio`, `pediatria`…) | ✔ | se mapea al id de área de `examen_config.json` |
| `subarea` | texto | no | tema / subespecialidad |
| `dificultad` | 1–3 | no | `null` si no se informa |
| `referencia` + `anio` | texto + año (1950–2100) | ✔ | guía MINSAL/GES, texto o norma **con año** |
| `imagen` | URL o ruta (`https://…`, `/…`, `assets/…`) | no | imagen opcional (ECG, Rx…) |
| `tags` | lista (CSV: `;` o `\|`) | no | p. ej. `formato;prueba` |
| `estadoRevision` | `borrador` (def.) · `aprobada` · `rechazada` | no | **solo `aprobada` se muestra a estudiantes** |
| `caso` | `{id, titulo, vineta}` | no | **caso clínico seriado**: viñeta compartida por varias preguntas (columnas CSV `caso_id · caso_titulo · caso_vineta`) |
| `serie` | número | no | orden de la pregunta dentro del caso (CSV `caso_orden`) — se usa para ordenar la serie |

Además el importador añade campos compatibles con el motor existente (`especialidad`, `tema`,
`codigo`, `tieneImagen`, `explicaciones`) para que la pregunta funcione en el runner sin más cambios.

## Importador (`tools/importar_banco.cjs`)

```bash
node tools/importar_banco.cjs <archivo.csv|json>            # valida e importa como BORRADOR
node tools/importar_banco.cjs <archivo.csv|json> --dry      # solo reporte (no escribe)
node tools/importar_banco.cjs <archivo.csv|json> --publicar # deja las nuevas como APROBADA
node tools/importar_banco.cjs <archivo.csv|json> --out ruta # escribe en otro archivo (p. ej. pruebas)
```

- **CSV**: cabecera `enunciado,a,b,c,d,e,correcta,explicacion,explicacion_a,…,explicacion_e,area,subarea,dificultad,referencia,anio,imagen,tags,caso_id,caso_titulo,caso_vineta,caso_orden,estadoRevision`. Parser propio con comillas dobles.
- **Casos clínicos seriados**: repite el mismo `caso_id` + `caso_vineta` en las preguntas de la serie y numera
  con `caso_orden`. La web muestra la viñeta en un bloque **colapsable** `<details class="pi-caso">` sobre el
  enunciado (`casoHtml(q)` en `cuestionarios.js`, usado por el runner y por `piPregunta` de la práctica inline).
  Avisos: `caso_id sin caso_vineta` y `viñeta muy corta (< 80 car.)`.
- **JSON**: array de preguntas (o `{preguntas:[…]}`) con el mismo esquema; `alternativas` puede ser array de `{letra,texto}`.
- **Validación** por fila con **reporte**: nº de filas, válidas, nuevas, actualizadas y lista de **errores** (`fila N: motivo`) y avisos (explicación por alternativa incompleta, posible duplicado con cuestionarios existentes).
- **Id estable**: `imp-` + sha1(enunciado normalizado) (10 hex). Reimportar el mismo archivo **actualiza** (no duplica); el mismo enunciado con distinto id también se actualiza en su registro.
- **Salida**: `eunacom_web/assets/data/banco_importado.json` → `{ v:2, generado, meta:{total, porEstado, porArea}, preguntas:[…] }`.

### Reglas de contenido aplicadas
- Toda pregunta importada entra como **`borrador`** (oculta) salvo `--publicar`; la web **solo muestra
  las `aprobada`** (`loadCuest()` filtra por `estadoRevision === 'aprobada'`).
- Se exige **referencia con año**; el importador rechaza filas sin ella.
- Si faltan explicaciones por alternativa se **avisa** (no bloquea).

## Integración en la web (sin borrar nada)

- `cuestionarios.js → loadCuest()` añade al catálogo un grupo **«Banco v2 (importado)»** con las
  preguntas `aprobada` de `banco_importado.json`. Si el archivo está vacío (`total: 0`), el catálogo
  queda **exactamente igual** que antes.
- El banco actual (28 bloques · 6.459 preguntas), cuestionarios (50), exámenes (350), práctica (847
  packs) y todo el material existente **se conserva intacto**; v2 convive como grupo adicional.

## Pruebas
```bash
node tools/test_banco_v2.cjs     # 19 comprobaciones (CSV/JSON, validaciones, borrador/aprobada, idempotencia, --dry)
```
Fixture: `tools/fixtures/banco_v2_demo.csv` (filas de **prueba de formato, no clínicas**).
