# Rendimiento y accesibilidad (Fase 1 · P0, último ítem)

## Rendimiento: carga inicial de ~15,5 MB → ~1,4 MB
Antes `initApp` pedía en paralelo `curso.json` (6,8 MB) + `secciones.json` (7,5 MB) + resto.
Ahora (`extras.js`):
- **`curso.json` no se carga al inicio** (solo lo usaba la vista heredada `curso.js`; nunca en el arranque).
  Los totales usan el nuevo `totalClases()` (core.js) que cuenta temas de `secciones` (y cae al curso
  clásico si aún no cargó).
- **`secciones.json` se carga diferido** (900 ms después del primer render); al terminar se
  reconstruye el índice Fuse (`buildSearchIndex`), se refresca el pie (`renderFoot`) y se repinta
  Inicio si sigues ahí.
- `examen_config.json` (1,4 KB) entra al arranque para que el planificador de Inicio funcione.
- **CDNs con `defer`** (Fuse, Lucide, PDF.js, Chart.js) → no bloquean el parseo.
- `netlify.toml`: caché de estáticos (`/assets/img/*` 30 días immutable, `/assets/js|css/*` 1 h).
  Los JSON de datos van por la Function (sin caché pública).
- `<meta name="description">` añadida.

## Accesibilidad (WCAG AA)
| Problema (auditoría) | Corrección |
|---|---|
| Blanco sobre acento: 2,22 (hover 2,98) | Botones/chips/tabs/letras seleccionadas usan **`#B4557B → #A95577`** (blanco = **4,64 / 4,94**) vía `--btn1/--btn2`. Igual en `.ag-btn` del login |
| `--faint #9C8A93` = 3,12 (texto pequeño) | **`--faint:#766370`** → 5,33 sobre bg / 5,54 sobre panel |
| 7–8 `<h1>` (tarjetas ocultas del login) | Las 7 `.ag-title` pasan de `<h1>` a **`<h2>`**; el `<h1>` único queda en la vista |
| 1 input sin label (buscar en Practicar) | `aria-label` en `#cuestQ` |

## Verificación
```bash
node tools/test_perf_a11y.cjs   # sin curso.json en la carga · secciones diferido (sí llega) ·
                                 # contrastes (tokens) · h1 ≤ 2 · 0 inputs sin label en Practicar
```
Medición Lighthouse: ejecutar tras el deploy (`npx lighthouse <url> --preset=mobile`) — la carga
inicial baja de ~15,5 MB a ~1,4 MB de datos + 0,37 MB JS + 0,07 MB CSS.
