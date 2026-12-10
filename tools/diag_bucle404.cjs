#!/usr/bin/env node
// Provoca un fallo de carga de practica/*.json (404) y mide si la pestaña Práctica entra en bucle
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

srv.listen(8934, async function () {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 950 });
  const log = function () { console.log.apply(console, arguments); };
  await page.evaluateOnNewDocument(function () {
    var of = window.fetch;
    window.fetch = function (u) {
      var s = String(u);
      if (/data\/practica\//.test(s)) return Promise.reject(new Error('fallo simulado al cargar el paquete'));
      return of.apply(null, arguments);
    };
  });
  await page.goto('http://localhost:8934/eunacom_web/index.html', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(2600);
  await page.evaluate(function () {
    window.__openTema = 0;
    var o = window.openTema;
    window.openTema = function () { window.__openTema++; return o.apply(null, arguments); };
    // simula que el paquete del tema NO se puede cargar (resuelve null, como en un fallo de red)
    window.__pd = 0;
    window.practicaDe = function () { window.__pd++; return Promise.resolve(null); };
  });
  await page.evaluate(function () { navigate('tema|0|0|0'); });
  await sleep(2000);
  const antes = await page.evaluate(function () { return window.__openTema; });
  await page.evaluate(function () { navigate('tema|0|0|0|practica'); });
  await sleep(4000);
  const info = await page.evaluate(function () {
    return { n: window.__openTema, cargando: /Cargando las preguntas del tema/.test(document.body.innerText) };
  });
  log('· (paquete de práctica simulado como no disponible)');
  log('· llamadas a practicaDe():', await page.evaluate(function () { return window.__pd; }));
  log('· openTema() en 4s con el paquete caído:', info.n - antes, (info.n - antes) > 8 ? '⚠ BUCLE INFINITO DE RE-RENDER' : '');
  log('· sigue mostrando «Cargando…»:', info.cargando);
  const t0 = Date.now();
  let resp = 0;
  try { await page.evaluate(function () { return 1; }); resp = Date.now() - t0; } catch (e) { resp = -1; }
  log('· respuesta del navegador:', resp, 'ms', resp > 400 ? '⚠ LA PÁGINA ESTÁ OCUPADA' : '');
  await sleep(3000);
  const info2 = await page.evaluate(function () { return window.__openTema; });
  log('· openTema() acumuladas tras 7s:', info2, '(', Math.round((info2 - antes) / 7), 'por segundo )');
  await browser.close();
  srv.close();
});
