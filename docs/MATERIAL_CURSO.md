# Material de curso (Google Drive)

Sección nueva en **Biblioteca ▸ Material de curso**: catálogo de las carpetas de la colección
pública de Google Drive *capítulos / rotaciones Clínicas II · MED309A 2026*
(`drive.google.com/drive/folders/1DPYky_tijUAuWHYsS59idSWfqYZfHN4Y`).

## Contenido

- **22 carpetas · 347 archivos** (2 copias exactas de la raíz se omiten porque ya están en su carpeta):
  - 278 PDF · 26 DOCX · 15 PPT/PPTX · 10 XLS/XLSX · 10 MP4 · 8 HTML · 1 ZIP · 1 PNG.
- Se agrupan en dos bloques: *Capítulos y rotaciones* (20 carpetas por especialidad: Cardiología, Respiratorio,
  Traumatología, Hematología-Oncología, Dermatología, Imagenología, Nefrología, Pediatría, Endocrinología,
  Laboratorio clínico, Cuidados paliativos, Medicina familiar, Cirugía, Nutrición y diabetes, Medicina interna,
  Reumatología) e *Información y rotaciones* (Rotación Práctica Medicina Interna · INFORMACIONES GENERALES).
- **Duplicados internos (31)**: el mismo nombre aparece en 2 carpetas → se muestra en cada una con la insignia
  «también en …» (mismo archivo, un solo registro por ID).

## Cómo se integran los archivos

| Tipo | Comportamiento |
|---|---|
| PDF y MP4 | Botón **«Ver aquí»** → visor modal con `https://drive.google.com/file/d/<ID>/preview` (sin salir de la plataforma) + «Abrir en Drive» + «Descargar» |
| DOCX, PPTX, XLSX, PPT, XLS, HTML, ZIP, PNG | **«Abrir en Drive»** (`target="_blank" rel="noopener noreferrer"`) + «Descargar» |

Los archivos **no se alojan en la web**: se guardan solo IDs de Drive en el JSON (ligero, 134 KB).

## PPT/PPTX clasificados por vídeo (bajo el vídeo del tema)

Los **12 PPT/PPTX únicos** del Drive se clasifican por el vídeo al que pertenecen y **se muestran
debajo de ese vídeo** en la pestaña *Video* del tema (Estudio → tema).

| PPT | Destino | Dónde se ve |
|---|---|---|
| Clase Anemia MEDUC.pptx | vídeo `hemato_2` | Hematología › Anemia: Generalidades |
| Hemato-intro-2026 (1).pptx | vídeo `hemato_2` | Hematología › Anemia: Generalidades |
| Electrocardiografía 2026.ppt | vídeo `cardio_18` | Cardiología › Síndrome Coronario Agudo |
| Fiebre 2026.pptx | vídeo `infecto_47` | Infectología › Fiebre sin Foco y FOD |
| IRA_Clase_Clinicas2 2026.pptx | vídeo `nefro_4` | Nefrología › Insuficiencia Renal Aguda |
| Presentación Sd. confusional agudo 2026.pptx | vídeo `neuro_2` | Neurología › Demencia y Delirium |
| Signos básicos en RxTx.pptx | vídeo `respiratorio_19` | Respiratorio › Radiografías de tórax en infecciones |
| TEP pregrado agosto 2026.ppt | vídeos `respiratorio_37` y `cardio_46` | Respiratorio y Cardiología › Tromboembolismo Pulmonar |
| Urgencias TMT infantil.pptx | vídeo `trauma_15` | Traumatología › Traumatología Infantil |
| Sepsis - Curso Clínicas 3.pptx | tema `t-infectologia-1` (sin vídeo) | Infectología › Sepsis (pestaña Video) |
| Baja de peso-2.pptx | **Material extra** | Biblioteca ▸ Material de curso |
| comunicación y profesionalismo 2026.ppt | **Material extra** | Biblioteca ▸ Material de curso |

- El mapa vive en `eunacom_web/assets/data/drive_material.json` → `ppts: { porVideo, porTema, extra }`.
- La correspondencia se define a mano en `tools/build_drive_material.cjs` (`PPT_DESTINO`, por nombre
  normalizado); el script valida que el vídeo/tema exista y avisa si algo queda sin destino (→ *extra*).
- En la vista del tema: `estudio3.js` → `panelVideo()` inserta `dmPptDeVideo(v.id)` tras cada vídeo
  (y `dmPptDeTema(t.id)` si el tema no tiene vídeo). `ensureData()` de Estudio carga `drive_material.json`.
- Los nombres con mojibake de Drive (p. ej. «ElectrocardiografÃ­a») se corrigen con `cleanName()`.

## Datos y regeneración

- `eunacom_web/assets/data/drive_material.json` → `{ carpetas: [ { id, nombre, bloque, esp, tipo, n, archivos: [ { id, n, ext, k, vista, preview, abrir, descargar, tambien } ] } ] }`
- Para actualizar: `node tools/build_drive_material.cjs` (lee el listado público con
  `embeddedfolderview`, no descarga archivos; tarda ~10 s). Si cambia el enlace de la carpeta, edita `ROOT_ID` en el script.

## Código

| Archivo | Cambio |
|---|---|
| `tools/build_drive_material.cjs` | **nuevo** · genera el JSON (clasificación de carpetas por especialidad, tipos, duplicados) |
| `eunacom_web/assets/data/drive_material.json` | **nuevo** · datos |
| `eunacom_web/assets/js/drive_material.js` | **nuevo** · `renderDriveMaterial()`, `renderDriveCarpeta(id)`, `dmFila()`, `dmAbrir(id)` (modal `/preview`) |
| `eunacom_web/assets/js/router.js` | sub-pestaña `BIB_TABS` `['drive','Material de curso','biblioteca|drive','folder-open']`, `ensureData`, ruta `biblioteca|drive|<carpetaId>`, `state.bibTab='drive'` |
| `eunacom_web/assets/js/nav_views.js` | ítem lateral «Material de curso» + lista de carpetas |
| `eunacom_web/assets/js/core.js` | `state.driveFolder` |
| `eunacom_web/index.html` | carga de `drive_material.js` |
| `eunacom_web/assets/css/app.css` | estilos `.dm-*` (tarjetas, filas, modal, responsive) |
| `tools/_ui_v3_checks.cjs` | comprobaciones E2E: 22 tarjetas, filas de carpeta, visor `/preview` |

## Verificación

```bash
node tools/build_drive_material.cjs      # 22 carpetas · 347 archivos
node tools/test_ui_v3.cjs                # incluye: catálogo Drive, carpeta y visor /preview
```
