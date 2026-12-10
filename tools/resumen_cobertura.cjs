#!/usr/bin/env node
// Resumen de cobertura por sección + integridad del mapeo de preguntas por clase
const fs = require('fs');
const path = require('path');
const BASE = path.join(__dirname, '..');
const R = function (p, d) { try { return JSON.parse(fs.readFileSync(path.join(BASE, p), 'utf8')); } catch (e) { return d; } };
const map = R('data/preguntas_por_tema.json', { temas: {} });
const cob = R('data/cobertura_preguntas_tema.json', { temas: [] });
const temas = Object.values(map.temas || {});

console.log('══ COBERTURA POR SECCIÓN (Sección → Capítulo → Tema) ══');
const porSec = {};
temas.forEach(function (t) {
  const s = porSec[t.seccion] = porSec[t.seccion] || { temas: 0, preg: 0, propias: 0, cap: 0, esp: 0, ok: 0 };
  s.temas++; s.preg += t.nPreguntas; s.propias += t.nPropias;
  s.cap += t.nMismoCapitulo; s.esp += t.nMismaEspecialidad;
  if (t.nPreguntas >= 20) s.ok++;
});
console.log('  sección'.padEnd(26) + 'temas  ≥20   preguntas  propias  mismoCap  mismaEsp');
Object.keys(porSec).sort(function (a, b) { return porSec[b].preg - porSec[a].preg; }).forEach(function (k) {
  const s = porSec[k];
  console.log('  ' + String(k).padEnd(24) + String(s.temas).padStart(5) + String(s.ok).padStart(5) +
    String(s.preg).padStart(11) + String(s.propias).padStart(9) + String(s.cap).padStart(10) + String(s.esp).padStart(10));
});
console.log('  ' + 'TOTAL'.padEnd(24) + String(map.totalTemas).padStart(5) +
  String(temas.filter(function (t) { return t.nPreguntas >= 20; }).length).padStart(5) +
  String(map.totalPreguntasAsignadas).padStart(11) +
  String(temas.reduce(function (n, t) { return n + t.nPropias; }, 0)).padStart(9) +
  String(temas.reduce(function (n, t) { return n + t.nMismoCapitulo; }, 0)).padStart(10) +
  String(temas.reduce(function (n, t) { return n + t.nMismaEspecialidad; }, 0)).padStart(10));

console.log('\n  distribución de preguntas por tema:');
const dist = {};
temas.forEach(function (t) { const k = t.nPreguntas; dist[k] = (dist[k] || 0) + 1; });
Object.keys(dist).sort(function (a, b) { return a - b; }).forEach(function (k) {
  if (dist[k] > 3 || +k >= 20) console.log('    ' + String(k).padStart(3) + ' preguntas → ' + dist[k] + ' temas');
});
console.log('\n  inventario:', JSON.stringify(R('data/inventario_pool.json', {}).totalUnicas), 'preguntas únicas en el pool');
console.log('  resultado:', JSON.stringify(map.cobertura), '· niveles:', JSON.stringify(cob.resumen));
