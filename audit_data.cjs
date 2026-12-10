// Auditoría de datos: PDFs, títulos, duplicados y portadas de libro
const fs = require('fs');
const path = require('path');
const R = function (p) { return JSON.parse(fs.readFileSync(p, 'utf8')); };
const libros = R('eunacom_web/assets/data/libros.json');
const secciones = R('eunacom_web/assets/data/secciones.json').secciones;
const menos = [];
let pdfTotal = 0, pdfFalta = 0, pdfConTilde = 0;
const vistos = {};
secciones.forEach(function (s) { s.capitulos.forEach(function (c) { c.temas.forEach(function (t) {
  if (!t.pdf) return;
  pdfTotal++;
  const f = path.join(__dirname, 'eunacom-app-v2/book/libro_eunacom_v3', t.pdf.capDir, t.pdf.file);
  if (!fs.existsSync(f)) { pdfFalta++; if (menos.length < 12) menos.push(t.pdf.capDir + '/' + t.pdf.file); }
  if (/[^\x00-\x7F]/.test(t.pdf.file)) pdfConTilde++;
}); }); });
console.log('PDFs referenciados: ' + pdfTotal + ' | no existen en disco: ' + pdfFalta + ' | con caracteres no ASCII: ' + pdfConTilde);
menos.forEach(function (m) { console.log('   FALTA: ' + m); });
// cobertura del libro: cuántos PDFs del manifiesto libros.json usa la app
let manifiesto = 0, usados = {}, pdfsSinTema = [];
libros.modulos.forEach(function (m) { m.capitulos.forEach(function (c) { c.pdfs.forEach(function (p) {
  manifiesto++;
  const key = c.dir + '/' + p.file;
  usados[key] = false;
}); }); });
secciones.forEach(function (s) { s.capitulos.forEach(function (c) { c.temas.forEach(function (t) { if (t.pdf) usados[t.pdf.capDir + '/' + t.pdf.file] = true; }); }); });
secciones.forEach(function (s) { (s.general.pdfs || []).forEach(function (p) { usados[p.capDir + '/' + p.file] = true; }); });
const noUsados = Object.keys(usados).filter(function (k) { return !usados[k]; });
console.log('PDFs en el manifiesto del libro: ' + manifiesto + ' | usados en la app: ' + (manifiesto - noUsados.length) + ' | sin uso: ' + noUsados.length);
noUsados.slice(0, 10).forEach(function (k) { console.log('   SIN USO: ' + k); });
// portadas de capítulos del libro vs mapa real
const COV_REAL = { cardiologia: 'cov_01', diabetes: 'cov_02', endocrinologia: 'cov_03', gastroenterologia: 'cov_04', hematologia: 'cov_05', infectologia: 'cov_06', nefrologia: 'cov_07', neurologia: 'cov_08', respiratorio: 'cov_09', neumologia: 'cov_09', reumatologia: 'cov_10', cirugia: 'cov_11', traumatologia: 'cov_12', urologia: 'cov_13', otorrino: 'cov_14', oftalmologia: 'cov_15', dermatologia: 'cov_16', psiquiatria: 'cov_17', pediatria: 'cov_18', obstetricia: 'cov_19', ginecologia: 'cov_20', saludpublica: 'cov_21' };
const norm = function (s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, ''); };
let descalcesLibro = 0, capSinCover = 0;
libros.modulos.forEach(function (m) { m.capitulos.forEach(function (c) {
  if (!c.cover) { capSinCover++; return; }
  const k = norm(c.capitulo);
  let esperado = COV_REAL[k];
  if (!esperado) { const k2 = Object.keys(COV_REAL).find(function (x) { return k.includes(x) || x.includes(k); }); esperado = k2 ? COV_REAL[k2] : null; }
  const real = (c.cover.match(/cov_\d+/) || [''])[0];
  if (esperado && real && esperado !== real) { descalcesLibro++; console.log('   DESCALCE LIBRO: capitulo "' + c.capitulo + '" usa ' + real + ' -> corresponde ' + esperado); }
  const p = path.join(__dirname, 'eunacom_web', c.cover);
  if (!fs.existsSync(p)) console.log('   COVER INEXISTENTE: ' + c.cover + ' (' + c.capitulo + ')');
}); });
console.log('Capítulos del libro: covers descalzados: ' + descalcesLibro + ' | sin cover: ' + capSinCover);
// títulos: espacios, typos, duplicados
const dbl = [], vacios = [], dupTema = {};
secciones.forEach(function (s) {
  s.capitulos.forEach(function (c) {
    if (/\s{2,}/.test(c.nombre) || /\s$/.test(c.nombre)) dbl.push('CAP ' + s.nombre + ' / "' + c.nombre + '"');
    c.temas.forEach(function (t) {
      if (!t.titulo || !t.titulo.trim()) vacios.push(s.nombre + '/' + c.nombre);
      if (/\s{2,}/.test(t.titulo) || /\s$|^\s/.test(t.titulo)) dbl.push('TEMA ' + s.nombre + ' / "' + t.titulo + '"');
      const k = s.id + '|' + norm(t.titulo);
      dupTema[k] = (dupTema[k] || 0) + 1;
    });
  });
});
const dups = Object.keys(dupTema).filter(function (k) { return dupTema[k] > 1; });
console.log('Títulos con espacios raros: ' + dbl.length + ' | títulos vacíos: ' + vacios.length + ' | temas duplicados en su sección: ' + dups.length);
dbl.slice(0, 10).forEach(function (x) { console.log('   ' + x); });
dups.slice(0, 10).forEach(function (k) { console.log('   DUP: ' + k + ' x' + dupTema[k]); });