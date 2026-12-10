#!/usr/bin/env node
// CAPA 3 · Volcado completo de residuales (ítems sin tema V3) para revisión directa y overrides
// Salida: data/residuales_v3.txt  (agrupado y numerado)  +  data/residuales_v3.json
const fs = require('fs');
const path = require('path');
const BASE = path.join(__dirname, '..');
const R = function (p, def) { try { return JSON.parse(fs.readFileSync(path.join(BASE, p), 'utf8')); } catch (e) { return def; } };
const tg = R('data/telegram_eunacom2026.json', { recursos: [] });
const cuest = R('eunacom_web/assets/data/cuestionarios.json', { cuestionarios: [] });

const tgGen = tg.recursos.filter(function (r) { return !r.seccionId; });
const cuestGen = cuest.cuestionarios.filter(function (c) { return !c.seccion || c.seccion === 'general'; });

// agrupa por "familia" = primeras palabras significativas del nombre, para leer más rápido
function familia(n) {
  return String(n || '').toLowerCase().replace(/^\d+[.\s-]*/, '').replace(/[^a-záéíóúñ ]/g, ' ').trim().split(/\s+/).slice(0, 2).join(' ');
}
const porFamilia = {};
tgGen.forEach(function (r) { const f = familia(r.nombreArchivo || r.titulo); (porFamilia[f] = porFamilia[f] || []).push(r); });

const out = [];
out.push('RESIDUALES · aportes de Telegram sin especialidad V3: ' + tgGen.length);
out.push('agrupados en ' + Object.keys(porFamilia).length + ' familias temáticas');
out.push('');
Object.keys(porFamilia).sort(function (a, b) { return porFamilia[b].length - porFamilia[a].length; }).forEach(function (f) {
  out.push('── ' + f + '  (' + porFamilia[f].length + ')');
  porFamilia[f].slice(0, 4).forEach(function (r) { out.push('     ' + String(r.nombreArchivo || r.titulo).slice(0, 84)); });
});
out.push('');
out.push('RESIDUALES · cuestionarios sin especialidad: ' + cuestGen.length);
cuestGen.forEach(function (c) { out.push('   ' + c.nombre + '  [' + c.nPreguntas + ' preguntas]'); });

fs.writeFileSync(path.join(BASE, 'data', 'residuales_v3.txt'), out.join('\n'));
fs.writeFileSync(path.join(BASE, 'data', 'residuales_v3.json'),
  JSON.stringify({ tg: tgGen.map(function (r) { return { id: r.id, nombre: r.nombreArchivo || r.titulo }; }), cuest: cuestGen.map(function (c) { return { id: c.id, nombre: c.nombre }; }) }, null, 1));
console.log('familias:', Object.keys(porFamilia).length, '| residuales tg:', tgGen.length, '| cuestionarios:', cuestGen.length);
console.log('OK -> data/residuales_v3.txt (' + out.length + ' líneas) + data/residuales_v3.json');
