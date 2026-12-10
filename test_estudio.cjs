const path = require('path');
const http = require('http');
const fs = require('fs');
const puppeteer = require('puppeteer-core');
const CHROME = '/Users/belenmurillo/.cache/puppeteer/chrome/mac_arm-152.0.7977.42/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const ROOT = __dirname;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.pdf': 'application/pdf', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.ico': 'image/x-icon' };
const srv = http.createServer(function (req, res) {
  try {
    let url = decodeURIComponent(req.url.split('?')[0]);
    if (url.endsWith('/')) url += 'index.html';
    const f = path.join(ROOT, url);
    if (!f.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
    fs.readFile(f, function (e, buf) {
      if (e) { res.writeHead(404); res.end('nf'); return; }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
      if (req.method === 'HEAD') return res.end();
      res.end(buf);
    });
  } catch (e) { res.writeHead(500); res.end(); }
});
const errors = [], bad404 = [];
srv.listen(8899, async function () {
  const browser = await puppeteer.launch({ headless: 'new', executablePath: CHROME, args: ['--no-first-run','--disable-features=DialMediaRouteProvider'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1400, height: 900 });
  page.on('console', function (m) { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('pageerror', function (e) { errors.push('pageerror: ' + e.message); });
  page.on('response', function (r) { if (r.status() >= 400) bad404.push(r.status() + ' ' + r.url()); });
  const B = async function (name, fn) {
    try { await fn(); console.log('OK ' + name); }
    catch (e) { console.log('FAIL ' + name + ' :: ' + (e.message || e)); errors.push('TEST ' + name + ': ' + (e.message || e)); }
  };
  const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

  await page.goto('http://localhost:8899/eunacom_web/index.html', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(1500);
  await B('tab Estudio abre catálogo', async function () {
    await page.$$eval('[data-nav="estudio"]', function (a) { if (!a.length) throw new Error('no tab'); a[0].click(); });
    await sleep(2000);
    const n = await page.$$eval('#content .grid .card', function (cs) { return cs.length; });
    if (n < 20) throw new Error('secciones=' + n);
  });
  await B('abre Cardio con capítulos', async function () {
    await page.$$eval('#content .grid .card', function (cs) {
      const c = cs.filter(function (x) { return /Cardio/.test(x.textContent); })[0];
      if (!c) throw new Error('no cardio'); c.click();
    });
    await sleep(1500);
    const det = await page.$$eval('#content details', function (d) { return d.length; });
    if (det < 1) throw new Error('capitulos=' + det);
    const temas = await page.$$eval('#content [data-nav^="tema|"]', function (a) { return a.length; });
    if (temas < 5) throw new Error('temas en seccion=' + temas);
  });
  await B('abre un tema (tabs)', async function () {
    await page.$$eval('[data-nav^="tema|"]', function (a) { if (!a.length) throw new Error('no temas'); a[0].click(); });
    await sleep(1200);
    const tabs = await page.$$eval('.tab2', function (t) { return t.length; });
    if (tabs < 3) throw new Error('tabs=' + tabs);
  });
  await B('visor PDF renderiza', async function () {
    await page.$$eval('.tab2', function (ts) { const t = ts.filter(function (x) { return /Libro/.test(x.textContent); })[0]; t.click(); });
    await page.waitForFunction(function () { const c = document.getElementById('pcanvas'); return c && c.width > 60; }, { timeout: 30000 });
    await sleep(600);
  });  await B('split mode en desktop', async function () {
    const has = await page.$$eval('.tab2', function (ts) { return ts.some(function (x) { return /Split/.test(x.textContent); }); });
    if (!has) throw new Error('sin tab split');
    await page.$$eval('.tab2', function (ts) { ts.filter(function (x) { return /Split/.test(x.textContent); })[0].click(); });
    await sleep(2500);
    const g = await page.$$eval('.split-grid', function (g) { return g.length; });
    if (!g) throw new Error('sin split-grid');
  });
  await B('apuntes + quiz', async function () {
    await page.$$eval('.tab2', function (ts) { ts.filter(function (x) { return /Apuntes/.test(x.textContent); })[0].click(); });
    await sleep(800);
    const len = await page.$eval('#content .article', function (e) { return e.textContent.length; });
    if (len < 200) throw new Error('article corto: ' + len);
  });
  await B('marcar tema completo', async function () {
    await page.$eval('[data-temaDone]', function (b) { b.click(); });
    await sleep(700);
    const t = await page.$eval('[data-temaDone]', function (b) { return b.textContent; });
    if (!/completo/i.test(t)) throw new Error('badge: ' + t);
  });
  await B('siguiente tema navega', function () {
    return page.$$eval('#content .row .btn', function (bs) {
      const b = bs.filter(function (x) { return /Siguiente/.test(x.textContent); })[0];
      if (!b) throw new Error('sin siguiente'); b.click(); return true;
    });
  });
  await B('persistencia tras reload', async function () {
    await sleep(1200);
    await page.reload({ waitUntil: 'networkidle2' });
    await sleep(1800);
    await page.$$eval('[data-nav="estudio"]', function (a) { a[0].click(); });
    await sleep(1800);
    await page.$$eval('#content .grid .card', function (cs) { cs.filter(function (x) { return /Cardio/.test(x.textContent); })[0].click(); });
    await sleep(1500);
    await page.$$eval('[data-nav^="tema|"]', function (a) { a[0].click(); });
    await sleep(1200);
    const t = await page.$eval('[data-temaDone]', function (b) { return b.textContent; });
    if (!/completo/i.test(t)) throw new Error('check perdido: ' + t);
  });
  await B('busqueda con ruta Seccion>Cap>Tema', async function () {
    await page.$eval('#search', function (i) { i.value = ''; });
    await page.type('#search', 'insuficiencia');
    await sleep(2000);
    const has = await page.$$eval('#content .grid [data-nav^="tema|"]', function (rs) {
      if (!rs.length) throw new Error('sin hits');
      return rs[0].textContent;
    });
    if (!/›/.test(has)) throw new Error('sin ruta: ' + has);
  });
  console.log('ERRORES: ' + errors.length);
  errors.slice(0, 12).forEach(function (e) { console.log('  ' + e); });
  console.log('404s: ' + bad404.length);
  bad404.slice(0, 12).forEach(function (e) { console.log('  ' + e); });
  await browser.close();
  srv.close();
  process.exit(errors.length || bad404.length ? 1 : 0);
});
