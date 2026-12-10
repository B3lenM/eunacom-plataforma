#!/usr/bin/env node
// PASO 1 · Diagnóstico del material actual frente a la taxonomía maestra de libro_eunacom_v3
// - Extrae el árbol oficial V3 (Módulo → Sección/Capítulo → Tema) desde libros.json + clases-v3
// - Cuenta, por fuente, cuánto material está clasificado por especialidad V3 vs botado en "Complementario/General"
// - Lista los residuales (candidatos a overrides manuales)
// Uso:  node tools/diagnostico_v3.cjs [--residuales N]
const fs = require('fs');
const path = require('path');
const BASE = path.join(__dirname, '..');
const R = function (p, def) { try { return JSON.parse(fs.readFileSync(path.join(BASE, p), 'utf8')); } catch (e) { return def; } };

// ── árbol oficial V3 ──
function arbolV3() {
  const libros = R('eunacom_web/assets/data/libros.json', { modulos: [] });
  const idx = R('eunacom-app-v2/public/data/clases-v3/index.json', { modules: [] });
  const caps = {}, temas = [];
  libros.modulos.forEach(function (m) {
    m.capitulos.forEach(function (c) {
      const key = (c.keys && c.keys[0]) || c.capitulo.toLowerCase();
      caps[key] = { modulo: m.name, capitulo: c.capitulo, dir: c.dir, nPdfs: c.n, temas: c.pdfs.map(function (p) { return p.titulo || p.file; }) };
      c.pdfs.forEach(function (p) { temas.push({ key: key, capitulo: c.capitulo, titulo: p.titulo || p.file, file: p.file }); });
    });
  });
  const bloques = [];
  idx.modules.forEach(function (m) {
    m.specialties.forEach(function (s) {
      (s.blocks || []).forEach(function (b) { bloques.push({ seccion: s.key, seccionNombre: s.name, bloque: b.n, nombre: b.name, ids: (b.ids || []).length }); });
    });
  });
  return { modulos: libros.modulos.length, capitulos: Object.keys(caps).length, temas: temas.length, caps: caps, listaTemas: temas, bloques: bloques };
}

// ── desglose temático de los residuales: ¿clínico recuperable o ciencia básica? ──
var AREAS = [
  ['cardio', ['cardiac', 'cardio', 'heart', 'ecg', 'arrhythm', 'ischemi', 'valvul', 'myocard', 'hypertens', 'infarction', 'angina', 'coronar']],
  ['respiratorio', ['pulmon', 'respirat', 'lung', 'asthma', 'copd', 'pneumon', 'airway', 'ventilat']],
  ['gastro', ['gastro', 'intestin', 'liver', 'hepat', 'colon', 'pancrea', 'biliar', 'digest', 'esophag', 'stomach', 'diarrh', 'bowel']],
  ['hemato', ['hemat', 'blood', 'anemi', 'coagul', 'platelet', 'leukem', 'lymphom', 'transfus', 'hemoglobin']],
  ['nefro', ['renal', 'nephro', 'kidney', 'dialys', 'electrolyt', 'glomerul', 'urolog', 'prostate', 'bladder']],
  ['reuma', ['rheum', 'arthrit', 'lupus', 'vasculit', 'immunolog', 'autoimmune', 'gout']],
  ['neuro', ['neuro', 'brain', 'stroke', 'seizur', 'epilep', 'headach', 'dementia', 'spinal cord', 'cerebr', 'psychiatr', 'mental']],
  ['endocrino', ['endocrin', 'thyroid', 'adrenal', 'pituitar', 'hormone', 'diabet', 'insulin', 'lipid', 'calcium']],
  ['infecto', ['infect', 'microbio', 'bacteri', 'virus', 'viral', 'fungal', 'parasit', 'antibiot', 'sepsis', 'hiv', 'vaccin', 'immuniz']],
  ['pediatria', ['pediat', 'neonat', 'infant', 'child', 'newborn', 'adolescen']],
  ['ginecologia', ['gynec', 'uter', 'ovar', 'breast', 'menstrua', 'pregnan', 'obstet', 'prenat', 'contracep', 'pelvic']],
  ['dermato', ['dermat', 'skin', 'psorias', 'acne']],
  ['oftalmo', ['ophthalm', 'visual', 'retina', 'glaucom']],
  ['otorrino', ['otolar', 'hearing', 'sinus', 'throat', 'auditory', 'laryng']],
  ['trauma', ['orthoped', 'fracture', 'musculoskelet', 'trauma', 'bone', 'spine']],
  ['cxyanestesia', ['surg', 'anesthe', 'operat', 'perioperat', 'hernia', 'laparoscop', 'wound', 'suture', 'abdomen']],
  ['saludpublica', ['public health', 'epidemiol', 'biostat', 'ethics', 'screening', 'prevent']],
  ['basicas', ['dna', 'rna', 'gene', 'genetic', 'biolog', 'molecul', 'protein', 'enzym', 'biochem', 'histolog', 'embryolog', 'physiolog', 'cell', 'metabolism', 'receptor', 'signal', 'transcript', 'replicat', 'elisa', 'blot', 'cytoskelet', 'connective tissue', 'clicker', 'slidebook', 'usmle']],
];
function areaDe(nombre) {
  const t = String(nombre || '').toLowerCase();
  for (var i = 0; i < AREAS.length; i++) { for (var j = 0; j < AREAS[i][1].length; j++) if (t.indexOf(AREAS[i][1][j]) >= 0) return AREAS[i][0]; }
  return 'sin-area';
}
function desglose(lista, campo) {
  const c = {};
  lista.forEach(function (x) { var a = areaDe(x[campo] || x.titulo || ''); c[a] = (c[a] || 0) + 1; });
  return c;
}



function main() {
  const NRES = (function () { var i = process.argv.indexOf('--residuales'); return i > 0 ? (+process.argv[i + 1] || 12) : 12; })();
  const arbol = arbolV3();
  const tg = R('data/telegram_eunacom2026.json', { recursos: [] });
  const videos = R('eunacom_web/assets/data/videos.json', {});
  const secciones = (R('eunacom_web/assets/data/secciones.json', { secciones: [] }).secciones) || [];
  const cuest = R('eunacom_web/assets/data/cuestionarios.json', { cuestionarios: [], banco: { bloques: [] } });

  console.log('══ ÁRBOL MAESTRO libro_eunacom_v3 ══');
  console.log('  módulos:', arbol.modulos, '· secciones/capítulos:', arbol.capitulos, '· temas V3:', arbol.temas, '· bloques (clases-v3):', arbol.bloques.length);
  console.log('  secciones V3:', Object.keys(arbol.caps).join(', '));

  const tgTema = tg.recursos.filter(function (r) { return r.seccionId; });
  const tgGen = tg.recursos.filter(function (r) { return !r.seccionId; });
  const vEsp = (videos.especialidades || []).reduce(function (n, s) { return n + (s.videos || []).length; }, 0);
  const vOtros = ['ensayos', 'documentos', 'notas', 'repasos', 'recon_repasos', 'pediatria_pruebas'].map(function (k) {
    const a = videos[k];
    return { grupo: k, n: Array.isArray(a) ? a.length : (a && typeof a === 'object' ? Object.keys(a).length : 0) };
  });
  let apuntes = 0, temasSec = 0, pdfsTema = 0, vidsTema = 0;
  secciones.forEach(function (s) {
    (s.capitulos || []).forEach(function (c) {
      (c.temas || []).forEach(function (t) {
        temasSec++; if (t.clase && t.clase.art) apuntes++; if (t.pdf) pdfsTema++; vidsTema += (t.videos || []).length;
      });
    });
  });
  const cuestGen = cuest.cuestionarios.filter(function (c) { return !c.seccion || c.seccion === 'general'; });

  console.log('\n══ ESTADO ACTUAL (ANTES) ══');
  console.log('  TELEGRAM        :', tg.recursos.length, '· en especialidad V3:', tgTema.length, '· sin especialidad:', tgGen.length);
  console.log('  VIDEOS (Excel)  :', vEsp, 'en', (videos.especialidades || []).length, 'especialidades ·', vOtros.map(function (o) { return o.grupo + ':' + o.n; }).join(' · '));
  console.log('  APUNTES (web)   :', apuntes, 'de', temasSec, 'temas · PDFs de tema:', pdfsTema, '· videos de tema:', vidsTema);
  console.log('  LIBRO V3        :', arbol.temas, 'temas con PDF en', arbol.capitulos, 'capítulos');
  console.log('  CUESTIONARIOS   :', cuest.cuestionarios.length, '+ banco:', (cuest.banco ? cuest.banco.totalBloques : 0), '· sin especialidad:', cuestGen.length);

  const totGeneral = tgGen.length + cuestGen.length;
  const totMaterial = tg.recursos.length + cuest.cuestionarios.length;
  console.log('\n  ► BOTADO en "Complementario/General":', totGeneral, 'de', totMaterial, '(' + (totGeneral / totMaterial * 100).toFixed(1) + '%)');
  console.log('\n══ RESIDUALES (muestra de ' + NRES + ' por fuente) ══');
  const dg = desglose(tgGen, 'nombreArchivo');
  const clinicos = Object.keys(dg).filter(function (k) { return k !== 'basicas' && k !== 'sin-area'; }).reduce(function (n, k) { return n + dg[k]; }, 0);
  console.log('  Desglose de los', tgGen.length, 'aportes sin especialidad:');
  Object.keys(dg).sort(function (a, b) { return dg[b] - dg[a]; }).forEach(function (k) {
    console.log('     ' + k.padEnd(14) + String(dg[k]).padStart(4) + (k === 'basicas' ? '   ← ciencias básicas (no clínico)' : k === 'sin-area' ? '   ← genérico/administrativo' : '   ← recuperable a su capítulo V3'));
  });
  console.log('  ► recuperables a una especialidad V3:', clinicos, '· ciencias básicas:', (dg.basicas || 0), '· sin área:', (dg['sin-area'] || 0));
  tgGen.slice(0, NRES).forEach(function (r) { console.log('   tg    ', String(r.nombreArchivo || r.titulo).slice(0, 78)); });
  cuestGen.slice(0, NRES).forEach(function (c) { console.log('   cuest ', String(c.nombre).slice(0, 78)); });

  const snapshot = {
    generado: new Date().toISOString(),
    arbol: { modulos: arbol.modulos, secciones: arbol.capitulos, temas: arbol.temas, bloques: arbol.bloques.length },
    antes: {
      telegram: { total: tg.recursos.length, enEspecialidad: tgTema.length, general: tgGen.length },
      videos: { total: vEsp, especialidades: (videos.especialidades || []).length, grupos: vOtros },
      apuntes: { temasWeb: temasSec, apuntes: apuntes, pdfsTema: pdfsTema, videosTema: vidsTema },
      libroV3: { temas: arbol.temas, capitulos: arbol.capitulos },
      cuestionarios: { total: cuest.cuestionarios.length, banco: cuest.banco ? cuest.banco.totalBloques : 0, general: cuestGen.length },
      enGeneralPct: +(totGeneral / totMaterial * 100).toFixed(1),
    },
  };
  fs.mkdirSync(path.join(BASE, 'data'), { recursive: true });
  fs.writeFileSync(path.join(BASE, 'data', 'diagnostico_v3_antes.json'), JSON.stringify(snapshot, null, 1));
  fs.writeFileSync(path.join(BASE, 'data', 'arbol_v3.json'), JSON.stringify(arbol, null, 1));
  console.log('\nOK -> data/diagnostico_v3_antes.json + data/arbol_v3.json');
}
main();
