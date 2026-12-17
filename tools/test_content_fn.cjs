// Test unitario · Netlify Function content.js (protección de assets/data con ID token Firebase)
const crypto = require('crypto');
const fn = require('../netlify/functions/content.js');
const T = fn._test;
let ok = 0, fail = 0;
function chk(n, c, e) { if (c) { ok++; console.log('OK  ' + n); } else { fail++; console.log('FAIL ' + n + (e ? ' :: ' + e : '')); } }

const kp = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const priv = kp.privateKey;
const pubPem = kp.publicKey.export({ type: 'spki', format: 'pem' });
function b64u(b) { return Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function firmar(payload, kid) {
  const head = b64u(JSON.stringify({ alg: 'RS256', kid: kid || 'test' }));
  const body = b64u(JSON.stringify(payload));
  const sig = crypto.sign('RSA-SHA256', Buffer.from(head + '.' + body), priv);
  return head + '.' + body + '.' + b64u(sig);
}
const now = Math.floor(Date.now() / 1000);
const base = { aud: T.PROYECTO, iss: 'https://securetoken.google.com/' + T.PROYECTO, sub: 'uid-123', iat: now - 10, exp: now + 3600, auth_time: now - 10 };

// 1) validación de ruta
chk('ruta válida', !!T.validarRuta('assets/data/cuestionarios.json'));
chk('ruta anidada válida', !!T.validarRuta('assets/data/banco/banco-cardio-p1.json'));
chk('rechaza traversal', T.validarRuta('assets/data/../secret.json') === null || T.validarRuta('assets/data/../../x.json') === null);
chk('rechaza no-json', T.validarRuta('assets/data/logo.png') === null);
chk('rechaza fuera de assets/data', T.validarRuta('assets/js/core.js') === null);

// 2) verificación de firma / claims
const jwt = firmar(base);
const v = T.verificarConClave(jwt, pubPem, Date.now());
chk('token válido → payload', v && v.sub === 'uid-123');
chk('payload manipulado → null', (function () {
  const p = jwt.split('.'); const tampered = p[0] + '.' + b64u(JSON.stringify(Object.assign({}, base, { sub: 'otro' }))) + '.' + p[2];
  return T.verificarConClave(tampered, pubPem, Date.now()) === null;
})());
chk('vencido → null', T.verificarConClave(firmar(Object.assign({}, base, { exp: now - 5 })), pubPem, Date.now()) === null);
chk('aud incorrecto → null', T.verificarConClave(firmar(Object.assign({}, base, { aud: 'otro-proyecto' })), pubPem, Date.now()) === null);
chk('iss incorrecto → null', T.verificarConClave(firmar(Object.assign({}, base, { iss: 'https://evil.example/x' })), pubPem, Date.now()) === null);
chk('sin sub → null', T.verificarConClave(firmar(Object.assign({}, base, { sub: '' })), pubPem, Date.now()) === null);
chk('otra clave → null', (function () {
  const k2 = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }).publicKey.export({ type: 'spki', format: 'pem' });
  return T.verificarConClave(firmar(base), k2, Date.now()) === null;
})());

// 3) handler
(async function () {
  T.limpiarCerts(); T.setFetch(async function () { return { ok: false }; });
  let r = await fn.handler({ httpMethod: 'GET', queryStringParameters: { path: 'assets/data/examen_config.json' }, headers: {} });
  chk('sin token → 401', r.statusCode === 401, r.statusCode);
  r = await fn.handler({ httpMethod: 'GET', queryStringParameters: { path: 'assets/data/examen_config.json' }, headers: { authorization: 'Bearer abc.def.ghi' } });
  chk('token inválido → 401', r.statusCode === 401, r.statusCode);
  r = await fn.handler({ httpMethod: 'GET', queryStringParameters: { path: 'assets/data/../x.json' }, headers: { authorization: 'Bearer ' + jwt } });
  chk('ruta inválida → 400', r.statusCode === 400, r.statusCode);
  r = await fn.handler({ httpMethod: 'POST', queryStringParameters: { path: 'assets/data/examen_config.json' }, headers: {} });
  chk('método no permitido → 405', r.statusCode === 405, r.statusCode);

  // con certificados simulados (nuestra clave) → 200
  T.limpiarCerts();
  T.setFetch(async function () { return { ok: true, json: async function () { return { test: pubPem }; } }; });
  r = await fn.handler({ httpMethod: 'GET', queryStringParameters: { path: 'assets/data/examen_config.json' }, headers: { authorization: 'Bearer ' + jwt } });
  chk('token válido → 200 JSON', r.statusCode === 200 && /"aprobacion"/.test(r.body || ''), r.statusCode);
  chk('cabecera no-store/private', /private/.test((r.headers || {})['Cache-Control'] || ''));
  r = await fn.handler({ httpMethod: 'GET', queryStringParameters: { path: 'assets/data/no_existe_xyz.json' }, headers: { authorization: 'Bearer ' + jwt } });
  chk('archivo inexistente → 404', r.statusCode === 404, r.statusCode);

  console.log('\n' + ok + ' OK · ' + fail + ' FAIL');
  process.exit(fail ? 1 : 0);
})();
