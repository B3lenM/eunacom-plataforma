#!/usr/bin/env node
// Verifica la calidad del mapeo: ¿cuántas preguntas son realmente del tema y cuáles son relleno?
const fs = require('fs');
const path = require('path');
const BASE = path.join(__dirname, '..');
const idx = JSON.parse(fs.readFileSync(path.join(BASE, 'data/preguntas_por_tema.json'), 'utf8'));
const temas = idx.temas || {};
const td = temas['t-diabetes-1'];
console.log('══ CALIDAD DEL MAPEO ══');
console.log('temas:', Object.keys(temas).length, '· preguntas asignadas:', idx.totalPreguntasAsignadas, '· cobertura:', JSON.stringify(idx.cobertura));
if (td) {
  console.log('\n· t-diabetes-1 «' + td.titulo + '» → ' + td.nPreguntas + ' preguntas (propias ' + td.nPropias +
    ', mismo capítulo ' + td.nMismoCapitulo + ', misma especialidad ' + td.nMismaEspecialidad + ')');
  const falsas = ['polihidroamnios', 'hipofisiario', 'alfafetoproteina', 'anticonceptiv', 'pielonefritis', 'meningococc'];
  (td.preguntas || []).forEach(function (q, i) {
    const e = String(q.enunciado || '').replace(/\s+/g, ' ');
    const mala = falsas.filter(function (f) { return e.toLowerCase().indexOf(f) >= 0; });
    console.log('   ' + String(i + 1).padStart(2) + ' | mc:' + (q.mismoCapitulo ? 1 : 0) + ' me:' + (q.mismaEspecialidad ? 1 : 0) +
      ' sim:' + String(q.similitud).padEnd(5) + ' | ' + e.slice(0, 62) + (mala.length ? '   ⚠ FUERA DE TEMA (' + mala.join(',') + ')' : ''));
  });
}
// cuántos temas quedan con < 20 y cómo se reparte el tipo de preguntas
let menos20 = 0, propios = 0, tot = 0;
Object.keys(temas).forEach(function (k) {
  const t = temas[k];
  tot += t.nPreguntas; propios += t.nPropias;
  if (t.nPreguntas < 20) menos20++;
});
console.log('\n· temas con menos de 20 preguntas:', menos20, 'de', Object.keys(temas).length);
console.log('· proporción de preguntas propias del tema:', Math.round(propios / Math.max(tot, 1) * 100) + '%');
