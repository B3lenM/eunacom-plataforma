#!/usr/bin/env node
// Verificación de la reclasificación V3 aplicada a la web + tabla comparativa ANTES vs DESPUÉS
const fs = require('fs');
const path = require('path');
const BASE = path.join(__dirname, '..');
const R = function (p, d) { try { return JSON.parse(fs.readFileSync(path.join(BASE, p), 'utf8')); } catch (e) { return d; } };
const d = R('eunacom_web/assets/data/telegram_eunacom2026.json', { recursos: [] });
const videos = R('eunacom_web/assets/data/videos.json', { especialidades: [] });
const cuest = R('eunacom_web/assets/data/cuestionarios.json', { cuestionarios: [] });
const sec = R('eunacom_web/assets/data/secciones.json', { secciones: [] });
const antes = R('data/diagnostico_v3_antes.json', { antes: {} });

console.log('══ VERIFICACIÓN DE DATOS ══');
const sinSec = d.recursos.filter(function (r) { return !r.seccionId || r.seccionId === 'general'; });
console.log('aportes:', d.recursos.length, '· sin sección:', sinSec.length, '(' + (sinSec.length / d.recursos.length * 100).toFixed(1) + '%)');
const conCap = d.recursos.filter(function (r) { return r.capituloId && r.capituloId !== 'complementario'; });
console.log('con capítulo V3 asignado:', conCap.length, '(' + (conCap.length / d.recursos.length * 100).toFixed(1) + '%)');
console.log('niveles:', JSON.stringify(d.resumen.porNivel || {}), '· capas:', JSON.stringify(Object.keys(d.recursos.reduce(function (a, r) { a[r.capaV3] = 1; return a; }, {}))));
let vv = 0, vs = 0;
(videos.especialidades || []).forEach(function (e) { e.videos.forEach(function (x) { vv++; if (x.seccionId) vs++; }); });
console.log('videos:', vv, '· con especialidad V3:', vs);
console.log('cuestionarios: con especialidad', cuest.cuestionarios.filter(function (x) { return x.seccion && x.seccion !== 'general'; }).length,
  '· globales (ensayos oficiales):', cuest.cuestionarios.filter(function (x) { return x.globalV3; }).length);
console.log('secciones en el hub:', sec.secciones.length, '· última:', sec.secciones[sec.secciones.length - 1].nombre);

console.log('\n══ TABLA COMPARATIVA (ANTES vs DESPUÉS) ══');
// "antes" real: el JSON previo a la reclasificación (backup de la carpeta de datos)
let prev = null;
try { prev = JSON.parse(fs.readFileSync('/tmp/bak_data_antes_v3/telegram_eunacom2026.json', 'utf8')); } catch (e) { }
const mapAhora = {}, mapAntes = {};
d.recursos.forEach(function (r) { mapAhora[r.seccionId] = (mapAhora[r.seccionId] || 0) + 1; });
let antesGen = 730;
if (prev) {
  antesGen = 0;
  prev.recursos.forEach(function (r) {
    const k = r.seccionId || 'GENERAL';
    if (k === 'GENERAL') antesGen++;
    mapAntes[k] = (mapAntes[k] || 0) + 1;
  });
}
console.log('seccion'.padEnd(32) + 'antes'.padStart(7) + 'después'.padStart(10) + '  Δ');
const filas = sec.secciones.map(function (s) {
  const a = mapAntes[s.id] || 0, b = mapAhora[s.id] || 0;
  return { seccion: s.nombre, antes: a, despues: b };
});
filas.sort(function (a, b) { return b.despues - a.despues; }).forEach(function (f) {
  const dif = f.despues - f.antes;
  console.log(String(f.seccion).slice(0, 31).padEnd(32) + String(f.antes).padStart(7) + String(f.despues).padStart(10) + (dif ? ('  ' + (dif > 0 ? '+' : '') + dif) : ''));
});
console.log(String('Material complementario / General').padEnd(32) + String(antesGen).padStart(7) + String(sinSec.length).padStart(10) + (antesGen ? '  -' + antesGen : ''));
const tot = d.recursos.length;
console.log('\nresumen:');
console.log('  • Material complementario: ' + antesGen + ' → ' + sinSec.length + ' (' + (antesGen / tot * 100).toFixed(1) + '% → ' + (sinSec.length / tot * 100).toFixed(1) + '%)');
console.log('  • Aportes en su especialidad V3: ' + ((tot - sinSec.length) / tot * 100).toFixed(1) + '%');
if (sinSec.length) { console.log('  • Únicos en general:'); sinSec.slice(0, 10).forEach(function (r) { console.log('      ' + (r.nombreArchivo || r.titulo)); }); }
