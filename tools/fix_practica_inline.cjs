// Reparación y refinamiento de practica_inline.js (orden de funciones + clave efectiva).
const fs = require('fs');
const P = 'eunacom_web/assets/js/practica_inline.js';
let L = fs.readFileSync(P, 'utf8').split('\n');

const iA = L.findIndex(l => l.startsWith('function piExplicacion(q, resp) {'));
const iB = L.findIndex(l => l.includes('panel completo de práctica de un tema'));
const iC = L.findIndex(l => l.includes('var buena = String(q.correcta).toUpperCase();'));
const iD = L.findIndex((l, i) => i > iC && /^}$/.test(l));
if ([iA, iB, iC, iD].some(x => x < 0)) { console.error('marcadores no encontrados', [iA, iB, iC, iD]); process.exit(1); }

const piExplicacion = [
  'function piExplicacion(q, resp) {',
  '  var clave = piClaveDe(q);',
  '  if (!clave) {',
  '    if (resp && resp.letra) {',
  "      return '<div class=\"pi-exp-box pi-exp-warn\"><b>Tu clave:</b> ' + esc(String(resp.letra).toUpperCase()) +",
  "        ' <button class=\"btn mini soft\" data-pi-clavemode=\"' + esc(q.id) + '\">cambiar</button>' +",
  "        '<div class=\"sub\" style=\"margin-top:6px\">Quedó guardada en tu progreso para practicar este tema.</div></div>';",
  '    }',
  "    return '<div class=\"pi-exp-box pi-exp-warn\">Elige la alternativa que consideres correcta para guardarla como clave de esta pregunta.</div>';",
  '  }',
  "  if (!resp || !resp.letra) return '';",
  '  var buena = String(clave).toUpperCase();',
  '  var bien = resp.letra === clave;',
  "  var h = '<div class=\"pi-exp-box ' + (bien ? 'pi-exp-ok' : 'pi-exp-bad') + '\">' +",
  "    '<b>' + (bien ? '✓ Correcta' : '✗ Incorrecta · la correcta es ' + buena) + '</b>';",
  "  if (q.explicacion) h += '<div class=\"pi-exp-txt\">' + (typeof fmtExp === 'function' ? fmtExp(q.explicacion) : esc(q.explicacion)) + '</div>';",
  "  return h + '</div>';",
  '}',
];

L.splice(iC, iD - iC + 1);                       // fuera la cola colgante de piExplicacion
L.splice(iA, iB - iA, ...piExplicacion);         // cabecera rota → función completa
let out = L.join('\n');

out = out.replace(
  '// ── panel completo de práctica de un tema (reemplaza la lista con botones «bot�n por pregunta») ──',
  '// ── panel completo de práctica de un tema (preguntas interactivas, sin lista previa) ──'
);
out = out.replace(
  "function practicaInline(temaId) {\n  var pack = piPack(temaId);",
  "function practicaInline(temaId) {\n  piAplicarClaves();\n  var pack = piPack(temaId);"
);
// clave efectiva en piResponder
out = out.replace(
  "  var ya = p.resp[q.id];\n  if (!piEnExamen() && ya && ya.letra && q.correcta) return;      // ya corregida\n  var correcta = q.correcta;",
  "  var ya = p.resp[q.id];\n  var correcta = piClaveDe(q);\n  if (!piEnExamen() && ya && ya.letra && correcta) return;      // ya corregida"
);
// clave efectiva en piPintarCorreccion
out = out.replace(
  "  var examen = piEnExamen();\n  Array.prototype.forEach.call(cont.querySelectorAll('.pi-alt'), function (b) {",
  "  var examen = piEnExamen(), clave = piClaveDe(q);\n  Array.prototype.forEach.call(cont.querySelectorAll('.pi-alt'), function (b) {"
);
out = out.replace(
  "    if (!examen && q.correcta) {\n      if (l === q.correcta) b.classList.add('pi-ok');",
  "    if (!examen && clave) {\n      if (l === clave) b.classList.add('pi-ok');"
);
// rama de autoevaluación (sin clave)
out = out.replace(
  "    if (!q.correcta) {                             // autoevaluación: se guarda la clave elegida",
  "    if (!piClaveDe(q)) {                           // autoevaluación: se guarda la clave elegida"
);
out = out.replace(
  "      pr.claves = pr.claves || {}; pr.claves[q.id] = d.piOpt;\n      save();\n      piPintarCorreccion({ id: q.id, correcta: d.piOpt, temaId: q.temaId, explicacion: '' }, d.piOpt);",
  "      pr.claves[q.id] = d.piOpt; q.correcta = d.piOpt;\n      save();\n      piPintarCorreccion(q, d.piOpt);"
);
// selector de la delegación: incluye redefinir clave
out = out.replace(
  "'[data-pi-opt],[data-pi-tach],[data-pi-flag],[data-pi-filtro],[data-pi-modo],[data-pi-todo],[data-pi-corregir],[data-pi-limpiar]'",
  "'[data-pi-opt],[data-pi-tach],[data-pi-flag],[data-pi-filtro],[data-pi-modo],[data-pi-todo],[data-pi-corregir],[data-pi-limpiar],[data-pi-clavemode]'"
);
out = out.replace(
  "  if (d.piTach) {                                  // activa/desactiva el tachado en esa pregunta",
  "  if (d.piClavemode) {                             // redefinir la clave de una pregunta sin clave\n    var c4 = piProg(), q4 = piBuscar(d.piClavemode);\n    delete c4.claves[d.piClavemode];\n    delete c4.resp[d.piClavemode];\n    if (q4) q4.correcta = null;\n    save(); piPintarCorreccion(q4, '');\n    piRepintar(piTemaActivo());\n    return;\n  }\n  if (d.piTach) {                                  // activa/desactiva el tachado en esa pregunta"
);
// helper de clave efectiva + reaplicación al pack
out = out.replace(
  "// la clave autoevaluada se recupera al pintar (define la clave como «correcta»)\nfunction piClaveGuardada(qid) {\n  var p = piProg();\n  return (p.claves && p.claves[qid]) || (p.resp[qid] && p.resp[qid].ok === null ? p.resp[qid].letra : null);\n}",
  "// clave efectiva: la oficial del pack o la definida por el usuario (autoevaluación)\nfunction piClaveDe(q) {\n  var c = piProg();\n  return q.correcta || (c.claves && c.claves[q.id]) || null;\n}\n// al pintar se reaplican al pack las claves definidas por el usuario\nfunction piAplicarClaves() {\n  var c = piProg(), packs = DATA.practica || {};\n  Object.keys(packs).forEach(function (k) {\n    (packs[k].preguntas || []).forEach(function (q) {\n      if (!q.correcta && c.claves && c.claves[q.id]) q.correcta = c.claves[q.id];\n    });\n  });\n}"
);

fs.writeFileSync(P, out);
console.log('practica_inline.js reparado y refinado');
console.log('restos «bot�n por pregunta»:', (out.match(/bot�n por pregunta/g) || []).length);
console.log('usos de piClaveDe:', (out.match(/piClaveDe\(/g) || []).length, '· piClaveGuardada:', (out.match(/piClaveGuardada/g) || []).length);
