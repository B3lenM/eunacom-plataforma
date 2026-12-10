#!/usr/bin/env node
// Trocea data/preguntas_por_tema.json para la web: índice ligero + un archivo por tema
// (carga bajo demanda, igual que el banco de preguntas). Añade "especialidad" por pregunta.
const fs = require('fs');
const path = require('path');
const BASE = path.join(__dirname, '..');
const DIR = path.join(BASE, 'eunacom_web/assets/data/practica');
const d = JSON.parse(fs.readFileSync(path.join(BASE, 'data/preguntas_por_tema.json'), 'utf8'));

if (!fs.existsSync(DIR)) fs.mkdirSync(DIR, { recursive: true });
fs.readdirSync(DIR).forEach(function (f) { if (/\.json$/.test(f)) fs.unlinkSync(path.join(DIR, f)); });

const indice = [];
Object.keys(d.temas).forEach(function (k) {
  const t = d.temas[k];
  (t.preguntas || []).forEach(function (p) {
    p.especialidad = t.seccion;
    p.temaId = t.id;
    p.temaTitulo = t.titulo;
  });
  fs.writeFileSync(path.join(DIR, t.id + '.json'), JSON.stringify({
    id: t.id, titulo: t.titulo, seccion: t.seccion, seccionNombre: t.seccionNombre,
    capitulo: t.capitulo, capituloNombre: t.capituloNombre, videos: t.videos || [],
    nPreguntas: t.nPreguntas, nPropias: t.nPropias, nMismoCapitulo: t.nMismoCapitulo,
    nMismaEspecialidad: t.nMismaEspecialidad, preguntas: t.preguntas,
  }));
  indice.push({
    id: t.id, titulo: t.titulo, seccion: t.seccion, capitulo: t.capitulo, videos: t.videos || [],
    nPreguntas: t.nPreguntas, nPropias: t.nPropias, nMismoCapitulo: t.nMismoCapitulo,
    nMismaEspecialidad: t.nMismaEspecialidad,
    archivo: 'assets/data/practica/' + t.id + '.json',
    porTipoOrigen: (t.preguntas || []).reduce(function (a, p) {
      a[p.tipoOrigen] = (a[p.tipoOrigen] || 0) + 1; return a;
    }, {}),
  });
});
const out = {
  generado: d.generado, minPorTema: d.minPorTema, totalTemas: d.totalTemas,
  totalPreguntas: d.totalPreguntasAsignadas, cobertura: d.cobertura, temas: indice,
};
const P = path.join(BASE, 'eunacom_web/assets/data/practica_index.json');
fs.writeFileSync(P, JSON.stringify(out));
console.log('temas:', indice.length, '· archivos:', fs.readdirSync(DIR).length,
  '· índice:', (fs.statSync(P).size / 1024).toFixed(0) + ' KB');
console.log('OK -> eunacom_web/assets/data/practica_index.json + practica/*.json');

