// Verificación de integridad del banco EUNACOM interactivo
const fs = require('fs');
const path = require('path');
const d = JSON.parse(fs.readFileSync('eunacom_web/assets/data/cuestionarios.json', 'utf8'));
const meta = d.meta.especialidades;
const dir = 'eunacom_web/assets/data/banco';
const ids = new Set(), alts = {}, sinMeta = new Set();
let dup = 0, conExp = 0, conAlt = 0, total = 0;
fs.readdirSync(dir).forEach(function (f) {
  const b = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
  b.preguntas.forEach(function (q) {
    total++;
    if (ids.has(q.id)) dup++;
    ids.add(q.id);
    alts[q.alternativas.length] = (alts[q.alternativas.length] || 0) + 1;
    if (q.explicacion) conExp++;
    if (Object.keys(q.explicaciones || {}).length > 1) conAlt++;
    if (!meta[q.especialidad]) sinMeta.add(q.especialidad);
  });
});
const pdfIds = new Set();
d.cuestionarios.forEach(function (c) { c.preguntas.forEach(function (q) { pdfIds.add(q.id); }); });
let comun = 0;
ids.forEach(function (i) { if (pdfIds.has(i)) comun++; });
console.log('preguntas del banco:', total, '| ids únicos:', ids.size, '| ids duplicados:', dup);
console.log('alternativas por pregunta:', JSON.stringify(alts));
console.log('con explicación de la correcta:', conExp, '| con explicación por alternativa:', conAlt);
console.log('especialidades sin nombre en meta:', Array.from(sinMeta).join(', ') || 'ninguna');
console.log('ids en común con los cuestionarios de PDF:', comun);
console.log('catálogo:', d.cuestionarios.length, 'cuestionarios +', d.banco.totalBloques, 'bloques ·',
  d.meta.totalPreguntas + d.banco.totalPreguntas, 'preguntas');
