// Verificación E2E: la pestaña «Libro (PDF)» abre el PDF (pdf.js) sirviéndolo desde
// eunacom_web/assets/libro/ (la carpeta que se publica en Netlify) y, si algo falla,
// muestra el respaldo «Abrir PDF en nueva pestaña».
// Requiere AUTH_MODO_DEMO = true temporalmente (para entrar en modo demo).
const path = require('path');
const http = require('http');
const fs = require('fs');
const puppeteer = require('puppeteer-core');
const CHROME = '/Users/belenmurillo/.cache/puppeteer/chrome/mac_arm-152.0.7977.42/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const ROOT = path.join(__dirname, '..', 'eunacom_web');
const PORT = 8956;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.pdf': 'application/pdf', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
const srv = http.createServer(function (req, res) {
  let u = decodeURIComponent(req.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html';
  fs.readFile(path.join(ROOT, u), function (e, b) {
    if (e) { res.writeHead(404); return res.end('nf'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream' }); res.end(b);
  });
});
srv.listen(PORT, async function () {
  const browser = await puppeteer.launch({ headless: 'new', executablePath: CHROME, args: ['--no-first-run'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 980 });
  const errores = [], pdfs = [];
  page.on('pageerror', (e) => errores.push('PAGEERROR ' + e.message.slice(0, 150)));
  page.on('response', (r) => { if (/assets\/libro\/.*\.pdf$/i.test(r.url())) pdfs.push(r.status() + ' ' + decodeURIComponent(r.url().split('/assets/libro/libro_eunacom_v3/')[1] || '').slice(0, 60)); });
  const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

  await page.goto('http://localhost:' + PORT + '/index.html', { waitUntil: 'networkidle2', timeout: 60000 });
  await esperar(4000);

  // entrar en modo demo (solo funciona en local): solicitar acceso → aprobar → entrar con el código
  const click = (sel) => page.evaluate(function (s) { var el = document.querySelector(s); if (el) { el.click(); return true; } return false; }, sel);
  const setVals = (pares) => page.evaluate(function (ps) { ps.forEach(function (p) { var el = document.querySelector(p[0]); if (el) el.value = p[1]; }); }, pares);
  await click('#agTabSolicitud'); await esperar(600);
  await setVals([['#agNombreSol', 'QA PDF'], ['#agEmailSol', 'qa.pdf@eunacom.cl']]);
  await click('#agSubmitSol'); await esperar(1600);
  await page.evaluate(function () { window.abrirPanelAccesos(); }); await esperar(1800);
  await page.waitForSelector('[data-ap-ok]', { timeout: 10000 });
  await page.evaluate(function () { var b = document.querySelector('[data-ap-ok]'); if (b) b.click(); });
  await esperar(1800);
  await page.evaluate(function () { var b = document.querySelector('[data-ap-ok2]'); if (b) b.click(); });
  await esperar(1200);
  const codigo = await page.evaluate(function () { return window.AuthBackend.listarAutorizados().then((u) => u[u.length - 1].codigo); });
  await click('#apCerrar'); await esperar(500);
  await click('#agTabLogin'); await esperar(500);
  await setVals([['#agEmail', 'qa.pdf@eunacom.cl'], ['#agPass', codigo]]);
  await page.evaluate(function () {
    document.getElementById('agForm').dispatchEvent(new Event('submit', { cancelable: true }));
  });
  await esperar(4500);

  // 1 · raíz detectada
  const raiz = await page.evaluate(function () { return resolveLibroRoot().then(function (r) { return r; }); });
  console.log('raíz del libro detectada:', raiz);

  // 2 · pestaña «Libro (PDF)» del tema Tipos de Diabetes
  await page.evaluate(function () { navigate('tema|1|0|0|libro'); });
  await esperar(6000);
  const v = await page.evaluate(function () {
    const c = document.querySelector('#pcanvas') || document.querySelector('.pdf-canvas');
    const wrap = document.getElementById('temaPdfWrap');
    return {
      tabActiva: (state.temaView || ''),
      canvas: !!c,
      ancho: c ? c.width : 0,
      toolbar: !!document.querySelector('#pnext'),
      error: /No se pudo (abrir|previsualizar)/i.test((wrap || document.body).innerText || ''),
      descarga: !!document.querySelector('#temaPdfWrap a[download]'),
      numPages: (window.PDF_STATE && PDF_STATE.numPages) || 0,
    };
  });
  console.log('pestaña visible        :', v.tabActiva);
  console.log('pdf.js cargó páginas   :', v.numPages, '· canvas:', v.canvas ? 'sí (' + v.ancho + 'px)' : 'no');
  console.log('barra del visor        :', v.toolbar ? 'completa' : 'ausente');
  console.log('mensaje de error       :', v.error ? 'SÍ (FALLA)' : 'no');
  console.log('botón de descarga      :', v.descarga ? 'presente' : 'ausente');
  console.log('peticiones al PDF      :', pdfs.slice(0, 3).join(' | ') || '(ninguna)');

  // 3 · respaldo: con una ruta inexistente debe aparecer «Abrir PDF en nueva pestaña»
  await page.evaluate(function () { openPdfDirect('Modulo_9_No_Existe', 'Nada.pdf', 'Prueba de respaldo'); });
  await esperar(4000);
  const f = await page.evaluate(function () {
    const t = document.body.innerText || '';
    return {
      aviso: /No se pudo abrir este documento/i.test(t),
      boton: !!Array.prototype.slice.call(document.querySelectorAll('a')).filter(function (a) { return /Abrir PDF en nueva pestaña/i.test(a.innerText || ''); }).length,
      pestanaNueva: !!Array.prototype.slice.call(document.querySelectorAll('a[target="_blank"]')).length,
    };
  });
  console.log('respaldo con PDF roto  : aviso', f.aviso ? 'sí' : 'no', '· botón «Abrir PDF en nueva pestaña»', f.boton ? 'sí' : 'no', '· target=_blank', f.pestanaNueva ? 'sí' : 'no');

  const ok = !v.error && v.numPages > 0 && v.canvas && v.ancho > 0 && v.descarga && f.aviso && f.boton &&
    raiz.indexOf('assets/libro/libro_eunacom_v3/') === 0 && pdfs.some((x) => x.indexOf('200') === 0);
  console.log('\nRESULTADO:', ok ? '✔ la pestaña «Libro (PDF)» abre el PDF y hay respaldo visible' : '✗ revisar');
  if (errores.length) console.log('errores de página:', errores.slice(0, 4));
  await browser.close(); srv.close();
  process.exit(ok ? 0 : 1);
});
