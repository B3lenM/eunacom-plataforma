// Test E2E · Test a medida (#amedida): áreas, nº, reparto por pesos, ensamblado, runner, resultado, filtro de dificultad
const path = require('path'), http = require('http'), fs = require('fs');
const puppeteer = require('puppeteer-core');
const CHROME = '/Users/belenmurillo/.cache/puppeteer/chrome/mac_arm-152.0.7977.42/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const ROOT = path.join(__dirname, '..', 'eunacom_web');
const PORT = 8926;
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
  const EMAIL = 'qa.amedida@eunacom.cl';
  await page.goto('http://localhost:' + PORT + '/index.html', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(3200);
  await page.click('#agTabSolicitud'); await sleep(400);
  await page.type('#agNombreSol', 'QA amedida'); await page.type('#agEmailSol', EMAIL);
  await page.click('#agSubmitSol'); await sleep(1400);
  await page.evaluate(function () { window.abrirPanelAccesos(); }); await sleep(1400);
  await page.click('[data-ap-ok]'); await sleep(1500);
  const codigo = await page.evaluate(function () { return window.AuthBackend.listarAutorizados().then(function (u) { return u[u.length - 1].codigo; }); });
  await page.evaluate(function () { document.getElementById('apCerrar').click(); }); await sleep(400);
  await page.evaluate(function (a) {
    document.getElementById('agEmail').value = a[0]; document.getElementById('agPass').value = a[1];
    var t = document.getElementById('agTabLogin'); if (t) t.click();
    document.getElementById('agForm').dispatchEvent(new Event('submit', { cancelable: true }));
  }, [EMAIL, codigo]);
  await sleep(4200);
  async function esperar(cond, ms) {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) { if (await page.evaluate(cond)) return true; await sleep(300); }
    return false;
  }
  await require('./_amedida_checks.cjs')(page, sleep, B, esperar);

  console.log('\n── RESULTADO ──');
  console.log('ERRORES:', errors.length); errors.slice(0, 8).forEach(function (e) { console.log('  ·', e); });
  console.log('404s   :', bad404.length); bad404.slice(0, 8).forEach(function (e) { console.log('  ·', e); });
  await browser.close(); srv.close();
  process.exit(errors.length || bad404.length ? 1 : 0);
});
