# Analítica (Fase 1 · P0)

Nueva pestaña **Mi progreso ▸ Analítica** (`#prog|analitica`) y datos nuevos que la alimentan.

## Qué se registra ahora al responder
| Dato | Dónde | Cómo |
|---|---|---|
| `tema` (subárea) | `c.resp[qid].tema` | runner: `q.tema \|\| q.subarea \|\| q.temaId`; práctica inline y reto ya guardaban `tema` |
| `ms` (tiempo por pregunta) | `c.resp[qid].ms` | runner: `Date.now() - window._qStart` (se fija al mostrarse cada pregunta; máx. 1 h) |
| `conf` (calibración) | `c.resp[qid].conf` | en **Modo estudio**, tras responder y con clave: chips «¿Qué tan seguro estabas?» → `seguro` \| `dudo` |

## Qué muestra la pestaña Analítica
1. **Estimador de puntaje (orientativo)**: `%` global de aciertos con **IC 95% de Wilson** (`wilsonPct`) → `pct ± margen`; si hay ≥5 respuestas por área, añade el **ponderado por los pesos oficiales** (`simCfg().areas`), indicando qué % del examen cubre. Rótulo explícito: *no predice el resultado oficial*.
2. **Cobertura del banco**: respondidas únicas / total (`cuestionarios` + `banco`) y barra de progreso.
3. **Tiempo medio por pregunta** (s): media de `ms` registrados.
4. **Calibración de confianza**: Acertó seguro · Acertó dudando · **Falló seguro (exceso de confianza)** · Falló dudando (barras + conteo).
5. **Mapa de calor de temas/subáreas más débiles**: `progAggExt().subareas` ordenado de menor a mayor % (clases crit/med/bien), con `ok/n` y acceso a «Practicar errores».

## Funciones nuevas en `progreso.js`
`wilsonPct(ok, n)` · `progAggExt()` (subáreas + conf + ms) · `progCobertura()` · `progEstimador()` y la rama `tab === 'analitica'` de `renderProgreso`.

## Corrección incluida
`navigate('prog|<tab>')` no actualizaba `state.progTab` (solo funcionaban los chips internos): ahora
`router.js` fija `state.progTab = p[1]` al navegar → los enlaces laterales `prog|historial`, `prog|areas`,
`prog|analitica`… funcionan.

## Verificación
```bash
node tools/test_analitica.cjs   # 3/3 OK (datos sembrados: 75% ±, 5.0 s, 4/7976, calibración 2/1/1/0, orden del mapa)
```
