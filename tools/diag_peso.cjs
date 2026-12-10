#!/usr/bin/env node
// Mide el coste real de guardar/renderizar con un historial GRANDE (perfil de uso real)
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

srv.listen(8933, async function () {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 950 });
  const log = function () { console.log.apply(console, arguments); };
  await page.goto('http://localhost:8933/eunacom_web/index.html', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(2600);

  // 1) perfil limpio
  let m = await page.evaluate(function () {
    var t0 = performance.now(); save(); var t1 = performance.now();
    var s = JSON.stringify(PROG);
    return { kb: Math.round(s.length / 1024), saveMs: Math.round((t1 - t0) * 10) / 10, ico: typeof refreshIcons };
  });
  log('· PERFIL LIMPIO → PROG =', m.kb + 'KB', '· save() =', m.saveMs + 'ms');

  // 2) simula un perfil de semanas: 120 sesiones con 180 preguntas + 4.000 errores + notas
  await page.evaluate(function () {
    var c = cuestProg();
    var qids = [];
    for (var i = 0; i < 7000; i++) qids.push('q' + i);
    for (var h = 0; h < 120; h++) {
      var hist = { id: 'h' + h, cid: '@tema-x', nombre: 'Ensayo ' + h, fecha: new Date().toISOString(), modo: 'estudio',
        ok: 120, total: 180, pct: 66, seg: 7200, aprobado: true, sinClave: 5,
        esp: { diabetes: { ok: 20, n: 30 }, cardio: { ok: 30, n: 40 } },
        orden: qids.slice(0, 180), resp: {} };
      for (var k = 0; k < 180; k++) hist.resp[qids[k]] = { letra: 'a', ok: true, t: 1700000000000, esp: 'diabetes' };
      c.hist.push(hist);
    }
    for (var e2 = 0; e2 < 4000; e2++) c.err['q' + e2] = { veces: 2, ultima: 1700000000000, esp: 'cardio', cid: 'x' };
    PROG.tgNota = PROG.tgNota || {};
    for (var n = 0; n < 300; n++) PROG.tgNota['T-' + n] = 'nota personal de estudio número ' + n + ' con un texto de longitud media para que ocupe.';
  });
  m = await page.evaluate(function () {
    var t0 = performance.now(); save(); var t1 = performance.now();
    var s = JSON.stringify(PROG);
    var t2 = performance.now(); c = cuestProg(); c.hist.unshift({ id: 'hX', orden: [], resp: {} }); save(); var t3 = performance.now();
    return { kb: Math.round(s.length / 1024), saveMs: Math.round((t1 - t0) * 10) / 10, saveConHistMs: Math.round((t3 - t2) * 10) / 10 };
  });
  log('· PERFIL GRANDE → PROG =', m.kb + 'KB', '· save() =', m.saveMs + 'ms', '· save() con historial nuevo =', m.saveConHistMs + 'ms');

  // 3) coste de un Enter en el motor con ese perfil grande
  await page.evaluate(function () { if (typeof buildSearchIndex === 'function') buildSearchIndex(); });
  await page.evaluate(function () { navigate('cuestcfg|@tema-t-diabetes-1|estudio|todas'); });
  await sleep(2500);
  await page.evaluate(function () { var g = document.querySelector('#cfgGo'); if (g) g.click(); });
  await sleep(1500);
  let peor = 0, peorRender = 0, peorSave = 0;
  for (let i = 0; i < 12; i++) {
    const t0 = Date.now();
    const r = await page.evaluate(function () {
      var t0 = performance.now(); renderCuestRun(); var t1 = performance.now();
      var t2 = performance.now(); save(); var t3 = performance.now();
      return { render: t1 - t0, save: t3 - t2 };
    });
    await page.keyboard.press('Enter');
    peor = Math.max(peor, Date.now() - t0);
    peorRender = Math.max(peorRender, r.render);
    peorSave = Math.max(peorSave, r.save);
  }
  log('· con 120 sesiones en el historial: peor Enter =', peor + 'ms', '· peor renderCuestRun() =', Math.round(peorRender) + 'ms', '· peor save() =', Math.round(peorSave) + 'ms');
  const view = await page.evaluate(function () { return state.view; });
  log('· view final:', view);

  // 4) ¿cuánto tarda abrir la pestaña Práctica con ese perfil?
  const t0 = Date.now();
  await page.evaluate(function () { navigate('tema|0|0|0|practica'); });
  await sleep(300);
  await page.evaluate(function () { return !!document.querySelector('[data-pract]'); });
  const tabs = await page.evaluate(function () { return { chips: document.querySelectorAll('[data-pract-tab]').length, tarjetas: document.querySelectorAll('[data-nav^="cuestcfg|@preg~"]').length }; });
  log('· pestaña Práctica con perfil grande → abierta en', Date.now() - t0, 'ms preliminares · chips:', tabs.chips, '· tarjetas:', tabs.tarjetas);

  await browser.close();
  srv.close();
});
