#!/usr/bin/env node
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = __dirname;
const OUT = path.join(ROOT, 'eunacom_web', 'assets', 'data');
const readJSON = p => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const MOD = { 'Módulo 1': 'Módulo 1 · Medicina Interna', 'Módulo 2': 'Módulo 2 · Cirugía y Especialidades', 'Módulo 3': 'Módulo 3 · Materno-Infantil' };
const write = (name, obj) => { fs.writeFileSync(path.join(OUT, name), JSON.stringify(obj), 'utf8'); console.log('  ' + name + '  (' + (fs.statSync(path.join(OUT, name)).size / 1048576).toFixed(1) + ' MB)'); };

function parseQuiz(raw) {
  let arr = [];
  try { arr = JSON.parse(raw || '[]'); } catch { arr = []; }
  if (!Array.isArray(arr)) arr = [];
  return arr.map(function (q) {
    let opts;
    if (Array.isArray(q.options)) opts = q.options.map(function (o) { return { id: o.id, t: o.text, ok: !!o.isCorrect, e: o.explanation || '' }; });
    else { const keys = Object.keys(q.options || {}); opts = keys.map(function (k) { return { id: k, t: q.options[k], ok: k === q.correct, e: (k === q.correct ? (q.explanation || '') : '') }; }); }
    return { q: q.questionText || q.question || '', opts: opts };
  });
}

// 1) CURSO
const curso = [];
for (const c of readJSON('eunacom-app-v2/src/data/classesCatalog.json')) {
  const mk = c.specialty || 'Otros', sp = c.subsystem || 'Sin especialidad';
  let m = curso.find(x => x.key === mk);
  if (!m) { m = { key: mk, name: MOD[mk] || mk, specialties: [] }; curso.push(m); }
  let s = m.specialties.find(x => x.name === sp);
  if (!s) { s = { name: sp, classes: [] }; m.specialties.push(s); }
  let pts = []; try { pts = JSON.parse(c.key_points || '[]'); } catch {}
  s.classes.push({
    t: c.topic || '', code: c.eunacom_code || '', sit: c.eunacom_situation || null,
    sum: c.summary || '', art: c.article_content || '', pts: pts,
    quiz: parseQuiz(c.quiz), tr: c.clean_transcript || '', n: c.lesson_number || null,
  });
}
for (const m of curso) { m.specialties.sort((a, b) => a.name.localeCompare(b.name, 'es')); for (const s of m.specialties) s.classes.sort((a, b) => (a.n || 99) - (b.n || 99)); }
curso.sort((a, b) => (Number(a.key.match(/\d+/)?.[0]) || 0) - (Number(b.key.match(/\d+/)?.[0]) || 0));
write('curso.json', curso);

// 2) EXÁMENES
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
exam.sort((a, b) => (Number(a.key.match(/\d+/)?.[0]) || 0) - (Number(b.key.match(/\d+/)?.[0]) || 0));
write('examenes.json', exam);

// 3) PERFIL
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
write('perfil.json', areas);

// 4) TEMARIO
const mdFiles = [
  ['Temario Oficial · Módulo 1', 'eunacom-master-curriculum/TEMARIO_OFICIAL_MODULO_1.md'],
  ['Temario · Gastroenterología', 'eunacom-master-curriculum/TEMARIO_GASTROENTEROLOGIA.md'],
  ['Bloques Clínicos Jerárquicos 2026', 'eunacom-master-curriculum/BLOQUES_CLINICOS_JERARQUICOS_EUNACOM_2026.md'],
  ['Syllabus Completo · Todos los Módulos', 'eunacom-master-curriculum/ALL_MODULES_COMPLETE_SYLLABUS.md'],
  ['Outline de Libros de Texto', 'eunacom-master-curriculum/LIBROS_TEXTO_MASTER_OUTLINE.md'],
];
const temario = mdFiles.map(([t, file]) => {
  try { return { t, c: fs.readFileSync(path.join(ROOT, file), 'utf8') }; } catch { return { t, c: '' }; }
}).filter(d => d.c && d.c.trim());
write('temario.json', temario);

// 4b) Manifiesto de imágenes de reconstrucciones (evita 404 al pedir imágenes inexistentes)
const imgDir = path.join(ROOT, 'eunacom-app-v2', 'public', 'data', 'reconstrucciones', 'img');
const imgManifest = {};
try {
  const files = fs.readdirSync(imgDir).filter(f => /\.jpe?g$/i.test(f));
  files.forEach(f => {
    const m = f.match(/^(.+)_p(\d+)\.jpe?g$/i);
    if (!m) return;
    const slug = m[1].toLowerCase();
    (imgManifest[slug] = imgManifest[slug] || []).push(Number(m[2]));
  });
} catch (e) { console.error('img manifest:', e.message); }
write('recon-img.json', imgManifest);

// 5) Datos exportados como módulos JS (courses, medlingo, faqs, blog, convalidación, simulacros)
function loadModule(file, names) {
  try {
    let src = fs.readFileSync(path.join(ROOT, file), 'utf8');
    src = src.replace(/^import\s+.*$/gm, '');
    src = src.replace(/export\s+default\s+/g, 'var __default = ');
    src = src.replace(/export\s+/g, '');
    const ret = names.map(n => JSON.stringify(n) + ': (typeof ' + n + ' !== "undefined" ? ' + n + ' : null)').join(', ');
    return new Function(src + '\nreturn { ' + ret + ' };')();
  } catch (e) { console.error('  skip ' + file + ': ' + e.message); return {}; }
}
const site = 'eunacom-examen-site/src/data/';
write('cursos.json', loadModule(site + 'coursesData.js', ['COURSES']).COURSES || []);
write('simulacros.json', loadModule(site + 'mockExamsData.js', ['DIAGNOSTIC_QUESTIONS']).DIAGNOSTIC_QUESTIONS || []);
write('faqs.json', loadModule(site + 'faqsData.js', ['GENERAL_FAQS']).GENERAL_FAQS || []);
write('blog.json', loadModule(site + 'blogArticlesData.js', ['BLOG_ARTICLES', 'ARTICLES', 'BLOG']).BLOG_ARTICLES || []);
const conv = loadModule(site + 'convalidationData.js', ['CONVALIDATION_PATHWAYS', 'DOCUMENT_CHECKLIST']);
write('convalidacion.json', { pathways: conv.CONVALIDATION_PATHWAYS || [], checklist: conv.DOCUMENT_CHECKLIST || [] });
write('medlingo-modules.json', loadModule('eunacom-app-v2/src/data/medlingo/modulePaths.js', ['MEDLINGO_MODULES']).MEDLINGO_MODULES || []);
write('medlingo-questions.json', loadModule('eunacom-app-v2/src/data/medlingo/interactiveQuestions.js', ['NODE_QUESTIONS']).NODE_QUESTIONS || {});
console.log('LISTO');