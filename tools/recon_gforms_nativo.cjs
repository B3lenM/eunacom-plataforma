#!/usr/bin/env node
// Reconocimiento de los Google Forms convertidos: preguntas, claves y URLs externas presentes
const fs = require('fs');
const path = require('path');
const BASE = path.join(__dirname, '..');
const P = path.join(BASE, 'data/cuestionarios_gforms.json');
const d = JSON.parse(fs.readFileSync(P, 'utf8'));
console.log('claves top:', Object.keys(d).join(','));
console.log('meta:', JSON.stringify(d.meta || {}).slice(0, 300));
console.log('mapaUrls:', Object.keys(d.mapaUrls || {}).length, '· cuestionarios:', d.cuestionarios.length);
console.log();
let totP = 0, totK = 0;
d.cuestionarios.forEach(function (c, i) {
  const p = c.preguntas || [];
  const k = p.filter(function (q) { return q.correcta || q.clave; }).length;
  totP += p.length; totK += k;
  console.log(String(i + 1).padStart(2), String(c.nPreguntas !== undefined ? c.nPreguntas : p.length).padStart(3), 'preg ·',
    String(k).padStart(3), 'con clave ·', c.requiereAcceso ? 'requiere acceso' : 'abierto',
    '·', String(c.nombre || '').slice(0, 56));
});
console.log('\nTOTAL:', totP, 'preguntas ·', totK, 'con clave ·', (totP - totK), 'por autoevaluar');
console.log('\n── URLs externas presentes ──');
const urls = {};
JSON.stringify(d).replace(/https?:\/\/[^"\\ ]+/g, function (m) {
  const dom = m.replace(/^https?:\/\//, '').split('/')[0];
  urls[dom] = (urls[dom] || 0) + 1;
  return m;
});
Object.keys(urls).sort(function (a, b) { return urls[b] - urls[a]; }).forEach(function (k) { console.log('  ', String(urls[k]).padStart(4), k); });
console.log('\n── campos con link ──');
const campos = {};
d.cuestionarios.forEach(function (c) {
  Object.keys(c).forEach(function (k) { if (/link|url/i.test(k)) campos[k] = (campos[k] || 0) + 1; });
});
console.log('  ', JSON.stringify(campos));
const ej = d.cuestionarios[0];
console.log('\n── ejemplo de pregunta ──');
console.log('  ', JSON.stringify((ej.preguntas || [])[0] || {}).slice(0, 420));
