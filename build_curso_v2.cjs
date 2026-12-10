#!/usr/bin/env node
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = __dirname;
const OUT = path.join(ROOT, 'eunacom_curso_completo.html');
const readJSON = p => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const MOD = { 'Módulo 1': 'Módulo 1 · Medicina Interna', 'Módulo 2': 'Módulo 2 · Cirugía y Especialidades', 'Módulo 3': 'Módulo 3 · Materno-Infantil' };

function parseQuiz(raw, ptsRaw) {
  let arr = [];
  try { arr = JSON.parse(raw || '[]'); } catch { arr = []; }
  if (!Array.isArray(arr)) arr = [];
  const pts = [];
  try { JSON.parse(ptsRaw || '[]').forEach(function (p) { pts.push(String(p)); }); } catch {}
  return arr.map(function (q) {
    let opts;
    if (Array.isArray(q.options)) {
      opts = q.options.map(function (o) { return { id: o.id, t: o.text, ok: !!o.isCorrect, e: o.explanation || '' }; });
    } else {
      const keys = Object.keys(q.options || {});
      opts = keys.map(function (k) { return { id: k, t: q.options[k], ok: k === q.correct, e: q.explanation || '' }; });
    }
    return { q: q.questionText || q.question || '', opts: opts, pts: pts };
  });
}

// ── 1) CURSO: 547 clases completas ──
const curso = [];
for (const c of readJSON('eunacom-app-v2/src/data/classesCatalog.json')) {
  const mk = c.specialty || 'Otros', sp = c.subsystem || 'Sin especialidad';
  let m = curso.find(x => x.key === mk);
  if (!m) { m = { key: mk, name: MOD[mk] || mk, specialties: [] }; curso.push(m); }
  let s = m.specialties.find(x => x.name === sp);
  if (!s) { s = { name: sp, classes: [] }; m.specialties.push(s); }
  let quiz = parseQuiz(c.quiz || '[]', '');
  let pts = [];
  try { pts = JSON.parse(c.key_points || '[]'); } catch {}
  s.classes.push({
    t: c.topic || '', code: c.eunacom_code || '', sit: c.eunacom_situation || null,
    sum: c.summary || '', art: c.article_content || '', pts: pts,
    quiz: quiz.map(function (q) { return { q: q.q, opts: q.opts }; }),
    tr: c.clean_transcript || '', n: c.lesson_number || null,
  });
}

// ── 2) EXÁMENES: pruebas.json ──
const exam = [];
const pruebasData = readJSON('eunacom-app-v2/src/data/pruebas.json');
for (const mk of Object.keys(pruebasData)) {
  const pr = pruebasData[mk];
  const m = { key: mk, name: MOD[mk] || mk, specialties: [] };
  for (const sp of Object.keys(pr)) {
    m.specialties.push({ name: sp, exams: (pr[sp].pruebas || []).map(ex => ({
      id: ex.id, n: ex.name || '', qc: ex.questionCount || (ex.questions || []).length,
      q: (ex.questions || []).map(q => ({ q: q.pregunta || '', opts: (q.opciones || []).map(o => ({ id: o.id, t: o.text })), a: q.respuestaCorrecta || '', e: q.explicacion || '', we: q.explicacionIncorrectas || '', code: q.codigoEunacom || '', tags: q.tags || '', video: q.videoRecomendado || '' })),
    })) });
  }
  m.specialties.sort((a, b) => a.name.localeCompare(b.name, 'es'));
  exam.push(m);
}
// ── 3) PERFIL V3: 1556 códigos ──
const perf = readJSON('eunacom-master-curriculum/perfil_v3_full.json');
const areas = [];
for (const sp of perf.specialties || []) {
  let area = areas.find(a => a.name === sp.areaName);
  if (!area) { area = { name: sp.areaName || ('Área ' + sp.area), specialties: [] }; areas.push(area); }
  const sections = {};
  for (const code of (sp.codes || [])) {
    const sec = code.section || 'otro';
    (sections[sec] = sections[sec] || []).push({ code: code.code, name: code.name, dx: code.dx, tx: code.tx, seg: code.seg, nivel: code.nivel });
  }
  area.specialties.push({ name: sp.specialty, specKey: sp.specKey, counts: sp.counts || {}, sections });
}
areas.sort((a, b) => ((a.specialties[0]?.specKey || '99') < (b.specialties[0]?.specKey || '99') ? -1 : 1));

// ── ordenar curso ──
for (const m of curso) {
  m.specialties.sort((a, b) => a.name.localeCompare(b.name, 'es'));
  for (const s of m.specialties) s.classes.sort((a, b) => (a.n || 99) - (b.n || 99));
}
curso.sort((a, b) => (Number(a.key.match(/\d+/)?.[0]) || 0) - (Number(b.key.match(/\d+/)?.[0]) || 0));

// ── 4) TEMARIO OFICIAL (.md) ──
const mdFiles = [
  ['Temario Oficial · Módulo 1', 'eunacom-master-curriculum/TEMARIO_OFICIAL_MODULO_1.md'],
  ['Temario · Gastroenterología', 'eunacom-master-curriculum/TEMARIO_GASTROENTEROLOGIA.md'],
  ['Bloques Clínicos Jerárquicos 2026', 'eunacom-master-curriculum/BLOQUES_CLINICOS_JERARQUICOS_EUNACOM_2026.md'],
  ['Syllabus Completo · Todos los Módulos', 'eunacom-master-curriculum/ALL_MODULES_COMPLETE_SYLLABUS.md'],
  ['Outline de Libros de Texto', 'eunacom-master-curriculum/LIBROS_TEXTO_MASTER_OUTLINE.md'],
];
const temario = mdFiles.map(([t, file]) => {
  try { return { t, c: fs.readFileSync(path.join(ROOT, file), 'utf8') }; }
  catch { return { t, c: '' }; }
}).filter(d => d.c && d.c.trim());

// ── embeber JSON seguro ──
function embed(obj) {
  const B = String.fromCharCode(92);
  return JSON.stringify(obj).split('</').join('<' + B + '/');
}

// ── ensamblar ──
const css = fs.readFileSync(path.join(ROOT, 'curso_app.css'), 'utf8');
const js = fs.readFileSync(path.join(ROOT, 'curso_app.js'), 'utf8');

const totalClasses = curso.reduce((n, m) => n + m.specialties.reduce((x, s) => x + s.classes.length, 0), 0);
const totalQuestions = exam.reduce((n, m) => n + m.specialties.reduce((x, s) => x + s.exams.reduce((y, e) => y + e.q.length, 0), 0), 0);
const totalExams = exam.reduce((n, m) => n + m.specialties.reduce((x, s) => x + s.exams.length, 0), 0);

const HTML = '<!DOCTYPE html>\n<html lang="es">\n<head>\n<meta charset="UTF-8">\n<meta name="viewport" content="width=device-width, initial-scale=1.0">\n<title>Curso EUNACOM Completo</title>\n<style>' + css + '</style>\n</head>\n<body>\n<div id="app"></div>\n'
  + '<script type="application/json" id="data-curso">' + embed(curso) + '<\/script>\n'
  + '<script type="application/json" id="data-examenes">' + embed(exam) + '<\/script>\n'
  + '<script type="application/json" id="data-perfil">' + embed(areas) + '<\/script>\n'
  + '<script type="application/json" id="data-temario">' + embed(temario) + '<\/script>\n'
  + '<script>' + js + '<\/script>\n</body>\n</html>\n';

fs.writeFileSync(OUT, HTML, 'utf8');
const sizeMb = (fs.statSync(OUT).size / 1048576).toFixed(1);
console.log('OK -> ' + OUT);
console.log('Tamaño: ' + sizeMb + ' MB');
console.log('Clases: ' + totalClasses);
console.log('Exámenes: ' + totalExams + ' · Preguntas: ' + totalQuestions);
console.log('Códigos perfil: ' + perf.totalCodes + ' · Áreas: ' + areas.length);
console.log('Docs temario: ' + temario.length);