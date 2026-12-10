// Captura de pantallas para verificar el rediseño pastel
const path = require('path');
const http = require('http');
const fs = require('fs');
const puppeteer = require('puppeteer-core');
const CHROME = '/Users/belenmurillo/.cache/puppeteer/chrome/mac_arm-152.0.7977.42/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const ROOT = __dirname;
const OUT = '/tmp/shots';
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
srv.listen(8896, async function () {
  const browser = await puppeteer.launch({ headless: 'new', executablePath: CHROME, args: ['--no-first-run', '--force-device-scale-factor=1'] });
  const page = await browser.newPage();
  page.on('pageerror', function (e) { errors.push('PAGEERROR ' + e.message.slice(0, 160)); });
  page.on('console', function (m) { if (m.type() === 'error') errors.push('console ' + m.text().slice(0, 160)); });
  page.on('response', function (r) { if (r.status() >= 400) bad404.push(r.status() + ' ' + r.url().replace('http://localhost:8896', '')); });
  const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  const shot = async function (name, full) {
    await page.screenshot({ path: OUT + '/' + name + '.png', fullPage: !!full });
    console.log('  shot ' + name);
  };
  await page.setViewport({ width: 1440, height: 900 });
  await page.goto('http://localhost:8896/eunacom_web/index.html', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(2200);
  await shot('1-inicio', true);
  await page.evaluate(function () { navigate('estudio'); });
  await sleep(2200);
  await shot('2-estudio', true);
  await page.evaluate(function () { navigate('sec|6'); });
  await sleep(1800);
  await shot('3-seccion');
  await page.evaluate(function () { navigate('tema|6|0|0'); });
  await sleep(2200);
  await shot('4-tema');
  await page.evaluate(function () { state.temaView = 'apuntes'; navigate('tema|6|0|0'); });
  await sleep(1600);
  await shot('5-apuntes');
  await page.evaluate(function () { state.temaView = 'libro'; navigate('tema|6|0|0'); });
  await sleep(3500);
  await shot('6-libro-pdf');
  await page.evaluate(function () { state.temaView = 'split'; navigate('tema|6|0|0'); });
  await sleep(3500);
  await shot('7-split');
  await page.evaluate(function () { navigate('examenes'); });
  await sleep(1500);
  await shot('8-examenes');
  // móvil
  await page.setViewport({ width: 390, height: 844 });
  await page.evaluate(function () { navigate('home'); });
  await sleep(1800);
  await shot('9-movil-inicio', true);
  await page.evaluate(function () { document.getElementById('burger').click(); });
  await sleep(700);
  await shot('10-movil-menu');
  await page.evaluate(function () { navigate('tema|6|0|0'); });
  await sleep(2000);
  await shot('11-movil-tema', true);
  console.log('ERRORES: ' + errors.length);
  errors.slice(0, 8).forEach(function (e) { console.log('  ' + e); });
  console.log('404s: ' + bad404.length);
  bad404.slice(0, 6).forEach(function (e) { console.log('  ' + e); });
  await browser.close(); srv.close();
  process.exit(0);
});