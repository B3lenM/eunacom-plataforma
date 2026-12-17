// Test E2E · Simulacro oficial EUNACOM-ST (180 · 2 bloques de 90 · pausa · recarga · resultados)
const path = require('path'), http = require('http'), fs = require('fs');
const puppeteer = require('puppeteer-core');
const CHROME = '/Users/belenmurillo/.cache/puppeteer/chrome/mac_arm-152.0.7977.42/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const ROOT = path.join(__dirname, '..', 'eunacom_web');
const PORT = 8920;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.pdf': 'application/pdf' };
const srv = http.createServer(function (req, res) {
  let url = decodeURIComponent(req.url.split('?')[0]); if (url.endsWith('/')) url += 'index.html';
  fs.readFile(path.join(ROOT, url), function (e, buf) {
    if (e) { res.writeHead(404); res.end('nf'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(url)] || 'application/octet-stream' }); res.end(buf);
  });
});
const errors = [], bad404 = [];
srv.listen(PORT, async function () {
  const browser = await puppeteer.launch({ headless: 'new', executablePath: CHROME, args: ['--no-first-run'] });
  const page = await browser.newPage();
  // Sin service worker en este test: sus fetch no pasan por la intercepción de Puppeteer, cachea el
  // firebase-config.js REAL y tras recargar la app arrancaría en modo firebase (puerta cerrada).
  await page.setBypassServiceWorker(true);
  await page.setViewport({ width: 1440, height: 980 });
  page.on('pageerror', function (e) { errors.push('PAGEERROR ' + e.message.slice(0, 160)); });
  page.on('console', function (m) { if (m.type() === 'error') errors.push('console ' + (m.text() || '').slice(0, 160)); });
  page.on('response', function (r) { if (r.status() >= 400 && r.url().indexOf('localhost') >= 0) bad404.push(r.status() + ' ' + r.url().replace('http://localhost:' + PORT, '')); });
  const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  const B = async function (n, fn) { try { await fn(); console.log('OK  ' + n); } catch (e) { console.log('FAIL ' + n + ' :: ' + (e.message || e)); errors.push('TEST ' + n + ': ' + (e.message || e)); } };
  await page.setRequestInterception(true);
  page.on('request', function (req) {
    if (/firebase-config\.js/.test(req.url())) {
      const body = fs.readFileSync(path.join(ROOT, 'assets/js/firebase-config.js'), 'utf8').replace('AUTH_MODO_DEMO = false', 'AUTH_MODO_DEMO = true');
      req.respond({ status: 200, contentType: 'text/javascript', body: body }); return;
    }
    req.continue();
  });
  const EMAIL = 'qa.simulacro@eunacom.cl';
  async function loginDemo(codigo) {
    await page.evaluate(function (a) {
      document.getElementById('agEmail').value = a[0]; document.getElementById('agPass').value = a[1];
      var t = document.getElementById('agTabLogin'); if (t) t.click();
      document.getElementById('agForm').dispatchEvent(new Event('submit', { cancelable: true }));
    }, [EMAIL, codigo]);
    await sleep(4200);
    return page.evaluate(function () { return !window.__APP_LOCKED && document.getElementById('authGate').hidden; });
  }
  await page.goto('http://localhost:' + PORT + '/index.html', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(3200);
  await page.click('#agTabSolicitud'); await sleep(400);
  await page.type('#agNombreSol', 'QA simulacro'); await page.type('#agEmailSol', EMAIL);
  await page.click('#agSubmitSol'); await sleep(1400);
  await page.evaluate(function () { window.abrirPanelAccesos(); }); await sleep(1400);
  await page.click('[data-ap-ok]'); await sleep(1500);
  const codigo = await page.evaluate(function () { return window.AuthBackend.listarAutorizados().then(function (u) { return u[u.length - 1].codigo; }); });
  await page.evaluate(function () { document.getElementById('apCerrar').click(); }); await sleep(400);
  const abierto = await loginDemo(codigo);
  console.log('   sesión demo:', abierto ? 'abierta' : 'CERRADA');
  if (!abierto) { await browser.close(); srv.close(); process.exit(1); }

  async function esperar(cond, ms) {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      const ok = await page.evaluate(cond);
      if (ok) return true;
      await sleep(300);
    }
    return false;
  }
  require('./_simulacro_checks.cjs')(page, sleep, B, esperar, loginDemo, codigo, errors, async function () {
    console.log('\n── RESULTADO ──');
    console.log('ERRORES:', errors.length); errors.slice(0, 10).forEach(function (e) { console.log('  ·', e); });
    console.log('404s   :', bad404.length); bad404.slice(0, 10).forEach(function (e) { console.log('  ·', e); });
    await browser.close(); srv.close();
    process.exit(errors.length || bad404.length ? 1 : 0);
  });
});
