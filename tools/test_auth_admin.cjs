#!/usr/bin/env node
// ¿La entrada de administradora funciona? (modo demo, DOM simulado)
const fs = require('fs'), path = require('path'), url = require('url');
const JS = path.join(__dirname, '..', 'eunacom_web/assets/js');
const mem = (function () { const m = {}; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: (k) => { delete m[k]; } }; })();
const el = () => ({ hidden: false, value: '', textContent: '', innerHTML: '', className: '', dataset: {}, style: {}, classList: { add() { }, remove() { }, contains: () => false }, appendChild() { }, insertBefore() { }, addEventListener() { }, setAttribute() { }, dispatchEvent() { }, focus() { }, querySelector: () => null });
global.window = global; global.localStorage = mem; global.sessionStorage = mem;
global.document = { readyState: 'complete', body: el(), addEventListener() { }, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: el };
global.navigator = { userAgent: 'node-harness', clipboard: { writeText() { } } };
global.crypto = globalThis.crypto; global.TextEncoder = globalThis.TextEncoder;
global.location = { reload() { }, origin: 'http://x', pathname: '/index.html' };
global.confirm = () => true; global.prompt = () => { };
global.lucide = { createIcons() { } };
// carga la configuración REAL del proyecto (así probamos tu correo y tu pepper)
global.AuthPolicy = require(path.join(JS, 'auth-policy.js'));
new Function('window', fs.readFileSync(path.join(JS, 'firebase-config.js'), 'utf8'))(global);
new Function('window', fs.readFileSync(path.join(JS, 'email-config.js'), 'utf8'))(global);
new Function('window', 'root', fs.readFileSync(path.join(JS, 'auth-backend.js'), 'utf8'))(global, global);
new Function('window', fs.readFileSync(path.join(JS, 'admin-panel.js'), 'utf8'))(global);
global.__authReady = new Promise((r) => { global.__authResolver = r; });

(async () => {
  await import(url.pathToFileURL(path.join(JS, 'auth-guard.js')).href);
  await new Promise((r) => setTimeout(r, 600));
  const ADMIN = global.ADMIN_EMAIL;
  console.log('correo de administración configurado:', ADMIN);
  console.log('modo:', global.AuthBackend.modo, '(sin credenciales de Firebase → demo)');

  const CLAVE = process.env.ADMIN_PASS || '';       // ADMIN_PASS='...' node tools/test_auth_admin.cjs
  // 1 · correo equivocado NO entra como admin
  await global.__auth.entrarAdmin('otra@eunacom.cl', 'x');
  console.log('1) con otro correo → admin:', global.__auth.estado().admin, '· app abierta:', global.__APP_LOCKED !== true);

  // 1b · correo correcto con contraseña equivocada → NO entra
  await global.__auth.entrarAdmin(ADMIN, 'clave-mala');
  console.log('1b) con clave incorrecta → admin:', global.__auth.estado().admin, '· app abierta:', global.__APP_LOCKED !== true);

  // 2 · el correo correcto con SU contraseña entra como admin y abre la plataforma
  await global.__auth.entrarAdmin(ADMIN, CLAVE);
  await new Promise((r) => setTimeout(r, 400));
  const st = global.__auth.estado();
  console.log('2) con', ADMIN, '→ admin:', st.admin, '· app abierta:', global.__APP_LOCKED !== true, '· uid:', st.uid);

  // 3 · el panel expone las funciones necesarias
  console.log('3) panel disponible:', typeof global.abrirPanelAccesos === 'function');

  // 4 · desde el panel se aprueba y la alumna entra con su código
  await global.__auth.solicitar('Alumna Demo', 'alumna@eunacom.cl');
  const sols = await global.AuthBackend.listarSolicitudes();
  const cod = global.AuthPolicy.generarCodigo();
  await global.AuthBackend.aprobar(sols[0], cod);
  await global.__auth.entrar('alumna@eunacom.cl', cod);
  await new Promise((r) => setTimeout(r, 300));
  console.log('4) alumna aprobada entra con', cod, '→', global.__auth.estado().email, '· app abierta:', global.__APP_LOCKED !== true);
  process.exit(0);
})();
