#!/usr/bin/env node
// Auditoría previa a la purga: Famed / idioma / tipo de aporte
const fs = require('fs');
const path = require('path');
const BASE = path.join(__dirname, '..');
const d = JSON.parse(fs.readFileSync(path.join(BASE, 'data/telegram_eunacom2026.json'), 'utf8'));
const rec = d.recursos || [];

const EN_BLACK = /\b(treatment|quiz|review|chapter|management|diagnosis|guidelines?|questions?|summary|usmle|step\s?[123]|overview|approach|clinical|case|lecture|notes?|slides?|practice|update|board|boards|prep|test|disease|disorders?|syndromes?|drugs?|therapy|imaging|pathology|physiology|pharmacology|microbiology|immunology|anatomic|slideshow|full\s?size|handout|book|deck|cards?|speed|physiology|renal|cardiac|pulmonary)\b/i;
function esIngles(s) {
  const t = ' ' + String(s || '') + ' ';
  return EN_BLACK.test(t);
}
const famed = rec.filter(function (r) { return /famed/i.test(JSON.stringify(r)); });
const docs = rec.filter(function (r) { return r.tipo === 'documento'; });
const vids = rec.filter(function (r) { return r.tipo === 'video'; });
const conTexto = rec.filter(function (r) { return (r.texto || '').trim(); });
const ingles = rec.filter(function (r) { return esIngles((r.nombreArchivo || '') + ' ' + (r.titulo || '') + ' ' + (r.texto || '')); });
const espanol = rec.filter(function (r) { return !esIngles((r.nombreArchivo || '') + ' ' + (r.titulo || '') + ' ' + (r.texto || '')); });
const ext = {};
rec.forEach(function (r) {
  const m = String(r.nombreArchivo || r.titulo || '').toLowerCase().match(/\.([a-z0-9]{2,5})$/);
  ext[m ? m[1] : 'sin'] = (ext[m ? m[1] : 'sin'] || 0) + 1;
});

console.log('total aportes:', rec.length);
console.log('  por tipo:', JSON.stringify(rec.reduce(function (a, r) { a[r.tipo] = (a[r.tipo] || 0) + 1; return a; }, {})));
console.log('  extensiones:', JSON.stringify(ext));
console.log('  con texto/caption:', conTexto.length);
console.log();
console.log('  ⚠ FAMED:', famed.length);
famed.slice(0, 6).forEach(function (r) { console.log('     -', String(r.nombreArchivo || r.titulo).slice(0, 70), '| texto:', (r.texto || '').slice(0, 60)); });
console.log('  en inglés (según lista negra):', ingles.length, '(' + (ingles.length / rec.length * 100).toFixed(1) + '%)');
console.log('  en español (candidatos a conservar):', espanol.length);
console.log();
console.log('  muestra de los que quedarían (español):');
espanol.slice(0, 14).forEach(function (r) { console.log('     ·', String(r.nombreArchivo || r.titulo).slice(0, 74)); });
console.log('  muestra descartados (inglés):');
ingles.slice(0, 10).forEach(function (r) { console.log('     ·', String(r.nombreArchivo || r.titulo).slice(0, 74)); });
