#!/usr/bin/env node
// diag_prod.cjs · diagnóstico de solo lectura de un despliegue (Netlify + Firebase)
// Uso:  node tools/diag_prod.cjs https://tu-sitio.netlify.app
// Comprueba: portada, sw, cabeceras de seguridad, Function de contenido cerrada sin sesión (401)
// y que el proyecto Firebase configurado sea el esperado.
const BASE = String(process.argv[2] || '').replace(/\/+$/, '');
if (!/^https?:\/\//.test(BASE)) {
  console.error('Uso: node tools/diag_prod.cjs https://tu-sitio.netlify.app');
  process.exit(2);
}
const PROYECTO = process.env.FIREBASE_PROJECT_ID || 'eunacom-plataforma';
let fallos = 0;
function ok(nombre, cond, detalle) {
  console.log((cond ? 'OK  ' : 'FAIL') + ' ' + nombre + (detalle ? '  · ' + detalle : ''));
  if (!cond) fallos++;
}
async function pedir(ruta, opts) {
  try {
    const r = await fetch(BASE + ruta, Object.assign({ redirect: 'manual' }, opts || {}));
    const txt = (opts && opts.texto === false) ? '' : await r.text();
    return { status: r.status, txt: txt, h: r.headers };
  } catch (e) {
    return { status: 0, txt: '', h: new Headers(), error: String((e && e.message) || e) };
  }
}
(async function () {
  console.log('Diagnóstico de', BASE, '\n');
  const home = await pedir('/');
  const titulo = (home.txt.match(/<title>([^<]*)<\/title>/i) || [])[1] || '';
  ok('portada responde 200', home.status === 200, home.status ? ('HTTP ' + home.status) : home.error);
  ok('portada tiene <title>', /EUNACOM/i.test(titulo), titulo.slice(0, 60));
  ok('cabecera X-Frame-Options: DENY', String(home.h.get('x-frame-options') || '').toUpperCase() === 'DENY', String(home.h.get('x-frame-options') || '—'));
  ok('cabecera X-Content-Type-Options: nosniff', /nosniff/i.test(String(home.h.get('x-content-type-options') || '')), String(home.h.get('x-content-type-options') || '—'));

  const sw = await pedir('/sw.js');
  ok('service worker servido (200)', sw.status === 200, 'HTTP ' + sw.status);

  const cfg = await pedir('/assets/js/firebase-config.js');
  ok('firebase-config.js publicado', cfg.status === 200, 'HTTP ' + cfg.status);
  const m = cfg.txt.match(/projectId:\s*'([^']+)'/);
  ok('proyecto Firebase = ' + PROYECTO, !!m && m[1] === PROYECTO, m ? m[1] : 'no encontrado');

  const data = await pedir('/assets/data/cuestionarios.json');
  ok('datos SIN sesión → 401 (Function activa)', data.status === 401, 'HTTP ' + data.status);

  const fn = await pedir('/.netlify/functions/content?path=assets/data/cuestionarios.json');
  ok('Function content SIN token → 401', fn.status === 401, 'HTTP ' + fn.status +
    (fn.status === 500 ? ' (¿falta FIREBASE_PROJECT_ID en Netlify?)' : ''));

  const fnMala = await pedir('/.netlify/functions/content?path=' + encodeURIComponent('../.env'));
  ok('Function content ruta inválida → 400/401', fnMala.status === 400 || fnMala.status === 401, 'HTTP ' + fnMala.status);

  console.log('\n' + (fallos ? ('✗ ' + fallos + ' comprobación(es) fallaron') : '✓ todo OK'));
  process.exit(fallos ? 1 : 0);
})().catch(function (e) { console.error('error:', e && e.message || e); process.exit(1); });
