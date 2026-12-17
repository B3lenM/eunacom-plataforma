# Test a medida (Fase 1 · P0) — `assets/js/amedida.js`

Ruta `#amedida` (entrada: botón «Test a medida» en Practicar ✓ catálogo y barra lateral).

## Configuración del usuario (`state.amedida`)
- **Áreas** (`data-am-area`): chips de las 7 áreas oficiales (pesos de `examen_config`). Se muestran las
  cuotas que le tocaría a cada área para la cantidad elegida.
- **Cantidad** (`#amN`, 5–180; atajos 10/20/30/60).
- **Dificultad** (`data-am-dif`): cualquiera · fácil (1) · media (2) · difícil (3). Solo las preguntas v2
  (banco importado) traen `dificultad`; si ninguna coincide se muestra un aviso claro.
- **Modo**: estudio (corrección inmediata) o simulacro (cronómetro 1,5 min × pregunta).

## Armado (`amArmar(ids, n, dif)`)
1. Reparte `n` entre las áreas elegidas **proporcionalmente a sus pesos** (`amCuotas`, mayor resto → suma exacta).
2. Por área: recorre los packs de práctica (`practica_index` → `practicaDe`) en orden aleatorio hasta llenar
   la cuota con preguntas **únicas** (dedupe por enunciado) y **con clave**; si hay filtro de dificultad, solo
   `q.dificultad === dif`.
3. Añade las preguntas **aprobadas** del banco v2 importado (`banco_importado.json`) que cumplan área/dificultad.
4. Mezcla y recorta a `n`.

## Runner
Crea `cuestProg().run` con `cid:'@amedida'`, `nombre:'Test a medida'`, `modo`, `orden`, `de` (packs),
`limite` (si simulacro) y `verResp`. Usa el **mismo runner** del simulacro/cuestionarios (mapa, tachar,
banderas, notas, cronómetro, hidratación tras recarga: `simHidratar` ahora cubre `@simulacro` y `@amedida`).
Al entregar, el historial guarda `cid:'@amedida'` y nombre «Test a medida».

## Verificación
```bash
node tools/test_amedida.cjs   # 4/4 OK: pantalla (7 áreas, dif, modo) · 10 preguntas solo de MI con clave
                              #           · responder+entregar (hist cid @amedida) · aviso sin preguntas con dif 2
```
