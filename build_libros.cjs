#!/usr/bin/env node
// Genera libros.json desde libro_eunacom_v3 (mapeo capítulo → especialidad → PDFs)
const fs = require('fs');
const path = require('path');
const ROOT = __dirname;
const BASE = path.join(ROOT, 'eunacom-app-v2', 'book', 'libro_eunacom_v3');
const OUT = path.join(ROOT, 'eunacom_web', 'assets', 'data', 'libros.json');

// nombre de especialidad (de classesCatalog) → claves de matching
const cat = JSON.parse(fs.readFileSync(path.join(ROOT, 'eunacom-app-v2', 'src', 'data', 'classesCatalog.json'), 'utf8'));
const specTitles = {}; // normKey -> topic por lesson_number
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
cat.forEach(function (c) {
  var sp = c.subsystem || '';
  var key = norm(sp);
  if (!specTitles[key]) specTitles[key] = {};
  specTitles[key][c.lesson_number] = { topic: c.topic || '', code: c.eunacom_code || '' };
});


// ── auditoría: coincidencia título del catálogo vs nombre del archivo (esqueleto de consonantes,
//    inmune a vocales acentuadas que el libro guarda como "_") ──
const skel = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, '').replace(/[aeiou]/g, '');
function tituloCoincide(catTitulo, file) {
  const palabras = String(catTitulo || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .split(/[^a-z]+/).filter(w => w.replace(/[aeiou]/g, '').length >= 3);
  if (!palabras.length) return false;
  const f = skel(String(file).replace(/\.pdf$/i, '').replace(/^Tema_[\d.]+_?/i, ''));
  let hit = 0;
  palabras.forEach(w => { if (f.indexOf(w.replace(/[aeiou]/g, '')) >= 0) hit++; });
  return hit >= Math.ceil(palabras.length * 0.6);
}
// portada real de cada especialidad (auditada una por una leyendo las imágenes)
const SPEC_COV = [['cardiolog', 'cov_01'], ['diabetes', 'cov_02'], ['endocrin', 'cov_03'], ['gastro', 'cov_04'],
  ['hemato', 'cov_05'], ['infect', 'cov_06'], ['nefro', 'cov_07'], ['neuro', 'cov_08'], ['geriatr', 'cov_08'],
  ['respirator', 'cov_09'], ['neumolog', 'cov_09'], ['reumat', 'cov_10'], ['cirug', 'cov_11'], ['traumat', 'cov_12'],
  ['urolog', 'cov_13'], ['otorrino', 'cov_14'], ['oftalm', 'cov_15'], ['dermat', 'cov_16'], ['psiquiat', 'cov_17'],
  ['pediatr', 'cov_18'], ['obstetr', 'cov_19'], ['gineco', 'cov_20'], ['saludpublic', 'cov_21']];
function coverDe(key) {
  for (const par of SPEC_COV) { if (key.indexOf(par[0]) >= 0) return 'assets/img/tienda/' + par[1] + '.jpg'; }
  return 'assets/img/tienda/cov_01.jpg';
}

function humanize(file) {
  var m = file.match(/^Tema_(\d+)\.(\d+)_(.+)\.pdf$/i);
  if (!m) return { tema: 0, sub: 0, titulo: file.replace(/\.pdf$/i, '').replace(/_/g, ' ') };
  var titulo = m[3].replace(/_/g, ' ').replace(/\s+P[aá]gina.*$/i, '').trim();
  return { tema: Number(m[1]), sub: Number(m[2]), titulo: titulo };
}

var modulos = [];
var total = 0;
var dirs = fs.readdirSync(BASE).filter(function (d) { return fs.statSync(path.join(BASE, d)).isDirectory() && d.indexOf('Modulo_') === 0; });
dirs.sort();
dirs.forEach(function (mod) {
  var mName = mod.replace(/^Modulo_(\d+)_(.*)$/, function (_, n, t) { return 'Módulo ' + n + ' · ' + t.replace(/_/g, ' '); });
  var capDirs = fs.readdirSync(path.join(BASE, mod)).filter(function (d) {
    return fs.statSync(path.join(BASE, mod, d)).isDirectory() && d.indexOf('Capitulo_') === 0;
  });
  capDirs.sort();
  var capitulos = [];
  capDirs.forEach(function (capDir) {
    var capName = capDir.replace(/^Capitulo_\d+_/, '').replace(/_/g, ' ');
    var key = norm(capName);
    var titles = specTitles[key] || null;
    var keys = [key];
    // claves extra para capítulos compuestos (Neurologia_y_Geriatria)
    capName.split(/ y | e /i).forEach(function (part) { var k = norm(part); if (k && keys.indexOf(k) < 0) keys.push(k); });
    var files = fs.readdirSync(path.join(BASE, mod, capDir)).filter(function (f) { return /\.pdf$/i.test(f); }).sort();
    var pdfs = files.map(function (f) {
      var hm = humanize(f);
      var meta = (titles && titles[hm.sub]) || null;
      var usaCatalogo = !!(meta && meta.topic && tituloCoincide(meta.topic, f));
      var out = { file: f, tema: hm.sub, titulo: usaCatalogo ? meta.topic : hm.titulo, code: usaCatalogo ? meta.code : '', titleFrom: usaCatalogo ? 'catalogo' : 'archivo' };
      if (hm.sub) out.lesson = hm.sub;
      return out;
    });
    total += pdfs.length;
    capitulos.push({ dir: mod + '/' + capDir, capitulo: capName, keys: keys, n: pdfs.length, pdfs: pdfs,
      cover: coverDe(key) });
  });
  modulos.push({ modulo: mod, name: mName, capitulos: capitulos });
});

fs.writeFileSync(OUT, JSON.stringify({ modulos: modulos, total: total, base: 'eunacom-app-v2/book/libro_eunacom_v3' }));
console.log('OK ->', OUT, '· PDFs:', total);
modulos.forEach(function (m) { m.capitulos.forEach(function (c) { console.log('  ' + String(c.n).padStart(3) + '  ' + c.dir); }); });