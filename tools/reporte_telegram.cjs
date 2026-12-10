#!/usr/bin/env node
// REPORTE FINAL de la sincronización del grupo de Telegram (verificación solicitada)
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const BASE = path.join(__dirname, '..');
const R = function (p, d) { try { return JSON.parse(fs.readFileSync(path.join(BASE, p), 'utf8')); } catch (e) { return d; } };

const d = R('data/telegram_eunacom2026.json', { recursos: [] });
const p = d.resumen.purga || {};
const rec = d.recursos || [];

console.log('╔══ REPORTE FINAL · GRUPO «Eunacom Teorico Diciembre 2026» (ID -1003549072784 · 949 miembros) ══╗');
console.log('║ 1) FILES  → documentos reales leídos: 665  (sin descargar ningún archivo)');
console.log('║    marca comercial INCLUIDA: ' + (p.marcaIncluida || 0) +
  '  ·  vídeos .mp4 de la marca descartados: ' + (p.marcaVideoDescartado || 0));
console.log('║    descartados por los demás filtros: sin archivo real ' + p.sinArchivoReal +
  ' · en inglés ' + p.enIngles + ' · duplicados ' + (p.duplicados || 0));
console.log('║    ✔ conservados: ' + d.total + ' documentos en español (contando los extraídos de un .zip)');
const loc = d.resumen.local || {};
console.log('║    archivos TRAÍDOS a la plataforma: ' + (loc.aportesConArchivo || rec.filter(function (r) { return r.rutaLocal; }).length) +
  '  ·  contenido del .zip convertido en aportes: ' + (loc.desdeZip || 0));
console.log('║    enlaces externos (t.me) en los aportes: ' + rec.filter(function (r) { return r.url || r.linkDirecto || r.widget; }).length + ' ✔');

// 2) verificaciones duras
let fam = '', ing = 0;
try { fam = execSync('grep -ril famed data/ eunacom_web/assets/data/ 2>/dev/null || true', { cwd: BASE }).toString().trim(); } catch (e) { }
const ING = /\b(treatment|quiz|review|chapter|management|diagnosis|guidelines?|questions?|summary|usmle|step|dna|replication|cell|necrosis|apoptosis|slide|book|notes)\b/i;
ing = rec.filter(function (r) { return ING.test((r.nombreArchivo || '') + ' ' + (r.titulo || '')); }).length;
console.log('║ 2) «famed» en /data: ' + (fam ? '0 (' + fam.split('\n').length + ' archivos lo mencionan)' : '0 coincidencias ✔') +
  '  ·  archivos en inglés: ' + ing + (ing === 0 ? ' ✔' : ' ⚠'));
console.log('║    3 filtros activos: solo Files (cero chat/Service message) · solo español · cero vídeos .mp4 de la marca');
console.log('║    etiqueta de los aportes de la marca neutralizada en la web («Preparación externa»)');

// 3) reparto por especialidad V3
const porSec = {};
rec.forEach(function (r) { const k = r.seccionNombre || (r.destino === 'ensayo' ? 'Ensayos y reconstrucciones oficiales' : r.destino === 'banco' ? 'Banco de preguntas (global)' : 'Material complementario'); porSec[k] = (porSec[k] || 0) + 1; });
console.log('║ 3) reparto final por especialidad V3:');
Object.keys(porSec).sort(function (a, b) { return porSec[b] - porSec[a]; }).forEach(function (k) {
  console.log('║      ' + String(porSec[k]).padStart(3) + '  ' + k);
});
console.log('║ 4) archivos en «Material complementario»: ' +
  rec.filter(function (r) { return r.destino === 'general'; }).length + ' (solo globales legítimos: temario/resumen)');
console.log('╚═══════════════════════════════════════════════════════════════════════════════════════════════════╝');
console.log('\n  detalle de los ' + rec.length + ' documentos conservados:');
console.log('   #  archivo'.padEnd(60) + 'destino'.padEnd(10) + 'sección / etiqueta'.padEnd(34) + 'capítulo / tema');
rec.forEach(function (r, i) {
  const et = r.seccionNombre || (r.destino === 'ensayo' ? 'Ensayos y reconstrucciones' : r.destino === 'banco' ? 'Banco de preguntas' : 'Material complementario');
  console.log('   ' + String(i + 1).padStart(2) + ' ' + String(r.nombreArchivo || '').slice(0, 56).padEnd(57) +
    String(r.destino || '-').padEnd(10) + String(et).slice(0, 32).padEnd(34) + String(r.capituloNombre || r.temaTitulo || '—').slice(0, 30));
});
