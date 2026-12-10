#!/usr/bin/env node
// Sanea títulos contaminados en data/cuestionarios_gforms.json (contexto JSON/XML crudo) sin re-descargar
const fs = require('fs');
const path = require('path');
const BASE = path.join(__dirname, '..');
const P = 'data/cuestionarios_gforms.json';
const d = JSON.parse(fs.readFileSync(path.join(BASE, P), 'utf8'));
let n = 0;
d.cuestionarios.forEach(function (c, i) {
  const malo = /[{}]|"seccion"|seccionNombre|<si>|&quot;/.test(c.nombre) || c.nombre.length > 120;
  if (!malo) return;
  const m = String(c.origen || '').match(/(EUNACOM 20\d\d[^,·]{0,24}|Reconstrucci[oó]n[^,·]{0,30}|Cuestionario[^,·]{0,30}|Ensayo[^,·]{0,30})/i);
  let nom = m ? m[1].trim() : '';
  if (!nom || /\.(js|json|xlsx?|csv|html?)$/i.test(nom)) nom = 'Formulario no accesible #' + (i + 1);
  c.nombre = nom.slice(0, 70);
  n++;
});
fs.writeFileSync(path.join(BASE, P), JSON.stringify(d, null, 1));
fs.writeFileSync(path.join(BASE, 'data/cuestionarios_gforms.js'), 'window.GFORMS_DATA = ' + JSON.stringify(d) + ';');
console.log('títulos saneados:', n);
d.cuestionarios.forEach(function (c) {
  console.log('  ' + c.nombre.slice(0, 58).padEnd(60) + String(c.nPreguntas).padStart(4) + ' preg · clave ' + String(c.nConClave).padStart(3) + (c.requiereAcceso ? '  ⚠ no accesible' : ''));
});
