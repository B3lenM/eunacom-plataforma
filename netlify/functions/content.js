// ══════════════════════════════════════════════════════════════
// content.js · Netlify Function que sirve los JSON de assets/data/ SOLO con
// un ID token válido de Firebase (alumnas y admin tienen sesión Firebase).
//   GET /.netlify/functions/content?path=assets/data/<archivo>.json
//   Authorization: Bearer <idToken>
// Sin token válido → 401. Nunca expone contenido sin sesión.
// ══════════════════════════════════════════════════════════════
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PROYECTO = process.env.FIREBASE_PROJECT_ID || 'eunacom-plataforma';
const CERTS_URL = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
let certsCache = { at: 0, map: null };
let _fetch = (...a) => fetch(...a);        // inyectable en pruebas

function b64url(txt) { return Buffer.from(String(txt).replace(/-/g, '+').replace(/_/g, '/'), 'base64'); }
function decodificar(jwt) {
  const p = String(jwt || '').split('.');
  if (p.length !== 3) return null;
  try {
    const head = JSON.parse(b64url(p[0]).toString('utf8'));
    const pay = JSON.parse(b64url(p[1]).toString('utf8'));
    return { head, pay, firmado: p[0] + '.' + p[1], firma: b64url(p[2]) };
  } catch (e) { return null; }
}
function validarRuta(rel) {
  let r = String(rel || '').trim();
  if (!/^assets\/data\/[A-Za-z0-9_\-./]+\.json$/.test(r)) return null;
  if (r.indexOf('..') >= 0 || r.indexOf('//') >= 0) return null;
  return r;
}
async function traerCerts() {
  const ahora = Date.now();
  if (certsCache.map && ahora - certsCache.at < 6 * 3600 * 1000) return certsCache.map;
  const r = await _fetch(CERTS_URL);
  if (!r.ok) throw new Error('no se pudieron leer los certificados de Google');
  const map = await r.json();
  certsCache = { at: ahora, map };
  return map;
}
// verificación pura con una clave pública (certificado X.509 PEM de Google) — testeable
function verificarConClave(jwt, clavePem, ahoraMs) {
  const d = decodificar(jwt);
  if (!d) return null;
  const now = Math.floor((ahoraMs || Date.now()) / 1000);
  const p = d.pay || {};
  if (p.aud !== PROYECTO) return null;
  if (p.iss !== 'https://securetoken.google.com/' + PROYECTO) return null;
  if (!p.sub || typeof p.sub !== 'string') return null;
  if (typeof p.exp !== 'number' || p.exp <= now) return null;
  if (typeof p.iat !== 'number' || p.iat > now + 60) return null;
  try {
    const key = crypto.createPublicKey(clavePem);
    const ok = crypto.verify('RSA-SHA256', Buffer.from(d.firmado), key, d.firma);
    if (!ok) return null;
    return p;                    // token válido → payload (uid, email si lo hay…)
  } catch (e) { return null; }
}
async function verificarToken(jwt) {
  const d = decodificar(jwt);
  if (!d || !d.head || d.head.alg !== 'RS256' || !d.head.kid) return null;
  let map;
  try { map = await traerCerts(); for (const k in map) { if (k === d.head.kid) { const ok = verificarConClave(jwt, map[k]); if (ok) return ok; } } } catch (e) { }
  return null;
}
function leerArchivo(rel) {
  const bases = [
    path.join(process.cwd(), 'eunacom_web', rel),
    path.join(__dirname, '..', '..', 'eunacom_web', rel),
    path.join(__dirname, '..', '..', 'eunacom_web', 'assets', 'data', path.basename(rel))
  ];
  for (const f of bases) { try { if (fs.existsSync(f)) return fs.readFileSync(f, 'utf8'); } catch (e) { } }
  return null;
}
function json(status, obj) { return { statusCode: status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'private, max-age=0, must-revalidate', 'X-Content-Type-Options': 'nosniff' }, body: JSON.stringify(obj) }; }

exports.handler = async function (event) {
  if (event.httpMethod && event.httpMethod !== 'GET' && event.httpMethod !== 'HEAD') return json(405, { error: 'method_not_allowed' });
  const q = (event.queryStringParameters || {});
  const rel = validarRuta(q.path);
  if (!rel) return json(400, { error: 'ruta_invalida' });
  const h = event.headers || {};
  const auth = h.authorization || h.Authorization || '';
  const m = /^Bearer\s+(.+)$/i.exec(auth || '');
  if (!m) return json(401, { error: 'unauthorized', detalle: 'falta token' });
  const pay = await verificarToken(m[1]);
  if (!pay) return json(401, { error: 'unauthorized', detalle: 'token inválido o vencido' });
  const body = leerArchivo(rel);
  if (body === null) return json(404, { error: 'no_encontrado' });
  return {
    statusCode: 200,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'private, max-age=0, must-revalidate', 'X-Content-Type-Options': 'nosniff' },
    body: body
  };
};

// superficie para pruebas unitarias
exports._test = {
  validarRuta, decodificar, verificarConClave, PROYECTO,
  setFetch: function (f) { _fetch = f; }, limpiarCerts: function () { certsCache = { at: 0, map: null }; }
};
