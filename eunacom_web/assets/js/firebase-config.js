/* ══════════════════════════════════════════════════════════════
   firebase-config.js · Credenciales REALES del proyecto EUNACOM
   ------------------------------------------------------------------
   Proyecto Firebase: eunacom-plataforma
   Antes de publicar, en la consola de Firebase deja habilitado:
     · Authentication → Sign-in method → Correo electrónico/contraseña  +  Anónimo
     · Firestore Database → Crear base de datos → publicar firestore.rules
     · Authentication → Users → crear la cuenta de la administradora (ADMIN_EMAIL)
   Las credenciales de una app Web NO son un secreto (van en el navegador): la
   seguridad real la dan las reglas de Firestore + la verificación de la sesión.
   ══════════════════════════════════════════════════════════════ */
window.FIREBASE_CONFIG = {
  apiKey: 'AIzaSyB5_c4NaT49QWRpPLq5xsCJUzPEAoc9WVc',
  authDomain: 'eunacom-plataforma.firebaseapp.com',
  projectId: 'eunacom-plataforma',
  storageBucket: 'eunacom-plataforma.firebasestorage.app',
  messagingSenderId: '1077423951373',
  appId: '1:1077423951373:web:88c7fcc7029f943b778f44',
  measurementId: 'G-JNXBY4V352',
};

/* Versión del SDK modular por CDN (10 o 11) */
window.FIREBASE_SDK = '11.0.2';

/* Correo de la administradora: solo esta cuenta ve el panel de accesos.
   Debe ser EXACTAMENTE la misma dirección con la que entrarás en Firebase Auth
   (Authentication → Users) y la que está en firestore.rules → esAdmin().
   Si la cambias: cámbiala también en firestore.rules (línea del correo). */
window.ADMIN_EMAIL = 'cloesalas713@gmail.com';

/* Contraseña de la administradora SOLO para el modo demo (sin Firebase).
   ⚠ EL MODO DEMO ESTÁ DESACTIVADO: este hash ya NO se usa al iniciar sesión
   (la contraseña la verifica Firebase Auth). Se conserva únicamente como
   referencia histórica; puedes borrar las dos líneas cuando quieras.
   Para cambiarla:  node tools/hash_admin.cjs "NuevaClave"  y pega aquí el hash. */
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

/* MODO DEMO · DESACTIVADO (fail-closed).
   false = la puerta NUNCA usa localStorage para simular las credenciales:
   si falta o es inválida la configuración de Firebase, el contenido queda
   cerrado y se muestra el aviso de configuración (no se entra en demo).
   Ponlo en true SOLO si vas a probar la interfaz sin Firebase en tu equipo. */
window.AUTH_MODO_DEMO = false;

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
