// Test E2E de la integración del canal de Telegram
const path = require('path');
const http = require('http');
const fs = require('fs');
const puppeteer = require('puppeteer-core');
const CHROME = '/Users/belenmurillo/.cache/puppeteer/chrome/mac_arm-152.0.7977.42/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const ROOT = __dirname;
const OUT = '/tmp/shots_tg';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.pdf': 'application/pdf', '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg' };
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
srv.listen(8892, async function () {
  const browser = await puppeteer.launch({ headless: 'new', executablePath: CHROME, args: ['--no-first-run'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 950 });
  page.on('pageerror', function (e) { errors.push('PAGEERROR ' + e.message.slice(0, 170)); });
  page.on('console', function (m) { if (m.type() === 'error') errors.push('console ' + m.text().slice(0, 170)); });
  page.on('response', function (r) { if (r.status() >= 400) bad404.push(r.status() + ' ' + r.url().replace('http://localhost:8892', '')); });
  const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  const shot = async function (n, full) { await page.screenshot({ path: OUT + '/' + n + '.png', fullPage: !!full }); console.log('  shot ' + n); };
  const B = async function (n, fn) { try { await fn(); console.log('OK ' + n); } catch (e) { console.log('FAIL ' + n + ' :: ' + (e.message || e)); errors.push('TEST ' + n + ': ' + (e.message || e)); } };

  await page.goto('http://localhost:8892/eunacom_web/index.html', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(2200);
  // Aportes REALES del grupo «Eunacom Teorico Diciembre 2026»:
  // la marca comercial viene INCLUIDA (salvo vídeos .mp4) con su etiqueta neutralizada
  await B('aportes reales del grupo (marca incluida · 0 mp4 · 0 inglés)', async function () {
    const info = await page.evaluate(async function () {
      await loadTelegram();
      const rec = TGDATA.recursos || [];
      const campos = function (r) { return (r.nombreArchivo || '') + ' ' + (r.titulo || '') + ' ' + (r.texto || '') + ' ' + (r.remitente || ''); };
      const marca = rec.filter(function (r) { return /famed/i.test(campos(r)); });
      const mp4 = rec.filter(function (r) { return /\.mp4$/i.test(r.nombreArchivo || ''); });
      const ING = /\b(treatment|quiz|review|chapter|management|diagnosis|guidelines?|questions?|summary|usmle|step|dna|replication|cell|necrosis|apoptosis|slide|book|notes)\b/i;
      const ingles = rec.filter(function (r) { return ING.test((r.nombreArchivo || '') + ' ' + (r.titulo || '')); });
      const marcaOrigen = rec.filter(function (r) { return r.marcaOrigen; });
      const sinSeccion = rec.filter(function (r) { return !r.seccionId; }).length;
      return { total: rec.length, marca: marca.length, mp4: mp4.length, ingles: ingles.length,
        marcaOrigen: marcaOrigen.length, sinSeccion: sinSeccion,
        remitentes: Array.from(new Set(marcaOrigen.map(function (r) { return r.remitente; }))).slice(0, 3),
        destacados: rec.filter(function (r) { return r.marcaOrigen; }).slice(0, 3).map(function (r) { return r.nombreArchivo; }) };
    });
    if (info.total < 50) throw new Error('muy pocos aportes reales: ' + info.total);
    if (info.mp4 !== 0) throw new Error('hay ' + info.mp4 + ' vídeos .mp4 (deben quedar fuera)');
    if (info.ingles !== 0) throw new Error('hay ' + info.ingles + ' aportes en inglés');
    if (info.marca !== 0) throw new Error('la marca comercial sigue visible en ' + info.marca + ' aportes');
    if (info.marcaOrigen < 20) throw new Error('no se incluyeron los aportes de la marca (' + info.marcaOrigen + ')');
    console.log('   aportes:', info.total, '· marca incluida:', info.marcaOrigen, '· mp4: 0 · inglés: 0 · globales:', info.sinSeccion);
    console.log('   etiqueta neutralizada:', info.remitentes.join(' / '));
    console.log('   p. ej.:', info.destacados.join(' | ').slice(0, 100));
  });
  await B('clasificación V3 de los aportes', async function () {
    const c = await page.evaluate(function () {
      const rec = TGDATA.recursos || [];
      const por = {};
      rec.forEach(function (r) { const k = r.seccionNombre || r.capituloNombre || 'Material complementario'; por[k] = (por[k] || 0) + 1; });
      const cardio = rec.filter(function (r) { return /manual ekg/i.test(r.nombreArchivo || ''); })[0];
      const serie = rec.filter(function (r) { return /^\d+\.\s*gastroenterolog/i.test(r.nombreArchivo || ''); })[0];
      return { por: por, cardio: cardio ? (cardio.seccionNombre + ' · ' + cardio.capituloNombre) : null,
        serie: serie ? (serie.seccionNombre || '—') : null };
    });
    if (!c.cardio || !/cardio/i.test(c.cardio)) throw new Error('Manual EKG sin clasificar en Cardiología');
    if (!c.serie || !/gastro/i.test(c.serie)) throw new Error('la serie «N. GASTROENTEROLOGIA …» no quedó en Gastroenterología');
    console.log('   reparto:', JSON.stringify(c.por, null, 0).slice(0, 200));
    console.log('   Manual EKG →', c.cardio, '· serie Lia →', c.serie);
  });
  await B('módulo Telegram cargado', async function () {
    const t = await page.evaluate(function () { return { fns: typeof tgTodos, total: (typeof tgTodos === 'function') ? tgTodos().length : -1, canal: (typeof tgCanal === 'function') ? tgCanal() : null }; });
    if (t.fns !== 'function') throw new Error('tgTodos no definida');
    if (t.total < 1) throw new Error('sin recursos del canal: ' + t.total);
    console.log('     canal:', t.canal, '· recursos:', t.total);
  });
  await B('sin pestaña Telegram en el menú', async function () {
    const hay = await page.evaluate(function () {
      return Array.from(document.querySelectorAll('.viewtabs button')).some(function (b) { return /telegram/i.test(b.textContent); });
    });
    if (hay) throw new Error('apareció una pestaña Telegram');
  });
  await B('material complementario en Estudio', async function () {
    await page.evaluate(function () { navigate('estudio'); });
    await sleep(2200);
    const n = await page.$$eval('.badge.tg', function (a) { return a.length; });
    if (!n) throw new Error('sin badges de aportes en Estudio');
  });
  await shot('1-estudio-aportes', true);
  await B('aportes dentro de la especialidad (Cardiología)', async function () {
    await page.evaluate(function () { navigate('sec|6'); });
    await sleep(2000);
    const n = await page.$$eval('[data-tg]', function (a) { return a.length; });
    if (!n) throw new Error('la especialidad no muestra aportes');
  });
  await shot('2-seccion-aportes', true);
  await B('chip de filtro Aportes', async function () {
    const hay = await page.$$eval('[data-secfiltro]', function (a) { return a.length; });
    if (!hay) throw new Error('sin chips de filtro');
    await page.$$eval('[data-secfiltro="aportes"]', function (b) { b[0].click(); });
    await sleep(1500);
    const visibles = await page.$$eval('#content .tg-row', function (rows) { return rows.filter(function (r) { return r.offsetParent !== null; }).length; });
    if (!visibles) throw new Error('el filtro no deja aportes visibles');
  });
  await B('abrir aporte: el contenido se ve DENTRO de la plataforma (sin salidas)', async function () {
    await page.$$eval('[data-tg]', function (b) { b[0].click(); });
    await sleep(2600);
    const info = await page.evaluate(function () {
      const txt = (document.querySelector('#content') || {}).innerText || '';
      const anchors = [].slice.call(document.querySelectorAll('#content a[href]'));
      return {
        visor: !!document.querySelector('.visor-hero'),
        migas: (document.querySelector('.visor-migas') || {}).innerText || '',
        // el PDF se dibuja con el visor de la plataforma (pdf.js) o, si no hay copia local, tarjeta compacta
        inlinePdf: !!document.querySelector('[data-tgpdf-wrap]') && !!document.querySelector('.pdf-canvas'),
        tarjeta: !!document.querySelector('.visor-doc-card'),
        nombre: ((document.querySelector('.pdf-name, .vd-archivo') || {}).innerText || '').trim(),
        sinWidget: !document.querySelector('[data-tgwidget]'),
        sinSalidas: anchors.filter(function (a) { return /^https?:/i.test(a.getAttribute('href') || '') || a.getAttribute('target') === '_blank'; }).length,
        telegram: /abrir[^\n]{0,20}telegram|descargar en telegram|abrir fuente original/i.test(txt),
      };
    });
    if (!info.visor) throw new Error('no se abrió el visor del aporte');
    if (!info.inlinePdf && !info.tarjeta) throw new Error('el aporte no se muestra dentro de la plataforma');
    if (!/\.(pdf|pptx?|docx?|xlsx?|epub)/i.test(info.nombre)) throw new Error('nombre de archivo sin extensión: ' + info.nombre);
    if (!info.sinWidget) throw new Error('documento con widget oficial de Telegram');
    if (info.sinSalidas !== 0) throw new Error('hay ' + info.sinSalidas + ' enlaces que sacan de la plataforma');
    if (info.telegram) throw new Error('la ficha sigue invitando a salir a Telegram');
    console.log('   visor PDF embebido:', info.inlinePdf, '· migas:', info.migas.replace(/\s+/g, ' ').slice(0, 58), '· archivo:', info.nombre.slice(0, 40));
  });
  await shot('4-widget');
  await B('marcar revisado y persistir', async function () {
    await page.$eval('[data-tgvisto]', function (b) { b.click(); });
    await sleep(1400);
    const prog = JSON.parse(await page.evaluate(function () { return localStorage.getItem('eunacom_web_v1'); }));
    if (!prog.tg || !Object.keys(prog.tg).length) throw new Error('no se guardó el aporte revisado');
  });
  await B('buscador global incluye aportes', async function () {
    const hits = await page.evaluate(function () { return (typeof searchHits === 'function') ? searchHits('Mensaje', 20).length : 0; });
    if (!hits) throw new Error('Fuse no indexó los aportes');
  });
  await B('móvil sin desbordes con aportes', async function () {
    await page.setViewport({ width: 390, height: 844 });
    await page.evaluate(function () { navigate('estudio'); });
    await sleep(2000);
    const ov = await page.evaluate(function () { return document.documentElement.scrollWidth - document.documentElement.clientWidth; });
    if (ov > 2) throw new Error('overflow móvil ' + ov + 'px');
  });
  await shot('5-movil', true);
  console.log('ERRORES: ' + errors.length);
  errors.slice(0, 12).forEach(function (e) { console.log('  ' + e); });
  console.log('404s: ' + bad404.length);
  bad404.slice(0, 8).forEach(function (e) { console.log('  ' + e); });
  await browser.close(); srv.close();
  process.exit(errors.length ? 1 : 0);
});