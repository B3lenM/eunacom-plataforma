#!/usr/bin/env node
// Lista los aportes de Telegram con su clasificación V3 (para ajustar overrides)
const fs = require('fs');
const path = require('path');
const BASE = path.join(__dirname, '..');
const d = JSON.parse(fs.readFileSync(path.join(BASE, 'data/telegram_eunacom2026.json'), 'utf8'));
const rec = d.recursos || [];
console.log('══ APORTES DE TELEGRAM EN LA WEB ══');
console.log('total:', d.total, '· purga:', JSON.stringify(d.resumen.purga || {}).slice(0, 130));
console.log();
console.log('  #  archivo'.padEnd(58) + 'peso'.padEnd(10) + 'sección'.padEnd(17) + 'capítulo');
rec.forEach(function (r, i) {
  console.log('  ' + String(i + 1).padStart(2) + ' ' + String(r.nombreArchivo || r.titulo || '').slice(0, 55).padEnd(56) +
    String(r.peso || '').padEnd(10) + String(r.seccionNombre || '—').slice(0, 15).padEnd(17) +
    String(r.capituloNombre || '—').slice(0, 30));
});
const genera = rec.filter(function (r) { return !r.seccionId || r.seccionId === 'general'; });
console.log('\n  en «general/Material complementario»:', genera.length, 'de', rec.length);
console.log('  con capítulo asignado:', rec.filter(function (r) { return r.capituloId && r.capituloId !== 'complementario'; }).length);
const tipos = {};
rec.forEach(function (r) { const e = (String(r.nombreArchivo || '').toLowerCase().match(/\.([a-z0-9]{2,5})$/) || [])[1] || '?'; tipos[e] = (tipos[e] || 0) + 1; });
console.log('  extensiones:', JSON.stringify(tipos));
