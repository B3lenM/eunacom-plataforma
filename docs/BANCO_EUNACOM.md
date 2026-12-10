# Banco EUNACOM interactivo (dentro de la app)

Preguntas EUNACOM reales convertidas en **cuestionarios interactivos nativos** de
`eunacom_web/`, con corrección inmediata y **explicación de la respuesta correcta y de
cada alternativa**.

## Qué hay

| Concepto | Valor |
|---|---|
| Fuente | `eunacom-app-v2/public/data/questionDB.json` (7.002 preguntas) |
| Integradas | **6.459** (543 descartadas: duplicadas con los cuestionarios de PDF o incompletas) |
| Con explicación de la correcta | 6.457 |
| Con explicación de **cada alternativa** | **5.570** |
| Bloques (cuestionarios) | **28**, agrupados por especialidad del temario |
| Total del catálogo | 1.517 (PDF/Drive) + 6.459 (banco) = **7.976 preguntas** · 78 cuestionarios |

Cada pregunta guarda: enunciado, 5 alternativas (A–E), clave, explicación de la correcta,
`explicaciones` por letra, tema, módulo y código EUNACOM cuando existe.

## Cómo se generan

```bash
node build_banco_eunacom.cjs      # lee questionDB.json y escribe los bloques + el índice
node test_banco.cjs               # verificación E2E (catálogo, carga perezosa, explicaciones)
```

Salidas:
- `eunacom_web/assets/data/banco/<slug>.json` — un bloque por especialidad (máx. ~400 preguntas, `banco-cardio-p1…`).
- `eunacom_web/assets/data/cuestionarios.json` → clave `banco` con el índice ligero (id, nombre, archivo, nº de preguntas, temas).

Reparto por tema → especialidad: `topic` del banco mapea directo (`Cardiología`, `Nefrología`, …);
los topics genéricos (`Medicina Interna`, `Especialidades`, `Pediatría y Ginecología`, `Neonatología`)
se resuelven por `tags`, código EUNACOM y palabras clave con `tools/clasificador.cjs`.

## Cómo se muestra en la app

- **Cuestionarios**: grupo «Banco EUNACOM interactivo» (chip de filtro propio) y KPIs de
  preguntas totales y de «con explicación por alternativa».
- **Carga perezosa**: al abrir un bloque se descarga solo ese archivo (`fetch`), de modo que
  el catálogo se mantiene liviano; los bloques visitados quedan en memoria para la sesión.
- **Runner**: al responder aparece «Por qué cada alternativa» con la correcta, la elegida y un
  desplegable con el resto de distractores. Atajos A–E, marcar (F), tachar (T), resaltar,
  nota, mapa de preguntas, simulacro con temporizador y corte 60%.
- **Resultados y revisión**: «Ver» cada pregunta muestra la explicación **bajo cada alternativa**.
- **Repasos por especialidad** (`@sec-…`): carga los bloques de esa especialidad antes de empezar.
- Integrado con el progreso (historial, áreas de mejora, banco de errores) y con el buscador global.

## Ampliar el banco

1. Añade preguntas a `questionDB.json` (o cambia `ORIGEN` en el build).
2. `node build_banco_eunacom.cjs` → se re-trocean y reindexan los bloques (la deduplicación es automática).
3. `node test_banco.cjs` para validar.

> Pendiente opcional: los **747 `-Quiz.pdf` del canal de Telegram** (Boards & Beyond, en inglés).
> Su conversión a interactivo exige descargar los PDF para extraer las preguntas; hoy el banco
> EUNACOM cubre el mismo temario en español con más preguntas y explicaciones.
