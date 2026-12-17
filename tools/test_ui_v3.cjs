// Test E2E v3 · shell nuevo (6 secciones), bottom-nav móvil, Reto diario,
// descarga de aportes de Telegram, login con panel de marca y 0 errores.
const path = require('path');
const http = require('http');
const fs = require('fs');
const puppeteer = require('puppeteer-core');
const CHROME = '/Users/belenmurillo/.cache/puppeteer/chrome/mac_arm-152.0.7977.42/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const ROOT = path.join(__dirname, '..', 'eunacom_web');
const OUT = '/tmp/shots_v3ui';
const PORT = 8911;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.pdf': 'application/pdf', '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon' };
const srv = http.createServer(function (req, res) {
  let url = decodeURIComponent(req.url.split('?')[0]);
  if (url.endsWith('/')) url += 'index.html';
  fs.readFile(path.join(ROOT, url), function (e, buf) {
    if (e) { res.writeHead(404); res.end('nf'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(url)] || 'application/octet-stream' });
    if (req.method === 'HEAD') return res.end();
    res.end(buf);
  });
});
if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });
const errors = [], bad404 = [];
srv.listen(PORT, async function () {
  const browser = await puppeteer.launch({ headless: 'new', executablePath: CHROME, args: ['--no-first-run'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 980 });
  page.on('pageerror', function (e) { errors.push('PAGEERROR ' + e.message.slice(0, 170)); });
  page.on('console', function (m) {
    if (m.type() !== 'error') return;
    Promise.all(m.args().map(function (a) { return a.jsonValue().catch(function () { return ''; }); })).then(function (vals) {
      const txt = vals.map(function (v) { return (v && v.message) ? v.message : String(v || ''); }).join(' ').trim() || m.text();
      if (!/telegram-widget|ERR_BLOCKED|net::ERR|google|youtube|RenderingCancelledException|favicon/i.test(txt)) errors.push('console ' + txt.slice(0, 170));
    });
  });
  page.on('response', function (r) { if (r.status() >= 400 && r.url().indexOf('localhost') >= 0) bad404.push(r.status() + ' ' + r.url().replace('http://localhost:' + PORT, '')); });
  const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  const B = async function (n, fn) { try { await fn(); console.log('OK  ' + n); } catch (e) { console.log('FAIL ' + n + ' :: ' + (e.message || e)); errors.push('TEST ' + n + ': ' + (e.message || e)); } };

  // modo demo SOLO para el test: se intercepta firebase-config.js y se cambia el flag
  await page.setRequestInterception(true);
  page.on('request', function (req) {
    if (/firebase-config\.js/.test(req.url())) {
      const body = fs.readFileSync(path.join(ROOT, 'assets/js/firebase-config.js'), 'utf8').replace('AUTH_MODO_DEMO = false', 'AUTH_MODO_DEMO = true');
      req.respond({ status: 200, contentType: 'text/javascript', body: body });
      return;
    }
    req.continue();
  });

  const EMAIL = 'qa.ui3@eunacom.cl';
  async function solicitarYAprobar() {
    await page.click('#agTabSolicitud');
    await sleep(500);
    await page.type('#agNombreSol', 'QA v3');
    await page.type('#agEmailSol', EMAIL);
    await page.click('#agSubmitSol');
    await sleep(1500);
    await page.evaluate(function () { window.abrirPanelAccesos(); });
    await sleep(1500);
    await page.click('[data-ap-ok]');
    await sleep(1600);
    const codigo = await page.evaluate(function () {
      return window.AuthBackend.listarAutorizados().then(function (u) { return u[u.length - 1].codigo; });
    });
    await page.evaluate(function () { document.getElementById('apCerrar').click(); });
    await sleep(500);
    return codigo;
  }
  async function entrar(codigo) {
    await page.evaluate(function () { var t = document.getElementById('agTabLogin'); if (t) t.click(); });
    await sleep(400);
    await page.evaluate(function (args) {
      document.getElementById('agEmail').value = args[0];
      document.getElementById('agPass').value = args[1];
      document.getElementById('agForm').dispatchEvent(new Event('submit', { cancelable: true }));
    }, [EMAIL, codigo]);
    await sleep(4200);
    return page.evaluate(function () { return !window.__APP_LOCKED && document.getElementById('authGate').hidden; });
  }

  await page.goto('http://localhost:' + PORT + '/index.html', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(3600);
  await page.screenshot({ path: OUT + '/0-login.png' });
  const codigo = await solicitarYAprobar();
  const abierto = await entrar(codigo);
  console.log('   sesión demo:', abierto ? 'abierta' : 'CERRADA');
  if (!abierto) { console.log('   no se pudo abrir la plataforma: se detiene'); await browser.close(); srv.close(); process.exit(1); }
  try { await require('./_ui_v3_checks.cjs')(page, sleep, B, OUT, codigo); } catch (e) { errors.push('checks: ' + (e.message || e)); }
  await finish();
  async function finish() {
    await sleep(400);
    console.log('\n── RESULTADO ──');
    console.log('ERRORES:', errors.length); errors.slice(0, 12).forEach(function (e) { console.log('  ·', e); });
    console.log('404s   :', bad404.length); bad404.slice(0, 12).forEach(function (e) { console.log('  ·', e); });
    await browser.close(); srv.close();
    process.exit(errors.length || bad404.length ? 1 : 0);
  }
});
