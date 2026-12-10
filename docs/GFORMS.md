# Cuestionarios nativos de la plataforma (ex Google Forms)

Los formularios del proyecto (Excel *Lista de videos guevara*, `secciones.json`, `videos.json`) **ya no existen
como enlaces externos**: su contenido se extrajo con `scripts/extract_gforms.py` y hoy vive **100 % dentro del
motor interactivo**, en el mismo formato que tenía el formulario (preguntas de alternativas con corrección).

## Estado final (cero redirecciones)

| | |
|---|---|
| Cuestionarios nativos | **4** (los 11 formularios que no eran accesibles se eliminaron: no tenían contenido) |
| Preguntas | **373** (142 con clave · 231 con «Autoevaluación · define la clave») |
| URL de formularios en los datos | **0** (`forms.gle`, `docs.google.com`, `drive.google.com` fuera) |
| Enlaces «Abrir Form original» en la web | **0** |

```bash
python3 scripts/extract_gforms.py      # extrae el contenido de los formularios públicos
node tools/nativizar_gforms.cjs        # quita los inaccesibles + TODA url + branding externo
node tools/purgar_forms_de_videos.cjs  # saca los formularios de videos.json / secciones.json
node tools/recon_gforms_nativo.cjs     # verificación: preguntas, claves y urls restantes (debe salir 0)
```

- **Claves**: se autocompletan cruzando enunciado **y alternativas** contra los solucionarios del
  proyecto (`cuestionarios.json`, banco, `parsed_pdfs.json`, `ocr_lia_preguntas.json`). Lo que no tenga clave
  queda `correcta: null` y la web habilita **«Autoevaluación · define la clave»** (se guarda en `localStorage`).
- **Formularios no accesibles** (`forms.gle` cerrados / con sesión): **eliminados** — no se puede sacar al
  usuario de la plataforma, así que no se conserva ningún enlace externo.

## Resultado de la extracción

| Formulario | Preguntas | Con clave |
|---|---|---|
| Prueba diagnóstica: Reconstrucción Eunacom 2018 | 180 | 78 |
| Julio 2024 | 89 | 32 |
| Julio 2024 2 | 90 | 24 |
| 3. Cuestionario diabetes | 14 | 8 |
| 11 formularios no accesibles | 0 | — |
| **Total** | **373** | **142** |

## Integración en la interfaz

- `assets/js/gforms.js`: `esGform()`, `gformDe()`, `gformBoton()`, `gformIr()`, `gformFila()` y **delegación global**
  que intercepta cualquier `[data-gform]` o `a[href*="docs.google.com/forms"]` → abre `cuestcfg|<id>` en el motor.
- `cuestionarios.js` (`loadCuest`): fusiona los formularios en el catálogo con el grupo
  **«Formularios EUNACOM (interactivo)»**; los que no tienen preguntas se muestran como tarjeta con
  «Abrir Form original».
- `videos.js`: los videos que en realidad son formularios muestran miniatura de cuestionario, botón
  **«Practicar (N preguntas)»** y `playVideo()` los redirige al motor.
- Se conserva **«Abrir Form original»** (discreto) en el catálogo, la configuración y el runner.
- Historial, banco de errores, autoguardado y **buscador Fuse.js** funcionan igual que con el resto de pruebas.

## Verificación

```bash
node test_practica.cjs   # incluye: catálogo con el grupo de Forms, practicar «Julio 2024»,
                         # enlace de Form en la vista de videos, buscador y «Abrir Form original»
```
