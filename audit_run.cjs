// Auditoría completa: vistas, errores, 404, imágenes y responsive
const path = require('path');
const http = require('http');
const fs = require('fs');
const puppeteer = require('puppeteer-core');
const CHROME = '/Users/belenmurillo/.cache/puppeteer/chrome/mac_arm-152.0.7977.42/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const ROOT = __dirname;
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
// mapa REAL de portadas (auditado a mano leyendo cada imagen)
const COV_REAL = {
  cardiologia: 'cov_01.jpg', diabetes: 'cov_02.jpg', endocrinologia: 'cov_03.jpg', gastroenterologia: 'cov_04.jpg',
  hematologia: 'cov_05.jpg', infectologia: 'cov_06.jpg', nefrologia: 'cov_07.jpg', neurologia: 'cov_08.jpg',
  geriatria: 'cov_08.jpg', respiratorio: 'cov_09.jpg', neumologia: 'cov_09.jpg', reumatologia: 'cov_10.jpg',
  cirugia: 'cov_11.jpg', cxyanestesia: 'cov_11.jpg', traumatologia: 'cov_12.jpg', urologia: 'cov_13.jpg',
  otorrino: 'cov_14.jpg', otorrinolaringologia: 'cov_14.jpg', oftalmologia: 'cov_15.jpg', dermatologia: 'cov_16.jpg',
  psiquiatria: 'cov_17.jpg', pediatria: 'cov_18.jpg', obstetricia: 'cov_19.jpg', ginecologia: 'cov_20.jpg',
  saludpublica: 'cov_21.jpg',
};
const err = {}, b404 = {}, roto = {}, coherencia = [], overflow = {};
let cur = 'init';
srv.listen(8897, async function () {
  const browser = await puppeteer.launch({ headless: 'new', executablePath: CHROME, args: ['--no-first-run'] });
  const page = await browser.newPage();
  page.on('console', function (m) { if (m.type() === 'error') (err[cur] = err[cur] || []).push(m.text().slice(0, 200)); });
  page.on('pageerror', function (e) { (err[cur] = err[cur] || []).push('PAGEERROR ' + e.message.slice(0, 200)); });
  page.on('response', function (r) { if (r.status() >= 400) (b404[cur] = b404[cur] || []).push(r.status() + ' ' + r.url().replace('http://localhost:8897', '')); });
  const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  const go = async function (name, expr, wait) {
    cur = name;
    await page.evaluate(function (e) { try { navigate(e); } catch (x) { console.error('NAVFAIL ' + x.message); } }, expr);
    await sleep(wait || 1100);
  };
  const scan = async function () {
    const imgs = await page.evaluate(function () {
      return Array.from(document.images).filter(function (i) { return !i.complete || i.naturalWidth === 0; }).map(function (i) { return i.getAttribute('src'); });
    });
    if (imgs.length) roto[cur] = imgs;
    const ov = await page.evaluate(function () { return document.documentElement.scrollWidth - document.documentElement.clientWidth; });
    if (ov > 2) overflow[cur] = ov;
    const props = await page.evaluate(function () {
      return Array.from(document.querySelectorAll('#content .card img, #content .grid img')).map(function (i) { return { alt: i.alt || '', src: i.getAttribute('src') || '' }; });
    });
    if (props.length) coherencia.push({ vista: cur, props: props });
  };
  await page.setViewport({ width: 1400, height: 900 });
  await page.goto('http://localhost:8897/eunacom_web/index.html', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(1800);

  const vistas = [['inicio', 'home', 1500], ['estudio', 'estudio', 2200]];
  for (let i = 0; i < 22; i++) vistas.push(['sec' + i, 'sec|' + i, 900]);
  vistas.push(['tema-cardio', 'tema|6|0|0', 2000], ['tema-neuro', 'tema|9|3|0', 1600], ['tema-gineco', 'tema|20|2|0', 1600]);
  vistas.push(['examenes', 'examenes', 1500], ['exam-run', 'x|0|0|0', 1600], ['reconstrucciones', 'reconstrucciones', 1500], ['recon-1', 'r|0', 1600]);
  vistas.push(['flashcards', 'flashcards', 1500], ['fc-1', 'fc|0', 1500], ['medlingo', 'medlingo', 1400], ['ml-1', 'ml|0', 1400]);
  vistas.push(['perfil', 'perfil', 1600], ['temario', 'temario', 1400], ['recursos', 'recursos', 1300], ['blog', 'blog', 1300], ['faq', 'faq', 1200], ['convalidacion', 'convalidacion', 1200], ['escuelas', 'escuelas', 1300]);
  vistas.push(['pruebas', 'pruebas', 1600], ['pruebas-repasos', 'pruebas|repasos', 1400], ['pruebas-pediatria', 'pruebas|pediatria', 1400], ['fav', 'fav', 1200]);
  for (const v of vistas) { await go(v[0], v[1], v[2]); await scan(); }
  await page.evaluate(function () { $('#search').value = 'insuficiencia'; state.q = 'insuficiencia'; state.view = 'inicio'; render(); });
  await sleep(1600); await scan();
  cur = 'busqueda';
  const hits = await page.evaluate(function () { return document.querySelectorAll('#content .grid .card').length; });
  // ── responsive: móvil y tablet ──
  console.log('=== BUSQUEDA "insuficiencia" (tarjetas visibles): ' + hits);
  const resp = [];
  for (const vp of [[390, 844, 'movil'], [820, 1180, 'tablet']]) {
    await page.setViewport({ width: vp[0], height: vp[1] });
    for (const v of [['inicio', 'home'], ['estudio', 'estudio'], ['sec6', 'sec|6'], ['tema', 'tema|6|0|0'], ['examenes', 'examenes'], ['pruebas', 'pruebas']]) {
      cur = vp[2] + ':' + v[0];
      await page.evaluate(function (e) { navigate(e); }, v[1]);
      await sleep(1200);
      const r = await page.evaluate(function () {
        const d = document.documentElement;
        const wide = Array.from(document.querySelectorAll('#content *')).filter(function (el) {
          const b = el.getBoundingClientRect();
          return b.width > window.innerWidth + 4 && b.height > 0;
        }).slice(0, 3).map(function (el) { return el.tagName + '.' + (el.className || '').toString().slice(0, 26) + ' w=' + Math.round(el.getBoundingClientRect().width); });
        return { ov: d.scrollWidth - d.clientWidth, wide: wide };
      });
      if (r.ov > 2 || r.wide.length) resp.push({ vista: cur, overflow: r.ov, anchos: r.wide });
    }
  }
  // ── menú móvil: ¿cierra al navegar? ──
  await page.setViewport({ width: 390, height: 844 });
  await page.evaluate(function () { navigate('estudio'); });
  await sleep(1400);
  await page.evaluate(function () { document.getElementById('burger').click(); });
  await sleep(500);
  await page.evaluate(function () { document.querySelector('#nav [data-nav^="sec|"]').click(); });
  await sleep(1300);
  const menuAbierto = await page.evaluate(function () { return document.getElementById('side').classList.contains('open'); });
  console.log('=== MENU LATERAL tras navegar (true = sigue abierto, BUG): ' + menuAbierto);

  console.log('');
  console.log('=== ERRORES DE CONSOLA POR VISTA ===');
  Object.keys(err).forEach(function (k) { console.log('  [' + k + '] ' + err[k].length + ' :: ' + JSON.stringify(err[k].slice(0, 3))); });
  console.log('');
  console.log('=== 404s POR VISTA ===');
  Object.keys(b404).forEach(function (k) { console.log('  [' + k + '] ' + JSON.stringify(b404[k].slice(0, 6))); });
  console.log('');
  console.log('=== IMAGENES ROTAS ===');
  Object.keys(roto).forEach(function (k) { console.log('  [' + k + '] ' + JSON.stringify(roto[k])); });
  console.log('');
  console.log('=== OVERFLOW HORIZONTAL (desktop) ===');
  Object.keys(overflow).forEach(function (k) { console.log('  [' + k + '] +' + overflow[k] + 'px'); });
  console.log('');
  console.log('=== RESPONSIVE (movil/tablet) ===');
  resp.forEach(function (r) { console.log('  [' + r.vista + '] overflow=' + r.overflow + ' anchos=' + JSON.stringify(r.anchos)); });
  console.log('');
  console.log('=== COHERENCIA DE PORTADAS ===');
  let descalces = 0, revisadas = 0;
  const vistos = {};
  coherencia.forEach(function (c) {
    c.props.forEach(function (p) {
      const m = p.src.match(/(cov_\d+)\.jpg/);
      if (!m) return;
      revisadas++;
      const key = (p.alt || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, '');
      let esperado = COV_REAL[key];
      if (!esperado) { const k2 = Object.keys(COV_REAL).find(function (x) { return key.includes(x) || x.includes(key); }); esperado = k2 ? COV_REAL[k2] : null; }
      if (esperado && esperado !== m[1] + '.jpg') {
        descalces++;
        const tag = c.vista + '|' + p.alt;
        if (!vistos[tag]) { vistos[tag] = 1; console.log('  [' + c.vista + '] "' + p.alt + '" usa ' + m[1] + ' -> corresponde ' + esperado.replace('.jpg', '')); }
      }
    });
  });
  console.log('  portadas revisadas: ' + revisadas + ' / descalces: ' + descalces);
  console.log('');
  console.log('=== IMAGENES DUPLICADAS EN EL MISMO CATALOGO ===');
  coherencia.forEach(function (c) {
    if (c.vista !== 'inicio' && c.vista !== 'estudio') return;
    const count = {};
    c.props.forEach(function (p) { const m = p.src.match(/(cov_\d+|q_recons)\.jpg/); if (m) count[m[1]] = (count[m[1]] || 0) + 1; });
    const rep = Object.keys(count).filter(function (k) { return count[k] > 1; });
    if (rep.length) console.log('  [' + c.vista + '] ' + rep.map(function (k) { return k + ' x' + count[k]; }).join(', '));
  });
  await browser.close(); srv.close();
});