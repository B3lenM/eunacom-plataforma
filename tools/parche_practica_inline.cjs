// Parche quirúrgico: reemplaza la interfaz vieja (lista con botones «bot�n por pregunta»)
// por el componente global de práctica con corrección directa inline.
const fs = require('fs');
const P = 'eunacom_web/assets/js/practica.js';
const src = fs.readFileSync(P, 'utf8');
const lines = src.split('\n');

// 1) localizar el bloque de practicaTab (desde el comentario hasta su cierre)
const ini = lines.findIndex(l => l.includes('lista de preguntas del tema'));
const fin = lines.findIndex((l, i) => i > ini && /^}$/.test(l) && lines[i - 1].includes("return h + '</div>';"));
if (ini < 0 || fin < 0) { console.error('No se localizó practicaTab'); process.exit(1); }

const nuevo = [
  '// Práctica del tema: preguntas COMPLETAS e interactivas con corrección directa inline.',
  '// Es el MISMO componente en todos los temas, capítulos y especialidades de la',
  '// plataforma (no existe ninguna lista previa con botones «bot�n por pregunta»).',
  'function practicaTab(temaId, filtro) {',
  '  var est = piEstado(temaId);',
  '  if (filtro) est.filtro = filtro;',
  "  state.practTabFiltro = est.filtro;",
  "  return '<div data-pi-root data-pi-tema=\"' + esc(temaId) + '\">' + practicaInline(temaId) + '</div>';",
  '}',
];
lines.splice(ini, fin - ini + 1, ...nuevo);
let out = lines.join('\n');

// 2) en el bloque destacado ya no hay relleno de otros temas/capítulos
out = out.replace(
  /\s*\(it\.nMismoCapitulo \?[\s\S]*?de la especialidad<\/span>' : ''\) \+/,
  ''
);
out = out.replace(
  /'Las marcadas <b>mismo capítulo<\/b> o <b>misma especialidad<\/b> complementan el tema cuando no hay 20 preguntas exactas\.<\/p><\/div>';/,
  "'Solo se muestran preguntas que corresponden realmente a este tema. Respondes y corriges ahí mismo, sin abrir otra pantalla.</p></div>';"
);
fs.writeFileSync(P, out);
console.log('practica.js parcheado · practicaTab inline · sin «bot�n por pregunta»');
console.log('restos de «bot�n por pregunta»:', (out.match(/bot�n por pregunta/g) || []).length);
