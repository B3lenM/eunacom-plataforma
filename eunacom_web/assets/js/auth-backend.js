// ══════════════════════════════════════════════════════════════
// auth-backend.js · Capa de datos del acceso por invitación
//   · modo «demo»     : todo en localStorage (probar sin Firebase)
//   · modo «firebase» : Firestore + Auth + EmailJS (producción)
// Expone window.AuthBackend con la misma interfaz en ambos modos.
// ══════════════════════════════════════════════════════════════
(function (root) {
  'use strict';
  var P = root.AuthPolicy;
  var POL = root.AUTH_POLICY || {};
  var MAIL = root.EMAILJS_CONFIG || {};
  var ADMIN = root.ADMIN_EMAIL || '';
  var LS = root.localStorage;
  var K = { sol: 'eunacom_demo_solicitudes', aut: 'eunacom_demo_autorizados', ses: 'eunacom_demo_sesiones', usr: 'eunacom_demo_usuarios', adm: 'eunacom_demo_admin' };

  var leer = function (k, d) { try { return JSON.parse(LS.getItem(k)) || d; } catch (e) { return d; } };
  var escribir = function (k, v) { try { LS.setItem(k, JSON.stringify(v)); } catch (e) { } };

  // ── correos (EmailJS) ──
  function emailListo(idPlantilla) {
    return !!(MAIL.PUBLIC_KEY && MAIL.SERVICE_ID && idPlantilla && !/PEGA/.test(MAIL.PUBLIC_KEY) && !/PEGA/.test(MAIL.SERVICE_ID) && !/PEGA/.test(idPlantilla));
  }
  async function emailjs(idPlantilla, params) {
    if (!emailListo(idPlantilla)) return { ok: false, motivo: 'EmailJS sin configurar' };
    try {
      var r = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ service_id: MAIL.SERVICE_ID, template_id: idPlantilla, user_id: MAIL.PUBLIC_KEY, template_params: params }),
      });
      return { ok: r.ok, motivo: r.ok ? '' : 'EmailJS respondió ' + r.status };
    } catch (e) { return { ok: false, motivo: 'sin conexión con EmailJS' }; }
  }
  function urlPlataforma() { return MAIL.URL_PLATAFORMA || (root.location ? root.location.origin + root.location.pathname.replace(/index\.html$/, '') : ''); }

  var Backend = {
    modo: 'demo',
    admin: ADMIN,
    // ── iniciar el modo ──
    init: function (modo) { Backend.modo = modo === 'firebase' ? 'firebase' : 'demo'; return Backend.modo; },

    // ── 1 · solicitud de acceso (cualquiera puede pedir) ──
    solicitar: async function (sol) {
      var v = P.validarSolicitud(sol.nombre, sol.email);
      if (!v.ok) return { ok: false, error: v.error };
      var item = { nombre: v.nombre, email: v.email, fecha: Date.now(), estado: 'pendiente' };
      if (Backend.modo === 'demo') {
        var lista = leer(K.sol, {});
        var id = 'sol-' + (Date.now());
        lista[id] = item; escribir(K.sol, lista);
        var r = await Backend.enviarAvisoAdmin(item);
        return { ok: true, id: id, aviso: r.ok, error: r.motivo };
      }
      var ref = await Backend._add(POL.coleccionSolicitudes || 'solicitudes', item);
      var r2 = await Backend.enviarAvisoAdmin(item);
      return { ok: true, id: ref, aviso: r2.ok, error: r2.motivo };
    },
    enviarAvisoAdmin: function (sol) {
      return emailjs(MAIL.TEMPLATE_ID, {
        nombre: sol.nombre, email: sol.email,
        fecha: new Date(sol.fecha).toLocaleString('es-CL'),
        panel_url: urlPlataforma() + '#panel-accesos',
        plataforma: urlPlataforma(),
        to_email: ADMIN,
      });
    },
    // ── 2 · panel de la administradora ──
    listarSolicitudes: async function () {
      if (Backend.modo === 'demo') {
        var l = leer(K.sol, {}), out = [];
        Object.keys(l).forEach(function (id) { out.push(Object.assign({ id: id }, l[id])); });
        return out.sort(function (a, b) { return b.fecha - a.fecha; });
      }
      return Backend._query(POL.coleccionSolicitudes || 'solicitudes');
    },
    listarAutorizados: async function () {
      if (Backend.modo === 'demo') {
        var l = leer(K.aut, {}), out = [];
        Object.keys(l).forEach(function (k) { out.push(Object.assign({ clave: k }, l[k])); });
        return out.sort(function (a, b) { return (a.email || '').localeCompare(b.email || ''); });
      }
      return Backend._query(POL.coleccionAutorizados || 'usuarios_autorizados');
    },
  };


  // ── aprobar / rechazar ──
  Backend.aprobar = async function (sol, codigo) {
    var v = P.validarSolicitud(sol.nombre, sol.email);
    if (!v.ok) return { ok: false, error: v.error };
    if (!P.codigoValido(codigo)) return { ok: false, error: 'El código debe tener entre 6 y 24 caracteres (letras, números o guiones).' };
    var clave = P.claveEmail(v.email);
    var hash = await P.hashCodigo(v.email, codigo, POL.pepper || '');
    var autorizado = { nombre: v.nombre, email: v.email, codigo: codigo, aprobado: true, bloqueado: false,
      activeSessionId: null, deviceSwitches: 0, recentDevices: [], aprobadoAt: Date.now() };
    var capacidad = { email: v.email, nombre: v.nombre, activo: true, bloqueado: false, creadoAt: Date.now() };

    if (Backend.modo === 'demo') {
      var a = leer(K.aut, {}); a[clave] = autorizado; escribir(K.aut, a);
      var s = leer(K.ses, {}); s[hash] = capacidad; escribir(K.ses, s);
      var l = leer(K.sol, {}); if (l[sol.id]) { l[sol.id].estado = 'aprobada'; l[sol.id].aprobadaAt = Date.now(); l[sol.id].codigo = codigo; escribir(K.sol, l); }
      return { ok: true, hash: hash, codigo: codigo, clave: clave };
    }
    await Backend._set(POL.coleccionAutorizados || 'usuarios_autorizados', clave, autorizado);
    await Backend._set(POL.coleccionSesiones || 'sesiones', hash, capacidad);
    await Backend._update(POL.coleccionSolicitudes || 'solicitudes', sol.id, { estado: 'aprobada', aprobadaAt: Date.now() });
    return { ok: true, hash: hash, codigo: codigo, clave: clave };
  };
  Backend.rechazar = async function (sol) {
    if (Backend.modo === 'demo') {
      var l = leer(K.sol, {}); if (l[sol.id]) { l[sol.id].estado = 'rechazada'; l[sol.id].rechazadaAt = Date.now(); escribir(K.sol, l); }
      return { ok: true };
    }
    await Backend._update(POL.coleccionSolicitudes || 'solicitudes', sol.id, { estado: 'rechazada', rechazadaAt: Date.now() });
    return { ok: true };
  };
  // revocar / bloquear / desbloquear desde el panel
  Backend.cambiarBloqueo = async function (clave, bloquear) {
    var aut = (Backend.modo === 'demo') ? (leer(K.aut, {})[clave] || {}) : await Backend._get(POL.coleccionAutorizados || 'usuarios_autorizados', clave) || {};
    var hash = await P.hashCodigo(aut.email || decodeURIComponent(clave || ''), aut.codigo || '', POL.pepper || '');
    if (Backend.modo === 'demo') {
      var a = leer(K.aut, {}), s = leer(K.ses, {});
      if (a[clave]) { a[clave].bloqueado = !!bloquear; a[clave].activeSessionId = bloquear ? '' : null; }
      escribir(K.aut, a);
      if (s[hash]) { s[hash].bloqueado = !!bloquear; s[hash].activo = !bloquear; escribir(K.ses, s); }
      return { ok: true };
    }
    await Backend._update(POL.coleccionAutorizados || 'usuarios_autorizados', clave, { bloqueado: !!bloquear, activeSessionId: bloquear ? '' : null });
    await Backend._update(POL.coleccionSesiones || 'sesiones', hash, { bloqueado: !!bloquear, activo: !bloquear });
    return { ok: true };
  };

  // ── 3 · verificación del código al entrar ──
  Backend.verificarCodigo = async function (email, codigo) {
    var em = P.normalizaEmail(email);
    if (!P.correoValido(em)) return { ok: false, motivo: 'El correo no tiene un formato válido.' };
    if (!codigo) return { ok: false, motivo: 'Escribe tu código de acceso.' };
    var hash = await P.hashCodigo(em, codigo, POL.pepper || '');
    var cap = null;
    if (Backend.modo === 'demo') { cap = leer(K.ses, {})[hash] || null; }
    else { cap = await Backend._get(POL.coleccionSesiones || 'sesiones', hash); }
    if (!cap || P.normalizaEmail(cap.email) !== em) return { ok: false, motivo: 'Correo o código de acceso incorrectos.' };
    if (cap.bloqueado === true) return { ok: false, bloqueado: true, motivo: 'Acceso suspendido por el administrador.' };
    if (cap.activo === false) return { ok: false, motivo: 'Tu acceso fue revocado. Contacta al administrador.' };
    return { ok: true, hash: hash, autorizado: cap };
  };

  // ── 4 · sesión del alumno (única + anti-compartición) ──
  Backend.usuario = async function (uid) {
    if (Backend.modo === 'demo') return leer(K.usr, {})[uid] || null;
    return Backend._get(POL.coleccion || 'usuarios', uid);
  };
  Backend.guardarUsuario = async function (uid, datos) {
    if (Backend.modo === 'demo') { var u = leer(K.usr, {}); u[uid] = Object.assign(u[uid] || {}, datos); escribir(K.usr, u); return true; }
    await Backend._set(POL.coleccion || 'usuarios', uid, datos, true);
    return true;
  };
  Backend.crearUsuario = async function (uid, datos) {
    if (Backend.modo === 'demo') { var u = leer(K.usr, {}); if (!u[uid]) u[uid] = datos; escribir(K.usr, u); return true; }
    // merge:true → si el documento ya existe (misma alumna que vuelve) se conserva su historial
    // de dispositivos y no se pisa el contador anti‑compartición; si no existe, se crea igual.
    try { await Backend._set(POL.coleccion || 'usuarios', uid, datos, true); } catch (e) { }
    return true;
  };
  Backend.vigilarUsuario = function (uid, cb, onErr) {
    if (Backend.modo === 'demo') {                       // en demo se sondea cada 2 s
      var ultimo = '';
      var t = setInterval(function () {
        var d = leer(K.usr, {})[uid]; var s = JSON.stringify(d || {});
        if (s !== ultimo) { ultimo = s; cb(d || {}); }
      }, 2000);
      return function () { clearInterval(t); };
    }
    return Backend._watch(POL.coleccion || 'usuarios', uid, cb, onErr);
  };
  Backend.vigilarCapacidad = function (hash, cb, onErr) {
    if (Backend.modo === 'demo') {
      var ultimo = '';
      var t = setInterval(function () {
        var d = leer(K.ses, {})[hash] || {}; var s = JSON.stringify(d);
        if (s !== ultimo) { ultimo = s; cb(d); }
      }, 2000);
      return function () { clearInterval(t); };
    }
    return Backend._watch(POL.coleccionSesiones || 'sesiones', hash, cb, onErr);
  };

  // ── 5 · correo con el código (opcional) ──
  Backend.enviarCodigoAlumno = async function (sol, codigo) {
    var r = await emailjs(MAIL.TEMPLATE_ID_CODIGO, {
      nombre: sol.nombre || '', email: sol.email, codigo: codigo, plataforma: urlPlataforma(),
    });
    if (r.ok) return r;
    // respaldo: abrir el gestor de correo con todo prellenado
    try {
      var asunto = 'Tu código de acceso a EUNACOM';
      var cuerpo = 'Hola ' + (sol.nombre || '') + ',\n\nTu acceso fue aprobado.\nCorreo: ' + sol.email +
        '\nCódigo de acceso: ' + codigo + '\n\nEntra en: ' + urlPlataforma() +
        '\n\nGuarda este código: es personal y solo permite una sesión activa a la vez.';
      root.open('mailto:' + encodeURIComponent(sol.email) + '?subject=' + encodeURIComponent(asunto) + '&body=' + encodeURIComponent(cuerpo), '_blank');
      return { ok: true, via: 'mailto', motivo: r.motivo };
    } catch (e) { return { ok: false, motivo: r.motivo }; }
  };

  // ── 7 · progreso sincronizado (colección progreso/{uid}) ──
  Backend.progresoGet = async function (uid) {
    if (Backend.modo === 'demo') return leer('eunacom_demo_progreso', {})[uid] || null;
    return Backend._get(POL.coleccionProgreso || 'progreso', uid);
  };
  Backend.progresoSet = async function (uid, datos) {
    if (Backend.modo === 'demo') { var p = leer('eunacom_demo_progreso', {}); p[uid] = datos; escribir('eunacom_demo_progreso', p); return true; }
    await Backend._set(POL.coleccionProgreso || 'progreso', uid, datos, false);
    return true;
  };
  Backend.progresoDel = async function (uid) {
    if (Backend.modo === 'demo') { var p = leer('eunacom_demo_progreso', {}); delete p[uid]; escribir('eunacom_demo_progreso', p); return true; }
    if (Backend._del) await Backend._del(POL.coleccionProgreso || 'progreso', uid);
    return true;
  };

  // ── 8 · reportes de error en preguntas (bandeja de la administradora) ──
  Backend.reporteAdd = async function (item) {
    var r = { qid: String(item.qid || ''), texto: String(item.texto || '').slice(0, 500), enunciado: String(item.enunciado || '').slice(0, 200), cid: String(item.cid || ''), fecha: Date.now(), estado: 'pendiente' };
    if (Backend.modo === 'demo') { var l = leer('eunacom_demo_reportes', {}); var id = 'rep-' + Date.now() + '-' + Math.floor(Math.random() * 1000); l[id] = r; escribir('eunacom_demo_reportes', l); return id; }
    return Backend._add('reportes', r);
  };
  Backend.listarReportes = async function () {
    if (Backend.modo === 'demo') { var l = leer('eunacom_demo_reportes', {}); return Object.keys(l).map(function (k) { return Object.assign({ id: k }, l[k]); }).sort(function (a, b) { return b.fecha - a.fecha; }); }
    var arr = await Backend._query('reportes');
    return (arr || []).sort(function (a, b) { return (b.fecha || 0) - (a.fecha || 0); });
  };
  Backend.cerrarReporte = async function (id, estado) {
    var est = estado || 'resuelto';
    if (Backend.modo === 'demo') { var l = leer('eunacom_demo_reportes', {}); if (l[id]) { l[id].estado = est; escribir('eunacom_demo_reportes', l); } return true; }
    await Backend._update('reportes', id, { estado: est });
    return true;
  };

  // ── 9 · estados de revisión del banco importado (override de estadoRevision) ──
  Backend.bancoEstadoSet = async function (qid, estado) {
    var e = String(estado || '');
    if (e !== 'aprobada' && e !== 'rechazada' && e !== 'borrador') return false;
    if (Backend.modo === 'demo') { var l = leer('eunacom_demo_banco_estados', {}); l[qid] = { estado: e, ts: Date.now() }; escribir('eunacom_demo_banco_estados', l); return true; }
    await Backend._set('banco_estados', qid, { estado: e, ts: Date.now() }, true);
    return true;
  };
  Backend.bancoEstados = async function () {
    if (Backend.modo === 'demo') return leer('eunacom_demo_banco_estados', {});
    var arr = await Backend._query('banco_estados');
    var out = {}; (arr || []).forEach(function (x) { out[x.id] = x; });
    return out;
  };

  // ── 10 · resumen ligero por usuaria (panel ▸ Actividad) ──
  Backend.resumenSet = async function (uid, datos) {
    var d = datos || {};
    if (!uid) return false;
    var r = { respondidas: (d.respondidas | 0), ok: (d.ok | 0), pct: (d.pct | 0), ultima: d.ultima || Date.now(), email: String(d.email || '').slice(0, 120) };
    if (Backend.modo === 'demo') { var l = leer('eunacom_demo_resumenes', {}); l[uid] = r; escribir('eunacom_demo_resumenes', l); return true; }
    await Backend._set('resumenes', uid, r, true);
    return true;
  };
  Backend.resumenesList = async function () {
    if (Backend.modo === 'demo') { var l = leer('eunacom_demo_resumenes', {}); return Object.keys(l).map(function (k) { return Object.assign({ uid: k }, l[k]); }); }
    var arr = await Backend._query('resumenes');
    return (arr || []).map(function (x) { return Object.assign({ uid: x.uid || x.id }, x); });
  };

  // ── 6 · adaptadores Firestore (se inyectan desde auth-guard con el SDK) ──
  Backend.conectar = function (api) {
    Backend._get = api.get; Backend._set = api.set; Backend._update = api.update;
    Backend._add = api.add; Backend._query = api.query; Backend._watch = api.watch;
    Backend._del = api.del || null;
    Backend.adminAuth = api.adminAuth || null;
  };
  Backend.emailConfigurado = function () { return emailListo(MAIL.TEMPLATE_ID); };
  Backend.urlPlataforma = urlPlataforma;
  Backend.esAdmin = function (email) { return P.esAdmin(email, Backend.admin); };

  root.AuthBackend = Backend;
})(window);
