#!/usr/bin/env node
// ¿El módulo de la puerta de acceso se estructura y arranca bien? (DOM simulado, sin navegador)
const fs = require('fs'), path = require('path'), url = require('url');
const JS = path.join(__dirname, '..', 'eunacom_web/assets/js');
const mem = (function () { const m = {}; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: (k) => { delete m[k]; } }; })();
const el = () => ({ hidden: false, value: '', textContent: '', innerHTML: '', className: '', dataset: {}, style: {}, classList: { add() { }, remove() { }, contains: () => false }, appendChild() { }, insertBefore() { }, addEventListener() { }, setAttribute() { }, dispatchEvent() { }, focus() { } });
global.window = global;
global.localStorage = mem; global.sessionStorage = mem;
global.document = { readyState: 'complete', body: el(), addEventListener() { }, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: el };
global.navigator = { userAgent: 'node-harness' };
global.crypto = globalThis.crypto;
global.TextEncoder = globalThis.TextEncoder;
global.location = { reload() { }, origin: 'http://x', pathname: '/index.html' };
global.confirm = () => true;
global.AuthPolicy = require(path.join(JS, 'auth-policy.js'));
global.AUTH_POLICY = { pepper: 'p', coleccionSolicitudes: 'solicitudes', coleccionAutorizados: 'usuarios_autorizados', coleccionSesiones: 'sesiones', coleccion: 'usuarios', maxDispositivos24h: 2 };
global.EMAILJS_CONFIG = {}; global.ADMIN_EMAIL = 'admin@eunacom.cl';
global.FIREBASE_CONFIG = { apiKey: 'PEGA_TU_API_KEY', authDomain: 'x.firebaseapp.com', projectId: 'PEGA_TU_PROJECT_ID', appId: 'PEGA_TU_APP_ID' };
global.AUTH_MODO_DEMO = true;
new Function('window', 'root', fs.readFileSync(path.join(JS, 'auth-backend.js'), 'utf8'))(global, global);
global.__authReady = new Promise((r) => { global.__authResolver = r; });
process.on('unhandledRejection', (e) => { console.log('✗ promesa rechazada:', String(e && e.message).slice(0, 120)); console.log(String(e && e.stack).split('\n').slice(0, 4).join('\n')); });

(async () => {
  await import(url.pathToFileURL(path.join(JS, 'auth-guard.js')).href);
  await new Promise((r) => setTimeout(r, 600));
  console.log('__auth definido:', typeof global.__auth === 'object');
  console.log('estado inicial:', JSON.stringify(global.__auth && global.__auth.estado()));
  console.log('modo:', global.AuthBackend.modo, '· cargado:', !!global.__authCargado, '· app bloqueada:', global.__APP_LOCKED === true);
  // flujo: solicitar → aprobar → entrar con código
  const s = await global.__auth.solicitar('Alumna Prueba', 'alumna@eunacom.cl');
  const sols = await global.AuthBackend.listarSolicitudes();
  const cod = global.AuthPolicy.generarCodigo();
  const ap = await global.AuthBackend.aprobar(sols[0], cod);
  console.log('solicitud→aprobación:', !!ap.ok, '· código:', cod);
  await global.__auth.entrar('alumna@eunacom.cl', cod);
  await new Promise((r) => setTimeout(r, 400));
  const st = global.__auth.estado();
  console.log('tras entrar:', JSON.stringify({ modo: st.modo, email: st.email, sesion: !!st.sessionId, listo: st.listo, appBloqueada: global.__APP_LOCKED === true }));
  // código incorrecto no abre
  const st2 = JSON.parse(JSON.stringify(st));
  await global.__auth.cerrarSesion(true);
  await global.__auth.entrar('alumna@eunacom.cl', 'EUNA-MALA-00');
  console.log('tras código malo → bloqueada:', global.__APP_LOCKED === true, '· estado previo intacto:', !!st2.sessionId);
})();
