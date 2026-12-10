// Test de la Netlify Function telegram-pdf.js (sin red: se simula fetch).
//   · sin TELEGRAM_BOT_TOKEN  → 500 JSON claro
//   · sin file_id             → 400 JSON
//   · OPTIONS                 → 204 + CORS
//   · happy path              → 200 application/pdf binario + CORS + caché
//   · getFile con file_id malo→ 400 JSON con el detalle de Telegram
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const os = require('os');

const origen = path.join(__dirname, '..', 'netlify', 'functions', 'telegram-pdf.js');
const tmp = path.join(os.tmpdir(), 'tgpdf-test-' + Date.now() + '.mjs');
fs.copyFileSync(origen, tmp);

let fallos = 0;
const ok = (c, m) => { console.log((c ? '  OK   ' : '  FALLA') + ' ' + m); if (!c) fallos++; };

(async function () {
  const handler = (await import(pathToFileURL(tmp).href)).default;
  const BASE = 'https://sitio.netlify.app/.netlify/functions/telegram-pdf';
  const PDF = Buffer.from('%PDF-1.7\n% prueba\n%%EOF');

  // 1 · sin token
  delete process.env.TELEGRAM_BOT_TOKEN;
  let r = await handler(new Request(BASE + '?file_id=ABC123'));
  let j = await r.json();
  ok(r.status === 500 && j.error === 'falta_telegram_bot_token', 'sin TELEGRAM_BOT_TOKEN → HTTP 500 · ' + j.error);
  ok(/Environment variables/i.test(j.detalle || ''), 'el mensaje explica dónde configurarla');

  // 2 · sin file_id
  r = await handler(new Request(BASE));
  j = await r.json();
  ok(r.status === 400 && j.error === 'falta_file_id', 'sin file_id → HTTP 400 · ' + j.error);

  // 3 · preflight CORS
  r = await handler(new Request(BASE, { method: 'OPTIONS' }));
  ok(r.status === 204 && r.headers.get('access-control-allow-origin') === '*', 'OPTIONS → 204 + Access-Control-Allow-Origin: *');

  // 4 · happy path con fetch simulado
  process.env.TELEGRAM_BOT_TOKEN = 'TOKEN-DE-PRUEBA';
  const llamadas = [];
  globalThis.fetch = async function (u, opt) {
    llamadas.push(String(u));
    if (/\/getFile\?/.test(u)) {
      return new Response(JSON.stringify({ ok: true, result: { file_path: 'documents/file_1.pdf' } }), { status: 200 });
    }
    if (/\/file\/botTOKEN-DE-PRUEBA\/documents\/file_1\.pdf$/.test(u)) {
      return new Response(PDF, { status: 200 });
    }
    return new Response('no encontrado', { status: 404 });
  };
  r = await handler(new Request(BASE + '?file_id=ABC123&name=' + encodeURIComponent('5. NEFROLOGIA CUESTIONARIOS Lia.pdf')));
  const buf = Buffer.from(await r.arrayBuffer());
  ok(r.status === 200, 'happy path → HTTP 200');
  ok(r.headers.get('content-type') === 'application/pdf', 'content-type: application/pdf');
  ok(r.headers.get('access-control-allow-origin') === '*', 'CORS abierto (Access-Control-Allow-Origin: *)');
  ok(/immutable/.test(r.headers.get('cache-control') || ''), 'cache-control de 1 año');
  ok(buf.equals(PDF), 'devuelve el binario idéntico (no base64) · ' + buf.length + ' bytes');
  ok(llamadas.length === 2 && /getFile\?file_id=ABC123/.test(llamadas[0]), 'primero getFile y luego la descarga');
  ok(/botTOKEN-DE-PRUEBA\/documents\/file_1\.pdf/.test(llamadas[1]), 'la descarga usa la ruta temporal de Telegram');
  ok(!llamadas.some((u) => /encodeURIComponent|undefined/.test(u)), 'no filtra tokens ni valores raros en la URL');

  // 5 · file_id inválido (Telegram 400)
  globalThis.fetch = async function () {
    return new Response(JSON.stringify({ ok: false, error_code: 400, description: 'Bad Request: invalid file_id' }), { status: 400 });
  };
  r = await handler(new Request(BASE + '?file_id=MALO'));
  j = await r.json();
  ok(r.status === 400 && j.error === 'getfile_fallo' && /invalid file_id/.test(j.detalle || ''), 'file_id inválido → 400 · ' + j.detalle);
  ok(/20 MB/.test(j.nota || ''), 'avisa del límite de 20 MB de la Bot API');

  // 6 · el token nunca aparece en la respuesta
  const txt = JSON.stringify(j);
  ok(!/TOKEN-DE-PRUEBA/.test(txt), 'el token no se filtra en la respuesta de error');

  fs.unlinkSync(tmp);
  console.log('\nRESULTADO: ' + (fallos === 0 ? '✔ la función proxy funciona y falla con mensajes claros' : '✗ ' + fallos + ' problemas'));
  process.exit(fallos ? 1 : 0);
})();
