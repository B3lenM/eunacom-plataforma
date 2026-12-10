#!/usr/bin/env node
// Vuelca la taxonomía maestra V3 legible: Módulo → Sección → Capítulo(bloque) → Temas del libro
// Salida: data/taxonomia_v3.json (estructura) + data/taxonomia_v3.txt (lectura humana)
const fs = require('fs');
const path = require('path');
const BASE = path.join(__dirname, '..');
const R = function (p, def) { try { return JSON.parse(fs.readFileSync(path.join(BASE, p), 'utf8')); } catch (e) { return def; } };

const libros = R('eunacom_web/assets/data/libros.json', { modulos: [] });
const idx = R('eunacom-app-v2/public/data/clases-v3/index.json', { modules: [] });
const secs = R('eunacom_web/assets/data/secciones.json', { secciones: [] });

// secciones de la web (con sus capítulos reales y temas con código)
const webSec = {};
(secs.secciones || []).forEach(function (s) {
  webSec[s.id] = {
    nombre: s.nombre,
    capitulos: (s.capitulos || []).map(function (c) {
      return { nombre: c.nombre, temas: (c.temas || []).map(function (t) { return { titulo: t.titulo, code: t.code }; }) };
    }),
  };
});

const out = { generado: new Date().toISOString(), modulos: [] };
const txt = [];
idx.modules.forEach(function (m) {
  const mod = { nombre: m.name, secciones: [] };
  txt.push('╔═ ' + m.name);
  m.specialties.forEach(function (s) {
    const cap = {};
    libros.modulos.forEach(function (lm) {
      lm.capitulos.forEach(function (lc) {
        if ((lc.keys || []).indexOf(s.key) >= 0) cap[lc.capitulo] = lc.pdfs.map(function (p) { return p.titulo || p.file; });
      });
    });
    const bloques = (s.blocks || []).map(function (b) { return { n: b.n, nombre: b.name, clases: (b.ids || []).length }; });
    mod.secciones.push({ key: s.key, nombre: s.name, bloques: bloques, capitulosLibro: cap });
    txt.push('  ┌─ ' + s.name + '  [' + s.key + ']  · bloques: ' + bloques.length + ' · temas de libro: ' + Object.keys(cap).reduce(function (n, k) { return n + cap[k].length; }, 0));
    bloques.forEach(function (b) { txt.push('  │   · ' + b.n + '. ' + b.nombre + '  (' + b.clases + ' clases)'); });
    Object.keys(cap).forEach(function (k) { txt.push('  │   @ ' + k + ': ' + cap[k].slice(0, 3).join(' · ') + (cap[k].length > 3 ? ' … (+' + (cap[k].length - 3) + ')' : '')); });
  });
  out.modulos.push(mod);
});
out.webSecciones = webSec;
fs.writeFileSync(path.join(BASE, 'data', 'taxonomia_v3.json'), JSON.stringify(out, null, 1));
fs.writeFileSync(path.join(BASE, 'data', 'taxonomia_v3.txt'), txt.join('\n'));
console.log('secciones:', out.modulos.reduce(function (n, m) { return n + m.secciones.length; }, 0),
  '| bloques:', out.modulos.reduce(function (n, m) { return n + m.secciones.reduce(function (k, s) { return k + s.bloques.length; }, 0); }, 0),
  '| temas libro:', out.modulos.reduce(function (n, m) { return n + m.secciones.reduce(function (k, s) { return k + Object.keys(s.capitulosLibro).reduce(function (j, c) { return j + s.capitulosLibro[c].length; }, 0); }, 0); }, 0));
console.log('OK -> data/taxonomia_v3.json + data/taxonomia_v3.txt');
