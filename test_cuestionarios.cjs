// Test E2E del motor de cuestionarios + analítica
const path = require('path');
const http = require('http');
const fs = require('fs');
const puppeteer = require('puppeteer-core');
const CHROME = '/Users/belenmurillo/.cache/puppeteer/chrome/mac_arm-152.0.7977.42/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const ROOT = __dirname;
const OUT = '/tmp/shots_cuest';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.pdf': 'application/pdf', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.ico': 'image/x-icon' };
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
if (!fs.existsSync(OUT)) fs.mkdirSync(OUT);
const errors = [], bad404 = [];
srv.listen(8894, async function () {
  const browser = await puppeteer.launch({ headless: 'new', executablePath: CHROME, args: ['--no-first-run'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 950 });
  page.on('pageerror', function (e) { errors.push('PAGEERROR ' + e.message.slice(0, 180)); });
  page.on('console', function (m) { if (m.type() === 'error') errors.push('console ' + m.text().slice(0, 180)); });
  page.on('response', function (r) { if (r.status() >= 400) bad404.push(r.status() + ' ' + r.url().replace('http://localhost:8894', '')); });
  const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  const shot = async function (n, full) { await page.screenshot({ path: OUT + '/' + n + '.png', fullPage: !!full }); console.log('  shot ' + n); };
  const B = async function (n, fn) { try { await fn(); console.log('OK ' + n); } catch (e) { console.log('FAIL ' + n + ' :: ' + (e.message || e)); errors.push('TEST ' + n + ': ' + (e.message || e)); } };

  await page.goto('http://localhost:8894/eunacom_web/index.html', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(2000);
  await B('pestaña Cuestionarios', async function () {
    await page.$$eval('[data-nav="cuest"]', function (a) { if (!a.length) throw new Error('sin pestaña'); a[0].click(); });
    await sleep(2500);
    const n = await page.$$eval('.cuest-card', function (c) { return c.length; });
    if (n < 10) throw new Error('tarjetas=' + n);
  });
  await shot('1-catalogo', true);
  await B('configuración de un cuestionario', async function () {
    await page.$$eval('.cuest-card .btn.mini', function (bs) { bs[0].click(); });
    await sleep(1600);
    const hay = await page.$('#cfgGo');
    if (!hay) throw new Error('sin botón comenzar');
  });
  await shot('2-setup');
  await B('iniciar en modo estudio', async function () {
    await page.$eval('#cfgGo', function (b) { b.click(); });
    await sleep(1800);
    const q = await page.$('.q-card');
    if (!q) throw new Error('sin pregunta');
  });
  await shot('3-pregunta');
  await B('responder y ver explicación', async function () {
    await page.$$eval('[data-opt]', function (bs) { bs[0].click(); });
    await sleep(1200);
    const exp = await page.$('.q-exp');
    if (!exp) throw new Error('sin bloque de explicación');
  });
  await shot('4-correccion');
  await B('tachar distractor', async function () {
    await page.$$eval('[data-tach]', function (bs) { if (bs[1]) bs[1].click(); });
    await sleep(700);
    const n = await page.$$eval('.opt-main.tach', function (a) { return a.length; });
    if (!n) throw new Error('no se tachó');
  });
  await B('marcar y siguiente', async function () {
    await page.$eval('#qFlag', function (b) { b.click(); });
    await sleep(500);
    await page.$eval('#qNext', function (b) { b.click(); });
    await sleep(900);
  });
  await B('atajo de teclado A', async function () {
    await page.keyboard.press('a');
    await sleep(900);
    const exp = await page.$('.q-exp');
    if (!exp) throw new Error('la tecla A no respondió');
  });
  await B('entregar y ver resultados', async function () {
    await page.$eval('#cuestFin', function (b) { b.click(); });
    await sleep(2000);
    const big = await page.$eval('.score-hero .big', function (e) { return e.textContent; });
    if (!/%$/.test(big)) throw new Error('sin puntaje: ' + big);
    const areas = await page.$$eval('.area-row', function (a) { return a.length; });
    if (!areas) throw new Error('sin áreas');
  });
  await B('analítica con gráficos', async function () {
    await page.evaluate(function () { navigate('prog'); });
    await sleep(2600);
    const cv = await page.evaluate(function () { const c = document.getElementById('cvRacha') || document.getElementById('cvDonut'); return c ? c.width : 0; });
    if (!cv) throw new Error('canvas sin dibujar');
  });
  await shot('6-analitica', true);
  await B('pestaña Áreas de mejora', async function () {
    await page.$$eval('[data-ptab="areas"]', function (b) { b[0].click(); });
    await sleep(2400);
    const cv = await page.evaluate(function () { const c = document.getElementById('cvBarras'); return c ? c.width : 0; });
    if (!cv) throw new Error('sin gráfico de barras');
  });
  await shot('7-areas');
  await B('historial con puntajes', async function () {
    await page.$$eval('[data-ptab="historial"]', function (b) { b[0].click(); });
    await sleep(1500);
    const filas = await page.$$eval('.hist-table tbody tr', function (t) { return t.length; });
    if (!filas) throw new Error('historial vacío');
  });
  await shot('8-historial', true);
  await B('banco de errores', async function () {
    await page.$$eval('[data-ptab="banco"]', function (b) { b[0].click(); });
    await sleep(1400);
    const cards = await page.$$eval('.card', function (c) { return c.length; });
    if (!cards) throw new Error('sin tarjetas');
  });
  await B('persistencia tras recargar', async function () {
    await page.reload({ waitUntil: 'networkidle2' });
    await sleep(2400);
    const hist = JSON.parse(await page.evaluate(function () { return localStorage.getItem('eunacom_web_v1'); }));
    if (!hist.cuest || !hist.cuest.hist || !hist.cuest.hist.length) throw new Error('historial no persistido');
    await page.evaluate(function () { navigate('cuest'); });
    await sleep(2200);
    const resume = await page.$$eval('#content .card', function (cs) { return cs.length; });
    if (!resume) throw new Error('catálogo vacío tras recargar');
  });
  await B('móvil sin desbordes', async function () {
    await page.setViewport({ width: 390, height: 844 });
    await page.evaluate(function () { navigate('cuest'); });
    await sleep(2000);
    const ov = await page.evaluate(function () { return document.documentElement.scrollWidth - document.documentElement.clientWidth; });
    if (ov > 2) throw new Error('overflow móvil ' + ov + 'px');
  });
  await shot('9-movil');
  console.log('ERRORES: ' + errors.length);
  errors.slice(0, 12).forEach(function (e) { console.log('  ' + e); });
  console.log('404s: ' + bad404.length);
  bad404.slice(0, 8).forEach(function (e) { console.log('  ' + e); });
  await browser.close(); srv.close();
  process.exit(errors.length ? 1 : 0);
});