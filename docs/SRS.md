# Repetición espaciada (Fase 1 · P0) — `srs.js`

SM-2 simplificado en el navegador (`localStorage`: `PROG.srs`, `PROG.flashNuevas`).

## Cómo entra una pregunta a la cola
| Disparador | Dónde | Resultado |
|---|---|---|
| **Fallo** (ok=false) | `cuestResponder` (runner), `piResponder` (práctica inline), `rtoResponder` (reto) | crea la tarjeta (`motivo:'fallo'`) con `due = ahora` → aparece en «Repaso de hoy» |
| **Marcar** (bandera) | `cuestFlag`, bandera inline (`data-pi-flag`), bandera del reto (`data-rto-flag`) | `srsAnadirMarca(q)` → crea la tarjeta (`motivo:'marcada'`) |
| Acierto de una tarjeta existente | repaso / cualquier práctica | avanza el intervalo SM-2 |

## Algoritmo (SM-2)
- Calidad `q`: acierto seguro 5 · acierto 4 · fallo dudando 2 · fallo 1.
- Si `q ≥ 3`: `n++`; `ivl = 1` (1.ª vez) → `6` (2.ª) → `round(ivl × ef)`; `due = ahora + ivl días`.
- Si `q < 3`: `lapses++`, `n = 0`, `ivl = 0`, `due = ahora` (se repasa de nuevo hoy).
- `ef = max(1.3, ef + 0.1 − (5−q)·(0.08 + (5−q)·0.02))` (inicial 2.5).

## UI
- **Inicio**: tarjeta «Repaso de hoy (N pendientes)» → `#repaso|srs`.
- **Repaso ▸ Repaso de hoy** (`REP_TABS` + barra lateral con contador): tarjetas pendientes con alternativas clicables + corrección inline + explicación + «Próximo repaso: fecha (en X días)»; sección «Próximos repasos»; **Mis flashcards** (lista + alta manual + quitar); botón **«Exportar a Anki (CSV)»**.
- **Runner**: bajo la explicación hay botón **«➕ Crear flashcard»** (pide frente/reverso y los guarda en `PROG.flashNuevas`).
- Responder en el repaso actualiza también el **banco de errores** (`c.err`: se limpia al acertar, suma al fallar).

## Export Anki
`srsCSV()` → CSV con cabecera `front,back,tags` (comillas escapadas, `<br>` en vez de saltos):
una fila por tarjeta SRS (enunciado + alternativas + correcta + explicación; tag `eunacom srs <tema>`)
y una por flashcard propia (tag `eunacom flashcards`). Importable en Anki (File → Import).

## Archivos
`srs.js` (nuevo) · hooks en `cuestionarios.js`, `practica_inline.js`, `reto.js` · `router.js`
(`REP_TABS` + `renderContainerRepaso` → `renderSrs`) · `nav_views.js` · `inicio.js` · `index.html`.

## Verificación
```bash
node tools/test_srs.cjs   # 5/5 OK: fallo→cola, repaso+rereprograma, marca→cola, flashcards+CSV, Inicio
```
