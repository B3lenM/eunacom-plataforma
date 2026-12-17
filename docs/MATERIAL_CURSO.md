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
