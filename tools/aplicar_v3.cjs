#!/usr/bin/env node
// PASO 3 · Aplica la reclasificación V3 a los datos que consume la web
//  - aportes de Telegram  → seccionId / capituloId / temaId V3 (nada queda en "Material complementario")
//  - videos del Excel     → seccionId V3
//  - cuestionarios        → seccion V3 (los ensayos globales se mantienen globales)
//  - secciones.json       → añade la sección "Fundamentos (ciencias básicas)" para las ciencias básicas
// Uso: node tools/aplicar_v3.cjs [--dry]
const fs = require('fs');
const path = require('path');
const BASE = path.join(__dirname, '..');
const DRY = process.argv.indexOf('--dry') >= 0;
const R = function (p, d) { try { return JSON.parse(fs.readFileSync(path.join(BASE, p), 'utf8')); } catch (e) { return d; } };
const W = function (p, obj) { if (!DRY) fs.writeFileSync(path.join(BASE, p), JSON.stringify(obj)); };

const norm = function (s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim(); };
const STOP = new Set('de del la el los las y en a para con e o u al the and with for from of to in on at'.split(' '));
function tk(s) { return norm(s).split(' ').filter(function (w) { return w.length > 2 && !STOP.has(w); }); }
function jac(a, b) {
  const A = new Set(tk(a)), B = new Set(tk(b));
  let i = 0; A.forEach(function (w) { if (B.has(w)) i++; });
  return (A.size && B.size) ? i / (A.size + B.size - i) : 0;
}

const sec0 = R('eunacom_web/assets/data/secciones.json', { secciones: [] });
const recl = R('data/reclasificacion_v3.json', { tg: {}, videos: {}, cuest: {} });
const overrides = R('data/overrides_v3.json', {}) || {};
const tg = R('data/telegram_eunacom2026.json', { recursos: [] });
const videos = R('eunacom_web/assets/data/videos.json', {});
const cuest = R('eunacom_web/assets/data/cuestionarios.json', { cuestionarios: [], banco: { bloques: [] } });

// seccionV3 (clasificador) → id de sección de la web
const SEC_WEB = {
  cardio: 'cardio', respiratorio: 'respiratorio', gastro: 'gastro', hemato: 'hemato', nefro: 'nefro',
  reuma: 'reuma', neuro: 'neuro', endocrino: 'endocrino', diabetes: 'diabetes', infecto: 'infecto',
  psiquiatria: 'psiquiatría', pediatria: 'pediatría', ginecologia: 'ginecologia', obstetricia: 'obstetricia',
  dermato: 'dermato', oftalmo: 'oftalmo', otorrino: 'otorrino', trauma: 'trauma', cxyanestesia: 'cxyanestesia',
  saludpublica: 'saludpública', uro: 'uro', basicas: 'fundamentos',
};

// ── secciones y capítulos de la web ──
const byId = {};
sec0.secciones.forEach(function (s) { byId[s.id] = s; });

// capítulos temáticos para la nueva sección Fundamentos (ciencias básicas)
const CAPS_FUND = ['Bioquímica', 'Biología celular y molecular', 'Genética', 'Patología general', 'Farmacología básica', 'Microbiología e Inmunología'];
const FUND_PATRONES = [
  [/biochem|glycol|gluconeo|glycogen|fatty acid|ketone|amino acid|ammonia|vitamin|folate|b12|purine|pyrimidine|porphyria|bilirubin|hyperlipidem|metab|nutrient|starvation|exercise/i, 'Bioquímica'],
  [/cell |cells|cellular|dna|rna|transcript|replicat|protein|membrane|cytoskel|collagen|connective|epithel|histolog|embryolog|slidebook|slides|elisa|blot|receptor|signal/i, 'Biología celular y molecular'],
  [/gene|genetic|genom|meiosis|hardy|pedigree|imprint|trisom|deletion syndrome|trinucleotide|mutation|karyotype/i, 'Genética'],
  [/patholog|apoptosis|necrosis|neoplas|inflamm|radical|carcinogen|calcification|hemodynamic|immunopath/i, 'Patología general'],
  [/pharmac|drug|dose response|elimination|pharmacokinet|antimetabolite|alkylating|platinum|microtubule|topoisomerase|chemotherap/i, 'Farmacología básica'],
  [/microbio|bacteri|gram|virulence|staphyl|streptoc|culture|mycobact|spirochet|ricketts|helminth|protozoa|fungal|virus|immunolog|antigen|antibody|hypersensitiv/i, 'Microbiología e Inmunología'],
];
function capFundamentos(nombre) {
  for (var i = 0; i < FUND_PATRONES.length; i++) if (FUND_PATRONES[i][0].test(nombre)) return FUND_PATRONES[i][1];
  return 'Patología general';
}

// crea la sección Fundamentos si hay aportes que la necesiten
if (!byId['fundamentos']) {
  sec0.secciones.push({
    id: 'fundamentos', hoja: 'Fundamentos', nombre: 'Fundamentos (ciencias básicas)',
    cover: 'assets/img/portada-fundamentos.svg', stats: {},
    capitulos: CAPS_FUND.map(function (c, i) { return { id: 'fundamentos-c' + (i + 1), nombre: c, orden: i + 1, temas: [] }; }),
    general: { videos: [], pdfs: [] }, fundamentos: true,
  });
  byId['fundamentos'] = sec0.secciones[sec0.secciones.length - 1];
}

function capituloDe(secId, capV3, nombre) {
  var s = byId[secId];
  if (!s) return { id: 'complementario', nombre: 'Material del canal' };
  if (secId === 'fundamentos') {
    var cf = capFundamentos(nombre);
    var cap = s.capitulos.filter(function (c) { return c.nombre === cf; })[0] || s.capitulos[0];
    return { id: cap.id, nombre: cap.nombre };
  }
  var caps = s.capitulos || [];
  if (!caps.length) return { id: 'complementario', nombre: 'Material del canal' };
  if (capV3) {
    var best = null, bs = 0;
    caps.forEach(function (c) { var sc = jac(capV3 + ' ' + (capV3 || ''), c.nombre); if (sc > bs) { best = c; bs = sc; } });
    if (best && bs > 0.12) return { id: best.id, nombre: best.nombre };
  }
  // sin capítulo claro → primer capítulo de la especialidad (nunca fuera del curso)
  return { id: caps[0].id, nombre: caps[0].nombre };
}
function temaDe(secId, capId, temaV3) {
  if (!temaV3) return null;
  var s = byId[secId]; if (!s) return null;
  var cap = (s.capitulos || []).filter(function (c) { return c.id === capId; })[0];
  if (!cap) return null;
  var best = null, bs = 0;
  (cap.temas || []).forEach(function (t) { var sc = jac(temaV3, t.titulo); if (sc > bs) { best = t; bs = sc; } });
  return (best && bs >= 0.35) ? { id: best.id, titulo: best.titulo } : null;
}


// ── 1. aportes de Telegram ──
let movidos = 0, aFundamentos = 0;
tg.recursos.forEach(function (r) {
  const c = recl.tg[r.id] || overrides[r.id] || {};
  const secId = SEC_WEB[c.seccionV3] || null;
  if (!secId) return;
  const cap = capituloDe(secId, c.capituloV3, r.nombreArchivo || r.titulo || '');
  const tem = temaDe(secId, cap.id, c.temaV3);
  if (r.seccionId !== secId) movidos++;
  if (secId === 'fundamentos') aFundamentos++;
  r.seccionId = secId;
  r.seccionNombre = byId[secId] ? byId[secId].nombre : secId;
  r.capituloId = cap.id;
  r.capituloNombre = cap.nombre;
  r.temaId = tem ? tem.id : null;
  r.temaTitulo = tem ? tem.titulo : null;
  r.destino = tem ? 'tema' : 'capitulo';
  r.capaV3 = c.capa || 'diccionario';
  r.confianzaV3 = c.confianza !== undefined ? c.confianza : 0.5;
  r.nivelV3 = tem ? 'tema' : 'capitulo';
});
tg.resumen = tg.resumen || {};
tg.resumen.porSeccion = {};
tg.resumen.porDestino = {};
tg.resumen.porNivel = {};
tg.recursos.forEach(function (r) {
  tg.resumen.porSeccion[r.seccionId] = (tg.resumen.porSeccion[r.seccionId] || 0) + 1;
  tg.resumen.porDestino[r.destino] = (tg.resumen.porDestino[r.destino] || 0) + 1;
  tg.resumen.porNivel[r.nivelV3] = (tg.resumen.porNivel[r.nivelV3] || 0) + 1;
});
tg.resumen.reclasificadoV3 = true;

// ── 2. videos del Excel ──
let vMov = 0;
(videos.especialidades || []).forEach(function (s) {
  (s.videos || []).forEach(function (v) {
    const c = recl.videos['v_' + v.id] || {};
    const secId = SEC_WEB[c.seccionV3] || s.id;
    if (v.seccionId && v.seccionId !== secId) vMov++;
    v.seccionV3 = c.seccionV3 || null;
    v.seccionId = secId;
    v.capaV3 = c.capa || null;
  });
});

// ── 3. cuestionarios ──
let cMov = 0, globales = 0;
cuest.cuestionarios.forEach(function (c0) {
  const c = recl.cuest[c0.id] || {};
  if (c.capa === 'ensayo-global' || !c.seccionV3) {
    c0.seccion = c0.seccion || 'general';
    c0.globalV3 = true;
    globales++;
    return;
  }
  const secId = SEC_WEB[c.seccionV3];
  if (!secId) return;
  if (c0.seccion !== secId) cMov++;
  c0.seccion = secId;
  c0.seccionNombre = byId[secId] ? byId[secId].nombre : secId;
  c0.capaV3 = c.capa;
});

// ── 4. escribir todo ──
W('data/telegram_eunacom2026.json', tg);
W('eunacom_web/assets/data/telegram_eunacom2026.json', tg);
W('eunacom_web/assets/data/videos.json', videos);
W('eunacom_web/assets/data/cuestionarios.json', cuest);
W('eunacom_web/assets/data/secciones.json', sec0);
if (!DRY) fs.writeFileSync(path.join(BASE, 'eunacom_web/assets/data/telegram_eunacom2026.js'), 'window.TELEGRAM_DATA = ' + JSON.stringify(tg) + ';');

const dg = tg.resumen.porSeccion, dl = tg.resumen.porNivel;
console.log('PASO 3 · APLICADO A LA WEB' + (DRY ? '  (dry-run)' : ''));
console.log('  aportes Telegram movidos:', movidos, '· a Fundamentos:', aFundamentos);
console.log('  niveles:', JSON.stringify(dl));
console.log('  cuestionarios con especialidad:', cuest.cuestionarios.length - globales, '· ensayos globales (legítimos):', globales, '· ajustados:', cMov);
console.log('  aportes por sección V3:');
Object.keys(dg).sort(function (a, b) { return dg[b] - dg[a]; }).forEach(function (k) {
  console.log('     ' + String(k).padEnd(16) + String(dg[k]).padStart(4) + '   ' + ((byId[k] || {}).nombre || ''));
});
const sinSec = tg.recursos.filter(function (r) { return !r.seccionId; }).length;
console.log('  ► aportes SIN sección (Material complementario):', sinSec, '(' + (sinSec / tg.recursos.length * 100).toFixed(1) + '%)');
console.log('OK -> datos de la web actualizados');
