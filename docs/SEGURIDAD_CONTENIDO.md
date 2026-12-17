# Protección del contenido (Fase 1 · opción A)

## Problema
En Netlify, `eunacom_web/assets/data/**` (banco de preguntas, cuestionarios, exámenes, práctica…)
se servía como estático **sin sesión**: cualquiera con la URL podía descargarlo.

## Solución (opción A): Netlify Function + ID token de Firebase
1. **`netlify/functions/content.js`** — `GET /.netlify/functions/content?path=assets/data/<archivo>.json`
   - Exige cabecera `Authorization: Bearer <idToken>`.
   - Verifica el ID token de Firebase **RS256** con los certificados públicos de Google
     (`securetoken@system.gserviceaccount.com`), comprobando `aud == FIREBASE_PROJECT_ID`,
     `iss == https://securetoken.google.com/<proyecto>`, `exp/iat` y `sub`. Cachea certs 6 h.
   - Valida la ruta (`^assets/data/[A-Za-z0-9_\-./]+\.json$`, sin `..` ni `//`).
   - Devuelve el JSON con `Cache-Control: private, no-store-ish` y `X-Content-Type-Options: nosniff`.
   - Sin token / token inválido → **401**. Ruta inválida → 400. Método ≠ GET/HEAD → 405. No existe → 404.
2. **`netlify.toml`**
   - `[functions] included_files = ["eunacom_web/assets/data/**"]` (la Function puede leer los JSON).
   - `[[redirects]] /assets/data/* → /.netlify/functions/content?path=assets/data/:splat` con `force`:
     cualquier acceso directo a los JSON pasa por la Function → **401 sin sesión**.
   - Cabeceras de seguridad básicas (X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy).
3. **Frontend**
   - `core.js`: `dfetch(url)` → usa `window.dataFetch` si existe, si no `fetch` (modo DEMO/local, tests).
     `loadData()` y todos los consumidores (`cuestionarios.js`, `flashcards.js`, `gforms.js`,
     `practica.js`, `reconstrucciones.js`, `telegram.js`) piden sus JSON por `dfetch`.
   - `auth-guard.js`: al abrir contenido (`abrirContenido`) y si el modo es `firebase`, define
     `window.dataFetch` que añade `Authorization: Bearer <getIdToken()>` y llama a la Function.
     Al cerrar contenido/sesión se elimina (`desactivarDataFetch`).
   - En **modo demo** (localhost, pruebas) no se define `dataFetch` → `dfetch` = `fetch` local: los
     tests E2E siguen funcionando sin cambios.

## Variable de entorno (opcional)
`FIREBASE_PROJECT_ID` en Netlify → Site configuration → Environment variables. Si no se define, se
usa `eunacom-plataforma` (valor actual del proyecto).

## Cómo comprobarlo tras el deploy (ventana de incógnito)
```
GET https://eunacom-plataforma.netlify.app/assets/data/cuestionarios.json   → 401 {"error":"unauthorized"}
GET https://eunacom-plataforma.netlify.app/.netlify/functions/content?path=assets/data/cuestionarios.json → 401
```
Con sesión (login normal de la app) las peticiones de datos responden 200 (se ven en la pestaña Red).

## Pruebas
```bash
node tools/test_content_fn.cjs   # 19 OK: rutas, firma RS256 (clave de prueba), claims, 401/400/405/404/200
```

## Límites conocidos (transparentes)
- **PDFs e imágenes** (`assets/libro`, `assets/aportes`, `assets/img`, `assets/img/tienda`) siguen
  siendo estáticos: servirlos por Function (600 MB) no es viable en Netlify Functions. La protección
  cubre el **contenido de preguntas y currículo** (los JSON de `assets/data/**`).
- La caché en memoria del navegador (`DATA`) implica que, una vez cargados en una sesión válida, los
  datos ya están en la pestaña; cerrar sesión limpia el contenido del DOM pero no `DATA`.
