# Sincronización del progreso en Firestore (Fase 1 · P0)

`assets/js/progreso-sync.js` (nuevo) + `auth-backend.js` (`progresoGet/progresoSet`) +
`core.js` (`save()` dispara subida) + `auth-guard.js` (init/apagado) + `firestore.rules`.

## Colección y reglas
```
progreso/{uid}   →  { v:1, updatedAt:<ms>, deviceId, data:"<PROG como string JSON>" }
```
`firestore.rules` (añadido):
```
match /progreso/{uid} { allow read, write: if haySesion() && request.auth.uid == uid; }
```
- Cada alumna solo lee/escribe **su** documento (uid = `auth.uid`, la sesión anónima verificada).
- No toca `usuarios/{uid}` (que tiene su lista blanca de campos para la sesión única).
- El JSON se guarda como **string** para no chocar con las reglas por campo; si supera ~850 kB (límite
  Firestore 1 MiB) se recorta `cuest.hist` a las 25 sesiones más recientes antes de subir.

## Reglas de fusión (sin pérdida)
`decidir(localTs, remoteTs)`:
| Situación | Acción |
|---|---|
| existe remoto, `localTs = 0` (dispositivo nuevo) | **bajar** (y antes guarda copia del local en `localStorage.eunacom_web_v1_pre_sync`) |
| `remoteTs > localTs` | **bajar** |
| `localTs > remoteTs` | **subir** |
| sin remoto (primera vez / migración) | **subir** |

`PROG._sync = { ts, deviceId }` guarda la marca de la última sincronización local.

## Flujo
1. Al abrir contenido (`abrirContenido()` → `progresoSyncInit()`): lee `progreso/{uid}`, decide y baja/sube.
2. Cada `save()` (que ya persiste en localStorage) programa una **subida con debounce 3,5 s**
   (`progresoSyncProgramar()` → `progresoSyncAhora()`).
3. `cerrarContenido()` apaga la sincronización; `cerrarSesion()` hace un **push final** antes de cerrar.
4. UI: **Mi progreso ▸ Respaldo** añade tarjeta «Sincronización (Firestore)» con estado, última hora y
   botón «Sincronizar ahora» (`#syncNow`).

En **modo demo** (tests/local) `AuthBackend` guarda el documento en `localStorage.eunacom_demo_progreso`
con la misma interfaz → el flujo es idéntico y testeable.

## Verificación
```bash
node tools/test_sync_puro.cjs   # 10 OK: empaquetar/desempaquetar/recorte/decidir
node tools/test_sync.cjs        # 4/4 OK: subida inicial · «otro dispositivo» baja la copia ·
                                #          conflicto gana lo más reciente · tarjeta en Respaldo
```
**Importante tras el deploy:** publicar las reglas actualizadas (`firestore.rules`) en Firebase Console.
