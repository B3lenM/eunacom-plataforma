#!/usr/bin/env node
// CAPA 3 · Análisis de residuales: palabras más frecuentes que aún no matchean el diccionario
const fs = require('fs');
const path = require('path');
const BASE = path.join(__dirname, '..');
const recl = JSON.parse(fs.readFileSync(path.join(BASE, 'data', 'reclasificacion_v3.json'), 'utf8'));
const tg = JSON.parse(fs.readFileSync(path.join(BASE, 'data', 'telegram_eunacom2026.json'), 'utf8'));
const videos = JSON.parse(fs.readFileSync(path.join(BASE, 'eunacom_web/assets/data/videos.json'), 'utf8'));

const STOP = new Set('the and with for from part general other clinical basic introduction approach overview quiz pdf mp4 notes lecture slides slidebook ii iii iv de la el los las una para con del sus su al mas tipo tipos caso casos tema capitulo modulo'.split(' '));
function words(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/^\s*\d+[.\-\s]+/, '').replace(/[^a-z ]+/g, ' ').split(/\s+/)
    .filter(function (w) { return w.length > 3 && !STOP.has(w); });
}
function top(lista, campo) {
  const c = {};
  lista.forEach(function (x) { words(x[campo]).forEach(function (w) { c[w] = (c[w] || 0) + 1; }); });
  return Object.keys(c).sort(function (a, b) { return c[b] - c[a]; }).slice(0, 45).map(function (w) { return w + ':' + c[w]; });
}
const resTG = recl.residuales.tg.filter(function (r) { return r.capa === 'residual'; });
const porId = {}; tg.recursos.forEach(function (r) { porId[r.id] = r; });
const nombresTG = resTG.map(function (r) { return { nombre: r.nombre }; });
const resVid = recl.residuales.videos.filter(function (r) { return r.capa === 'residual'; });
const vidNombres = resVid.map(function (r) { return { nombre: r.nombre }; });
console.log('RESIDUALES TG (residual):', resTG.length);
console.log('  palabras más frecuentes que faltan en el diccionario:');
console.log('   ', top(nombresTG, 'nombre').join(' '));
console.log('\nRESIDUALES VIDEOS:', resVid.length);
console.log('   ', top(vidNombres, 'nombre').join(' '));
console.log('\n  muestra de nombres TG residuales:');
nombresTG.slice(0, 26).forEach(function (x) { console.log('    ', x.nombre.slice(0, 84)); });
console.log('\n  muestra de nombres de videos residuales:');
vidNombres.slice(0, 18).forEach(function (x) { console.log('    ', String(x.nombre).slice(0, 84)); });
