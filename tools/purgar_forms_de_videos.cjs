#!/usr/bin/env node
// ══════════════════════════════════════════════════════════════
// Saca TODO Google Form de las vistas de la web (videos.json y secciones.json).
// Esas entradas no eran vídeos: eran enlaces externos a formularios.
//  - se eliminan de las listas (cero redirecciones)
//  - el cuestionario nativo equivalente se ubica en la especialidad donde aparecían
// Uso: node tools/purgar_forms_de_videos.cjs [--dry]
// ══════════════════════════════════════════════════════════════
const fs = require('fs');
const path = require('path');
const BASE = path.join(__dirname, '..');
const DRY = process.argv.indexOf('--dry') >= 0;
const RX = /forms\.gle|docs\.google\.com|drive\.google\.com/i;   // cualquier presentación/formulario externo

function limpiarLista(arr, ctx, fuera) {
  if (!Array.isArray(arr)) return { lista: arr, quitados: 0 };
  const lista = arr.filter(function (x) {
    if (x && typeof x === 'object' && RX.test(String(x.url || ''))) {
      fuera.push({ ctx: ctx, titulo: x.titulo || x.nombre || '', url: x.url, seccion: x.seccionId || x.seccionV3 || '' });
      return false;
    }
    return true;
  });
  return { lista: lista, quitados: arr.length - lista.length };
}

function recorrer(obj, ctx, fuera) {
  if (Array.isArray(obj)) {
    const r = limpiarLista(obj, ctx, fuera);
    if (r.quitados) return r.lista;
    obj.forEach(function (v, i) { obj[i] = recorrer(v, ctx, fuera); });
    return obj;
  }
  if (obj && typeof obj === 'object') {
    Object.keys(obj).forEach(function (k) { obj[k] = recorrer(obj[k], ctx + '.' + k, fuera); });
  }
  return obj;
}

const porArchivo = {};
['eunacom_web/assets/data/videos.json', 'eunacom_web/assets/data/secciones.json'].forEach(function (rel) {
  const p = path.join(BASE, rel);
  if (!fs.existsSync(p)) return;
  const d = JSON.parse(fs.readFileSync(p, 'utf8'));
  const fuera = [];
  recorrer(d, '', fuera);
  // conteo por contexto y por especialidad
  const ctx = {}, sec = {};
  fuera.forEach(function (f) { ctx[f.ctx] = (ctx[f.ctx] || 0) + 1; sec[f.seccion || '—'] = (sec[f.seccion || '—'] || 0) + 1; });
  console.log('══', rel, '· entradas de formulario retiradas:', fuera.length);
  Object.keys(ctx).sort(function (a, b) { return ctx[b] - ctx[a]; }).slice(0, 6).forEach(function (k) {
    console.log('    ', String(ctx[k]).padStart(4), k.slice(0, 80));
  });
  console.log('     por especialidad:', JSON.stringify(sec));
  // deja constancia de los títulos para enriquecer los quizzes
  porArchivo[rel] = fuera;
  if (!DRY) {
    const txt = JSON.stringify(d, null, 1);
    fs.writeFileSync(p, txt);
    const js = p.replace(/\.json$/, '.js');
    if (fs.existsSync(js)) {
      const varName = /secciones/.test(js) ? 'SECCIONES_DATA' : (/videos/.test(js) ? 'VIDEOS_DATA' : null);
      if (varName) fs.writeFileSync(js, 'window.' + varName + ' = ' + JSON.stringify(d) + ';');
    }
  }
});

// ── enriquece los cuestionarios nativos con la especialidad donde se ofrecían ──
const gpath = path.join(BASE, 'eunacom_web/assets/data/cuestionarios_gforms.json');
const g = JSON.parse(fs.readFileSync(gpath, 'utf8'));
const todos = [].concat.apply([], Object.keys(porArchivo).map(function (k) { return porArchivo[k]; }));
const norm = function (s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
};
let ubicados = 0, sinPar = [];
g.cuestionarios.forEach(function (c) {
  // ¿aparecía este cuestionario en alguna especialidad?
  const palabras = norm(c.nombre).split(' ').filter(function (w) { return w.length > 4; });
  const secs = {};
  todos.forEach(function (f) {
    const t = norm(f.titulo);
    const coincide = palabras.filter(function (w) { return t.indexOf(w) >= 0; }).length;
    if (coincide >= Math.min(3, palabras.length)) secs[f.seccion || 'general'] = (secs[f.seccion || 'general'] || 0) + 1;
  });
  const mejor = Object.keys(secs).sort(function (a, b) { return secs[b] - secs[a]; })[0];
  if (mejor && mejor !== '—' && mejor !== 'general' && c.seccion !== mejor) { c.seccion = mejor; ubicados++; }
  if (!mejor) sinPar.push(c.nombre);
});
if (!DRY) fs.writeFileSync(gpath, JSON.stringify(g, null, 1));
console.log('\ncuestionarios nativos reubicados por especialidad:', ubicados, '· sin coincidencia:', sinPar.length);
if (DRY) console.log('(dry run: no se escribió nada)');
