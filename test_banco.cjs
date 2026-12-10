// Test E2E del banco EUNACOM interactivo dentro de la app (carga perezosa + explicación por alternativa)
const path = require('path');
const http = require('http');
const fs = require('fs');
const puppeteer = require('puppeteer-core');
const CHROME = '/Users/belenmurillo/.cache/puppeteer/chrome/mac_arm-152.0.7977.42/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const ROOT = __dirname;
const OUT = '/tmp/shots_banco';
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
  const browser = await puppeteer.launch({ headless: 'new', executablePath: CHROME, args: ['--no-first-run'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 950 });
  page.on('pageerror', function (e) { errors.push('PAGEERROR ' + e.message.slice(0, 180)); });
  page.on('console', function (m) { if (m.type() === 'error') errors.push('console ' + m.text().slice(0, 180)); });
  page.on('response', function (r) { if (r.status() >= 400) bad404.push(r.status() + ' ' + r.url().replace('http://localhost:8896', '')); });
  const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  const shot = async function (n, full) { await page.screenshot({ path: OUT + '/' + n + '.png', fullPage: !!full }); console.log('  shot ' + n); };
  const B = async function (n, fn) { try { await fn(); console.log('OK ' + n); } catch (e) { console.log('FAIL ' + n + ' :: ' + (e.message || e)); errors.push('TEST ' + n + ': ' + (e.message || e)); } };

  await page.goto('http://localhost:8896/eunacom_web/index.html', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(2000);

  await B('catálogo con el banco EUNACOM', async function () {
    await page.$$eval('[data-nav="cuest"]', function (a) { if (!a.length) throw new Error('sin pestaña'); a[0].click(); });
    await sleep(3000);
    const info = await page.evaluate(function () {
      const txt = (document.querySelector('#content') || {}).innerText || '';
      const tarjetas = [].slice.call(document.querySelectorAll('.cuest-card'));
      const banco = tarjetas.filter(function (c) { return /Banco EUNACOM/.test(c.innerText || ''); });
      return {
        total: tarjetas.length, banco: banco.length,
        hero: (document.querySelector('.cuest-hero .kpi b') || {}).innerText || '',
        alts: /explicación por alternativa/.test(txt),
        chipBanco: [].slice.call(document.querySelectorAll('[data-cfiltro]')).some(function (b) { return /Banco EUNACOM/.test(b.innerText || ''); }),
      };
    });
    if (info.total < 60) throw new Error('tarjetas=' + info.total);
    if (info.banco < 20) throw new Error('tarjetas del banco=' + info.banco);
    if (!info.chipBanco) throw new Error('sin chip de grupo del banco');
    console.log('   banco en catálogo:', info.banco, 'de', info.total, '· preguntas en el hero:', info.hero, '· KPI alternativas:', info.alts);
  });
  await shot('1-catalogo-banco', true);

  await B('filtro del grupo Banco EUNACOM', async function () {
    await page.$$eval('[data-cfiltro]', function (bs) {
      const b = bs.filter(function (x) { return /Banco EUNACOM/.test(x.innerText || ''); })[0];
      if (!b) throw new Error('sin chip'); b.click();
    });
    await sleep(1200);
    const n = await page.$$eval('.cuest-card', function (c) { return c.length; });
    if (n < 20 || n > 40) throw new Error('filtrado=' + n);
  });
  await shot('2-filtro-banco', true);
  console.log('  (parte 1/2 lista)');

  await B('carga perezosa del bloque y configuración', async function () {
    await page.$$eval('.cuest-card', function (cards) {
      const card = cards.filter(function (c) { return /Cardiología \(1\/3\)/.test(c.innerText || ''); })[0];
      if (!card) throw new Error('sin tarjeta del banco');
      card.querySelector('.btn.mini').click();
    });
    await sleep(4000);
    const st = await page.evaluate(function () {
      return { cfg: !!document.querySelector('#cfgGo'), kpi: (document.querySelector('.cuest-hero .kpi b') || {}).innerText || '', cont: (document.querySelector('#content') || {}).innerText || '' };
    });
    if (!st.cfg) throw new Error('no llegó a la configuración');
    if (!/explicación por alternativa/.test(st.cont)) throw new Error('sin KPI de alternativas');
    console.log('   preguntas del bloque cargado:', st.kpi);
  });
  await shot('3-config-bloque', true);

  await B('responder y ver la explicación de cada alternativa', async function () {
    await page.evaluate(function () {
      const n = document.querySelector('#cfgN'); if (n) { n.value = '4'; }
      const als = document.querySelector('#cfgAlts'); if (als) als.checked = false;
    });
    await page.click('#cfgGo');
    await sleep(1800);
    const hay = await page.$('#qStem');
    if (!hay) throw new Error('no arrancó el cuestionario');
    let correctas = 0, incorrectas = 0, conBloque = 0, explOk = false;
    for (let i = 0; i < 4; i++) {
      const letra = ['a', 'b', 'c', 'd'][i % 4];
      const ok = await page.$('[data-opt="' + letra + '"]');
      if (!ok) break;
      await ok.click();
      await sleep(700);
      const info = await page.evaluate(function () {
        const blk = document.querySelector('.altexp');
        const itemGood = document.querySelector('.altexp-item.good');
        const itemBad = document.querySelector('.altexp-item.bad');
        const p = itemGood ? itemGood.querySelector('.exp') : null;
        return {
          bloque: !!blk, good: !!itemGood, bad: !!itemBad,
          largo: p ? (p.innerText || '').length : 0,
          mas: !!document.querySelector('.altexp-mas'),
        };
      });
      if (info.bloque) conBloque++;
      if (info.good) correctas++;
      if (info.bad) incorrectas++;
      if (info.largo > 40) explOk = true;
      if (!info.bloque) {
        // sin explicaciones por alternativa: debe quedar la explicación general de la correcta
        const gen = await page.evaluate(function () {
          const q = document.querySelector('.q-exp .exp, .q-exp div');
          return q ? (q.innerText || '').length : 0;
        });
        if (gen < 20) throw new Error('pregunta sin explicaciones y sin explicación general');
      }
      if (i === 0) await shot('4-explicacion-alternativas', true);
      await page.evaluate(function () { const n = document.querySelector('#qNext'); if (n) n.click(); });
      await sleep(700);
    }
    if (conBloque < 3) throw new Error('bloques de explicación=' + conBloque + '/4');
    if (conBloque < 4) console.log('   (' + (4 - conBloque) + ' de 4 sin explicación por alternativa: se usó la explicación de la correcta)');
    if (!explOk) throw new Error('la explicación de la correcta está vacía');
    if (!incorrectas) console.log('   (las 4 respuestas fueron correctas: no se pudo ver "Tu elección")');
    else console.log('   explicación de tu propia elección errónea mostrada en', incorrectas, 'pregunta(s)');
  });
  await shot('4-explicacion-alternativas', true);

  await B('resultados y revisión con explicación por alternativa', async function () {
    const fin = await page.$('#cuestFin'); if (fin) await fin.click();
    await sleep(1500);
    const rev = await page.$('[data-revisar]');
    if (!rev) throw new Error('sin resultados');
    await rev.click();
    await sleep(900);
    const n = await page.$$eval('.opt-exp', function (e) { return e.length; });
    if (!n) throw new Error('sin explicaciones bajo las alternativas');
    console.log('   explicaciones por alternativa en la revisión:', n);
  });
  await shot('5-revision-alternativas', true);
  await shot('6-movil', true);

  console.log('ERRORES: ' + errors.length);
  errors.slice(0, 8).forEach(function (e) { console.log('   ! ' + e); });
  console.log('404s: ' + bad404.length);
  bad404.slice(0, 8).forEach(function (e) { console.log('   ! ' + e); });
  await browser.close();
  srv.close();
});
