#!/usr/bin/env node
// Prueba del backend de acceso por invitación (modo demo) sin navegador ni Firebase
const fs = require('fs');
const path = require('path');
const JS = path.join(__dirname, '..', 'eunacom_web/assets/js');
const almacen = (function () { const m = {}; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: (k) => { delete m[k]; } }; })();
const win = { localStorage: almacen, location: { origin: 'https://eunacom.cl', pathname: '/index.html' }, open: () => { }, crypto: globalThis.crypto };
win.AuthPolicy = require(path.join(JS, 'auth-policy.js'));
win.AUTH_POLICY = { pepper: 'pepper-de-prueba', coleccionSolicitudes: 'solicitudes', coleccionAutorizados: 'usuarios_autorizados', coleccionSesiones: 'sesiones', coleccion: 'usuarios', maxDispositivos24h: 2 };
win.EMAILJS_CONFIG = {};                       // sin EmailJS: se usa el respaldo mailto
win.ADMIN_EMAIL = 'admin@eunacom.cl';
new Function('window', 'root', fs.readFileSync(path.join(JS, 'auth-backend.js'), 'utf8'))(win, win);
const B = win.AuthBackend, P = win.AuthPolicy;

let ok = 0, fallos = 0;
const check = (n, c, extra) => { if (c) { ok++; console.log('  ✔ ' + n + (extra ? ' · ' + extra : '')); } else { fallos++; console.log('  ✗ ' + n + (extra ? ' · ' + extra : '')); } };

(async () => {
  console.log('══ flujo de solicitud y aprobación (modo demo) ══');
  B.init('demo');

  const r1 = await B.solicitar({ nombre: 'A', email: 'no-es-correo' });
  check('rechaza solicitud sin nombre válido', r1.ok === false, r1.error);
  const r2 = await B.solicitar({ nombre: 'Ana Pérez', email: 'ana@eunacom.cl' });
  check('acepta solicitud válida', r2.ok === true && !!r2.id);
  check('sin EmailJS avisa pero no falla', r2.aviso === false);

  const sols = await B.listarSolicitudes();
  check('la solicitud queda pendiente', sols.length === 1 && sols[0].estado === 'pendiente', sols[0].nombre + ' · ' + sols[0].email);

  const cod = P.generarCodigo();
  check('código generado con formato EUNA-XXXX-NN', /^EUNA-[A-Z2-9]{4}-\d{2}$/.test(cod), cod);
  const ap = await B.aprobar(sols[0], cod);
  check('aprobar crea autorizado + capacidad', ap.ok === true && !!ap.hash);
  const sols2 = await B.listarSolicitudes();
  check('la solicitud pasa a aprobada', sols2[0].estado === 'aprobada');

  const v1 = await B.verificarCodigo('ana@eunacom.cl', cod);
  check('el código correcto entra', v1.ok === true, 'hash ' + String(v1.hash).slice(0, 10) + '…');
  const v2 = await B.verificarCodigo('ana@eunacom.cl', 'EUNA-ZZZZ-99');
  check('código incorrecto NO entra', v2.ok === false, v2.motivo);
  const v3 = await B.verificarCodigo('otra@eunacom.cl', cod);
  check('el código no sirve para otro correo', v3.ok === false, v3.motivo);
  const v4 = await B.verificarCodigo('ana@eunacom.cl', cod.toUpperCase() === cod ? cod.toLowerCase() : cod.toUpperCase());
  check('el código no distingue mayúsculas', v4.ok === true);

  await B.cambiarBloqueo(ap.clave, true);
  const v5 = await B.verificarCodigo('ana@eunacom.cl', cod);
  check('bloqueado desde el panel → no entra', v5.ok === false && v5.bloqueado === true, v5.motivo);
  await B.cambiarBloqueo(ap.clave, false);
  check('desbloqueado → vuelve a entrar', (await B.verificarCodigo('ana@eunacom.cl', cod)).ok === true);

  const autorizados = await B.listarAutorizados();
  check('lista de autorizados con su código', autorizados.length === 1 && autorizados[0].codigo === cod, autorizados[0].email);

  // rechazo
  await B.solicitar({ nombre: 'Luis Soto', email: 'luis@eunacom.cl' });
  const s3 = (await B.listarSolicitudes()).filter((s) => s.estado === 'pendiente')[0];
  await B.rechazar(s3);
  const s4 = (await B.listarSolicitudes()).filter((s) => s.email === 'luis@eunacom.cl')[0];
  check('rechazar marca la solicitud', s4.estado === 'rechazada' && s4.codigo === undefined);
  check('un rechazado no puede entrar', (await B.verificarCodigo('luis@eunacom.cl', P.generarCodigo())).ok === false);

  // sesión única y anti-compartición reutilizando la política ya probada
  const a = Date.now(), H = 3600000;
  await B.crearUsuario('uid-1', { email: 'ana@eunacom.cl' });
  const usr = await B.usuario('uid-1');
  check('usuario de sesión creado en usuarios/{uid}', usr && usr.email === 'ana@eunacom.cl');
  const d1 = P.evaluarAcceso({ data: usr, deviceId: 'dev-A', sessionId: 'ses-A', ahora: a });
  await B.guardarUsuario('uid-1', d1.escritura);
  const d2 = P.evaluarAcceso({ data: await B.usuario('uid-1'), deviceId: 'dev-B', sessionId: 'ses-B', ahora: a + 60000 });
  await B.guardarUsuario('uid-1', d2.escritura);
  const d3 = P.evaluarAcceso({ data: await B.usuario('uid-1'), deviceId: 'dev-C', sessionId: 'ses-C', ahora: a + 120000 });
  check('3er dispositivo distinto en 24 h → bloqueo automático', d3.accion === 'bloquear', d3.motivo);
  check('la sesión anterior queda invalidada (takeover)', P.otraSesionActiva(await B.usuario('uid-1'), 'ses-A') === true);

  console.log('\n' + (fallos ? '✗ FALLOS: ' + fallos : '✔ TODO OK') + ' · ' + ok + ' comprobaciones');
  process.exit(fallos ? 1 : 0);
})();
