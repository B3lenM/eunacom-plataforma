# Reclasificación total sobre el temario `libro_eunacom_v3`

Todo el material (aportes del canal, videos del Excel, apuntes, pruebas y PDFs) queda ubicado en
**Sección → Capítulo → Tema** del libro V3. **"Material complementario" = 0** para contenido clínico:
de 730 aportes botados se pasó a **0** (el material clínico va a su especialidad y las ciencias
básicas a una sección propia).

## Taxonomía maestra

| Nivel | Fuente | Cantidad |
|---|---|---|
| Módulos | `libros.json` / `clases-v3/index.json` | 3 (Medicina Interna · Cirugía y Especialidades · Materno-Infantil) |
| Secciones (especialidades) | `libro_eunacom_v3/*` | 21 (+1 sección propia **Fundamentos**) |
| Capítulos | bloques de `clases-v3` + carpetas del libro | 95 |
| Temas | títulos de `libro_eunacom_v3` | 547 archivos / 395 títulos consolidados |

## Pipeline (3 capas)

```bash
# 1 · diagnóstico del estado previo + árbol maestro
node tools/diagnostico_v3.cjs            # → data/diagnostico_v3_antes.json + data/arbol_v3.json
node tools/volcar_taxonomia_v3.cjs       # → data/taxonomia_v3.{json,txt}

# 2 · reclasificador (diccionario ES/EN + tokens + overrides)
python3 scripts/reclasificar_v3.py       # → data/reclasificacion_v3.json
node tools/generar_overrides.cjs         # → data/overrides_v3.json (capa 3, mapeo explícito)

# 3 · aplicar a la web + verificar
node tools/aplicar_v3.cjs                # reescribe los datos de la web
node tools/verificar_v3.cjs              # tabla ANTES vs DESPUÉS + control de 0 en General
```

- **Capa 1 · diccionario médico** (`scripts/reclasificar_v3.py`): siglas y sinónimos chilenos/EUNACOM
  (`HTA, FA, ICC, IAM, NAC, EPOC, HDA, ERC, ACV, DM2, SUA, PAP, RN, AR, LES, VIH…`) + términos en inglés
  de los apuntes del canal (*heart failure, nephrotic, stemi, hyperkalemia…*) + **stemming ligero** para
  plurales y género (*respiratoria/s → respiratorio*, *infecciones → infección*).
- **Capa 2 · tokens y contexto**: puntúa sección → capítulo (bloques de clases-v3) → tema, usando
  título, nombre de archivo, texto del post y hoja de origen del Excel.
- **Capa 3 · residuales**: los ítems sin confianza se vuelcan completos, se revisan y se fijan en
  `data/overrides_v3.json` (`itemId → {seccionV3, capituloV3, temaV3}`). De 236 overrides, 159 son
  ciencias básicas (grupo propio) y el resto material clínico con nombre en inglés.

## Resultado

| Grupo | Antes | Después |
|---|---|---|
| **Material complementario / General** | 730 (64,5 %) | **0 (0 %)** |
| Aportes en su especialidad V3 | 402 | **1.132 (100 %)** |
| Fundamentos (ciencias básicas) | — | 159 |
| Videos del Excel con especialidad | 886 (por hoja) | 886 (validados con V3) |
| Cuestionarios con especialidad | 37 | 37 + 13 ensayos globales (legítimos) |

Ningún aporte de medicina clínica, cirugía, pediatría, gineco-obstetricia, psiquiatría o salud pública
queda en "Complementario": cada uno tiene `seccionId`, `capituloId` (y `temaId` cuando la coincidencia
supera el umbral) del temario V3. Lo único global son los **ensayos oficiales multiespecialidad**
(ENACOM 2017, EUNACOM 2013/2016/2018/2024, ensayos de módulo), tal como corresponde.

## Archivos de datos afectados

- `data/telegram_eunacom2026.json` (+ copia web y `.js`) — `seccionId`, `seccionNombre`, `capituloId`,
  `capituloNombre`, `temaId`, `nivelV3`, `capaV3`, `confianzaV3`.
- `eunacom_web/assets/data/videos.json` — `seccionId`/`seccionV3` por video.
- `eunacom_web/assets/data/cuestionarios.json` — `seccion` por cuestionario (o `globalV3`).
- `eunacom_web/assets/data/secciones.json` — nueva sección **Fundamentos (ciencias básicas)** con
  6 capítulos y portada propia (`assets/img/portada-fundamentos.svg`).

## Verificación

```bash
node test_telegram.cjs      # aportes en su sección/capítulo, buscador, progreso
node test_estudio.cjs       # libro y PDFs intactos
node test_visor.cjs         # visor de aportes por formato
node test_cuestionarios.cjs # motor de cuestionarios + analítica
node tools/verificar_v3.cjs # 0 en General y tabla comparativa
```
