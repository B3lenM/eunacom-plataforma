// Diagnóstico: qué error de consola aparece en la vista de tema (PDF embebido) y en la práctica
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
srv.listen(8921, async function () {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
  const page = await browser.newPage();
  const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  const describe = async function (a) {
    try {
      const j = await a.jsonValue();
      if (j && typeof j === 'object') {
        const g = async function (p) { const h = await a.getProperty(p); return h ? await h.jsonValue() : ''; };
        const out = [await g('name'), await g('message'), await g('stack')].filter(Boolean).join(' | ');
        return out || JSON.stringify(j);
      }
      return String(j);
    } catch (e) { return ''; }
  };
  page.on('console', async function (m) {
    if (m.type() !== 'error') return;
    const parts = [];
    for (const a of m.args()) parts.push(await describe(a));
    console.log('[console.error]', parts.join(' · ').slice(0, 300) || m.text());
  });
  page.on('pageerror', function (e) { console.log('[pageerror]', (e.message || e).slice(0, 300)); });
  page.on('response', function (r) { if (r.status() >= 400) console.log('[http ' + r.status() + ']', r.url().slice(-90)); });

  await page.goto('http://localhost:8921/eunacom_web/index.html', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(2500);
  console.log('· vista tema (PDF embebido)…');
  await page.evaluate(function () { navigate('tema|1|0|0'); });
  await sleep(6000);
  console.log('· pestaña Práctica…');
  await page.evaluate(function () {
    const b = [].slice.call(document.querySelectorAll('[data-tv]')).filter(function (x) { return /Práctica/.test(x.innerText || ''); })[0];
    if (b) b.click();
  });
  await sleep(3000);
  const btn = await page.$('[data-pract]');
  if (btn) { await btn.click(); await sleep(2500); }
  const inp = await page.$('#cfgN');
  if (inp) { await page.evaluate(function () { document.querySelector('#cfgN').value = '3'; }); }
  const go = await page.$('#cfgGo');
  if (go) { await go.click(); await sleep(3500); }
  await browser.close();
  srv.close();
  console.log('· diagnóstico terminado');
});
