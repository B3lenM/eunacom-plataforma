// Diagnóstico: ¿se carga practica_inline.js en la página?
const path = require('path'); const http = require('http'); const fs = require('fs');
const puppeteer = require('puppeteer-core');
const CHROME = '/Users/belenmurillo/.cache/puppeteer/chrome/mac_arm-152.0.7977.42/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const ROOT = path.join(__dirname, '..', 'eunacom_web');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css' };
const srv = http.createServer(function (req, res) {
  let u = decodeURIComponent(req.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html';
  fs.readFile(path.join(ROOT, u), function (e, b) {
    if (e) { res.writeHead(404); return res.end('nf'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream' }); res.end(b);
  });
});
srv.listen(8919, async function () {
  const browser = await puppeteer.launch({ headless: 'new', executablePath: CHROME, args: ['--no-first-run'] });
  const page = await browser.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message.slice(0, 200)));
  page.on('console', (m) => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text().slice(0, 200)); });
  page.on('requestfailed', (r) => errs.push('REQFAIL ' + r.url()));
  await page.goto('http://localhost:8919/index.html', { waitUntil: 'networkidle2', timeout: 60000 });
  await new Promise((r) => setTimeout(r, 3000));
  const v = await page.evaluate(async function () {
    const r = await fetch('assets/js/practica_inline.js');
    const buf = await r.arrayBuffer();
    const t = new TextDecoder('utf-8').decode(buf);
    let evalRes = 'OK';
    try { new Function(t); } catch (e) { evalRes = 'FAIL ' + e.message; }
    let evalRes2 = 'OK';
    try { window.__piProbe = new Function(t + '\nreturn { piPregunta: typeof piPregunta, practicaInline: typeof practicaInline, piAplicarClaves: typeof piAplicarClaves };')(); }
    catch (e) { evalRes2 = 'FAIL ' + e.message; }
    return {
      bytesUtf8: buf.byteLength,
      charset: document.characterSet,
      decl: (t.match(/^function /gm) || []).length,
      evalRes: evalRes,
      ultimo: t.slice(-160),
      probe: evalRes2,
    };
  });
  console.log(JSON.stringify(v, null, 1));
  console.log('errores:', errs.slice(0, 6));
  await browser.close(); srv.close();
});
