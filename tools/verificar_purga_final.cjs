#!/usr/bin/env node
// Verificación final de la purga solicitada (famed · idioma · solo Files) + integridad del rediseño
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const BASE = path.join(__dirname, '..');
const R = function (p, d) { try { return JSON.parse(fs.readFileSync(path.join(BASE, p), 'utf8')); } catch (e) { return d; } };

console.log('══ VERIFICACIÓN FINAL DE LA PURGA ══');

// 1) «famed» en todo /data y en la copia de la web
let famData = '', famWeb = '';
try { famData = execSync('grep -ril famed data/ 2>/dev/null || true', { cwd: BASE }).toString().trim(); } catch (e) { }
try { famWeb = execSync('grep -ril famed eunacom_web/assets/data/ 2>/dev/null || true', { cwd: BASE }).toString().trim(); } catch (e) { }
console.log('1) «famed» en /data          :', famData ? famData.split('\n').length + ' archivo(s)\n' + famData : '0 resultados ✔');
console.log('   «famed» en la web         :', famWeb ? famWeb.split('\n').length + ' archivo(s)' : '0 resultados ✔');

// 2) estado del JSON
const d = R('data/telegram_eunacom2026.json', { recursos: [] });
const p = d.resumen.purga || {};
console.log('2) aportes en la web         :', d.total);
console.log('   purga aplicada            : marca bloqueada', p.marcaBloqueada, '· sin archivo real', p.sinArchivoReal,
  '· en inglés', p.enIngles, '· conservados', p.conservados);

// 3) los que quedan: ¿español y documentos reales?
const rec = d.recursos || [];
const EXT = /\.(pdf|docx?|pptx?|xlsx?|epub|mp4|mp3|zip|rar|csv|txt)$/i;
const todosArchivo = rec.every(function (r) { return EXT.test(r.nombreArchivo || ''); });
const todosDoc = rec.every(function (r) { return ['documento', 'video', 'audio', 'foto'].indexOf(r.tipo) >= 0; });
const conTildes = rec.filter(function (r) { return /[áéíóúñ¿¡]/i.test((r.titulo || '') + (r.nombreArchivo || '')); }).length;
console.log('3) los conservados son archivos reales:', todosArchivo, '· tipo válido:', todosDoc);
console.log('   con señales de español    :', conTildes, 'de', rec.length);

// 4) auditoría de descartados
const desc = R('data/telegram_descartados_purga.json', { enIngles: [], marcaBloqueada: [], sinArchivoReal: [] });
const ing = desc.enIngles.map(function (e) { return typeof e === 'string' ? e : e.nombre; });
const ext = {};
ing.forEach(function (n) { const m = String(n).toLowerCase().match(/\.([a-z0-9]{2,5})$/); ext[m ? m[1] : 'sin'] = (ext[m ? m[1] : 'sin'] || 0) + 1; });
console.log('4) descartados: marca', (desc.marcaBloqueada || []).length, '· sin archivo real', (desc.sinArchivoReal || []).length,
  '· en inglés', ing.length);
console.log('   extensiones descartadas   :', JSON.stringify(ext));
console.log('   descartados CON tildes (posibles falsos negativos):',
  ing.filter(function (n) { return /[áéíóúñ¿¡]/i.test(n); }).length);
console.log('   ejemplos (inglés, extensión conservada intacta):');
ing.slice(0, 5).forEach(function (n) { console.log('      ✗', n); });
console.log('\n5) integridad del rediseño:');
const tgjs = fs.readFileSync(path.join(BASE, 'eunacom_web/assets/js/telegram.js'), 'utf8');
const css = fs.readFileSync(path.join(BASE, 'eunacom_web/assets/css/app.css'), 'utf8');
console.log('   tgTarjetaDoc presente     :', /function tgTarjetaDoc/.test(tgjs));
console.log('   sin widget en documentos  :', /if \(!local\) return tgTarjetaDoc\(r\)/.test(tgjs));
console.log('   sin «Pantalla completa» en documentos:', !/Pantalla completa/.test(tgjs.split('function tgTarjetaDoc')[0] + tgjs.split('function tgTarjetaDoc')[1].split('function ')[0]));
console.log('   CSS de la tarjeta compacta:', /\.visor-doc-card/.test(css), '· acciones:', /\.vd-acciones/.test(css));
