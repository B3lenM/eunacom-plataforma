// ══════════════════════════════════════════════════════════════
// auth-policy.js · Lógica pura de la política de acceso
// (sin Firebase y sin DOM: se puede probar con Node)
// ══════════════════════════════════════════════════════════════
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.AuthPolicy = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // el factory NO ve el parámetro del IIFE: se resuelve el global explícitamente
  var G = (typeof globalThis !== 'undefined') ? globalThis : (typeof window !== 'undefined' ? window : {});

  var VENTANA_MS = 24 * 60 * 60 * 1000;      // ventana anti-compartición
  var CLAVE_DEVICE = 'eunacom_device_id';
  var CLAVE_SESION = 'eunacom_sesion_id';

  function uuid() {
    try { if (G.crypto && G.crypto.randomUUID) return G.crypto.randomUUID(); } catch (e) { }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      var r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
    });
  }

  // identificador de dispositivo/navegador (persistente en localStorage)
  function asegurarDeviceId(almacen) {
    try { var d = almacen && almacen.getItem(CLAVE_DEVICE); if (d) return { id: d, nuevo: false }; } catch (e) { }
    var id = 'dev-' + uuid().slice(0, 13);
    try { almacen && almacen.setItem(CLAVE_DEVICE, id); } catch (e) { }
    return { id: id, nuevo: true };
  }
  function guardarSesion(almacen, sid) { try { almacen && almacen.setItem(CLAVE_SESION, sid); } catch (e) { } }
  function leerSesion(almacen) { try { return (almacen && almacen.getItem(CLAVE_SESION)) || ''; } catch (e) { return ''; } }

  // registro de dispositivos recientes (solo los de las últimas 24 h)
  function purgarDispositivos(recientes, ahora, ventana) {
    ventana = ventana || VENTANA_MS;
    return (recientes || []).filter(function (d) {
      return d && d.deviceId && (ahora - (+d.ts || 0)) < ventana && (+d.ts || 0) <= ahora + 60000;
    });
  }
  function dispositivosDistintos(recientes) {
    var v = {};
    (recientes || []).forEach(function (d) { if (d && d.deviceId) v[d.deviceId] = 1; });
    return Object.keys(v);
  }

  // ── decisión de acceso (función pura: es el corazón del anti-compartición) ──
  // opt = { data, deviceId, sessionId, ahora, maxDispositivos, ua }
  function evaluarAcceso(opt) {
    var d = (opt && opt.data) || {};
    var ahora = (opt && opt.ahora) || Date.now();
    var max = (opt && opt.maxDispositivos) || 2;          // > max dispositivos distintos en 24 h ⇒ bloqueo

    if (d.bloqueado === true) {
      return { accion: 'bloqueado', motivo: d.bloqueadoMotivo || 'Cuenta suspendida por el administrador.' };
    }
    var recientes = purgarDispositivos(d.recentDevices, ahora);
    var yaEstaba = recientes.some(function (x) { return x.deviceId === opt.deviceId; });
    if (!yaEstaba) recientes = recientes.concat([{ deviceId: opt.deviceId, ts: ahora, nav: String((opt.ua || '')).slice(0, 90) }]);
    var distintos = dispositivosDistintos(recientes);
    var total = Math.max(+d.deviceSwitches || 0, distintos.length);   // contador monótono

    if (distintos.length > max) {
      return {
        accion: 'bloquear', dispositivos24h: distintos.length,
        motivo: 'Se detectaron ' + distintos.length + ' dispositivos distintos en menos de 24 horas (máximo ' + max + ').',
        escritura: {
          bloqueado: true, bloqueadoMotivo: 'Uso compartido detectado: ' + distintos.length + ' dispositivos distintos en 24 h',
          bloqueadoAt: ahora, lastLoginAt: ahora, lastDeviceId: opt.deviceId,
          recentDevices: recientes.slice(-10), deviceSwitches: total,
        },
      };
    }
    return {
      accion: 'entrar', dispositivos24h: distintos.length,
      escritura: {
        activeSessionId: opt.sessionId, lastDeviceId: opt.deviceId, lastLoginAt: ahora,
        recentDevices: recientes.slice(-10), deviceSwitches: total, dispositivos24h: distintos.length,
      },
    };
  }

  // ¿la sesión de este navegador sigue siendo la válida en Firestore?
  function sesionVigente(data, sessionId) {
    if (!data) return false;
    if (data.activeSessionId == null || data.activeSessionId === '') return false;
    return data.activeSessionId === sessionId;
  }
  function otraSesionActiva(data, sessionId) {
    return !!(data && data.activeSessionId && sessionId && data.activeSessionId !== sessionId);
  }

  // mapa de errores de Firebase Auth → mensajes claros en español
  var ERRORES = {
    'auth/invalid-email': 'El correo no tiene un formato válido.',
    'auth/missing-password': 'Escribe tu contraseña.',
    'auth/wrong-password': 'Contraseña incorrecta. Vuelve a intentarlo.',
    'auth/invalid-credential': 'Correo o contraseña incorrectos.',
    'auth/invalid-login-credentials': 'Correo o contraseña incorrectos.',
    'auth/user-not-found': 'No existe una cuenta con ese correo.',
    'auth/user-disabled': 'Esta cuenta está deshabilitada. Contacta al administrador.',
    'auth/too-many-requests': 'Demasiados intentos fallidos. Espera unos minutos antes de reintentar.',
    'auth/network-request-failed': 'Sin conexión. Revisa tu internet e inténtalo de nuevo.',
    'auth/operation-not-allowed': 'El acceso con correo y contraseña no está habilitado en Firebase.',
    'auth/configuration-not-found': 'Debes habilitar «Email/Password» en Firebase → Authentication → Sign-in method.',
    'auth/api-key-not-valid': 'La API key de Firebase no es válida: revisa assets/js/firebase-config.js.',
    'auth/api-key-not-valid.-please-pass-a-valid-api-key.': 'La API key de Firebase no es válida: revisa assets/js/firebase-config.js.',
    'auth/internal-error': 'Error interno de Firebase. Inténtalo de nuevo en unos segundos.',
    'auth/missing-email': 'Escribe tu correo para enviarte el enlace de recuperación.',
    'permission-denied': 'Tu cuenta no tiene permiso para leer su registro. Contacta al administrador.',
    unavailable: 'No se pudo contactar al servidor. Revisa tu conexión.',
  };
  function mensajeError(e) {
    var code = (e && (e.code || e.name)) || '';
    if (ERRORES[code]) return ERRORES[code];
    var msg = (e && e.message) || 'No se pudo completar la operación.';
    if (/network|offline|failed to fetch/i.test(msg)) return ERRORES['auth/network-request-failed'];
    return msg;
  }
  function correoValido(v) { return /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(String(v || '').trim()); }
  function normalizaEmail(v) { return String(v || '').trim().toLowerCase(); }
  // id de documento seguro y determinista a partir del correo (sin caracteres problemáticos)
  function claveEmail(v) { return encodeURIComponent(normalizaEmail(v)); }

  // ── códigos de acceso ──
  // Código legible tipo «EUNA-7K4P-29» (sin caracteres que se confundan al dictarlo)
  function generarCodigo() {
    var abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';           // sin I, O, 0, 1
    var g = function (n) { var s = ''; for (var i = 0; i < n; i++) s += abc[Math.floor(Math.random() * abc.length)]; return s; };
    return 'EUNA-' + g(4) + '-' + (10 + Math.floor(Math.random() * 89));
  }
  function codigoValido(c) { return /^[A-Za-z0-9-]{6,24}$/.test(String(c || '').trim()); }

  // hash del código (SHA-256 con pepper): en Firestore NUNCA se guarda el código en claro
  async function hashCodigo(email, codigo, pepper) {
    var txt = normalizaEmail(email) + '|' + String(codigo || '').trim().toUpperCase() + '|' + String(pepper || '');
    var TE = G.TextEncoder || (typeof TextEncoder !== 'undefined' ? TextEncoder : null);
    var CR = G.crypto || (typeof crypto !== 'undefined' ? crypto : null);
    try {
      if (CR && CR.subtle && TE) {
        var buf = await CR.subtle.digest('SHA-256', new TE().encode(txt));
        return Array.from(new Uint8Array(buf)).map(function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
      }
    } catch (e) { }
    // respaldo (solo navegadores muy antiguos): hash simple determinista
    var h = 2166136261;
    for (var i = 0; i < txt.length; i++) { h ^= txt.charCodeAt(i); h = Math.imul(h, 16777619); }
    return 'fnv' + (h >>> 0).toString(16) + '-' + txt.length;
  }

  // hash de un texto cualquiera (preservando mayúsculas): se usa para la contraseña de la
  // administradora en MODO DEMO, de modo que la clave nunca queda escrita en el código
  async function hashTexto(txt, pepper) {
    var s = String(txt || '') + '|' + String(pepper || '');
    var TE = G.TextEncoder || (typeof TextEncoder !== 'undefined' ? TextEncoder : null);
    var CR = G.crypto || (typeof crypto !== 'undefined' ? crypto : null);
    try {
      if (CR && CR.subtle && TE) {
        var buf = await CR.subtle.digest('SHA-256', new TE().encode(s));
        return Array.from(new Uint8Array(buf)).map(function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
      }
    } catch (e) { }
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return 'fnv' + (h >>> 0).toString(16) + '-' + s.length;
  }

  // validación del formulario de solicitud de acceso
  function validarSolicitud(nombre, email) {
    var n = String(nombre || '').trim();
    if (n.length < 3) return { ok: false, error: 'Escribe tu nombre completo (mínimo 3 letras).' };
    if (!correoValido(email)) return { ok: false, error: 'El correo no tiene un formato válido.' };
    return { ok: true, nombre: n, email: normalizaEmail(email) };
  }
  function esAdmin(email, adminEmail) {
    return !!adminEmail && normalizaEmail(email) === normalizaEmail(adminEmail);
  }

  // ¿están pegadas las credenciales de Firebase? (si no, el gate NO se abre: fail-closed)
  function configLista(cfg) {
    if (!cfg || typeof cfg !== 'object') return false;
    var faltan = ['apiKey', 'authDomain', 'projectId', 'appId'].filter(function (k) {
      return !cfg[k] || /PEGA|TU_|XXXX|tu-api-key|cambia/i.test(String(cfg[k]));
    });
    return faltan.length === 0;
  }

  return {
    VENTANA_MS: VENTANA_MS,
    uuid: uuid, asegurarDeviceId: asegurarDeviceId,
    guardarSesion: guardarSesion, leerSesion: leerSesion,
    purgarDispositivos: purgarDispositivos, dispositivosDistintos: dispositivosDistintos,
    evaluarAcceso: evaluarAcceso, sesionVigente: sesionVigente, otraSesionActiva: otraSesionActiva,
    mensajeError: mensajeError, correoValido: correoValido, configLista: configLista,
    normalizaEmail: normalizaEmail, claveEmail: claveEmail, esAdmin: esAdmin,
    generarCodigo: generarCodigo, codigoValido: codigoValido, hashCodigo: hashCodigo, hashTexto: hashTexto,
    validarSolicitud: validarSolicitud,
    ERRORES: ERRORES,
  };
});

