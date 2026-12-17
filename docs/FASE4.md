# Publicar la plataforma · hosting

## Netlify (actual)
`netlify.toml`: publica `eunacom_web` + Function `netlify/functions/content.js` (valida ID token
de Firebase y sirve los JSON de datos con 401 sin sesión) + redirect `/assets/data/*` → Function.
Variables necesarias en Netlify (contexto *production*): `FIREBASE_PROJECT_ID=eunacom-plataforma`
y, si se usa el asistente IA, `AI_API_KEY` (opcional).

> **Estado (17-dic-2026):** la cuenta de Netlify agotó sus créditos → todos los deploys quedan
> `error: Skipped due to account credit usage exceeded` y `netlify deploy` responde `Forbidden`.
> No es un problema del repo: hasta que el equipo renueve/suba plan, Netlify no publica.

## GitHub Pages (gratis, repo público)
Workflow `.github/workflows/paginas.yml` → sube `eunacom_web` como sitio estático.
Pasos, una sola vez:
1. GitHub ▸ repo ▸ **Settings ▸ General ▸ Change visibility ▸ Make public** (Pages gratis = repo público).
2. **Settings ▸ Pages ▸ Build and deployment ▸ Source: GitHub Actions**.
3. Actions ▸ «Publicar en GitHub Pages» ▸ *Re-run jobs* (o un push a `main`).
4. URL: `https://b3lenm.github.io/eunacom-plataforma/`

Sin Function en Pages: `dataFetch` (auth-guard.js) detecta 404/405/501 en `/.netlify/functions/content`
y cae al fetch estático del JSON (`assets/data/…`), así la app funciona igual (en Netlify no cambia nada:
un 401 por token inválido sigue siendo fail-closed). En Pages los JSON de datos son públicos, y
`/.netlify/functions/asistente` y `telegram-pdf` (opcionales) no existen.
Límites de Pages: sitio ≤ 1 GB (eunacom_web pesa ~768 MB), archivo ≤ 100 MB, ~100 GB/mes de tráfico.

## Cloudflare Pages (gratis, repo privado, Functions incluidas)
Límites: archivo **≤ 25 MiB** (hay 3 que lo superan: `assets/aportes/124__Compilado_completo.pdf` 61 M,
`assets/aportes/123__Pruebas_preparacion_EUNACOM_2016.zip` 48 M y `assets/data/examenes.json` 31 M),
≤ 20 000 archivos (hay 2 463), 500 builds/mes, Functions dentro del plan gratuito de Workers.
Habría que excluir/dividir esos 3 archivos antes de elegir esta vía.

# Fase 4 · Casos clínicos seriados + actividad por usuaria + diagnóstico de producción

## 1 · Casos clínicos seriados (viñeta compartida)
| Pieza | Detalle |
|---|---|
| `tools/importar_banco.cjs` | columnas `caso_id · caso_titulo · caso_vineta · caso_orden` → `q.caso = {id, titulo, vineta}` y `q.serie = nº`. Avisos: `caso_id sin caso_vineta`, `viñeta muy corta (< 80 car.)` |
| `eunacom_web/assets/js/cuestionarios.js` | `casoHtml(q)` global → `<details class="pi-caso" open><summary>Caso clínico · título</summary><p>viñeta</p></details>` insertado **dentro** de `#qStem` (vale para el runner: estudio y simulacro) |
| `eunacom_web/assets/js/practica_inline.js` | `piPregunta()` antepone `casoHtml(q)` al enunciado |
| `eunacom_web/assets/css/app.css` | `.pi-caso` (fondo `--acc-soft`, borde izquierdo de acento, `summary` con chevron `▾/▸`, `white-space:pre-wrap`) |
| E2E | `node tools/test_fase4.cjs` → 3/3 OK (catálogo conserva `caso`/`serie`; viñeta abierta y colapsable en el runner; `piPregunta` la incluye) |

Ejemplo CSV (una fila por pregunta del caso, mismo `caso_id` y `caso_vineta`):
```csv
enunciado,a,b,c,d,e,correcta,explicacion,area,referencia,anio,caso_id,caso_titulo,caso_vineta,caso_orden
¿Cuál es el diagnóstico más probable?,Apendicitis aguda,…,a,…,cir,"Guía MINSAL",2024,caso-1,Abdomen agudo,"Mujer de 34 años, dolor abdominal de 12 h, fiebre 38.5 °C, leucocitos 15.000.",1
¿Cuál es el siguiente paso?,…,a,…,cir,"Guía MINSAL",2024,caso-1,Abdomen agudo,"Mujer de 34 años, dolor abdominal de 12 h, fiebre 38.5 °C, leucocitos 15.000.",2
```

## 2 · Actividad por usuaria (panel ▸ pestaña «Actividad»)
| Pieza | Detalle |
|---|---|
| `firestore.rules` | colección **`resumenes/{uid}`**: `read` admin o la propia usuaria · `write` solo la dueña, con `keys().hasOnly(['respondidas','ok','pct','ultima','email'])` e `int` en los contadores |
| `auth-backend.js` | `AuthBackend.resumenSet(uid, datos)` y `AuthBackend.resumenesList()` (demo: localStorage) |
| `progreso-sync.js` | `resumenSubir()` (usa `progAgg()`) se llama **tras cada subida** del progreso → contadores + `ultima` + `email` |
| `admin-panel.js` | 5.ª pestaña «Actividad»: una fila por usuaria (email, `pct` con badge crit/med/bien, respondidas, correctas, «hace X min/h/día»), ordenada por actividad reciente |
| E2E | `node tools/test_fase4b.cjs` → 2/2 OK (resumen guardado y listado; panel muestra la fila) |

> Privacidad: el resumen son **solo contadores agregados** (sin contenido del progreso ni respuestas); el documento completo `progreso/{uid}` sigue siendo solo de la alumna y de nadie más.

## 3 · Diagnóstico de producción
```bash
node tools/diag_prod.cjs https://<tu-sitio>.netlify.app
```
Comprueba (solo lectura): portada 200 + `<title>`, `sw.js` 200, cabeceras `X-Frame-Options: DENY` y
`X-Content-Type-Options: nosniff`, `firebase-config.js` publicado con `projectId` esperado,
`/assets/data/*.json` → **401** sin sesión, Function `content` → **401** sin token (avisa si 500 →
falta `FIREBASE_PROJECT_ID`), ruta inválida → 400/401.

## 4 · Arnés de pruebas: service worker y modo demo
`tools/_e2e.cjs` y `tools/test_simulacro.cjs` llaman `page.setBypassServiceWorker(true)` tras abrir la página.
Motivo: las peticiones del service worker **no pasan por la intercepción de Puppeteer**, así que el SW cacheaba
el `firebase-config.js` **real** y, tras un `page.reload()` (p. ej. rehidratar el simulacro en curso), la app
arrancaba en modo **firebase** (puerta cerrada) y el test fallaba. Con el bypass el modo demo se mantiene tras
recargar. `test_fase2b` (que sí prueba la PWA) sigue OK: el registro del SW y la barra offline no dependen de que
el SW controle la página.

## Reglas: bloque `resumenes` (pegar y publicar en Firebase Console)
```
    match /resumenes/{uid} {
      allow read: if esAdmin() || (haySesion() && request.auth.uid == uid);
      allow create, update: if haySesion() && request.auth.uid == uid
        && request.resource.data.keys().hasOnly(['respondidas', 'ok', 'pct', 'ultima', 'email'])
        && request.resource.data.respondidas is int
        && request.resource.data.ok is int
        && request.resource.data.pct is int
        && request.resource.data.ultima is int
        && request.resource.data.email is string
        && request.resource.data.email.size() <= 120;
    }
```
> Nota: en el lenguaje de reglas las cadenas usan **`toLowerCase()` / `toUpperCase()`** (no existe `.lower()`).
> `firestore.rules` ya está corregido con eso en `esAdmin()` y `correoOk()`.
