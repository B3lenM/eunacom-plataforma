#!/usr/bin/env node
// Diagnóstico de la pestaña «Práctica» del tema: re-renders, congelamiento con Enter y botones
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

srv.listen(8931, async function () {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 950 });
  const log = function () { console.log.apply(console, arguments); };
  page.on('pageerror', function (e) { log('[pageerror]', String(e.message).slice(0, 200)); });
  page.on('console', async function (m) {
    if (m.type() !== 'error') return;
    const parts = [];
    for (const a of m.args()) { try { const j = await a.jsonValue(); parts.push(typeof j === 'object' ? JSON.stringify(j).slice(0, 160) : String(j)); } catch (e) { } }
    log('[console.error]', parts.join(' ').slice(0, 220) || m.text());
  });
  page.on('requestfailed', function (r) { log('[falló petición]', r.url().slice(-58), r.failure() && r.failure().errorText); });
  page.on('response', function (r) { if (r.status() >= 400) log('[http ' + r.status() + ']', r.url().slice(-68)); });

  await page.goto('http://localhost:8931/eunacom_web/index.html', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(2600);
  const ub = await page.evaluate(function () {
    var S = DATA.secciones || [];
    for (var i = 0; i < S.length; i++) for (var j = 0; j < (S[i].capitulos || []).length; j++) {
      var cs = S[i].capitulos[j].temas || [];
      for (var k = 0; k < cs.length; k++) if (/tipos de diabetes/i.test(cs[k].titulo || '')) return { si: i, ci: j, ti: k, tema: cs[k].titulo, id: cs[k].id };
    }
    return null;
  });
  log('· tema:', JSON.stringify(ub));

  await page.evaluate(function () {
    window.__openTema = 0;
    var orig = window.openTema;
    window.openTema = function () { window.__openTema++; return orig.apply(null, arguments); };
    window.__largas = []; window.__fetchFallos = [];
    try { new PerformanceObserver(function (l) { l.getEntries().forEach(function (e) { window.__largas.push(Math.round(e.duration)); }); }).observe({ entryTypes: ['longtask'] }); } catch (e) { }
    var of = window.fetch;
    window.fetch = function (u) {
      return of.apply(null, arguments).then(function (r) { if (!r.ok) window.__fetchFallos.push(String(u).slice(-46)); return r; })
        .catch(function (e) { window.__fetchFallos.push(String(u).slice(-46) + ' (red)'); throw e; });
    };
  });

  await page.evaluate(function (u) { navigate('tema|' + u.si + '|' + u.ci + '|' + u.ti); }, ub);
  await sleep(2500);
  let e = await page.evaluate(function () { return { n: window.__openTema, largas: window.__largas.slice(-6), fallos: window.__fetchFallos.slice(0, 5) }; });
  log('· al abrir el tema → openTema():', e.n, '· tareas >50ms:', JSON.stringify(e.largas), '· fetch fallidos:', JSON.stringify(e.fallos));

  await page.evaluate(function () {
    var b = [].slice.call(document.querySelectorAll('[data-tv]')).filter(function (x) { return /Práctica/.test(x.innerText || ''); })[0];
    if (b) b.click();
  });
  await sleep(3000);
  e = await page.evaluate(function () {
    return { n: window.__openTema, largas: window.__largas.slice(-8), fallos: window.__fetchFallos.slice(0, 6),
      chips: [].slice.call(document.querySelectorAll('[data-pract-tab]')).map(function (b) { return b.innerText.trim(); }),
      tarjetas: document.querySelectorAll('[data-nav^="cuestcfg|@preg~"]').length,
      ahora: !!document.querySelector('[data-pract]') };
  });
  log('· pestaña Práctica → openTema() acumuladas:', e.n, '· tareas largas:', JSON.stringify(e.largas));
  log('   fetch fallidos:', JSON.stringify(e.fallos));
  log('   chips:', JSON.stringify(e.chips), '· tarjetas «Practicar 1»:', e.tarjetas, '· «Practicar ahora»:', e.ahora);

  // re-renders en reposo (¿bucle?)
  const antes = await page.evaluate(function () { return window.__openTema; });
  await sleep(3000);
  const despues = await page.evaluate(function () { return { n: window.__openTema, largas: window.__largas.slice(-5) }; });
  log('· en reposo 3s: re-renders =', despues.n - antes, (despues.n - antes) > 3 ? '⚠ BUCLE DE RE-RENDER' : '(estable)');

  // congelamiento al pulsar Enter
  log('· pulsando Enter 12 veces…');
  let peor = 0, fallos = 0;
  for (let i = 0; i < 12; i++) {
    const t0 = Date.now();
    await page.keyboard.press('Enter');
    try { await page.evaluate(function () { return 1; }); }
    catch (e) { fallos++; log('   ✗ sin respuesta tras Enter (' + String(e.message).slice(0, 50) + ')'); }
    peor = Math.max(peor, Date.now() - t0);
  }
  const trasEnter = await page.evaluate(function () {
    return { n: window.__openTema, largas: window.__largas.slice(-6), hash: location.hash,
      foco: document.activeElement ? (document.activeElement.tagName + '.' + String(document.activeElement.className || '').slice(0, 26)) : '—' };
  });
  log('   peor respuesta:', peor + 'ms', '· timeouts:', fallos, '· openTema() acumuladas:', trasEnter.n, '· tareas largas:', JSON.stringify(trasEnter.largas));
  log('   hash:', trasEnter.hash, '· foco:', trasEnter.foco);

  // botones de la pestaña
  const irPractica = async function () {
    await page.evaluate(function (u) { navigate('tema|' + u.si + '|' + u.ci + '|' + u.ti + '|practica'); }, ub);
    await sleep(2400);
  };
  const probar = async function (nombre, sel) {
    const info = await page.evaluate(function (s) {
      const el = document.querySelector(s);
      if (!el) return { hay: false };
      const h0 = location.hash;
      el.click();
      return { hay: true, antes: h0, txt: (el.innerText || '').trim().slice(0, 30) };
    }, sel);
    if (!info.hay) { log('   ✗ ' + nombre + ': no existe (' + sel + ')'); return; }
    await sleep(1600);
    const d = await page.evaluate(function () { return { hash: location.hash, view: state.view, err: window.__errores || 0 }; });
    log('   ' + (info.antes === d.hash ? '· (sin cambio) ' : '✔ ') + nombre + ' «' + info.txt + '» → ' + (d.hash || '(vacío)').slice(0, 40) + ' · view=' + d.view);
  };
  await irPractica();
  await probar('Practicar ahora', '[data-pract]');
  await irPractica();
  await probar('Practicar 1', '[data-nav^="cuestcfg|@preg~"]');
  await irPractica();
  await probar('chip 2º', '[data-pract-tab]:nth-of-type(2)');
  await probar('Marcar tema completo', '[data-temaDone]');
  await sleep(900);
  await probar('Favorito', '[data-favTema]');
  await irPractica();
  for (const t of [['Video', 'video'], ['Libro', 'libro'], ['Apuntes', 'apuntes'], ['Práctica', 'practica']]) {
    const ok = await page.evaluate(function (txt) {
      var b = [].slice.call(document.querySelectorAll('[data-tv]')).filter(function (x) { return new RegExp(txt, 'i').test(x.innerText || ''); })[0];
      if (!b) return null; b.click(); return true;
    }, t[0]);
    await sleep(1100);
    const v = await page.evaluate(function () { return state.temaView; });
    log('   ' + (ok ? '✔' : '✗') + ' pestaña ' + t[1] + ' → temaView=' + v);
  }

  const fin = await page.evaluate(function () {
    return { n: window.__openTema, largas: window.__largas.length,
      peor: Math.max.apply(null, window.__largas.concat([0])), fallos: window.__fetchFallos.slice(0, 8) };
  });
  log('─ RESUMEN ─ openTema() totales:', fin.n, '· tareas largas:', fin.largas, '(peor ' + fin.peor + 'ms) · fetch fallidos:', JSON.stringify(fin.fallos));
  await browser.close();
  srv.close();
});
