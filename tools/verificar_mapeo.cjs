#!/usr/bin/env node
// Verificación del mapeo de preguntas por clase (Paso 1+2) y del pool de Forms
const fs = require('fs');
const path = require('path');
const BASE = path.join(__dirname, '..');
const R = function (p, d) { try { return JSON.parse(fs.readFileSync(path.join(BASE, p), 'utf8')); } catch (e) { return d; } };

const inv = R('data/inventario_pool.json', {});
const cob = R('data/cobertura_preguntas_tema.json', {});
const map = R('data/preguntas_por_tema.json', { temas: {} });
const gf = R('data/cuestionarios_gforms.json', { meta: {}, cuestionarios: [] });

console.log('══ INVENTARIO (Paso 1) ══');
console.log('  pool bruto:', inv.totalBruto, '· únicas (dedupe 85%):', inv.totalUnicas,
  '· con clave:', inv.conClave, '· con explicación:', inv.conExplicacion);
console.log('  por origen (únicas):', JSON.stringify(inv.porTipoUnicas));
console.log('  Google Forms: formularios', gf.meta.totalFormularios, '· preguntas', gf.meta.totalPreguntas,
  '· con clave', gf.meta.conClave, '· requieren acceso', gf.meta.requierenAcceso);

console.log('\n══ MAPEO (Paso 2) ══');
console.log('  temas/unidades:', map.totalTemas, '· preguntas asignadas:', map.totalPreguntasAsignadas);
console.log('  cobertura:', JSON.stringify(map.cobertura));

const temas = Object.values(map.temas || {});
const conVideo = temas.filter(function (t) { return (t.videos || []).length; }).length;
let totalP = 0, propias = 0, mismo = 0, sinClave = 0, conExpl = 0, conImg = 0, malas = 0;
const origenes = {};
temas.forEach(function (t) {
  (t.preguntas || []).forEach(function (p) {
    totalP++;
    if (p.mismoCapitulo) mismo++; else propias++;
    if (!p.correcta) sinClave++;
    if ((p.explicacion || '').length > 40) conExpl++;
    if (p.tieneImagen) conImg++;
    if (!p.enunciado || (p.alternativas || []).length < 2) malas++;
    origenes[p.tipoOrigen] = (origenes[p.tipoOrigen] || 0) + 1;
  });
});
console.log('  unidades con video asociado:', conVideo, 'de', temas.length);
console.log('  preguntas en el mapa:', totalP, '· propias del tema:', propias, '· mismo capítulo:', mismo);
console.log('  con clave:', totalP - sinClave, '(' + ((totalP - sinClave) / totalP * 100).toFixed(0) + '%)',
  '· con explicación:', conExpl, '(' + (conExpl / totalP * 100).toFixed(0) + '%)', '· con imagen:', conImg);
console.log('  preguntas malformadas (sin enunciado o <2 alternativas):', malas);
console.log('  por origen:', JSON.stringify(origenes));

const ok = temas.filter(function (t) { return t.nPreguntas >= 20; });
const ej = ok.slice().sort(function (a, b) { return b.nPropias - a.nPropias; })[0] || temas[0];
console.log('\n  Ejemplo de tema completo →', ej.titulo, '|', ej.seccionNombre, '>', ej.capituloNombre);
console.log('    videos:', (ej.videos || []).join(', ') || '(sin video)');
console.log('    preguntas:', ej.nPreguntas, '· propias:', ej.nPropias, '· mismo capítulo:', ej.nMismoCapitulo);
const p1 = ej.preguntas[0];
console.log('    P1 [' + p1.tipoOrigen + ' · ' + p1.origen + '] mismoCapitulo=' + p1.mismoCapitulo + ' clave=' + p1.correcta);
console.log('    ' + String(p1.enunciado).slice(0, 110));
console.log('    1) ' + p1.alternativas[0].texto.slice(0, 70) + ' … (' + p1.alternativas.length + ' alternativas)');

console.log('\n  Temas por debajo de 20 (honesto, sin relleno):');
(cob.temas || []).filter(function (t) { return t.n < 20; }).slice(0, 12).forEach(function (t) {
  console.log('    ' + String(t.titulo).slice(0, 34).padEnd(36) + String(t.capitulo).slice(0, 22).padEnd(24) +
    String(t.n).padStart(3) + ' preg · faltan ' + t.faltan);
});
module.exports = {};
