/* ══════════════════════════════════════════════════════════════
   firebase-config.js · Pega aquí TUS credenciales de Firebase
   ------------------------------------------------------------------
   Cómo obtenerlas (2 minutos):
     1. https://console.firebase.google.com  →  crea/elegí tu proyecto
     2. ⚙️ Configuración del proyecto → pestaña «General»
     3. «Tus apps» → app Web (</>) → copia el objeto firebaseConfig
     4. Reemplaza los valores de abajo (deja las comillas y las comas)
   ══════════════════════════════════════════════════════════════ */
window.FIREBASE_CONFIG = {
  apiKey: 'PEGA_TU_API_KEY',
  authDomain: 'PEGA_TU_PROYECTO.firebaseapp.com',
  projectId: 'PEGA_TU_PROJECT_ID',
  storageBucket: 'PEGA_TU_PROYECTO.appspot.com',
  messagingSenderId: 'PEGA_TU_SENDER_ID',
  appId: 'PEGA_TU_APP_ID',
};

/* Versión del SDK modular por CDN (10 o 11) */
window.FIREBASE_SDK = '11.0.2';

/* Correo de la administradora: solo esta cuenta verá el panel de accesos.
   Debe ser la misma dirección con la que entrarás en Firebase Auth (Authentication → Users). */
window.ADMIN_EMAIL = 'cloesalas713@gmail.com';

/* Contraseña de la administradora SOLO para el modo demo (sin Firebase).
   NUNCA se guarda la contraseña: se guarda su SHA-256 con el pepper de abajo.
   Para cambiarla:  node tools/hash_admin.cjs "NuevaClave"  y pega aquí el hash.
   Con Firebase configurado, la contraseña la verifica Firebase Auth (aquí no se usa). */
window.ADMIN_PASS_HASH = 'f392c9ba0b0a36b074cb0b31b11ed029e3b8db4066a1bc7596329fa81f9da998';

/* Política anti-compartición de cuentas */
window.AUTH_POLICY = {
  maxDispositivos24h: 2,        // más de 2 dispositivos distintos en 24 h ⇒ bloqueo automático
  exigirRegistro: true,         // true = el usuario debe existir en Firestore (usuarios/{uid}); sin registro público
  coleccion: 'usuarios',        // colección de Firestore con los documentos de cada cuenta
  sesionUnica: true,            // cierra la sesión anterior si entran desde otro dispositivo
  forzarCierreGlobal: false,    // true = al verificar, invalida cualquier sesión previa al recargar
  coleccionSolicitudes: 'solicitudes',            // pedidos de acceso (nombre + correo)
  coleccionAutorizados: 'usuarios_autorizados',   // correos aprobados + su código
  coleccionSesiones: 'sesiones',                  // capacidad de acceso (hash del código)
  pepper: 'eunacom-cambiame-esto',                // ⚠ cámbialo por un texto secreto tuyo y no lo compartas
};

/* MODO DEMO (solo para probar la interfaz sin Firebase).
   Se activa únicamente si las credenciales siguen siendo placeholders. */
window.AUTH_MODO_DEMO = true;

/* ----------------------------------------------------------------
   ¿Cómo debe verse el documento de cada usuario en Firestore?
   Colección: usuarios     Documento: el UID del usuario en Firebase Auth
     {
       "correo": "ana@eunacom.cl",     // informativo
       "bloqueado": false,             // tú lo pones en true para suspender
       "activo": true,                 // opcional
       "plan": "diciembre-2026",       // opcional, informativo
       "deviceSwitches": 0,            // lo mantiene la app (contador monótono)
       "recentDevices": []             // lo mantiene la app
     }
   ══════════════════════════════════════════════════════════════ */
