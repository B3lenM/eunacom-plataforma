#!/usr/bin/env node
// Dónde quedan enlaces a Google Forms dentro de los datos de la web
const fs = require('fs');
const path = require('path');
const BASE = path.join(__dirname, '..');
const RX = /forms\.gle|docs\.google\.com|drive\.google\.com/i;

function recorrer(obj, ruta, salida) {
  if (obj == null) return;
  if (typeof obj === 'string') {
    if (RX.test(obj)) salida.push({ ruta: ruta, valor: obj.slice(0, 90) });
    return;
  }
  if (Array.isArray(obj)) { obj.forEach(function (v, i) { recorrer(v, ruta + '[' + i + ']', salida); }); return; }
  if (typeof obj === 'object') {
    Object.keys(obj).forEach(function (k) { recorrer(obj[k], ruta + '.' + k, salida); });
  }
}

['eunacom_web/assets/data/videos.json', 'eunacom_web/assets/data/secciones.json',
 'eunacom_web/assets/data/cuestionarios.json'].forEach(function (rel) {
  const p = path.join(BASE, rel);
  if (!fs.existsSync(p)) { console.log('(no existe)', rel); return; }
  const d = JSON.parse(fs.readFileSync(p, 'utf8'));
  const salida = [];
  recorrer(d, '', salida);
  console.log('══', rel, '· claves:', Object.keys(d).join(','), '· enlaces a Forms:', salida.length);
  salida.slice(0, 8).forEach(function (s) { console.log('   ', s.ruta.slice(0, 70), '→', s.valor); });
  // contexto: qué objeto contiene el enlace
  const ej = salida[0];
  if (ej) {
    const partes = ej.ruta.split('.').filter(Boolean);
    let nodo = d;
    for (let i = 0; i < partes.length - 1; i++) {
      const k = partes[i].replace(/\[(\d+)\]/, '');
      nodo = nodo[k];
      const m = partes[i].match(/\[(\d+)\]/);
      if (m) nodo = nodo[+m[1]];
      if (i === partes.length - 2) { console.log('    objeto contenedor:', JSON.stringify(nodo).slice(0, 240)); }
    }
  }
});
