// Test E2E extra: sección sin temas, PDF complementario y favorito
const path = require('path');
const http = require('http');
const fs = require('fs');
const puppeteer = require('puppeteer-core');
const CHROME = '/Users/belenmurillo/.cache/puppeteer/chrome/mac_arm-152.0.7977.42/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const ROOT = __dirname;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.pdf': 'application/pdf', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.ico': 'image/x-icon' };
const srv = http.createServer(function (req, res) {
  let url = decodeURIComponent(req.url.split('?')[0]);
  if (url.endsWith('/')) url += 'index.html';
  const f = path.join(ROOT, url);
  fs.readFile(f, function (e, buf) {
    if (e) { res.writeHead(404); res.end('nf'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
    if (req.method === 'HEAD') return res.end();
    res.end(buf);
  });
});
const errors = [], bad404 = [];
srv.listen(8898, async function () {
  const browser = await puppeteer.launch({ headless: 'new', executablePath: CHROME, args: ['--no-first-run'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1400, height: 900 });
  page.on('console', function (m) { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('pageerror', function (e) { errors.push('pageerror: ' + e.message); });
  page.on('response', function (r) { if (r.status() >= 400) bad404.push(r.status() + ' ' + r.url()); });
  const B = async function (n, fn) { try { await fn(); console.log('OK ' + n); } catch (e) { console.log('FAIL ' + n + ' :: ' + (e.message || e)); errors.push('TEST ' + n + ': ' + (e.message || e)); } };
  const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

  await page.goto('http://localhost:8898/eunacom_web/index.html', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(1500);
  await B('Salud Pública: aviso + complementarios', async function () {
    await page.$$eval('[data-nav="estudio"]', function (a) { a[0].click(); });
    await sleep(2000);
    await page.$$eval('#content .grid .card', function (cs) {
      const c = cs.filter(function (x) { return /Salud P/.test(x.textContent); })[0];
      if (!c) throw new Error('sin tarjeta'); c.click();
    });
    await sleep(1500);
    const aviso = await page.$$eval('#content .badge.warn', function (a) { return a.length; });
    if (!aviso) throw new Error('sin aviso de sección en video');
    const comp = await page.$$eval('#content [data-gplay]', function (a) { return a.length; });
    if (comp < 5) throw new Error('videos complementarios=' + comp);
  });
  await B('PDF complementario abre visor', async function () {
    // busca dinámicamente una sección que tenga material complementario
    const nSec = await page.evaluate(function () { return (DATA.secciones || []).length; });
    let encontrado = false;
    for (let i = 0; i < nSec && !encontrado; i++) {
      await page.evaluate(function (idx) { navigate('sec|' + idx); }, i);
      await sleep(1100);
      const n = await page.$$eval('#content [data-nav^="pdfdir|"]', function (a) { return a.length; });
      if (n) {
        await page.$$eval('#content [data-nav^="pdfdir|"]', function (a) { a[0].click(); });
        await page.waitForFunction(function () { const c = document.getElementById('pcanvas'); return c && c.width > 60; }, { timeout: 30000 });
        encontrado = true;
      }
    }
    if (!encontrado) throw new Error('no hay PDFs complementarios en ninguna sección');
  });
  await B('botón favorito marca y aparece en Favoritas', async function () {
    await page.$$eval('[data-nav="estudio"]', function (a) { a[0].click(); });
    await sleep(1800);
    await page.$$eval('#content .grid .card', function (cs) { cs.filter(function (x) { return /Cardio/.test(x.textContent); })[0].click(); });
    await sleep(1400);
    await page.$$eval('#content [data-nav^="tema|"]', function (a) { a[0].click(); });
    await sleep(1200);
    await page.$eval('[data-favTema]', function (b) { b.click(); });
    await sleep(900);
    const t = await page.$eval('[data-favTema]', function (b) { return b.textContent; });
    if (!/Favorito/.test(t) || /☆/.test(t)) throw new Error('badge fav: ' + t);
    await page.evaluate(function () { navigate('fav'); });
    await sleep(1200);
    const n = await page.$$eval('#content .grid .card', function (cs) { return cs.length; });
    if (!n) throw new Error('Favoritas vacía');
  });
  await B('video del tema incrusta iframe', async function () {
    await page.evaluate(function () { navigate('estudio'); });
    await sleep(1500);
    await page.$$eval('#content .grid .card', function (cs) { cs.filter(function (x) { return /Cardio/.test(x.textContent); })[0].click(); });
    await sleep(1400);
    await page.$$eval('#content [data-nav^="tema|"]', function (a) { a[0].click(); });
    await sleep(1200);
    const emb = await page.$$eval('#temaVideo [data-embed]', function (a) { return a.length; });
    if (!emb) throw new Error('sin fachada de video');
    await page.$eval('#temaVideo [data-embed]', function (d) { d.click(); });
    await sleep(1600);
    const ifr = await page.$$eval('#temaVideo iframe', function (a) { return a.length ? a[0].src : ''; });
    if (!/youtube\.com\/embed\//.test(ifr)) throw new Error('iframe: ' + ifr);
  });
  console.log('ERRORES: ' + errors.length);
  errors.slice(0, 10).forEach(function (e) { console.log('  ' + e); });
  console.log('404s: ' + bad404.length);
  bad404.slice(0, 8).forEach(function (e) { console.log('  ' + e); });
  await browser.close();
  srv.close();
  process.exit(errors.length ? 1 : 0);
});