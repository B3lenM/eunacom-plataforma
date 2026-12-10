// ════════════════════════════════════════════════════════════════════════════
//  Netlify Function · proxy de documentos de Telegram
//  GET /.netlify/functions/telegram-pdf?file_id=<FILE_ID>[&name=mi.pdf]
//
//  · El BOT_TOKEN vive SOLO en el servidor (process.env.TELEGRAM_BOT_TOKEN).
//  · 1) getFile  →  2) descarga el binario  →  3) lo devuelve como application/pdf
//    con Access-Control-Allow-Origin: * y caché de 1 año.
//
//  Requisito de Netlify → Site configuration → Environment variables:
//     TELEGRAM_BOT_TOKEN = <token de @BotFather>
//
//  ⚠ Límites REALES de la Bot API (por eso la app sirve los PDF desde
//    eunacom_web/assets/aportes/ y usa esta función solo como respaldo):
//     · getFile solo funciona con file_id obtenidos POR EL MISMO BOT
//       (los file_id de una sesión de usuario/Telethon NO sirven aquí), y
//     · el bot solo puede descargar archivos de hasta 20 MB.
// ════════════════════════════════════════════════════════════════════════════
const API = 'https://api.telegram.org';
const CACHE = 'public, max-age=31536000, immutable';

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, HEAD, OPTIONS',
  'access-control-allow-headers': 'content-type',
};

function json(estado, datos, extra) {
  return new Response(JSON.stringify(datos), {
    status: estado,
    headers: Object.assign({ 'content-type': 'application/json; charset=utf-8' }, CORS, extra || {}),
  });
}

export default async function handler(request) {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (request.method !== 'GET' && request.method !== 'HEAD') return json(405, { error: 'method_not_allowed', detalle: 'Usa GET.' });

  const url = new URL(request.url);
  const fileId = (url.searchParams.get('file_id') || '').trim();
  const nombre = (url.searchParams.get('name') || 'documento.pdf').replace(/[^\w.\-áéíóúñ ]/gi, '_');
  if (!fileId) {
    return json(400, {
      error: 'falta_file_id',
      detalle: 'Falta el parámetro file_id (el identificador que entrega la Bot API al recibir el documento).',
      ejemplo: '/.netlify/functions/telegram-pdf?file_id=BAACAgEAAxkBAA...&name=apunte.pdf',
    });
  }

  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    return json(500, {
      error: 'falta_telegram_bot_token',
      detalle: 'Configura TELEGRAM_BOT_TOKEN en Netlify → Site configuration → Environment variables y vuelve a desplegar.',
    });
  }

  // 1) getFile: la Bot API valida el archivo y entrega su ruta temporal
  let meta;
  try {
    const r = await fetch(API + '/bot' + token + '/getFile?file_id=' + encodeURIComponent(fileId));
    meta = await r.json().catch(function () { return {}; });
    if (!r.ok || !meta.ok || !meta.result || !meta.result.file_path) {
      const desc = (meta && meta.description) || ('HTTP ' + r.status);
      console.error('[telegram-pdf] getFile falló:', r.status, desc);
      return json(r.status === 400 ? 400 : 502, {
        error: 'getfile_fallo',
        http: r.status,
        detalle: desc,
        nota: 'Recuerda: el file_id debe provenir del MISMO bot y el archivo no puede superar 20 MB (límite de la Bot API).',
      });
    }
  } catch (e) {
    console.error('[telegram-pdf] error de red en getFile:', e && e.message);
    return json(502, { error: 'red_getfile', detalle: String((e && e.message) || e) });
  }

  // 2) descarga del binario (la URL temporal vive en api.telegram.org/file/bot<token>/<path>)
  const destino = API + '/file/bot' + token + '/' + meta.result.file_path;
  let buf;
  try {
    const r = await fetch(destino);
    if (!r.ok) {
      const t = await r.text().catch(function () { return ''; });
      console.error('[telegram-pdf] descarga falló:', r.status, t.slice(0, 200));
      return json(502, { error: 'descarga_fallo', http: r.status, detalle: t.slice(0, 200) });
    }
    buf = await r.arrayBuffer();
  } catch (e) {
    console.error('[telegram-pdf] error de red al descargar:', e && e.message);
    return json(502, { error: 'red_descarga', detalle: String((e && e.message) || e) });
  }

  // 3) se devuelve el PDF tal cual (binario, no base64)
  const esPdf = /\.pdf$/i.test(meta.result.file_path) || /\.pdf$/i.test(nombre);
  return new Response(request.method === 'HEAD' ? null : buf, {
    status: 200,
    headers: Object.assign({
      'content-type': esPdf ? 'application/pdf' : 'application/octet-stream',
      'content-length': String(buf.byteLength),
      'content-disposition': 'inline; filename="' + nombre + '"',
      'cache-control': CACHE,
      'x-telegram-file': meta.result.file_path,
    }, CORS),
  });
}
