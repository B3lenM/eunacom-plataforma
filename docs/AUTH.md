# Acceso por invitación (Firebase Auth + Firestore + EmailJS)

El contenido de la plataforma **no se inicializa ni se renderiza** hasta validar la sesión.
Hay dos modos: **demo** (sin Firebase, todo local: ideal para probar la interfaz) y **firebase** (producción).

## Archivos

| Archivo | Qué hace |
|---|---|
| `assets/js/firebase-config.js` | 🔑 **tus credenciales** + `ADMIN_EMAIL` + `ADMIN_PASS_HASH` (demo) + política anti-compartición |
| `assets/js/email-config.js` | 📧 claves de **EmailJS** (`PUBLIC_KEY`, `SERVICE_ID`, `TEMPLATE_ID`) |
| `assets/js/auth-policy.js` | lógica pura: códigos, hash SHA-256, dispositivos, mensajes en español |
| `assets/js/auth-backend.js` | capa de datos (modo demo en `localStorage` / Firestore) |
| `assets/js/auth-guard.js` | la puerta: login por correo + código, solicitud, sesión única, vigilancia |
| `assets/js/admin-panel.js` | panel de la administradora (aprobar, códigos, revocar) |
| `assets/css/auth.css` | estética rosado pastel editorial |
| `firestore.rules` | reglas de seguridad listas para pegar |

## Flujo

1. **Cualquiera** entra a la web → pestaña **«Solicitar acceso»** (nombre + correo) →
   se guarda en `solicitudes` con `estado: "pendiente"` y te llega un **correo de aviso** (EmailJS).
2. **Tú** entras como administradora **por el mismo formulario de inicio de sesión** (tu correo de
   administradora + tu contraseña de Firebase) y abres **«Administrar accesos»** (icono en la barra):
   - **Aprobar y asignar código** → genera `EUNA-XXXX-NN` (editable), lo guarda en
     `usuarios_autorizados/{correo}` y crea la capacidad `sesiones/{hash}` (solo se guarda el **hash**),
     marca la solicitud como `aprobada` y te ofrece **Copiar** / **Enviar por correo**.
   - **Rechazar** → `estado: "rechazada"` (ese correo no podrá entrar).
   - **Usuarios activos** → lista con su código y **Revocar/Bloquear** o **Desbloquear** en 1 clic.
3. **La alumna** entra con **correo + código**:
   - se verifica el hash contra `sesiones/{hash}` (nunca se guarda el código en claro);
   - se registra la sesión (`activeSessionId`, `lastDeviceId`, `recentDevices`, `deviceSwitches`);
   - `onSnapshot` vigila en tiempo real: si entra otro dispositivo → **pantalla «Sesión cerrada»**;
     si tú la bloqueas → **pantalla «Acceso suspendido»** al instante.
4. **Anti-préstamo**: más de **2 dispositivos distintos en 24 h** → `bloqueado: true` automático
   (solo tú lo reviertes en Firebase Console o desde el panel).

## Entrada de la administradora

No hay un apartado aparte: la puerta tiene **un solo formulario** (correo + contraseña/código).
- Si el correo es `window.ADMIN_EMAIL`, el submit llama a `entrarAdmin()` → **Firebase Auth**
  (correo + contraseña); `adminLogueado = true` y aparece el botón **«Administrar accesos»** (panel).
- Cualquier otro correo sigue el flujo de alumna: `entrar()` verifica **correo + código** contra
  `usuarios_autorizados` / `sesiones/{hash}`.
- **Modo demo** (sin Firebase): con el correo de administradora la contraseña se compara con
  `window.ADMIN_PASS_HASH` (SHA-256 con el `pepper`, nunca en claro). Para cambiarla:
  ```bash
  node tools/hash_admin.cjs "NuevaClave"     # pega el hash en window.ADMIN_PASS_HASH
  ```
- **Con Firebase**: la contraseña la valida Firebase Auth (tu usuario debe existir en *Authentication → Users*);
  `ADMIN_PASS_HASH` deja de usarse. Recuerda poner el mismo correo en `firestore.rules` → `esAdmin()`.

## Comandos útiles

```bash
node tools/test_auth_policy.cjs     # 20 comprobaciones de la lógica (códigos, hash, dispositivos, errores)
node tools/test_auth_backend.cjs    # 19 comprobaciones del flujo solicitud→aprobación→entrada→bloqueo
node tools/test_auth_guard.cjs      # arranque real del módulo de la puerta (DOM simulado)
node test_auth.cjs                  # E2E en navegador: gate, solicitud, panel, login, bloqueo
```

## Notas

- **Modo demo**: si `FIREBASE_CONFIG` sigue con placeholders, la puerta funciona en local
  (`localStorage`) con un aviso visible. Al pegar tus credenciales pasa a modo Firebase automáticamente.
- **Fail-closed**: si el SDK de Firebase no carga, el contenido **no se abre** y se ofrece reintentar.
- **Progreso del alumno**: `localStorage.eunacom_web_v1` no se toca (la puerta nunca lo modifica).
- **Tests de las otras features** (práctica, cuestionarios, visor…) requieren una sesión abierta:
  en modo demo basta aprobar un correo y entrar con su código.
