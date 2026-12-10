#!/usr/bin/env node
// ¿Falta algún JSON de práctica? (si falta, la pestaña Práctica entra en bucle de re-render)
const fs = require('fs');
const path = require('path');
const BASE = path.join(__dirname, '..');
const idx = JSON.parse(fs.readFileSync(path.join(BASE, 'eunacom_web/assets/data/practica_index.json'), 'utf8'));
const dir = path.join(BASE, 'eunacom_web/assets/data');
const temas = idx.temas || [];
let faltan = [];
temas.forEach(function (x) {
  const rel = x.archivo || ('assets/data/practica/' + x.id + '.json');
  const p = path.join(BASE, 'eunacom_web', rel);
  if (!fs.existsSync(p)) faltan.push({ id: x.id, archivo: rel, n: x.nPreguntas });
});
console.log('temas en el índice:', temas.length);
console.log('archivos en practica/:', fs.readdirSync(path.join(dir, 'practica')).length);
console.log('archivos que FALTAN:', faltan.length);
faltan.slice(0, 12).forEach(function (f) { console.log('   ', f.id, '→', f.archivo, '(' + f.n + ' preguntas declaradas)'); });
const dia = temas.filter(function (x) { return /diabetes/i.test(x.id); });
console.log('temas de diabetes:', JSON.stringify(dia.slice(0, 6).map(function (x) { return { id: x.id, archivo: x.archivo, n: x.nPreguntas }; })));
['t-diabetes-1', 'diabetes-1', 'tipos-de-diabetes-1'].forEach(function (id) {
  const p1 = path.join(dir, 'practica', id + '.json');
  const p2 = path.join(dir, 'practica', 't' + id + '.json');
  console.log('   ', id, '→ existe:', fs.existsSync(p1) || fs.existsSync(p2));
});
// primer tema del índice y su archivo
console.log('primer tema del índice:', JSON.stringify(temas[0] && { id: temas[0].id, archivo: temas[0].archivo, n: temas[0].nPreguntas }));
const muestra = fs.readdirSync(path.join(dir, 'practica')).slice(0, 6);
console.log('archivos reales de ejemplo:', JSON.stringify(muestra));
