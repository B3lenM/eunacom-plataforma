#!/usr/bin/env node
// Reconocimiento de enlaces a Google Forms en los datos de la web + mapa url → cuestionario interactivo
// Salida: data/gforms_mapa.json  ({ url → { id, nombre, nPreguntas, requiereAcceso } })
const fs = require('fs');
const path = require('path');
const BASE = path.join(__dirname, '..');
const R = function (p, d) { try { return JSON.parse(fs.readFileSync(path.join(BASE, p), 'utf8')); } catch (e) { return d; } };
const RX = /https:\/\/(?:docs\.google\.com\/forms\/[^\s"'<>]+|forms\.gle\/[A-Za-z0-9_-]+)/g;

const videos = R('eunacom_web/assets/data/videos.json', { especialidades: [] });
const secs = R('eunacom_web/assets/data/secciones.json', { secciones: [] });
const gf = R('data/cuestionarios_gforms.json', { cuestionarios: [] });

const norm = function (u) { return String(u || '').split('?')[0].replace(/\/+$/, ''); };

const enVideos = [], enTemas = [];
videos.especialidades.forEach(function (e) {
  (e.videos || []).forEach(function (v) {
    if (RX.test(v.url || '')) enVideos.push({ seccion: e.id, id: v.id, titulo: v.titulo, url: v.url });
    RX.lastIndex = 0;
  });
});
secs.secciones.forEach(function (s) {
  (s.capitulos || []).forEach(function (c) {
    (c.temas || []).forEach(function (t) {
      (t.videos || []).forEach(function (v) {
        var u = (v && v.url) || '';
        if (RX.test(u)) enTemas.push({ seccion: s.id, tema: t.id, titulo: v.titulo, url: u });
        RX.lastIndex = 0;
      });
    });
  });
});

console.log('enlaces a Forms en videos.json:', enVideos.length);
enVideos.slice(0, 8).forEach(function (r) { console.log('   ' + r.seccion.padEnd(14) + String(r.titulo).slice(0, 36).padEnd(38) + r.url.slice(0, 62)); });
console.log('enlaces a Forms en secciones.json (temas):', enTemas.length);
enTemas.slice(0, 8).forEach(function (r) { console.log('   ' + r.seccion.padEnd(14) + String(r.titulo).slice(0, 36).padEnd(38) + r.url.slice(0, 62)); });

// mapa url (y url corta) → cuestionario interactivo
const mapa = {};
gf.cuestionarios.forEach(function (c) {
  if (c.linkOriginal) mapa[norm(c.linkOriginal)] = { id: c.id, nombre: c.nombre, nPreguntas: c.nPreguntas, requiereAcceso: !!c.requiereAcceso };
});
console.log('\nmapa url→id:', Object.keys(mapa).length, 'entradas');
Object.keys(mapa).slice(0, 5).forEach(function (u) {
  console.log('   ' + u.slice(0, 66).padEnd(68) + '→ ' + mapa[u].id + ' (' + mapa[u].nPreguntas + 'p)');
});
fs.writeFileSync(path.join(BASE, 'data/gforms_mapa.json'), JSON.stringify(mapa, null, 1));
console.log('OK -> data/gforms_mapa.json');
