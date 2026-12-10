// Verificación E2E del visor de aportes PDF de Telegram (sin depender del login):
//  · un PDF real de assets/aportes/ se pinta con pdf.js (páginas > 0 y canvas con ancho)
//  · una ruta inexistente muestra la tarjeta de respaldo + console.error con el HTTP exacto
//  · un .zip/office muestra la tarjeta de descarga (no intenta previsualizarlo)
const path = require('path');
const http = require('http');
const fs = require('fs');
const puppeteer = require('puppeteer-core');
const CHROME = '/Users/belenmurillo/.cache/puppeteer/chrome/mac_arm-152.0.7977.42/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const ROOT = path.join(__dirname, '..', 'eunacom_web');
const PORT = 8961;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.pdf': 'application/pdf', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
const srv = http.createServer(function (req, res) {
  let u = decodeURIComponent(req.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html';
  fs.readFile(path.join(ROOT, u), function (e, b) {
    if (e) { res.writeHead(404); return res.end('nf'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream' }); res.end(b);
  });
});
let fallos = 0;
const ok = (c, m) => { console.log((c ? '  OK   ' : '  FALLA') + ' ' + m); if (!c) fallos++; };

srv.listen(PORT, async function () {
  const browser = await puppeteer.launch({ headless: 'new', executablePath: CHROME, args: ['--no-first-run'] });
  const page = await browser.newPage();
  const consola = [];
  page.on('console', (m) => { if (m.type() === 'error') consola.push(m.text().slice(0, 240)); });
  await page.goto('http://localhost:' + PORT + '/index.html', { waitUntil: 'networkidle2', timeout: 60000 });
  await new Promise((r) => setTimeout(r, 4000));

  const t = await page.evaluate(function () {
    var v = document.createElement('div');
    v.setAttribute('data-tgpdf-wrap', '1');
    v.innerHTML = '<div data-tgpdf-msg>Cargando…</div><div class="pdf-canvas-wrap" id="pcwrap" style="width:900px">' +
      '<canvas id="pcanvas" class="pdf-canvas"></canvas></div>' +
      '<span data-tgpdf-page>1</span><span data-tgpdf-total>?</span><span data-tgpdf-zoom>100%</span>';
    document.body.appendChild(v);
    return { pdfjs: typeof window.pdfjsLib, tgFormato: typeof window.tgFormato, tgCargarPdfInline: typeof window.tgCargarPdfInline };
  });
  console.log('── entorno ──');
  ok(t.pdfjs === 'object', 'pdf.js cargado (cdnjs)');
  ok(t.tgFormato === 'function' && t.tgCargarPdfInline === 'function', 'funciones del visor de aportes disponibles');

  console.log('\n── 1 · PDF de Telegram (5. NEFROLOGIA CUESTIONARIOS Lia.pdf) ──');
  await page.evaluate(function () {
    tgCargarPdfInline({ id: 'test-nefro', rutaLocal: 'assets/aportes/838__5._NEFROLOGIA_CUESTIONARIOS_Lia.pdf',
      titulo: '5. NEFROLOGIA CUESTIONARIOS Lia.pdf', nombreArchivo: '5. NEFROLOGIA CUESTIONARIOS Lia.pdf', postId: '3549072784/838', peso: '3.53 MB' });
  });
  await new Promise((r) => setTimeout(r, 9000));
  const v1 = await page.evaluate(function () {
    var c = document.querySelector('#pcanvas'), tot = document.querySelector('[data-tgpdf-total]');
    var msg = document.querySelector('[data-tgpdf-msg]');
    return {
      numPages: (window.PDF_STATE && PDF_STATE.numPages) || 0,
      ancho: c ? c.width : 0,
      total: tot ? tot.textContent : '',
      tarjetaError: !!document.querySelector('[data-tgpdf-wrap] .pract-empty'),
      msgOculta: msg ? msg.style.display : '',
    };
  });
  ok(v1.numPages > 1, 'pdf.js leyó el documento · páginas: ' + v1.numPages);
  ok(v1.ancho > 200, 'canvas renderizado · ancho: ' + v1.ancho + 'px');
  ok(v1.total === String(v1.numPages), 'el contador «/ total» muestra las páginas (' + v1.total + ')');
  ok(!v1.tarjetaError, 'sin tarjeta de error');
  ok(v1.msgOculta === 'none', 'el mensaje «Cargando…» se ocultó al pintar');

  console.log('\n── 2 · ruta inexistente (simula el 404 de Netlify) ──');
  consola.length = 0;
  await page.evaluate(function () {
    document.querySelector('[data-tgpdf-wrap]').innerHTML = '<div data-tgpdf-msg>x</div><div id="pcwrap" style="width:900px"><canvas id="pcanvas" class="pdf-canvas"></canvas></div>';
    tgCargarPdfInline({ id: 'test-malo', rutaLocal: 'assets/aportes/no_existe_404.pdf', titulo: 'No existe', postId: '3549072784/1' });
  });
  await new Promise((r) => setTimeout(r, 2500));
  const v2 = await page.evaluate(function () {
    var card = document.querySelector('[data-tgpdf-wrap] .pract-empty');
    return {
      tarjeta: !!card, txt: card ? card.innerText.replace(/\s+/g, ' ').slice(0, 130) : '',
      nuevaPestana: !!document.querySelector('[data-tgpdf-wrap] a[target="_blank"]'),
      descarga: !!document.querySelector('[data-tgpdf-wrap] a[download]'),
      telegram: !!Array.prototype.slice.call(document.querySelectorAll('[data-tgpdf-wrap] a')).filter(function (a) { return /t\.me\/c\//.test(a.href); }).length,
    };
  });
  ok(v2.tarjeta, 'aparece la tarjeta de respaldo («' + v2.txt + '»)');
  ok(/HTTP 404/.test(v2.txt), 'la tarjeta indica el código HTTP exacto');
  ok(v2.nuevaPestana && v2.descarga, 'botones «Abrir PDF en nueva pestaña» y «Descargar»');
  ok(v2.telegram, 'botón «Ver el mensaje en Telegram» (t.me/c/…)');
  const errTg = consola.filter((c) => /telegram-pdf/.test(c))[0] || '';
  ok(/\[telegram-pdf\] HTTP 404/.test(errTg), 'console.error con el HTTP exacto: «' + errTg.slice(0, 110) + '»');
  ok(/\.gitignore|no se publicó|deploy/i.test(errTg), 'el mensaje orienta a la causa (deploy/gitignore)');

  console.log('\n── 3 · ZIP/office: tarjeta de descarga ──');
  const v3 = await page.evaluate(function () {
    var zip = { id: 'z', rutaLocal: 'assets/aportes/123__Pruebas_preparacion_EUNACOM_2016.zip', nombreArchivo: 'Pruebas.zip', titulo: 'Pruebas preparación EUNACOM 2016.zip', peso: '48.4 MB', postId: '3549072784/123' };
    var pptx = { id: 'p', rutaLocal: 'assets/aportes/175__Hemato-Oncologia...pptx', nombreArchivo: 'H.pptx', titulo: 'Hemato' };
    var h1 = tgCuerpo(zip), h2 = tgCuerpo(pptx);
    return {
      noTexto: tgFormato(zip) !== 'texto',
      zipDescarga: /Descargar/.test(h1) && !/<canvas/.test(h1),
      pptxDescarga: /Descargar/.test(h2),
      telegram: /t\.me\/c\//.test(h1),
    };
  });
  ok(v3.noTexto, 'el .zip ya no se trata como «texto» (antes intentaba mostrar 48 MB de binario)');
  ok(v3.zipDescarga && v3.pptxDescarga, 'ZIP y PPTX muestran tarjeta de descarga (sin intentar previsualizar)');
  ok(v3.telegram, 'la tarjeta de descarga incluye el enlace al mensaje de Telegram');

  console.log('\nRESULTADO: ' + (fallos === 0 ? '✔ los PDF de Telegram se abren inline y hay respaldo claro si faltan' : '✗ ' + fallos + ' problemas'));
  await browser.close(); srv.close();
  process.exit(fallos ? 1 : 0);
});
