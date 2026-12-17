# Fase 2 · Diferenciadores (en curso)

Rama `fase-2/diferenciadores`. Ya incluida (de la Fase 1): **sync Firestore** del progreso.

## Entregado en esta iteración
### Gamificación sana — `assets/js/logros.js`
- `logrosLista()`: 10 hitos calculados con datos reales (sin inflar): Primer paso · 50 · 200 preguntas ·
  Racha 3 · Racha 7 · Reto completado · Primer tema · Simulacro rendido · Simulacro ≥60% · 5 flashcards.
  Cada hitos tiene `ok` y progreso (`n/meta`).
- Pestaña **Mi progreso ▸ Logros** (`logrosHtml()`): tarjetas con insignia «logrado» o progreso.
- Tarjeta resumen en **Inicio** (`logrosMiniHtml()`): «Logros X / Y» → `#prog|logros`.
- Sin rankings públicos (el ranking anónimo queda opcional para más adelante).

### Libro de errores — `assets/js/libro_errores.js`
- `libroErroresLista(filtro)`: errores (con `veces > 0`) filtrables por texto/especialidad/tema.
- Pestaña **Mi progreso ▸ Banco de errores** renombrada a **«Libro de errores»** con:
  - **Filtro en vivo** (`#libroQ`, debounce 300 ms, conserva foco) y contador `n / total`.
  - **Exportar libro de errores (PDF)** (`#libroPdf` → `libroErroresImprimir()`): abre ventana con HTML
    imprimible (enunciado, alternativas con la correcta marcada, explicación, veces fallada y mi nota)
    y lanza `print()` → «Guardar como PDF».
  - Muestra hasta 40 en pantalla (el PDF incluye todos) e insignia «nota» si la pregunta tiene nota.

## Pruebas
```bash
node tools/test_fase2a.cjs   # 3/3 OK: logros (3/10 sembrados) · tarjeta en Inicio · libro: filtro 1/2 + PDF
```
Helpers nuevos: `tools/_e2e.cjs` (arnés reutilizable: servidor + Chrome + login demo + B) y
`tools/_demo_login.cjs`.

## Entregado — iteración 2b: PWA + «Ver resumen» + Asistente IA opcional
### PWA instalable (`manifest.webmanifest` + `sw.js` + `assets/js/pwa.js`)
- **Manifest**: `EUNACOM` · `display: standalone` · tema `#E598B2` · iconos **pwa-192.png / pwa-512.png** (creados desde `logo.png`, cuadrados con fondo `#FFF9FA`). Enlazado en `index.html`.
- **Service worker** (raíz, scope `/`):
  - estáticos (js/css/img) → cache-first con revalidación en segundo plano;
  - **datos** (`/assets/data/…` y `/.netlify/functions/content`) → **network-first con respaldo en caché** → las preguntas ya descargadas quedan disponibles **offline**;
  - navegación → red primero; sin red sirve `index.html` cacheado (la app abre con lo descargado).
- **`pwa.js`**: registra `sw.js`; barra **«Sin conexión…»** / **«Conexión restablecida. Sincronizando…»** (al volver la red llama a `progresoSyncAhora()`); recordatorios de repaso con `Notification` **solo si la usuaria los activa** (botón en Mi progreso ▸ Plan → `#pwaNotif`, 1 notificación/día si hay repasos pendientes).

### Biblioteca de resúmenes enlazada («Ver resumen del tema»)
- `core.js → rutaTemaPorId(tid)`: mapea la pregunta (pack de práctica, `q.temaId`) a `tema|si|ci|ti|apuntes`.
- En el runner, tras responder, botón **«Ver resumen del tema»** (abre los Apuntes del tema: resumen + artículo + puntos clave). El buscador global ya indexa el resumen de cada tema (`extra: clase.sum`).

### Asistente IA opcional (sin claves en el cliente)
- **`netlify/functions/asistente.js`** (POST): usa `process.env.AI_API_KEY` (+ `AI_BASE_URL`, `AI_MODEL`) contra una API compatible con OpenAI; **límite 20 consultas/min por IP**; valida largo de la pregunta; devuelve `aviso: «no reemplaza el juicio clínico»`. Sin clave → **501 `ia_no_configurada`** (la web lo explica, no rompe nada).
- **`assets/js/asistente.js`**: botón **«Explicar con IA»** tras la explicación → panel `#iaBox` con la respuesta + aviso; mensajes claros si no está configurado o sin conexión.
- Variables en Netlify (todas opcionales): `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL`.

### Pruebas
```bash
node tools/test_fase2b.cjs   # 5/5 OK: manifest (2 iconos, standalone) · SW registrado · barra offline/online
                             #          · «Ver resumen» en el runner (tema|0|0|1|apuntes) · botón #pwaNotif en Plan
node -e '…asistente.js…'     # 405 GET · 400 pregunta vacía · 501 sin AI_API_KEY
```

