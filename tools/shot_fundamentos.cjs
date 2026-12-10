// Captura de la sección Fundamentos (ciencias básicas) y del catálogo de Estudio
const path = require('path');
const http = require('http');
const fs = require('fs');
const puppeteer = require('puppeteer-core');
const CHROME = '/Users/belenmurillo/.cache/puppeteer/chrome/mac_arm-152.0.7977.42/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const ROOT = path.join(__dirname, '..');
const OUT = '/tmp/shots_v3';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.pdf': 'application/pdf', '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon' };
const srv = http.createServer(function (req, res) {
  let url = decodeURIComponent(req.url.split('?')[0]);
  if (url.endsWith('/')) url += 'index.html';
  fs.readFile(path.join(ROOT, url), function (e, buf) {
    if (e) { res.writeHead(404); res.end('nf'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(url)] || 'application/octet-stream' });
    res.end(buf);
  });
});
if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });
const errors = [];
srv.listen(8906, async function () {
  const browser = await puppeteer.launch({ headless: 'new', executablePath: CHROME, args: ['--no-first-run'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 1000 });
  page.on('pageerror', function (e) { errors.push('PAGEERROR ' + e.message.slice(0, 140)); });
  await page.goto('http://localhost:8906/eunacom_web/index.html', { waitUntil: 'networkidle2', timeout: 60000 });
  await page.waitForSelector('.side');
  await new Promise(function (r) { setTimeout(r, 2500); });
  const info = await page.evaluate(function () {
    navigate('estudio');
    var secs = (DATA.secciones || []);
    return { secciones: secs.length, ultima: secs.length ? secs[secs.length - 1].nombre : '' };
  });
  await new Promise(function (r) { setTimeout(r, 1800); });
  await page.screenshot({ path: OUT + '/1-estudio-con-fundamentos.png', fullPage: true });
  await page.evaluate(function () { navigate("sec|" + ((DATA.secciones || []).length - 1)); });
  await new Promise(function (r) { setTimeout(r, 2200); });
  const f = await page.evaluate(function () {
    var t = (document.querySelector('#content') || {}).innerText || '';
    var filas = document.querySelectorAll('.tg-row').length;
    var cover = (document.querySelector('.course-cover') || {}).getAttribute ? document.querySelector('.course-cover').getAttribute('src') : '';
    return { titulo: (document.querySelector('h1') || {}).innerText || '', aportes: filas, cover: cover, errores: /error/i.test(t) };
  });
  await page.screenshot({ path: OUT + '/2-fundamentos.png', fullPage: true });
  console.log('catálogo Estudio:', info.secciones, 'secciones ·', info.ultima);
  console.log('Fundamentos →', f.titulo, '· aportes:', f.aportes, '· portada:', f.cover);
  console.log('ERRORES:', errors.length);
  errors.slice(0, 5).forEach(function (e) { console.log('  ! ' + e); });
  await browser.close();
  srv.close();
});
