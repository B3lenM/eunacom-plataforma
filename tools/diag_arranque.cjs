// Diagnóstico de arranque de la app (errores JS + estado del shell)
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
srv.listen(8904, async function () {
  const browser = await puppeteer.launch({ headless: 'new', executablePath: CHROME, args: ['--no-first-run'] });
  const page = await browser.newPage();
  const errs = [];
  page.on('response', function (r) { if (r.status() >= 400) errs.push('404 ' + r.url().replace('http://localhost:8904', '')); });
  page.on('pageerror', function (e) { errs.push('PAGEERROR ' + e.message.slice(0, 220)); });
  page.on('console', function (m) { if (m.type() === 'error') errs.push('console ' + m.text().slice(0, 220)); });
  await page.goto('http://localhost:8904/eunacom_web/index.html', { waitUntil: 'networkidle2', timeout: 60000 });
  await new Promise(function (r) { setTimeout(r, 3500); });
  const st = await page.evaluate(function () {
    return {
      app: (document.querySelector('#app') || {}).innerHTML ? document.querySelector('#app').innerHTML.slice(0, 200) : '(vacío)',
      side: !!document.querySelector('.side'),
      nav: typeof window.navigate,
      secciones: (window.DATA && DATA.secciones) ? DATA.secciones.length : null,
      tg: (window.TGDATA && TGDATA.recursos) ? TGDATA.recursos.length : null,
    };
  });
  console.log('shell .side:', st.side, '| navigate:', st.nav, '| secciones:', st.secciones, '| aportes:', st.tg);
  console.log('#app:', st.app.replace(/\s+/g, ' ').slice(0, 160));
  console.log('ERRORES:', errs.length);
  errs.slice(0, 10).forEach(function (e) { console.log('  ! ' + e); });
  await browser.close();
  srv.close();
});
