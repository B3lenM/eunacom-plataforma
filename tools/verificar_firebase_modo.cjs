// Verificación: con la configuración REAL de Firebase el modo demo ya no existe.
//  · window.__auth.estado().modo === 'firebase'
//  · la barra/puerta NO muestran ningún texto de «modo demo»
//  · el backend activo es 'firebase' (nunca localStorage)
//  · el contenido sigue cerrado hasta validar la sesión (fail-closed)
const path = require('path');
const http = require('http');
const fs = require('fs');
const puppeteer = require('puppeteer-core');
const CHROME = '/Users/belenmurillo/.cache/puppeteer/chrome/mac_arm-152.0.7977.42/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const ROOT = path.join(__dirname, '..', 'eunacom_web');
const PORT = 8931;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };
const srv = http.createServer(function (req, res) {
  let u = decodeURIComponent(req.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html';
  fs.readFile(path.join(ROOT, u), function (e, b) {
    if (e) { res.writeHead(404); return res.end('nf'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream' }); res.end(b);
  });
});
srv.listen(PORT, async function () {
  const browser = await puppeteer.launch({ headless: 'new', executablePath: CHROME, args: ['--no-first-run'] });
  const page = await browser.newPage();
  const errores = [], gstatic = [];
  page.on('pageerror', (e) => errores.push('PAGEERROR ' + e.message.slice(0, 160)));
  page.on('response', (r) => { if (/gstatic\.com\/firebasejs/.test(r.url())) gstatic.push(r.status() + ' ' + r.url().split('/').pop()); });
  await page.goto('http://localhost:' + PORT + '/index.html', { waitUntil: 'networkidle2', timeout: 60000 });
  await new Promise((r) => setTimeout(r, 7000));

  const v = await page.evaluate(function () {
    const vis = (id) => { const el = document.getElementById(id); return !!(el && !el.hidden); };
    const txt = (document.getElementById('authGate') || {}).innerText || '';
    return {
      modo: (window.__auth && window.__auth.estado) ? window.__auth.estado().modo : '?',
      backend: (window.AuthBackend && window.AuthBackend.modo) || '?',
      flagDemo: window.AUTH_MODO_DEMO,
      projectId: (window.FIREBASE_CONFIG || {}).projectId,
      adminEmail: window.ADMIN_EMAIL,
      pantallas: ['agLoad', 'agLogin', 'agSolicitud', 'agBlock', 'agClosed', 'agConfig', 'agOffline'].filter(vis),
      contenidoCerrado: window.__APP_LOCKED === true,
      textoDemo: /modo\s*demo/i.test(txt) || /modo\s*demo/i.test(document.body.innerText),
      avisoDemoExiste: !!document.getElementById('agDemo'),
      solicitudesLocalStorage: Object.keys(localStorage).filter((k) => /eunacom_demo_/.test(k)).length,
    };
  });

  console.log('modo activo            :', v.modo);
  console.log('backend activo         :', v.backend);
  console.log('AUTH_MODO_DEMO         :', v.flagDemo);
  console.log('proyecto / admin       :', v.projectId, '·', v.adminEmail);
  console.log('pantalla visible       :', v.pantallas.join(', ') || '(ninguna)');
  console.log('contenido cerrado      :', v.contenidoCerrado);
  console.log('texto «modo demo»      :', v.textoDemo ? 'SÍ (FALLA)' : 'no');
  console.log('elemento #agDemo       :', v.avisoDemoExiste ? 'existe' : 'no existe');
  console.log('claves demo en storage :', v.solicitudesLocalStorage);
  console.log('módulos gstatic        :', gstatic.length ? gstatic.join(' | ') : '(no se pidieron)');
  if (errores.length) console.log('errores de página      :', errores.slice(0, 4));

  const ok = v.modo === 'firebase' && v.backend === 'firebase' && v.flagDemo === false &&
    !v.textoDemo && v.contenidoCerrado && v.pantallas.indexOf('agConfig') < 0 && v.pantallas.indexOf('agOffline') < 0;
  console.log('\nRESULTADO:', ok ? '✔ modo demo eliminado · acceso por Firebase real' : '✗ revisar (ver líneas de arriba)');
  await browser.close(); srv.close();
  process.exit(ok ? 0 : 1);
});
