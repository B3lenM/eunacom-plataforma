#!/usr/bin/env node
// ¿«Practicar 1» (ruta @preg~) abre la pregunta puntual? Detecta diálogos bloqueantes
const path = require('path');
const http = require('http');
const fs = require('fs');
const puppeteer = require('puppeteer-core');
const CHROME = '/Users/belenmurillo/.cache/puppeteer/chrome/mac_arm-152.0.7977.42/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const ROOT = path.join(__dirname, '..');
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
const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
srv.listen(8935, async function () {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 950 });
  page.on('dialog', async function (d) { console.log('   ⚠ DIÁLOGO BLOQUEANTE:', d.type(), '«' + String(d.message()).slice(0, 80) + '»'); await d.dismiss(); });
  page.on('pageerror', function (e) { console.log('[pageerror]', String(e.message).slice(0, 150)); });
  await page.goto('http://localhost:8935/eunacom_web/index.html', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(2600);
  await page.evaluate(function () { navigate('tema|0|0|0|practica'); });
  await sleep(2600);
  const q0 = await page.evaluate(function () {
    var c = document.querySelector('.pract-card');
    return { hay: !!c, nav: c ? c.getAttribute('data-nav') : null };
  });
  console.log('· primera tarjeta:', JSON.stringify(q0));
  await page.evaluate(function () { var c = document.querySelector('.pract-card'); if (c) c.click(); });
  await sleep(2500);
  const cfg = await page.evaluate(function () {
    var cid = state.cuestCid || (cuestProg().cfg || {}).cid || null;
    var todas = (typeof cuestPreguntasDe === 'function') ? cuestPreguntasDe(cid || '') : [];
    return { view: state.view, cid: cid, cfg: !!document.querySelector('#cfgGo'),
      titulo: ((document.querySelector('.h2') || {}).innerText || '').slice(0, 50),
      nInput: (document.querySelector('#cfgN') || {}).value, alcance: (cuestProg().cfg || {}).alcance,
      preguntasEncontradas: todas.length };
  });
  console.log('· config:', JSON.stringify(cfg));
  await page.evaluate(function () { var g = document.querySelector('#cfgGo'); if (g) g.click(); });
  await sleep(2200);
  const run = await page.evaluate(function () {
    var r = cuestProg().run || {};
    return { view: state.view, n: (r.orden || []).length, stem: !!document.querySelector('#qStem') };
  });
  console.log('· motor:', JSON.stringify(run), run.n === 1 ? '✔ una sola pregunta' : (run.n ? 'n=' + run.n : '✗ no arrancó'));
  await browser.close();
  srv.close();
});
