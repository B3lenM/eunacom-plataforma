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

## Pendiente de Fase 3
- **CRUD del banco** desde el panel (aprobar/rechazar preguntas importadas sin editar el JSON a mano).
- **Actividad agregada** (métricas por usuaria/curso para la administradora).
- **Casos clínicos seriados / algoritmos de manejo** (el esquema v2 ya soporta `imagen`).
