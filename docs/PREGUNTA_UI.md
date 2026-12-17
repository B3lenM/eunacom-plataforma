# Pantalla de pregunta (Fase 1 · P0)

Mejoras sobre la pantalla de pregunta del runner (`cuestionarios.js`) y la práctica de temas:

| Función | Cómo se usa |
|---|---|
| **Atajos 1–5** | Además de `A`–`E`, las teclas `1`…`5` eligen alternativa a…e. `F` marca, `T` tacha, `←/→` navegan, `Enter` siguiente. |
| **Modo oscuro** | Botón 🌙 en la barra superior (`#themeToggle`). Tokens `html[data-theme="dark"]` en `app.css`. Preferencia guardada en `localStorage.eunacom_ui.theme`. |
| **Tamaño de letra** | Botón «a‑large‑small» (`#fontToggle`): ciclo **100 % → 115 % → 130 %** para enunciado (`.q-stem` → `--q-fs`) y alternativas (`.opt-main` → `--opt-fs`). Guardado en `eunacom_ui.fontSize`. |
| **Imagen de la pregunta + zoom** | Si la pregunta trae `imagen` (esquema v2) se muestra bajo el enunciado (`.q-img`). Clic en cualquier imagen de la pregunta → visor con **+/−/Ajustar** (50 %–500 %) y cierre con `Esc`. |
| **Reportar error** | Botón «Reportar error» en la cabecera de la pregunta → guarda en `PROG.cuest.reportes` (`qid, texto, cid, enunciado, fecha, estado:'pendiente'`) para la bandeja de la administradora (Fase 3). El botón queda «✓ Reportada». |

Módulo nuevo: `assets/js/prefs.js` (preferencias + lightbox de zoom), cargado tras `core.js`.

## Archivos
`assets/js/prefs.js` (nuevo) · `cuestionarios.js` (imagen, reportar, teclas 1‑5, textos de atajos) ·
`nav.js` (botones de barra; además `eunacom_ui` se relee antes de guardar `rail`) · `app.css` (tokens oscuros, tamaños, zoom) · `index.html`.

## Verificación
```bash
node tools/test_pregunta_ui.cjs   # 5/5 OK: teclas 1-5 · reportar · zoom · modo oscuro · tamaño de letra
```
