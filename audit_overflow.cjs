// Identifica elementos que se desbordan en móvil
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
srv.listen(8895, async function () {
  const browser = await puppeteer.launch({ headless: 'new', executablePath: CHROME, args: ['--no-first-run'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844 });
  await page.goto('http://localhost:8895/eunacom_web/index.html', { waitUntil: 'networkidle2', timeout: 60000 });
  await new Promise(function (r) { setTimeout(r, 2500); });
  await page.evaluate(function () {
    // simula progreso para que aparezcan todas las tarjetas del inicio
    PROG.tema = PROG.tema || {};
    var s = (DATA.secciones || [])[0];
    if (s) { var t = s.capitulos[0].temas[0]; PROG.tema[temaKey(s, s.capitulos[0], t)] = { leido: 1, fav: 1 }; }
    save(); render();
  });
  await new Promise(function (r) { setTimeout(r, 1500); });
  // también se mide la vista de resultados de búsqueda (contenido largo)
  await page.evaluate(function () { state.q = 'insuficiencia'; render(); });
  await new Promise(function (r) { setTimeout(r, 1600); });
  const info = await page.evaluate(function () {
    const W = window.innerWidth, out = [];
    Array.from(document.querySelectorAll('#content *')).forEach(function (el) {
      const b = el.getBoundingClientRect();
      if (b.width > W + 2 && b.height > 0) {
        let cadena = '', p = el;
        for (let i = 0; i < 4 && p; i++) { cadena += ' < ' + p.tagName + '.' + String(p.className || '').split(' ').slice(0, 2).join('.'); p = p.parentElement; }
        out.push({ tag: el.tagName + '.' + String(el.className || '').split(' ').slice(0, 2).join('.'), w: Math.round(b.width), hijos: el.children.length, texto: (el.textContent || '').slice(0, 40), cadena: cadena });
      }
    });
    return { W: W, items: out.slice(0, 12) };
  });
  console.log('viewport', info.W);
  info.items.forEach(function (i) { console.log('  ' + i.tag + ' w=' + i.w + ' hijos=' + i.hijos + ' «' + i.texto + '»' + i.cadena); });
  await browser.close(); srv.close();
  process.exit(0);
});