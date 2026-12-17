# Planificador de estudio + «¿Qué hago hoy?» (Fase 1 · P0)

`assets/js/plan.js` · pestaña **Mi progreso ▸ Plan** (`#prog|plan`) y panel en **Inicio**.

## Cómo calcula el plan (se reajusta con tu rendimiento real)
1. `planPrioridades()`: por **área oficial** (`examen_config.areas`, pesos 37/16/16/12/8/6/5) junto la
   precisión real (`progAgg()` agrupada con `simAreaDe`). Si hay ≥3 respuestas en el área:
   `prioridad = peso × max(0.15, 1 − acierto%)`; si no hay datos: `prioridad = peso`.
   Se ordenan de mayor a menor prioridad (debilidad ponderada por peso del examen).
2. `planSemana()`: reparte la **meta diaria** (`cuestProg().meta.diaria`, por defecto 20) entre las
   áreas proporcionalmente a su prioridad (método del mayor resto → suma exacta = meta).
   Añade los **repasos SRS pendientes** (`srsDue()`).
3. Si `examen.fecha` está definida (`examen_config.json`), muestra la **cuenta de días** hasta el examen.

## Pantalla «Plan» (`renderProgreso('plan')` → `planHtml()`)
- KPIs: días para el examen · preguntas/día · horas/semana (`PROG.planCfg.horasSemana`) · repasos SRS.
- **Ajustes**: `#planMeta` (preguntas/día, 5–300) y `#planHoras` (horas/semana, 1–60) → botón
  «Guardar y recalcular» (`#planGo`, delegado) → guarda y vuelve a pintar.
- **Plan de hoy**: fila de SRS si hay pendientes + una fila por área con su % (o «sin datos»),
  nº de preguntas asignadas, «prioridad» y botón «Practicar».
- **Tu semana**: 7 días con los bloques rotando entre áreas + SRS pendiente.

## Inicio: panel «¿Qué hago hoy?» (`planHoyHtml()`)
Lista accionable (máx. 4), en este orden:
1. **Repaso de hoy** (SRS pendientes) → `repaso|srs`
2. **Reto diario** si faltan preguntas → `reto`
3. **Meta diaria**: «te faltan N para tu meta de M» → `practicar|banco`
4. **Área más débil** (≥3 respuestas) → `cuestcfg|@errores`
5. **Plan de hoy**: área sugerida → `prog|plan`
Si no hay nada pendiente: «Todo al día». Sustituye a la tarjeta simple de repaso que había en Inicio.

## Verificación
```bash
node tools/test_plan.cjs   # 4/4 OK: prioridades, plan de hoy (suma = meta), ajustes, panel en Inicio
node tools/test_srs.cjs    # sigue OK con el nuevo panel de Inicio
```
