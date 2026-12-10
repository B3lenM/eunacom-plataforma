#!/usr/bin/env node
// Genera secciones.json: hub unificado Sección -> Capítulo -> Tema
const fs = require('fs');
const path = require('path');
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
function tok(s) { return norm(s).split(' ').filter(w => w.length > 2); }
function jac(a, b) { const A = new Set(tok(a)), B = new Set(tok(b)); let i = 0; A.forEach(w => { if (B.has(w)) i++; }); return A.size && B.size ? i / (A.size + B.size - i) : 0; }
const STOP = /^(?:de|del|la|el|los|las|y|en|a|para|con|e|o|u|al|1|2|3|4|5|6|7|8|9|10|i|ii|iii|iv|v|vi)$/i;
function cleanT(v) { return norm(v).split(' ').filter(w => w && !STOP.test(w)).join(' '); }
function sim(a, b) { return jac(cleanT(a), cleanT(b)); }

const R = (p) => JSON.parse(fs.readFileSync(path.join(__dirname, p), 'utf8'));
const videos = R('eunacom_web/assets/data/videos.json');
const libros = R('eunacom_web/assets/data/libros.json');
const curso = R('eunacom-app-v2/src/data/classesCatalog.json');
const v3dir = path.join(__dirname, 'eunacom-app-v2', 'public', 'data', 'clases-v3', 'c');
const v3 = fs.readdirSync(v3dir).filter(f => f.endsWith('.json')).map(f => JSON.parse(fs.readFileSync(path.join(v3dir, f), 'utf8')));

const v3idx = R('eunacom-app-v2/public/data/clases-v3/index.json');
const blockNames = {};
v3idx.modules.forEach(function (m) { m.specialties.forEach(function (s) {
  var key = s.key || norm(s.name);
  (s.blocks || []).forEach(function (b) {
    var bk = key + '#' + b.n;
    if (!blockNames[bk]) blockNames[bk] = { nombre: b.name, ids: (b.ids || []).slice() };
  });
}); });
function capKey(spec, block) { return norm(spec) + '#' + block; }
const v3BySpec = {};
v3.forEach(function (c) { var k = norm(c.spec); (v3BySpec[k] = v3BySpec[k] || []).push(c); });
const secciones = [];
var stats = { temas: 0, videos: 0, pdfs: 0, vAsig: 0 };


// afinidad título del tema <-> nombre del PDF (esqueleto de consonantes: inmune a tildes que el libro guarda como "_")
const skelPdf = f => String(f).replace(/\.pdf$/i, '').replace(/^Tema_[\d.]+_?/i, '').normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, '').replace(/[aeiou]/g, '');
function afinidad(titulo, file) {
  const palabras = String(titulo || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .split(/[^a-z]+/).filter(w => w.replace(/[aeiou]/g, '').length >= 3);
  if (!palabras.length) return 0;
  const f = skelPdf(file);
  let hit = 0;
  palabras.forEach(w => { if (f.indexOf(w.replace(/[aeiou]/g, '')) >= 0) hit++; });
  return hit / palabras.length;
}
// portada real por sección (auditada imagen por imagen: manuales del temario 2026)
var COV_SEC = {
  cardio: 'cov_01', diabetes: 'cov_02', endocrino: 'cov_03', gastro: 'cov_04', hemato: 'cov_05',
  infecto: 'cov_06', nefro: 'cov_07', neuro: 'cov_08', 'geriatría': 'cov_08', respiratorio: 'cov_09',
  reuma: 'cov_10', cxyanestesia: 'cov_11', trauma: 'cov_12', uro: 'cov_13', otorrino: 'cov_14',
  oftalmo: 'cov_15', dermato: 'cov_16', 'psiquiatría': 'cov_17', 'pediatría': 'cov_18',
  obstetricia: 'cov_19', ginecologia: 'cov_20', 'saludpública': 'cov_21'
};
function coverSec(id) { return 'assets/img/tienda/' + (COV_SEC[id] || 'cov_01') + '.jpg'; }

var SECMAP = {
  'diabetes': { cat: 'Diabetes', caps: ['diabetes'], v3: 'diabetes' },
  'respiratorio': { cat: 'Respiratorio', caps: ['respiratorio'], v3: 'neumologia' },
  'gastro': { cat: 'Gastroenterología', caps: ['gastroenterologia'], v3: 'gastroenterologia' },
  'hemato': { cat: 'Hematología', caps: ['hematologia'], v3: 'hematologia' },
  'nefro': { cat: 'Nefrología', caps: ['nefrologia'], v3: 'nefrologia' },
  'reuma': { cat: 'Reumatología', caps: ['reumatologia'], v3: 'reumatologia' },
  'cardio': { cat: 'Cardiología', caps: ['cardiologia'], v3: 'cardiologia' },
  'infecto': { cat: 'Infectología', caps: ['infectologia'], v3: 'infectologia' },
  'geriatria': { cat: 'Neurología y Geriatría', caps: [], topicFilter: 'geriatria', v3: 'neurologia' },
  'neuro': { cat: 'Neurología y Geriatría', caps: ['neurologia y geriatria'], topicNot: 'geriatria', v3: 'neurologia' },
  'endocrino': { cat: 'Endocrinología', caps: ['endocrinologia'], v3: 'endocrinologia' },
  'psiquiatria': { cat: 'Psiquiatría General', caps: ['psiquiatria general'], v3: 'psiquiatria' },
  'saludpublica': { cat: null, caps: [], v3: 'saludpublica' },
  'dermato': { cat: 'Dermatología', caps: ['dermatologia'], v3: 'dermatologia' },
  'otorrino': { cat: 'Otorrinolaringología', caps: ['otorrinolaringologia'], v3: 'otorrino' },
  'oftalmo': { cat: 'Oftalmología', caps: ['oftalmologia'], v3: 'oftalmologia' },
  'trauma': { cat: 'Traumatología', caps: ['traumatologia'], v3: 'traumatologia' },
  'uro': { cat: 'Urología', caps: ['urologia'], v3: 'urologia' },
  'cxyanestesia': { cat: 'Cirugía General y Anestesia', cat2: 'Cirugía General', caps: ['cirugia general y anestesia', 'cirugia general'], v3: 'cirugia' },
  'obstetricia': { cat: 'Obstetricia', caps: ['obstetricia'], v3: 'obstetricia' },
  'ginecologia': { cat: 'Ginecología', caps: ['ginecologia'], v3: 'ginecologia' },
  'pediatria': { cat: 'Pediatría', caps: ['pediatria'], v3: 'pediatria' },
};

(videos.especialidades || []).forEach(function (es) {
  var specName = es.nombre;
  var map = SECMAP[norm(es.id)] || SECMAP[es.id] || { cat: null, caps: [] };
  var key = norm(specName);
  var clases = curso.filter(function (c) {
    var cs = norm(c.subsystem);
    if (map.cat == null) return false;
    if (cs !== norm(map.cat) && !(map.cat2 && cs === norm(map.cat2))) return false;
    if (map.topicFilter) return norm(c.topic).indexOf(map.topicFilter) >= 0;
    if (map.topicNot) return norm(c.topic).indexOf(map.topicNot) < 0;
    return true;
  }).sort(function (a, b) { return (a.lesson_number || 0) - (b.lesson_number || 0); });

  var v3key = map.v3 || key;
  var blocks = {};
  (v3BySpec[v3key] || []).forEach(function (c) { (blocks[c.block] = blocks[c.block] || []).push(c); });
  var bKeys = Object.keys(blocks).sort(function (a, b) { return a - b; });
  var capitulos = [];
  var capExtra = null;
  if (bKeys.length) {
    bKeys.forEach(function (bk, i) {
      var meta = blockNames[v3key + '#' + bk] || {};
      capitulos.push({ id: v3key + '-c' + bk, nombre: meta.nombre || ('Bloque ' + bk), orden: i, temas: [] });
    });
    capExtra = { id: v3key + '-extra', nombre: 'Temas complementarios', orden: capitulos.length, temas: [] };
  } else {
    capitulos.push({ id: v3key + '-c1', nombre: 'Temas del curso', orden: 0, temas: [] });
  }

  var pdfs = [];
  libros.modulos.forEach(function (m) { m.capitulos.forEach(function (c) {
    var hit = map.caps.indexOf(norm(c.capitulo)) >= 0;
    if (hit) c.pdfs.forEach(function (p) { pdfs.push(Object.assign({ capDir: c.dir, capitulo: c.capitulo }, p)); });
  }); });
  // emparejamiento tema <-> PDF por afinidad de título (arregla el desfase de numeración)
  var pdfLibres = pdfs.slice();
  // asignación global: primero los pares con afinidad alta (greedy por mejor par),
  // después se cubre el resto por cercanía de numeración (absorbe corrimientos del libro)
  function asignarPdfs(clasesList) {
    var pares = [];
    clasesList.forEach(function (c, ti) {
      var lessonT = c.lesson_number || 0;
      pdfs.forEach(function (p, pi) {
        var sc = afinidad(c.topic, p.file);
        // se acepta el par solo si el número del tema está cerca (evita cruces entre títulos casi idénticos)
        if (sc >= 0.6 && Math.abs((p.tema || 0) - lessonT) <= 6) pares.push({ ti: ti, pi: pi, sc: sc });
      });
    });
    pares.sort(function (a, b) { return b.sc - a.sc || a.pi - b.pi; });
    var temaPdf = {}, usado = {};
    pares.forEach(function (pr) { if (temaPdf[pr.ti] == null && !usado[pr.pi]) { temaPdf[pr.ti] = pr.pi; usado[pr.pi] = true; } });
    clasesList.forEach(function (c, ti) {
      if (temaPdf[ti] != null) return;
      var lesson = c.lesson_number || 0, j = -1, mejor = null, afi = 0;
      pdfs.forEach(function (p, pi) {
        if (usado[pi]) return;
        var d = Math.abs((p.tema || 0) - lesson);
        if (mejor === null || d < mejor) { mejor = d; j = pi; }
        var sc = afinidad(c.topic, p.file);
        if (sc > afi) afi = sc;
      });
      // solo se cubre si el número está cerca o hay algo de afinidad de título
      if (j >= 0 && (mejor <= 1 || afi >= 0.2)) { temaPdf[ti] = j; usado[j] = true; }
    });
    var libres = pdfs.filter(function (_, i) { return !usado[i]; });
    return { temaPdf: temaPdf, libres: libres };
  }
  var _asig = asignarPdfs(clases);
  var pdfDeTema = _asig.temaPdf;

  var vids = es.videos.slice();
  var used = {};
  var asignados = {};
  vids.forEach(function (v) {
    var best = null;
    clases.forEach(function (c) { if (asignados[c.lesson_number]) return; var s2 = sim(v.titulo, c.topic); if (!best || s2 > best.s) best = { s: s2, c: c }; });
    if (best && best.s >= 0.25) { used[v.id] = true; (asignados[best.c.lesson_number] = asignados[best.c.lesson_number] || []).push(v); }
  });
  var libre = vids.filter(function (v) { return !used[v.id]; });
  // construir temas de cada capitulo (clase + PDF 1:1 + videos matcheados)
  var bAnclas = bKeys.map(function (bk) {
    var scores = {};
    (blocks[bk] || []).forEach(function (t) { clases.forEach(function (c) { var s2 = sim(c.topic, t.title); if (s2 >= 0.3) scores[c.lesson_number] = Math.max(scores[c.lesson_number] || 0, s2); }); });
    var lessons = Object.keys(scores).map(Number).sort(function (a, b) { return a - b; });
    return { bk: bk, lessons: lessons };
  });
  function capPara(lesson) {
    if (!bAnclas.length) return capitulos[0];
    var best = null;
    bAnclas.forEach(function (b, i) {
      var min = b.lessons.length ? Math.min.apply(null, b.lessons) : Infinity;
      var next = bAnclas[i + 1] && bAnclas[i + 1].lessons.length ? Math.min.apply(null, bAnclas[i + 1].lessons) : Infinity;
      if (lesson >= min && lesson < next) { if (!best || i > best.i) best = { i: i, bk: b.bk }; }
    });
    if (best) return capitulos[best.i];
    var nearest = null;
    bAnclas.forEach(function (b, i) { b.lessons.forEach(function (L) { var d = Math.abs(L - lesson); if (!nearest || d < nearest.d) nearest = { d: d, i: i }; }); });
    return nearest ? capitulos[nearest.i] : capitulos[capitulos.length - 1];
  }
function arr(v) {
    if (Array.isArray(v)) return v;
    if (typeof v === 'string') { try { var p = JSON.parse(v); return Array.isArray(p) ? p : []; } catch (e) { return []; } }
    return [];
  }
function quizNorm(v) {
    var list = arr(v);
    if (!list.length && v && typeof v === 'object' && Array.isArray(v.questions)) list = v.questions;
    return list.map(function (qz) {
      if (!qz || typeof qz !== 'object') return null;
      var q = qz.q || qz.questionText || qz.question || '';
      var rawOpts = arr(qz.opts || qz.options || qz.answers || []);
      var opts = rawOpts.map(function (o, i) {
        if (typeof o === 'string') return { id: String.fromCharCode(65 + i), t: o, ok: false, e: '' };
        return { id: o.id || o.key || String.fromCharCode(65 + i), t: o.t || o.text || '', ok: (typeof o.ok !== 'undefined') ? !!o.ok : !!o.isCorrect, e: o.e || o.explanation || '' };
      });
      return { q: q, opts: opts };
    }).filter(function (x) { return x && x.q && x.opts.length; });
  }
  var usedLessons = {};
  function capTema(lesson, topic) {
    var best = null;
    bKeys.forEach(function (bk, i) {
      var sc = 0;
      (blocks[bk] || []).forEach(function (t) { var s2 = sim(topic, t.title); if (s2 > sc) sc = s2; });
      if (!best || sc > best.sc) best = { sc: sc, cap: capitulos[i] };
    });
    if (best && best.cap && best.sc >= 0.18) return best.cap;
    return capPara(lesson);
  }
  clases.forEach(function (c, cii) {
    var lesson = c.lesson_number || 0;
    usedLessons[lesson] = true;
    var pdf = (pdfDeTema[cii] != null) ? pdfs[pdfDeTema[cii]] : null;
    capTema(lesson, c.topic).temas.push({
      id: 't-' + key.replace(/ /g, '-') + '-' + lesson,
      lesson: lesson, titulo: c.topic, code: c.eunacom_code || "" , sit: c.eunacom_situation || null,
      clase: { art: c.article_content || '', sum: c.summary || '', pts: arr(c.key_points), quiz: quizNorm(c.quiz), tr: c.clean_transcript || '' },
      pdf: pdf ? { capDir: pdf.capDir, file: pdf.file, tema: pdf.tema, titulo: pdf.titulo } : null,
      videos: (asignados[lesson] || []).map(function (v) { return { id: v.id, titulo: v.titulo, url: v.url, youtubeId: v.youtubeId, comentario: v.comentario }; }),
    });
  });

  // dedupe: elimina clases repetidas (mismo número de tema o mismo PDF) y fusiona sus videos
  var vistosTema = {}, titulosUsados = {};
  capitulos.forEach(function (cap) {
    cap.temas = cap.temas.filter(function (t) {
      var prev = vistosTema[t.id];
      if (prev) { // misma clase repetida en el catálogo
        (t.videos || []).forEach(function (v) { if (!prev.videos.some(function (x) { return x.id === v.id; })) prev.videos.push(v); });
        if (!prev.code && t.code) { prev.code = t.code; prev.sit = t.sit; }
        if (!prev.pdf && t.pdf) prev.pdf = t.pdf;
        return false;
      }
      vistosTema[t.id] = t;
      // títulos repetidos: se distingue con el título real del PDF o con sufijo numérico
      var tk = norm(t.titulo);
      if (titulosUsados[tk]) {
        var alt = (t.pdf && t.pdf.titulo && !titulosUsados[norm(t.pdf.titulo)]) ? t.pdf.titulo : t.titulo + ' (' + (titulosUsados[tk] + 1) + ')';
        if (!titulosUsados[norm(alt)]) { t.titulo = alt; tk = norm(alt); }
      }
      titulosUsados[tk] = (titulosUsados[tk] || 0) + 1;
      return true;
    });
  });

  if (capExtra && capExtra.temas.length) capitulos.push(capExtra);

  // General / Complementario: videos sin tema + PDFs sin clase
  // PDFs del libro que no quedaron dentro de ningún tema (p. ej. clases repetidas eliminadas)
  var usadosFinal = {};
  capitulos.forEach(function (cap) { cap.temas.forEach(function (t) { if (t.pdf) usadosFinal[t.pdf.capDir + '/' + t.pdf.file] = true; }); });
  var pdfsSinTema = pdfs.filter(function (p) { return !usadosFinal[p.capDir + '/' + p.file]; });
  var general = { videos: libre, pdfs: pdfsSinTema.map(function (p) { return { titulo: p.titulo, capDir: p.capDir, file: p.file, tema: p.tema }; }) };
  var nAsig = clases.reduce(function (n, c) { return n + (asignados[c.lesson_number] || []).length; }, 0);

  secciones.push({
    id: es.id, hoja: es.hoja, nombre: specName, cover: coverSec(es.id),
    stats: { temas: clases.length, videos: es.videos.length, pdfs: pdfs.length, vAsignados: nAsig },
    capitulos: capitulos,
    general: general,
  });
  stats.temas += clases.length; stats.videos += es.videos.length; stats.pdfs += pdfs.length; stats.vAsig += nAsig;
});

var out = { secciones: secciones, meta: { totalVideosExcel: stats.videos, totalPdfs: stats.pdfs, totalTemas: stats.temas, videosAsignados: stats.vAsig, videosGeneral: stats.videos - stats.vAsig, hoja13_omitida: 16 } };
fs.writeFileSync(path.join(__dirname, 'eunacom_web', 'assets', 'data', 'secciones.json'), JSON.stringify(out));
console.log('OK secciones.json - secciones:', secciones.length);
console.log('temas:', stats.temas, '- PDFs:', stats.pdfs, '- videos:', stats.videos, '- asignados:', stats.vAsig, '- General:', stats.videos - stats.vAsig);
secciones.forEach(function (s) { console.log("  " + s.stats.temas + "t " + s.stats.videos + "v " + s.stats.pdfs + "p  " + s.nombre + " (" + s.capitulos.length + " caps)"); });
