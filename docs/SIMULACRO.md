# Simulacro oficial EUNACOM-ST (Fase 1 · P0)

## Qué es
Experiencia de examen completa: **180 preguntas en 2 bloques de 90** (cada uno con **1h45** de
cronómetro), sin claves hasta entregar, con **pausa entre bloques**, **autoguardado/reanudación**
y **resultado por área oficial frente a los pesos del examen**.

Ruta: `#simulacro` (acc: Practicar → “Simulacro oficial (180)” en la barra lateral, el botón del
catálogo de preguntas y la página del simulacro).

## Configuración (editable por la administradora)
`eunacom_web/assets/data/examen_config.json`

| Campo | Estado | Nota |
|---|---|---|
| `examen.fecha` | `null` | Fecha del próximo EUNACOM-ST (ISO). La UI muestra la fecha y cuenta de días. |
| `aprobacion.corte` | `null` | Puntaje de corte. **Pendiente de confirmar en la normativa de ASOFAMECH**; mientras sea `null` la UI dice “sin definir”. No se inventa una cifra. |
| `simulacro` | `{ preguntas:180, bloques:2, preguntasPorBloque:90, minutosPorBloque:105 }` | Estructura del examen. |
| `areas[].peso` | 37 / 16 / 16 / 12 / 8 / 6 / 5 % | Pesos por área (Medicina Interna, Pediatría, Obstetricia y Ginecología, Cirugía, Psiquiatría, Especialidades, Salud Pública) y las secciones que agrupa cada una. |

Las **cuotas por área** se calculan con el método del mayor resto → 180 exactas:
`MI 67 · Pediatría 29 · ObGyn 29 · Cirugía 21 · Psiquiatría 14 · Especialidades 11 · Salud Pública 9`.

## Cómo se arma
`simArmar()` recorre el índice de práctica (`practica_index.json`), ordena las secciones por área,
y va pidiendo packs (`practicaDe`) hasta completar la cuota de cada área con preguntas **únicas
(dedupe por enunciado) y con clave**. Las 180 se mezclan al azar.

## Bloques, pausa y reanudación
- `cuestProg().run` guarda: `cid:'@simulacro'`, `bloques:2`, `porBloque:90`, `bloque:0|1`,
  `enPausa`, `ini`, `limite: 105*60`, `orden:[180 ids]`, `de:[packs]`, `resp`, `flags`, `idx`.
- `cuestionarios.js` reconoce `r.bloques`:
  - al responder/avanzar en la **pregunta 90** (o si el tiempo del bloque llega a 0) llama a
    `simIrAPausa()` → pantalla de pausa (`simPausaHtml`) con “Comenzar bloque 2”.
  - `simComenzarBloque()` fija `bloque=1`, `idx=90`, `ini=ahora`, `limite=1h45`.
  - en bloques el **mapa** solo permite saltar a preguntas del bloque actual.
- **Recargar la pestaña**: `renderCuestRun()` detecta que la pregunta no está indexada y llama a
  `simHidratar(r)` (vuelve a cargar los packs de `r.de`) y reanuda en la misma pregunta con el
  cronómetro continuando (basado en `ini`).
- Al entregar (`cuestFinalizar`) el historial guarda `cid:'@simulacro'`, nombre
  “Simulacro oficial EUNACOM”, `esp`, `orden`, `resp`.

## Resultados
`renderCuestResultado()` añade, para `cid === '@simulacro'`, el bloque **“Rendimiento por área
oficial”** (`simResultadoHtml`): puntaje total, corte (o “sin definir”), y por cada área:
barra de %, etiqueta (crítica / en proceso / dominada), nº de preguntas y % del simulacro frente al
peso oficial. Debajo sigue la tabla de **revisión pregunta por pregunta** (180 filas).

## Archivos
| Archivo | Cambio |
|---|---|
| `assets/data/examen_config.json` | **nuevo** · fecha, corte, pesos y estructura |
| `assets/js/simulacro.js` | **nuevo** · `simCfg`, `simAreaDe`, `simCuotas`, `simArmar`, `simIniciar`, `simHidratar`, `simIrAPausa`, `simComenzarBloque`, `simPausaHtml`, `simRankingPorArea`, `simResultadoHtml`, `renderSimulacro` |
| `assets/js/cuestionarios.js` | bloques en el runner (`cuestResponder`, `cuestSiguiente`, `renderCuestRun`, timer), hidratación, runbar “Bloque X/Y”, resultado por área, botón “Simulacro oficial (180)” |
| `assets/js/router.js` | vista `simulacro`, `ensureData` (+ `examen_config` en cuest/run/res) |
| `assets/js/nav_views.js`, `nav.js` | ítem lateral y sección activa |
| `index.html` | carga de `simulacro.js` |
| `tools/test_simulacro.cjs`, `tools/_simulacro_checks.cjs` | test E2E |

## Verificación
```bash
node tools/test_simulacro.cjs    # página, armado 180 con cuotas, pausa, bloque 2, recarga, resultados
```
