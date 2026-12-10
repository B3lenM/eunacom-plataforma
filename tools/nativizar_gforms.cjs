#!/usr/bin/env node
// ══════════════════════════════════════════════════════════════
// Nativiza los cuestionarios que venían de Google Forms:
//  - ELIMINA los formularios sin preguntas accesibles (11) y TODA url externa
//    (forms.gle, docs.google.com, …): cero redirecciones
//  - deja el contenido como cuestionario 100 % de la plataforma (mismo formato quiz)
//  - escribe data/, la copia de la web y el .js
// ══════════════════════════════════════════════════════════════
const fs = require('fs');
const path = require('path');
const BASE = path.join(__dirname, '..');
const P = path.join(BASE, 'data/cuestionarios_gforms.json');
const d = JSON.parse(fs.readFileSync(P, 'utf8'));

const LARGO = function (nombre) {
  let s = String(nombre || '');
  s = s.replace(/prueba diagn[oó]stica:\s*/i, '');
  s = s.replace(/l[ií]mite de tiempo:?[^,.]*/ig, '');
  s = s.replace(/\d+\s*intentos?[^,.]*/ig, '');
  s = s.replace(/\d+\s*minutos?[^,.]*/ig, '');
  s = s.replace(/aprobaci[oó]n[^,.]*/ig, '');
  s = s.replace(/pregunta\s*\d+\s*des[^,.]*/ig, '');
  s = s.replace(/\s*[,·]\s*(?=[,·])/g, ' ');
  s = s.replace(/\s{2,}/g, ' ').replace(/[\s,·-]+$/, '').trim();
  if (s.length > 74) s = s.slice(0, 71).replace(/[\s,·-]+$/, '') + '…';
  return s || 'Cuestionario';
};
const limpiaTexto = function (t) {
  return String(t || '')
    .replace(/https?:\/\/[^\s"'<>)]+/g, '')          // fuera cualquier url
    .replace(/\b(forms\.gle|docs\.google\.com|drive\.google\.com)\S*/gi, '')
    .replace(/\s{2,}/g, ' ').trim();
};

let quitados = 0, urlsLimpiadas = 0;
const antes = d.cuestionarios.length;
d.cuestionarios = d.cuestionarios.filter(function (c) {
  const ok = (c.preguntas || []).length > 0;
  if (!ok) quitados++;
  return ok;
}).map(function (c) {
  // 1) fuera campos de enlace (y cualquier clave que huela a url)
  Object.keys(c).forEach(function (k) { if (/link|url/i.test(k)) { delete c[k]; urlsLimpiadas++; } });
  // 2) nombre e identidad sin rastro de Google Forms
  c.nombre = LARGO(c.nombre);
  c.grupo = 'nativo';
  c.grupoNombre = 'Cuestionarios nativos';
  c.origen = 'Cuestionario nativo de la plataforma';
  delete c.soloEnlace;
  delete c.requiereAcceso;
  // 3) ningún texto con urls dentro (enunciados, explicaciones, alternativas)
  (c.preguntas || []).forEach(function (q) {
    q.enunciado = limpiaTexto(q.enunciado);
    if (q.explicacion) q.explicacion = limpiaTexto(q.explicacion);
    (q.alternativas || []).forEach(function (a) { a.texto = limpiaTexto(a.texto); });
  });
  return c;
});
d.fuente = 'Contenido nativo de la plataforma';
d.meta = {
  totalCuestionarios: d.cuestionarios.length,
  totalPreguntas: d.cuestionarios.reduce(function (a, c) { return a + (c.preguntas || []).length; }, 0),
  conClave: d.cuestionarios.reduce(function (a, c) {
    return a + (c.preguntas || []).filter(function (q) { return q.correcta || q.clave; }).length;
  }, 0),
  porSeccion: d.cuestionarios.reduce(function (o, c) { o[c.seccion] = (o[c.seccion] || 0) + 1; return o; }, {}),
  nativizado: true,
};
d.meta.pendientesDeClave = d.meta.totalPreguntas - d.meta.conClave;
d.meta.requierenAcceso = 0;
if (d.mapaUrls) d.mapaUrls = {};                    // sin mapa de urls: nada que resolver fuera

const txt = JSON.stringify(d, null, 1);
fs.writeFileSync(P, txt);
fs.writeFileSync(path.join(BASE, 'eunacom_web/assets/data/cuestionarios_gforms.json'), txt);
fs.writeFileSync(path.join(BASE, 'eunacom_web/assets/data/cuestionarios_gforms.js'),
  'window.GFORMS_DATA = ' + JSON.stringify(d) + ';');

console.log('══ GOOGLE FORMS → CUESTIONARIOS NATIVOS ══');
console.log('formularios:', antes, '→', d.cuestionarios.length, '(eliminados sin preguntas:', quitados + ')');
console.log('campos de enlace borrados:', urlsLimpiadas);
console.log('preguntas:', d.meta.totalPreguntas, '· con clave:', d.meta.conClave, '· autoevaluables:', d.meta.pendientesDeClave);
console.log('por sección:', JSON.stringify(d.meta.porSeccion));
const sobra = JSON.stringify(d).match(/https?:\/\/|forms\.gle|docs\.google\.com/g);
console.log('urls restantes en el archivo:', sobra ? sobra.length : 0, '(debe ser 0)');
