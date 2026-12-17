# v3 · Navegación de 6 secciones, Reto diario y descarga de aportes

## Información: 11 pestañas → 6 secciones

| Sección | Contenido | Absorbe (aliases heredados) |
|---|---|---|
| **Inicio** | Dashboard: racha, % del temario, acierto, **Reto de hoy**, "continuar donde quedaste" y 4 accesos | Inicio |
| **Estudio** | Sección → Capítulo → Tema (Video · Libro PDF · Práctica · Apuntes · Split) | Estudio |
| **Practicar** | `Reto diario` · `Banco de preguntas` · `Ensayos y pruebas` · `Reconstrucciones` · `Exámenes del curso` | `cuest`, `pruebas`, `reconstrucciones`, `examenes` |
| **Mi progreso** | Resumen · Historial · Áreas de mejora · Banco de errores · Respaldo | `prog` |
| **Repaso** | `Flashcards` · `MedLingo` · `Favoritas` | `flashcards`, `medlingo`, `fav` |
| **Biblioteca** | `Perfil V3` · `Temario oficial` · `Blog` · `FAQ` · `Convalidación` · `Escuelas` | `perfil`, `temario`, `recursos`, `blog`, `faq`, `convalidacion`, `escuelas` |

Las rutas antiguas (`#cuest`, `#pruebas`, `#flashcards`, `#perfil`, …) se traducen automáticamente
(`ALIAS` en `router.js`) → ningún enlace guardado se rompe.

## Shell (`nav.js` + `app.css`)

- **Escritorio**: sidebar 270 px con grupos y **colapsable a 76 px** (`#sideToggle`, preferencia en `localStorage.eunacom_ui`).
- **Topbar slim**: migas + buscador + **chip de racha/pendientes del reto** (`#streakChip`).
- **Móvil (≤900 px)**: app bar (menú + logo + racha) y **bottom-nav de 5 iconos** (Inicio · Estudio · Practicar · Progreso · Más), con `safe-area` iOS; se elimina la fila horizontal de 11 pestañas.
- Sub-pestañas por sección con `subnavHtml()` / `pintarSubnav()` (`router.js`).

## Reto diario (`reto.js`, ruta `#reto`)

- **10 preguntas de 10 especialidades distintas**, deterministas por fecha (`rtoHash` + rol diario): mismas todo el día, sin guardar listas.
- Fuente: los packs de práctica ya existentes (`assets/data/practica/*.json`) — cero datos nuevos.
- Corrección **inline** (verde menta / rosado), tachado de distractores, bandera, explicación; al responder se guarda en `cuestProg().resp/err` (comparte Banco de errores y Áreas de mejora).
- Al responder las 10 se registra en el **historial** (`cid: '@reto'`, nombre «Reto diario · YYYY-MM-DD») → aparece en Puntuaciones y en el ranking por especialidad.
- Accesos: sub-pestaña en Practicar, tarjeta en Inicio y chip de la topbar.
- Reinicio del día (`data-rto-reiniciar`) sin tocar el historial.

## Descarga de aportes de Telegram (`telegram.js`)

- `tgNombreDescarga(r)` sanea el nombre (sin `\/:*?"<>|`, conserva tildes/ñ y la extensión) y `tgBotonDescarga(r)` genera `<a download>`.
- Botón **Descargar** en: fila de la lista (`tgFila`), barra del visor de PDF (`tgCuerpoPdf`), panel de acciones (`tgAcciones`) y tarjetas de descarga (`tgCuerpoDescarga`).
- La delegación de clics ignora `a[download]` para no interceptar la descarga.

## Verificación

```bash
node tools/test_ui_v3.cjs        # 10 bloques: shell, practicar, reto, inicio, repaso, biblioteca, descarga, móvil
```
Resultado esperado: **10/10 OK · ERRORES: 0 · 404s: 0** (capturas en `/tmp/shots_v3ui/`).
El test activa el modo demo interceptando `firebase-config.js` (no se modifica el repo).

Nota técnica: al emular un viewport `isMobile` Chrome recarga la página; el test vuelve a
iniciar sesión tras el reload. No es un comportamiento de la app.
