# Práctica por tema/video (preguntas atingentes, sin relleno)

Cada tema del hub tiene su propia práctica con **solo** las preguntas que realmente le corresponden.
No hay preguntas inventadas **ni relleno de otros temas**: si un tema tiene 3, 8 o 15 preguntas
atingentes se queda con esas, y si no tiene ninguna queda en **0** con un estado vacío limpio.

## Curaduría 2026 (purga global, sin relleno)

Se aplica a **todas las especialidades, capítulos y temas** de `libro_eunacom_v3`:

1. **Candado de especialidad.** La sección de cada pregunta la fija el diccionario médico mirando
   **solo el enunciado**; la pregunta solo compite entre los temas de **esa** especialidad. Así es
   imposible que Obstetricia/Ginecología/Hipófisis aparezcan en Diabetes o Cardiología en Respiratorio.
2. **Candado de tema clínico.** Además del umbral de relevancia (`UMBRAL_PROPIA` 0,45) se exige una de dos:
   - coincidir con algún **token discriminativo** del tema (el que lo distingue de sus temas hermanos:
     «fibrilacion», «tamizaje», «aranazo»…) — las palabras que aparecen en casi todos los temas de la
     especialidad («diabetes», «cardio», «infeccion») **no** cuentan; o
   - coincidir con **≥2 palabras propias del título del tema** con puntuación ≥ 0,60.
   Si la pregunta es ambigua o de otro tema, **se elimina de ese tema** (no se rellena).
3. La evidencia de tema usa **título del tema + títulos de sus videos** (antes incluía el nombre del
   capítulo y de la especialidad, lo que dejaba pasar ruido de todo el capítulo).
4. Las **alternativas se normalizan** (letras únicas): algunas fuentes repetían A–E dos veces y el
   corrector marcaba dos alternativas como correctas.

Regenerar todo el catálogo:

```bash
python3 scripts/mapear_preguntas_por_clase.py      # data/preguntas_por_tema.json (+ .js) y cobertura
node tools/copiar_practica.cjs                     # packs de la web + practica_index.json
node tools/verificar_packs.cjs                     # integridad: huérfanos, duplicados, claves fuera de lugar
node tools/informe_purga.cjs                       # tabla por especialidad + muestra aleatoria validada
```

### Resultado de la última purga

| métrica | valor |
|---|---|
| preguntas del pool (únicas) | 7.943 |
| **atingentes a un tema** | **2.922 (36,8 %)** |
| **eliminadas por no corresponder** | **5.021 (63,2 %)** |
| temas con preguntas atingentes | 386 / 847 |
| temas vacíos (0, sin relleno) | 461 |
| relleno de otro capítulo / especialidad | **0** |

La muestra aleatoria de 5 temas de especialidades distintas (incluido *Tipos de Diabetes*) da
**100 % de correspondencia directa con el tema**. El detalle por especialidad (eliminadas y tasa)
queda en `data/preguntas_por_tema.json → purga.porEspecialidad`.

## Práctica inline global (corrección directa, sin listas previas)

`assets/js/practica_inline.js` es el **único** componente de práctica de la plataforma
(la pestaña «Práctica» de todos los temas y la vista de práctica por especialidad):

- Enunciado completo + etiqueta de origen + alternativas clicables **A–E**.
- **Corrección inmediata inline**: al hacer clic se marca la correcta (verde menta pastel) y la errada
  (rosado suave), y debajo aparecen la **clave** y la **explicación**, sin abrir otra pantalla.
- Preguntas sin clave: la clave se define con un clic (autoevaluación) y queda guardada.
- Tachado de distractores, bandera de repaso, filtros (`Todas`, `Reconstrucciones`,
  `Pruebas por especialidad`, `Mis errores`), contador en vivo, toggle *Corrección inmediata | Modo examen*
  (con «Mostrar correcciones» para revelar todo) y guardado automático en `localStorage`.
- La interacción se resuelve por delegación y repinta **solo** la pregunta afectada: la página no se
  congela ni se pierde el scroll.
- **No existe** ningún botón «Practicar 1» ni lista previa con botones por pregunta en ningún HTML/JS.

Verificación E2E: `node test_practica_inline.cjs` (login demo → tema → corrección inline → tachado →
bandera → filtros/contador/persistencia → modo examen → 386 temas renderizados sin rastros → vacío limpio).

## Criterio histórico de pertenencia (2025)

## Criterio de pertenencia (estricto, tras la corrección de calidad)

Una pregunta solo se marca **«propia del tema»** si comparte algún token **específico** del tema:

1. Se tokeniza el título del tema + el del capítulo + los títulos de sus videos.
2. Se **restan** los tokens que solo nombran la **especialidad** (p. ej. «diabetes» dentro de la sección
   Diabetes). Mencionar la especialidad **no** es prueba de pertenecer al tema: era el error que metía
   *polihidroamnios*, *alfafetoproteína*, *tallo hipofisiario* o *anticonceptivos orales* en
   «Tipos de Diabetes».
3. Se exige `≥ 1` coincidencia específica **y** puntuación ≥ `UMBRAL_PROPIA` (0,45).
4. La **sección de cada pregunta** se valida con el diccionario médico mirando **solo el enunciado**:
   la etiqueta que traía el origen (el bloque del banco, el PDF, el formulario) solo se respeta si el
   diccionario la respalda.
5. El relleno (mismo capítulo / misma especialidad) **nunca reutiliza** una pregunta que ya es propia de
   otro tema, y las etiquetas del pack (`mismoCapitulo`, `mismaEspecialidad`) reflejan la realidad.
   El número que muestra la web es el real (contador y pestaña «Práctica (N)»).

## Pipeline

```bash
# 0 · Google Forms → cuestionario nativo (Paso previo, opcional pero recomendado)
python3 scripts/extract_gforms.py          # → data/cuestionarios_gforms.json (+ .js)
node    tools/nativizar_gforms.cjs         # quita inaccesibles + urls + branding

# 1 · Inventario del pool (preguntas únicas)
python3 scripts/mapear_preguntas_por_clase.py --inventario   # → data/inventario_pool.json

# 2 · Mapeo por clase + informe de cobertura
python3 scripts/mapear_preguntas_por_clase.py                # → data/preguntas_por_tema.json (+ .js)
                                                             # → data/cobertura_preguntas_tema.json

# 3 · Verificación
node tools/verificar_mapeo.cjs     # integridad: enunciados, claves, alternativas, orígenes
node tools/resumen_cobertura.cjs   # tabla por sección (temas ≥20, propias/mismo capítulo/misma especialidad)
```

## Reglas aplicadas

| Regla | Implementación |
|---|---|
| Cero preguntas inventadas | solo del pool: reconstrucciones, ensayos, pruebas por especialidad, pediatría, repasos, banco EUNACOM y Forms |
| Deduplicación inteligente | similitud > 85 % (Jaccard por buckets), se conserva la versión con mejor enunciado + clave + explicación |
| Meta de 20 por tema | asignación por **cobertura de tokens del título** (más sensible que Jaccard para títulos cortos) |
| Completado por capítulo | badge `mismoCapitulo` («Mismo capítulo») |
| Completado por especialidad | badge `mismaEspecialidad` («Misma especialidad») |
| Transparencia | `data/cobertura_preguntas_tema.json` con `n`, `propias`, `faltan` y `nivel` por tema |
| Origen etiquetado | cada pregunta lleva `origen` y `tipoOrigen` para mostrarlo en la UI |

## Estructura de `data/preguntas_por_tema.json`

```json
{
  "minPorTema": 20, "totalTemas": 869, "totalPreguntasAsignadas": 17866,
  "cobertura": { "completo": 869, "parcial": 0, "bajo": 0 },
  "temas": {
    "t-cardiologia-1": {
      "titulo": "Fibrilación Auricular: Manejo", "seccion": "cardio", "capitulo": "cardiologia-c1",
      "videos": ["cardio_12"], "nPreguntas": 20, "nPropias": 2, "nMismoCapitulo": 18, "nMismaEspecialidad": 0,
      "preguntas": [ { "id": "t-cardiologia-1-1", "origen": "EUNACOM 2018", "tipoOrigen": "reconstruccion",
                       "enunciado": "…", "alternativas": [{"letra":"a","texto":"…"}], "correcta": "c",
                       "explicacion": "…", "mismoCapitulo": false, "mismaEspecialidad": false } ]
    }
  }
}
```

## Cobertura actual

| Métrica | Valor |
|---|---|
| Preguntas en el pool (brutas) | 9.935 |
| Preguntas únicas (dedupe 85 %) | **7.945** (96 % con clave) |
| Temas/unidades | 869 |
| Con ≥ 20 preguntas | **869 (100 %)** |
| Parciales (10-19) / bajos (<10) | 0 / 0 |
| Preguntas asignadas | 17.866 (propias 2.872 · mismo capítulo 14.994) |

> El peso de «mismo capítulo» refleja la realidad del material: las reconstrucciones y pruebas no
> contienen 20 preguntas específicas por cada tema, así que la práctica se completa con preguntas
> reales del mismo capítulo (o de la misma especialidad), tal como se acordó y con su badge visible.

## Integración en la interfaz (Paso 3, completado)

- **Vista del tema** (`Sección → Capítulo → Tema`): pestaña **«Práctica (N)»** entre *Video* y *Libro (PDF)* y un
  **bloque destacado** junto al reproductor/visor con: nº de preguntas, propias del tema, del mismo capítulo y de la
  especialidad, botón **«Practicar este tema (N preguntas)»** y chips de origen
  (`Todas | Solo reconstrucciones | Pruebas por especialidad | Mis errores en este tema`).
- **Lista de preguntas** con **badge de origen** («Reconstrucción EUNACOM 2018», «Prueba Pediatría», «Julio 2024»…),
  badges `Mismo capítulo` / `Misma especialidad`, `con clave` / `definir clave` y `Practicar 1` por pregunta.
- **Motor** (`cuestionarios.js`): cuestionarios virtuales `@tema-<idTema>` (≥20 preguntas) y `@preg~<idPregunta>`,
  **filtro por origen** (`data-origen`) y el guardado habitual en `localStorage` (historial, banco de errores, áreas de mejora).
- **Autoevaluación**: si una pregunta no trae clave (Google Forms no las expone), el runner muestra
  **«Autoevaluación · define la clave»**; la elección se guarda en `PROG.cuest.claves` y pasa a contar en puntaje, errores y analítica.

## Datos y troceo

`tools/copiar_practica.cjs` genera:
- `eunacom_web/assets/data/practica_index.json` (270 KB): todos los temas con contadores y `archivo`.
- `eunacom_web/assets/data/practica/<temaId>.json` (869 archivos): preguntas del tema, cargadas **bajo demanda**.

## Verificación

```bash
node test_practica.cjs      # bloque/tab, practicar tema, filtros, definir clave, Forms, buscador, móvil
node test_estudio.cjs       # la vista del tema (video/libro/apuntes) sigue intacta
node test_cuestionarios.cjs # motor + analítica sin regresión
```

