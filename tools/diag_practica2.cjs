// Diagnóstico 2: corrección en la práctica del tema, catálogo tras practicar y botón «Form original»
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
srv.listen(8912, async function () {
  const browser = await puppeteer.launch({ headless: 'new', executablePath: CHROME, args: ['--no-first-run'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 950 });
  const errs = [];
  page.on('console', function (m) { if (m.type() === 'error') errs.push(m.text().slice(0, 120)); });
  await page.goto('http://localhost:8912/eunacom_web/index.html', { waitUntil: 'networkidle2', timeout: 60000 });
  await new Promise(function (r) { setTimeout(r, 2500); });

  // A) practicar el tema y responder (con clic REAL del navegador, igual que el test)
  await page.evaluate(async function () {
    navigate('tema|1|0|0');
    await new Promise(function (r) { setTimeout(r, 3000); });
    document.querySelector('[data-pract]').click();
    await new Promise(function (r) { setTimeout(r, 3000); });
    const n = document.querySelector('#cfgN'); if (n) n.value = '3';
  });
  await page.click('#cfgGo');
  await new Promise(function (r) { setTimeout(r, 2000); });
  const antes = await page.evaluate(function () {
    const r = cuestProg().run;
    const it = r ? cuestIdxMap()[r.orden[r.idx]] : null;
    return { stem: !!document.querySelector('#qStem'), clave: it ? (it.q.correcta || 'SIN CLAVE') : 'no-index', opciones: document.querySelectorAll('[data-opt]').length };
  });
  await page.click('[data-opt="a"]');
  await new Promise(function (r) { setTimeout(r, 1200); });
  const A = await page.evaluate(function () {
    const cont = document.querySelector('#content') || { innerText: '' };
    return {
      qexp: !!document.querySelector('.q-exp'),
      autoeval: !!document.querySelector('[data-clave]'),
      texto: (cont.innerText || '').replace(/\s+/g, ' ').slice(0, 260),
      marcado: (document.querySelector('.opt-main.sel') || document.querySelector('.opt-main.good') || document.querySelector('.opt-main.bad')) ? 'sí' : 'no',
    };
  });
  console.log('antes de responder:', JSON.stringify(antes));
  console.log('A) tras responder →', JSON.stringify(A).slice(0, 360));

  // B) catálogo después de practicar
  const B = await page.evaluate(async function () {
    navigate('cuest');
    await new Promise(function (r) { setTimeout(r, 3500); });
    const cards = [].slice.call(document.querySelectorAll('.cuest-card'));
    return {
      tarjetas: cards.length,
      filtro: JSON.stringify(state.cuestFiltro || {}),
      enCatalogo: (DATA.cuestionarios.cuestionarios || []).filter(function (c) { return /^gform-/.test(c.id); }).length,
      grupoEnBody: /Formularios EUNACOM/.test(document.body.innerText),
      chip: [].slice.call(document.querySelectorAll('[data-cfiltro]')).map(function (b) { return b.innerText.trim(); }).slice(0, 3),
      vista: state.view,
    };
  });
  console.log('B) catálogo →', JSON.stringify(B).slice(0, 340));

  // C) botón «Form original» en la configuración de un Form
  const C = await page.evaluate(async function () {
    navigate('cuestcfg|gform-julio-2024');
    await new Promise(function (r) { setTimeout(r, 2500); });
    const links = [].slice.call(document.querySelectorAll('#content a')).map(function (a) { return { t: (a.innerText || '').trim().slice(0, 40), h: (a.getAttribute('href') || '').slice(0, 60) }; });
    return { cfg: !!document.querySelector('#cfgGo'), links: links.slice(0, 6), aside: (document.querySelector('.aside-card') || {}).innerText || '' };
  });
  console.log('C) form →', JSON.stringify(C).slice(0, 420));
  console.log('errores consola:', errs.length, errs.slice(0, 3));
  await browser.close();
  srv.close();
});
