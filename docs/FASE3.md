# Fase 3 · Administración y privacidad (en curso)

Rama `fase-3/admin`.

## Entregado
### Bandeja de reportes de error de preguntas
- **Backend (`auth-backend.js`)**: `reporteAdd(item)` · `listarReportes()` · `cerrarReporte(id,'resuelto')`
  (Firestore `reportes` en producción; `localStorage.eunacom_demo_reportes` en demo).
- **Al reportar** (runner «Reportar error», `cuestionarios.js → qReportar`): además de la cola local
  `PROG.cuest.reportes`, se **envía a Firestore** (`reportes`) si hay backend.
- **Panel de la administradora** (`admin-panel.js`): nueva pestaña **«Reportes»** con la bandeja
  (enunciado, texto del reporte, fecha, id de pregunta) y botón **«Marcar resuelto»**; contador
  `N pendiente(s) · M resuelto(s)`.
- **Reglas (`firestore.rules`)**: `reportes/{id}` → `create` permitido con sesión (texto 3–500 y
  `estado:'pendiente'`); `read/update/delete` solo `esAdmin()`.

### Privacidad y control de datos
- Tarjeta **«Privacidad y tus datos»** en *Mi progreso ▸ Respaldo*: explica qué se guarda
  (`localStorage` + `progreso/{uid}` en Firestore), que el contenido no es público y que se puede
  exportar/borrar.
- Botón **«Borrar mis datos y cerrar sesión»** (`#rstMios` → `window.borrarMisDatos()`): borra el
  progreso local y el documento `progreso/{uid}` (`AuthBackend.progresoDel`, adaptador `deleteDoc`),
  cierra sesión y recarga.
- «Exportar mi progreso (.json)» ya existía en la misma pestaña.

## Pruebas
```bash
node tools/test_fase3.cjs   # 2/2 OK: panel ▸ Reportes (bandeja + marcar resuelto) · privacidad + progresoDel
grep -c 'match /reportes' firestore.rules   # 1
```

## Entregado — iteración 3b: CRUD del banco en el panel + actividad agregada
### Panel de la administradora ▸ pestaña «Banco»
- Lista las **preguntas importadas** (`banco_importado.json`) con su estado (`borrador` / `aprobada` /
  `rechazada`), área, dificultad y referencia; contador arriba `X aprobada(s) · Y en borrador · Z rechazada(s)`.
- Botones **«Aprobar»** y **«Rechazar»** (`data-ap-bok` / `data-ap-bno`) → `AuthBackend.bancoEstadoSet(qid, estado)`
  guarda el **override** en Firestore `banco_estados/{qid}` `{ estado, ts }` (demo: localStorage).
- `cuestionarios.js → loadCuest()` **aplica los overrides** sobre `banco_importado.preguntas[*].estadoRevision`
  antes de filtrar por `aprobada` → aprobar/rechazar tiene efecto real en el catálogo del alumnado
  (sin editar el JSON a mano).
- **Reglas**: `banco_estados/{qid}` → lectura con sesión (`haySesion()`), escritura **solo `esAdmin()`**.

### Actividad agregada
- Línea resumen (`#apSum`) en el panel, recalculada en cada pestaña:
  `N solicitud(es) pendiente(s) · M usuario(s) activo(s) (B bloqueado(s)) · R reporte(s) sin resolver`.

### Pruebas
```bash
node tools/test_fase3b.cjs   # 3/3 OK: resumen · aprobar importada (override 'aprobada') · loadCuest la incluye
grep -c 'match /banco_estados' firestore.rules   # 1
```

## Pendiente de Fase 3 (fuera de esta iteración)
- **Casos clínicos seriados / algoritmos de manejo** como campo estructurado (el esquema v2 ya soporta `imagen`). → **hecho en Fase 4** (`docs/FASE4.md`)
- Métricas de actividad más finas por usuaria (requiere exponer agregados por cuenta a la admin). → **hecho en Fase 4** (colección `resumenes`, pestaña «Actividad»)

