#!/usr/bin/env node
// Diagnóstico del MOTOR: ¿se congela con Enter? ¿se acumulan listeners de teclado?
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

srv.listen(8932, async function () {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 950 });
  const log = function () { console.log.apply(console, arguments); };
  page.on('pageerror', function (e) { log('[pageerror]', String(e.message).slice(0, 160)); });
  page.on('console', async function (m) {
    if (m.type() !== 'error') return;
    const parts = [];
    for (const a of m.args()) { try { const j = await a.jsonValue(); parts.push(typeof j === 'object' ? JSON.stringify(j).slice(0, 140) : String(j)); } catch (e) { } }
    log('[console.error]', parts.join(' ').slice(0, 190));
  });
  await page.goto('http://localhost:8932/eunacom_web/index.html', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(2600);

  // contador de listeners keydown + contadores del motor
  await page.evaluate(function () {
    window.__kdAdd = 0; window.__kdDel = 0;
    var A = document.addEventListener.bind(document), R = document.removeEventListener.bind(document);
    document.addEventListener = function (t, f, o) { if (t === 'keydown') window.__kdAdd++; return A(t, f, o); };
    document.removeEventListener = function (t, f, o) { if (t === 'keydown') window.__kdDel++; return R(t, f, o); };
    window.__sig = 0; window.__render = 0;
    var s = window.cuestSiguiente, rr = window.renderCuestRun;
    window.cuestSiguiente = function () { window.__sig++; return s.apply(null, arguments); };
    window.renderCuestRun = function () { window.__render++; return rr.apply(null, arguments); };
  });

  // flujo del usuario: tema → pestaña Práctica → Practicar ahora → Comenzar → Enter x20
  await page.evaluate(function () { navigate('tema|0|0|0|practica'); });
  await sleep(2600);
  await page.evaluate(function () { var b = document.querySelector('[data-pract]'); if (b) b.click(); });
  await sleep(2600);
  let s = await page.evaluate(function () { return { view: state.view, cfg: !!document.querySelector('#cfgGo'), kd: window.__kdAdd - window.__kdDel }; });
  log('· tras «Practicar ahora» → view=' + s.view, '· botón Comenzar:', s.cfg, '· listeners keydown activos:', s.kd);
  await page.evaluate(function () { var g = document.querySelector('#cfgGo'); if (g) g.click(); });
  await sleep(1800);
  s = await page.evaluate(function () { return { view: state.view, stem: !!document.querySelector('#qStem'), n: (cuestProg().run || {}).orden ? cuestProg().run.orden.length : 0, kd: window.__kdAdd - window.__kdDel, sig: window.__sig, render: window.__render }; });
  log('· tras «Comenzar» → view=' + s.view, '· pregunta visible:', s.stem, '· preguntas de la sesión:', s.n, '· listeners keydown:', s.kd, '· cuestSiguiente():', s.sig, '· renderCuestRun():', s.render);

  log('· pulsando Enter 20 veces…');
  let peor = 0, timeouts = 0;
  for (let i = 0; i < 20; i++) {
    const t0 = Date.now();
    await page.keyboard.press('Enter');
    try { await page.evaluate(function () { return 1; }); } catch (e) { timeouts++; }
    peor = Math.max(peor, Date.now() - t0);
  }
  s = await page.evaluate(function () {
    return { view: state.view, kd: window.__kdAdd - window.__kdDel, sig: window.__sig, render: window.__render,
      idx: (cuestProg().run || {}).idx, largas: window.__largas || null };
  });
  log('   peor respuesta:', peor + 'ms', '· timeouts:', timeouts, '· view=' + s.view, '· idx=' + s.idx);
  log('   cuestSiguiente() acumuladas:', s.sig, '· renderCuestRun() acumuladas:', s.render, '· listeners keydown activos:', s.kd);
  log('   (si cuestSiguiente ≈ 20 y listeners ≤ 2, no hay bucles ni duplicados)');

  // Enter con el foco en la caja de nota (no debe avanzar ni congelar)
  await page.evaluate(function () { var n = document.querySelector('#qNota'); if (n) n.focus(); });
  const antes = await page.evaluate(function () { return { idx: (cuestProg().run || {}).idx, sig: window.__sig }; });
  for (let i = 0; i < 5; i++) { await page.keyboard.press('Enter'); await sleep(120); }
  const desp = await page.evaluate(function () { return { idx: (cuestProg().run || {}).idx, sig: window.__sig, foco: document.activeElement.id }; });
  log('· Enter dentro del textarea: avances de pregunta =', desp.sig - antes.sig, '(debe ser 0) · foco:', desp.foco);

  await browser.close();
  srv.close();
});
