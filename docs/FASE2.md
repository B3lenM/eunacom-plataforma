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

## Pendiente de Fase 2
- **PWA** instalable + offline (manifest, service worker, cache de lo ya descargado, aviso al reconectar).
- **Biblioteca de resúmenes por tema** enlazada desde la explicación («ver resumen»).
- **Asistente IA opcional** vía Netlify Function con clave oculta, límite de uso y aviso clínico.
