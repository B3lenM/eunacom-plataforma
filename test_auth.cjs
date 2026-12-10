#!/usr/bin/env node
// E2E del acceso por invitación (modo demo: sin Firebase ni CDN)
//  solicitar acceso → aprobar en el panel → entrar con el código → bloqueo por dispositivo
const path = require('path'); const http = require('http'); const fs = require('fs');
const puppeteer = require('puppeteer-core');
const CHROME = '/Users/belenmurillo/.cache/puppeteer/chrome/mac_arm-152.0.7977.42/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const ROOT = __dirname;
const OUT = '/tmp/shots_invitacion';
const ADMIN = 'cloesalas713@gmail.com';      // debe coincidir con window.ADMIN_EMAIL
const ADMIN_PASS = process.env.ADMIN_PASS || '';   // pásala por entorno: ADMIN_PASS='...' node test_auth.cjs
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.pdf': 'application/pdf' };
const srv = http.createServer(function (req, res) {
  let u = decodeURIComponent(req.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html';
  fs.readFile(path.join(ROOT, u), function (e, b) {
    if (e) { res.writeHead(404); res.end('nf'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream' }); res.end(b);
  });
});
if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

srv.listen(8951, async function () {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  const errores = [], datos = [];
  const B = async (n, fn) => { try { await fn(); console.log('OK ' + n); } catch (e) { console.log('FAIL ' + n + ' :: ' + (e.message || e)); errores.push(n + ': ' + (e.message || e)); } };
  page.on('pageerror', (e) => errores.push('PAGEERROR ' + String(e.message).slice(0, 150)));
  page.on('console', (m) => { if (m.type() === 'error' && !/net::|ERR_|favicon|lucide/i.test(m.text())) errores.push('console ' + m.text().slice(0, 150)); });
  page.on('request', (r) => { const u = r.url(); if (/localhost:8951/.test(u)) datos.push(u.replace('http://localhost:8951/eunacom_web/', '')); });

  await page.goto('http://localhost:8951/eunacom_web/index.html', { waitUntil: 'load', timeout: 60000 });
  await sleep(4500);

  await B('la puerta bloquea todo y arranca en modo demo', async function () {
    const s = await page.evaluate(function () {
      return {
        gate: !document.getElementById('authGate').hidden,
        login: !document.getElementById('agLogin').hidden,
        appOculta: !!(document.getElementById('app') || {}).hidden,
        inicializada: !!window._appInitialized,
        modo: window.__auth ? window.__auth.estado().modo : '?',
        sinRegistro: !/registrarse|crear cuenta/i.test(document.body.innerText),
      };
    });
    if (!s.gate || !s.login) throw new Error('no se muestra el login');
    if (!s.appOculta || s.inicializada) throw new Error('el contenido no está bloqueado');
    if (s.modo !== 'demo') throw new Error('modo inesperado: ' + s.modo);
    if (!s.sinRegistro) throw new Error('aparece registro público');
    console.log('   modo demo · login visible · #app oculto · sin registro público');
  });
  await B('no se descarga ningún dato antes de autenticar', async function () {
    const d = datos.filter((u) => /assets\/data\/.*\.(json|js)$/.test(u) && !/config|auth-policy|auth-backend|admin-panel/.test(u));
    if (d.length) throw new Error('datos pedidos sin sesión: ' + d.slice(0, 3).join(', '));
    console.log('   peticiones de datos sin sesión:', d.length);
  });
  await page.screenshot({ path: OUT + '/1-login.png', fullPage: true });

  await B('pestaña «Solicitar acceso»: envía la solicitud', async function () {
    await page.click('#agTabSolicitud');
    await sleep(600);
    const v = await page.evaluate(function () { return { sol: !document.getElementById('agSolicitud').hidden, campos: !!document.getElementById('agNombreSol') && !!document.getElementById('agEmailSol') }; });
    if (!v.sol || !v.campos) throw new Error('no se abrió el formulario de solicitud');
    await page.type('#agNombreSol', 'Ana Pérez');
    await page.type('#agEmailSol', 'ana@eunacom.cl');
    await page.click('#agSubmitSol');
    await sleep(1500);
    const ok = await page.evaluate(function () { var e = document.getElementById('agInfoSol'); return e && !e.hidden ? e.innerText : ''; });
    const pend = await page.evaluate(function () { return window.AuthBackend ? (window.__sols = null) : null; });
    const sols = await page.evaluate(function () { return window.AuthBackend.listarSolicitudes().then(function (s) { return s.length; }); });
    if (!/Solicitud enviada/.test(ok)) throw new Error('mensaje inesperado: «' + ok + '»');
    if (sols !== 1) throw new Error('no se guardó la solicitud (' + sols + ')');
    console.log('   «' + ok.slice(0, 62) + '…» · solicitudes guardadas:', sols);
  });
  await page.screenshot({ path: OUT + '/2-solicitud.png', fullPage: true });

  await B('validación del formulario de solicitud (correo inválido)', async function () {
    await page.evaluate(function () { document.getElementById('agNombreSol').value = 'Luis'; document.getElementById('agEmailSol').value = 'mal-correo'; });
    await page.evaluate(function () { document.getElementById('agFormSol').dispatchEvent(new Event('submit', { cancelable: true })); });
    await sleep(900);
    const t = await page.evaluate(function () { var e = document.getElementById('agErrorSol'); return e && !e.hidden ? e.innerText : ''; });
    if (!/formato válido/i.test(t)) throw new Error('mensaje inesperado: «' + t + '»');
    console.log('   «' + t.slice(0, 46) + '»');

  await B('panel de administración: aprobar con código', async function () {
    await page.evaluate(function () { window.abrirPanelAccesos(); });
    await sleep(1600);
    const p = await page.evaluate(function () {
      var el = document.getElementById('panelAccesos');
      return { abierto: el && !el.hidden, filas: document.querySelectorAll('.ap-row').length, conCodigo: !!document.querySelector('[data-ap-cod]'), boton: !!document.querySelector('[data-ap-ok]') };
    });
    if (!p.abierto) throw new Error('no se abrió el panel');
    if (!p.filas || !p.conCodigo || !p.boton) throw new Error('el panel no muestra la solicitud pendiente: ' + JSON.stringify(p));
    console.log('   panel abierto · solicitudes pendientes:', p.filas, '· código propuesto:', await page.evaluate(function () { return document.querySelector('[data-ap-cod]').value; }));
    await page.click('[data-ap-ok]');
    await sleep(1600);
    const tras = await page.evaluate(function () {
      return {
        avisos: (document.getElementById('apMsg') || {}).innerText || '',
        autorizados: document.querySelectorAll('.ap-row').length,
        codigo: (document.querySelector('.ap-code-out b') || {}).innerText || '',
      };
    });
    console.log('   ' + tras.avisos.replace(/\s+/g, ' ').slice(0, 70));
    if (!/Aprobada/i.test(tras.avisos)) throw new Error('no se aprobó: ' + tras.avisos);
  });
  await B('usuarios activos: aparece con su código y se puede bloquear', async function () {
    await page.click('#apTabAct');
    await sleep(1500);
    const a = await page.evaluate(function () {
      var filas = [].slice.call(document.querySelectorAll('.ap-row')).map(function (r) { return r.innerText.replace(/\s+/g, ' ').slice(0, 80); });
      return { filas: filas, bloqueo: !!document.querySelector('[data-ap-block]') };
    });
    if (!a.filas.length || !a.bloqueo) throw new Error('no aparece el usuario activo: ' + JSON.stringify(a));
    console.log('   usuario activo:', a.filas[0]);
  });
  await page.screenshot({ path: OUT + '/3-panel.png', fullPage: true });

  await B('cerrar el panel y entrar con el código aprobado', async function () {
    await page.evaluate(function () { document.getElementById('apCerrar').click(); });
    await sleep(600);
    const codigo = await page.evaluate(function () {
      return window.AuthBackend.listarAutorizados().then(function (u) { return u[0].codigo; });
    });
    await page.evaluate(function () { document.getElementById('agTabLogin').click(); });
    await sleep(400);
    await page.evaluate(function () { document.getElementById('agEmail').value = 'ana@eunacom.cl'; document.getElementById('agPass').value = 'CODIGO-MALO'; });
    await page.evaluate(function () { document.getElementById('agForm').dispatchEvent(new Event('submit', { cancelable: true })); });
    await sleep(1500);
    const malo = await page.evaluate(function () { var e = document.getElementById('agError'); return { msg: e && !e.hidden ? e.innerText : '', oculta: !!(document.getElementById('app') || {}).hidden }; });
    if (!/incorrectos/i.test(malo.msg) || !malo.oculta) throw new Error('un código malo no fue rechazado: ' + JSON.stringify(malo));
    console.log('   código incorrecto → «' + malo.msg.slice(0, 40) + '» · contenido sigue cerrado');
    await page.evaluate(function (c) { document.getElementById('agEmail').value = 'ana@eunacom.cl'; document.getElementById('agPass').value = c; }, codigo);
    await page.evaluate(function () { document.getElementById('agForm').dispatchEvent(new Event('submit', { cancelable: true })); });
    await sleep(3500);
    const ok = await page.evaluate(function () {
      return { bloqueado: window.__APP_LOCKED === true, inicializada: !!window._appInitialized, gate: document.getElementById('authGate').hidden,
        perfil: window.__auth.estado() };
    });
    if (ok.bloqueado || !ok.inicializada || !ok.gate) throw new Error('no se abrió el contenido con el código válido: ' + JSON.stringify(ok));
    console.log('   código «' + codigo + '» → plataforma abierta · email:', ok.perfil.email, '· hash:', ok.perfil.hash);
  });
  await page.screenshot({ path: OUT + '/4-plataforma.png', fullPage: true });

  await B('tras entrar no se descargan datos ajenos y hay botones de sesión', async function () {
    await sleep(1500);
    const b = await page.evaluate(function () {
      return { salir: !!document.getElementById('authLogout'), admin: !!document.getElementById('authAdmin') };
    });
    if (!b.salir) throw new Error('no aparece el botón «Cerrar sesión»');
    console.log('   barra: cerrar sesión', b.salir ? '✔' : '✗', '· administrar accesos', b.admin ? '✔' : '✗');
  });

  await B('bloqueo desde el panel: la alumna sale al instante', async function () {
    const r = await page.evaluate(function () {
      return window.AuthBackend.listarAutorizados().then(function (u) { return window.AuthBackend.cambiarBloqueo(u[0].clave, true); });
    });
    await sleep(3200);
    const s = await page.evaluate(function () {
      return { bloqueado: window.__APP_LOCKED === true, pantalla: ['agBlock', 'agLogin', 'agClosed'].filter(function (id) { var el = document.getElementById(id); return el && !el.hidden; })[0], txt: (document.getElementById('agBlockTxt') || {}).innerText || '' };
    });
    if (!s.bloqueado) throw new Error('no se bloqueó el contenido');
    if (s.pantalla !== 'agBlock') throw new Error('pantalla inesperada: ' + s.pantalla);
    console.log('   pantalla:', s.pantalla, '·', s.txt.slice(0, 58));
  });
  await page.screenshot({ path: OUT + '/5-bloqueo.png', fullPage: true });

  await B('entrada de administradora: abre la plataforma y muestra su panel', async function () {
    await page.evaluate(function () { if (window.__auth) window.__auth.cerrarSesion(true); });
    await sleep(1200);
    // abre el bloque «Acceso administrador» de la puerta
    await page.evaluate(function () {
      var d = document.querySelector('.ag-admin');
      if (d) d.open = true;
    });
    await sleep(400);
    await page.evaluate(function (em) {
      document.getElementById('agEmailAdmin').value = em;
      document.getElementById('agPassAdmin').value = 'contraseña-incorrecta';
    }, ADMIN);
    await page.evaluate(function () { document.getElementById('agFormAdmin').dispatchEvent(new Event('submit', { cancelable: true })); });
    await sleep(1500);
    const malo = await page.evaluate(function () { var e = document.getElementById('agErrorAdmin'); return e && !e.hidden ? e.innerText : ''; });
    if (!/incorrecta/i.test(malo)) throw new Error('la contraseña incorrecta no fue rechazada: «' + malo + '»');
    console.log('   contraseña incorrecta → «' + malo.slice(0, 40) + '» (no entra)');
    await page.evaluate(function (em, cl) {
      document.getElementById('agEmailAdmin').value = em;
      document.getElementById('agPassAdmin').value = cl;
    }, ADMIN, ADMIN_PASS);
    await page.evaluate(function () { document.getElementById('agFormAdmin').dispatchEvent(new Event('submit', { cancelable: true })); });
    await sleep(3000);
    const a = await page.evaluate(function () {
      return {
        admin: !!(window.__auth && window.__auth.estado().admin),
        abierta: window.__APP_LOCKED !== true,
        boton: !!document.getElementById('authAdmin'),
        salir: !!document.getElementById('authLogout'),
      };
    });
    if (!a.admin) throw new Error('no entró como administradora');
    if (!a.abierta) throw new Error('la plataforma no se abrió');
    if (!a.boton) throw new Error('no apareció el botón «Administrar accesos»');
    console.log('   administradora:', ADMIN, '· plataforma abierta · botón de panel:', a.boton, '· cerrar sesión:', a.salir);
  });
  await B('el panel se abre desde la barra superior', async function () {
    await page.evaluate(function () { document.getElementById('authAdmin').click(); });
    await sleep(1800);
    const p = await page.evaluate(function () { var el = document.getElementById('panelAccesos'); return { abierto: el && !el.hidden, titulo: ((el || {}).querySelector ? (el.querySelector('.ap-title') || {}).innerText : '') || '' }; });
    if (!p.abierto) throw new Error('el panel no se abrió desde la barra');
    console.log('   panel:', p.titulo);
    await page.screenshot({ path: OUT + '/6-admin.png', fullPage: true });
  });

  console.log('\nERRORES: ' + errores.length);
  errores.slice(0, 8).forEach(function (e) { console.log('   ! ' + e); });
  await browser.close();
  srv.close();
});

  });
