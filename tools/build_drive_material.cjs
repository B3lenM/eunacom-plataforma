// Genera eunacom_web/assets/data/drive_material.json a partir de la carpeta pública de Google Drive.
// No descarga archivos: solo lee el listado (embeddedfolderview) y guarda metadatos + IDs.
// Uso: node tools/build_drive_material.cjs
const fs = require('fs');
const path = require('path');

const ROOT_ID = '1DPYky_tijUAuWHYsS59idSWfqYZfHN4Y';
const OUT = path.join(__dirname, '..', 'eunacom_web', 'assets', 'data', 'drive_material.json');

function decodeTitle(t) {
  try { return decodeURIComponent(String(t).replace(/\+/g, ' ')); }
  catch (e) { return String(t).replace(/\+/g, ' '); }
}
async function fetchList(id) {
  const r = await fetch('https://drive.google.com/embeddedfolderview?id=' + id + '#list', {
    headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36' }
  });
  return r.ok ? r.text() : '';
}
function parse(html) {
  const out = [];
  const re = /<div class="flip-entry" id="entry-([^"]+)"[^>]*>([\s\S]*?)<div class="flip-entry-title">([\s\S]*?)<\/div>/g;
  let m;
  while ((m = re.exec(html))) {
    const id = m[1], body = m[2];
    const title = decodeTitle(m[3].replace(/<[^>]+>/g, '').trim());
    const kind = /folders\//.test(body) ? 'folder' : 'file';
    out.push({ id, title, kind });
  }
  return out;
}

const ESP = {
  'capitulo practico endocrinologia': ['Endocrinología', 'Práctico'],
  'capitulo teorico respiratorio': ['Respiratorio', 'Teórico'],
  'capitulo practico respiratorio': ['Respiratorio', 'Práctico'],
  'capitulo laboratorio clinico': ['Laboratorio clínico', ''],
  'capitulo practico cuidados paliativos': ['Cuidados paliativos', 'Práctico'],
  'capitulo practico medicina familiar': ['Medicina familiar', 'Práctico'],
  'capitulo practico de reumatologia': ['Reumatología', 'Práctico'],
  'capitulo teorico traumatologia': ['Traumatología', 'Teórico'],
  'cardiologia teorico': ['Cardiología', 'Teórico'],
  'cirugia practico': ['Cirugía', 'Práctico'],
  'curso practico de nutricion y diabetes': ['Nutrición y diabetes', 'Práctico'],
  'curso practico traumatologia procedimientos': ['Traumatología', 'Procedimientos'],
  'dermatologia teorico': ['Dermatología', 'Teórico'],
  'hematologia teorico': ['Hematología', 'Teórico'],
  'hematologia oncologia practico': ['Hematología-Oncología', 'Práctico'],
  'med309a imagenologia': ['Imagenología', ''],
  'medicina interna teorico': ['Medicina interna', 'Teórico'],
  'nefrologia curso practico': ['Nefrología', 'Práctico'],
  'pediatria practico': ['Pediatría', 'Práctico'],
  'practico cardiologia': ['Cardiología', 'Práctico']
};
const INFO_FOLDERS = ['informaciones generales', 'rotacion practica medicina interna'];
function normKey(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}
// corrige mojibake UTF-8 leído como latin-1 (p. ej. «ElectrocardiografÃ­a» → «Electrocardiografía»)
function cleanName(s) {
  s = String(s || '').normalize('NFC');
  if (/[\u00C2\u00C3]/.test(s)) {
    try {
      const f = Buffer.from(s, 'latin1').toString('utf8');
      if (f.indexOf('\uFFFD') < 0) s = f.normalize('NFC');
    } catch (e) { }
  }
  return s;
}
function clasif(nombre) {
  const k = normKey(nombre);
  if (INFO_FOLDERS.indexOf(k) >= 0) return { bloque: 'info', esp: k.indexOf('rotacion') >= 0 ? 'Medicina interna (rotación)' : '', tipo: '' };
  const direct = ESP[k];
  if (direct) return { bloque: 'estudio', esp: direct[0], tipo: direct[1] };
  const hit = Object.keys(ESP).filter(function (x) { return k.indexOf(x) >= 0; })[0];
  if (hit) return { bloque: 'estudio', esp: ESP[hit][0], tipo: ESP[hit][1] };
  return { bloque: 'estudio', esp: '', tipo: '' };
}
function tipoArchivo(ext) {
  if (ext === 'pdf') return { k: 'pdf', vista: 'preview' };
  if (['mp4', 'mov', 'webm'].indexOf(ext) >= 0) return { k: 'video', vista: 'preview' };
  if (['png', 'jpg', 'jpeg', 'webp', 'gif'].indexOf(ext) >= 0) return { k: 'imagen', vista: 'drive' };
  if (['docx', 'doc'].indexOf(ext) >= 0) return { k: 'doc', vista: 'drive' };
  if (['pptx', 'ppt'].indexOf(ext) >= 0) return { k: 'ppt', vista: 'drive' };
  if (['xlsx', 'xls', 'csv'].indexOf(ext) >= 0) return { k: 'xls', vista: 'drive' };
  if (['html', 'htm'].indexOf(ext) >= 0) return { k: 'html', vista: 'drive' };
  if (['zip', 'rar', '7z'].indexOf(ext) >= 0) return { k: 'zip', vista: 'drive' };
  return { k: 'otro', vista: 'drive' };
}
function extDe(nombre) {
  const m = String(nombre).toLowerCase().match(/\.([a-z0-9]{2,5})$/);
  return m ? m[1] : '';
}
function archivo(e) {
  const ext = extDe(e.title);
  const t = tipoArchivo(ext);
  return {
    id: e.id, n: cleanName(e.title), ext: ext, k: t.k, vista: t.vista,
    preview: t.vista === 'preview' ? ('https://drive.google.com/file/d/' + e.id + '/preview') : '',
    abrir: 'https://drive.google.com/file/d/' + e.id + '/view',
    descargar: 'https://drive.google.com/uc?export=download&id=' + e.id
  };
}

// ── recorrido: raíz → carpetas (1 nivel) → archivos ──
async function main() {
  const rootHtml = await fetchList(ROOT_ID);
  const rootEntries = parse(rootHtml);
  const carpetas = [];
  const sueltos = [];
  for (const e of rootEntries) {
    if (e.kind === 'folder') {
      const html = await fetchList(e.id);
      const hijos = parse(html);
      const c = clasif(e.title);
      const archivos = hijos.filter(function (x) { return x.kind === 'file'; }).map(archivo);
      // si hubiera subcarpetas, se recorren también (1 nivel más)
      for (const sub of hijos.filter(function (x) { return x.kind === 'folder'; })) {
        const h2 = await fetchList(sub.id);
        parse(h2).filter(function (x) { return x.kind === 'file'; }).forEach(function (f) { archivos.push(archivo(f)); });
      }
      archivos.sort(function (a, b) { return a.n.localeCompare(b.n, 'es'); });
      carpetas.push({ id: e.id, nombre: cleanName(e.title), bloque: c.bloque, esp: c.esp, tipo: c.tipo, n: archivos.length, archivos: archivos });
    } else {
      sueltos.push(archivo(e));
    }
  }
  // archivos sueltos en la raíz: si ya existe el mismo nombre (normalizado) en una carpeta, se ignora
  const porTitulo = {};
  carpetas.forEach(function (c) { c.archivos.forEach(function (a) { const k = normKey(a.n); (porTitulo[k] = porTitulo[k] || []).push(c.nombre); }); });
  sueltos.forEach(function (a) {
    const k = normKey(a.n);
    if (porTitulo[k] && porTitulo[k].length) return;      // mismo archivo ya está en una carpeta
    const info = carpetas.filter(function (c) { return c.bloque === 'info'; })[0];
    if (info) { info.archivos.push(a); info.n = info.archivos.length; (porTitulo[k] = porTitulo[k] || []).push(info.nombre); }
  });
  // duplicados internos: mismo nombre normalizado en varias carpetas → se anota en "tambien"
  carpetas.forEach(function (c) {
    c.archivos.forEach(function (a) {
      const otros = (porTitulo[normKey(a.n)] || []).filter(function (x) { return x !== c.nombre; });
      if (otros.length) a.tambien = otros;
    });
  });
  // orden: estudio (por especialidad) y luego info
  carpetas.sort(function (a, b) {
    if (a.bloque !== b.bloque) return a.bloque === 'estudio' ? -1 : 1;
    return (a.esp || 'zzz').localeCompare(b.esp || 'zzz', 'es') || a.nombre.localeCompare(b.nombre, 'es');
  });
  // ── PPT/PPTX: clasificación por vídeo (o tema) + material extra ──
  // clave = nombre del archivo sin extensión, normalizado (minúsculas, sin tildes ni signos)
  const PPT_DESTINO = {
    'clase anemia meduc': { videos: ['hemato_2'] },
    'hemato intro 2026 1': { videos: ['hemato_2'] },
    'electrocardiografia 2026': { videos: ['cardio_18'] },
    'signos basicos en rxtx': { videos: ['respiratorio_19'] },
    'fiebre 2026': { videos: ['infecto_47'] },
    'ira clase clinicas2 2026': { videos: ['nefro_4'] },
    'presentacion sd confusional agudo 2026': { videos: ['neuro_2'] },
    'sepsis curso clinicas 3': { temas: ['t-infectologia-1'] },
    'tep pregrado agosto 2026': { videos: ['respiratorio_37', 'cardio_46'] },
    'urgencias tmt infantil': { videos: ['trauma_15'] },
    'baja de peso 2': {},
    'comunicacion y profesionalismo 2026': {}
  };
  const pptsUniq = {};
  carpetas.forEach(function (c) {
    c.archivos.forEach(function (a) {
      if (a.k !== 'ppt') return;
      const k = normKey(String(a.n).replace(/\.[a-z0-9]{2,5}$/i, ''));
      if (!pptsUniq[k]) pptsUniq[k] = { key: k, id: a.id, n: a.n, ext: a.ext, k: 'ppt', vista: 'drive', preview: '', abrir: a.abrir, descargar: a.descargar, carpetas: [] };
      if (pptsUniq[k].carpetas.indexOf(c.nombre) < 0) pptsUniq[k].carpetas.push(c.nombre);
    });
  });
  const porVideo = {}, porTema = {}, extra = [];
  Object.keys(pptsUniq).sort().forEach(function (k) {
    const p = pptsUniq[k];
    const d = PPT_DESTINO[k];
    if (!d) { console.log('  ⚠ PPT sin destino (va a Material extra):', p.n); extra.push(p); return; }
    let puso = false;
    (d.videos || []).forEach(function (vid) { (porVideo[vid] = porVideo[vid] || []).push(p); puso = true; });
    (d.temas || []).forEach(function (tid) { (porTema[tid] = porTema[tid] || []).push(p); puso = true; });
    if (!puso) extra.push(p);
  });
  // validación: los ids de vídeo/tema deben existir (y el vídeo estar asignado a algún tema)
  try {
    const vjson = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'eunacom_web', 'assets', 'data', 'videos.json'), 'utf8'));
    const vids = {}; vjson.especialidades.forEach(function (s) { s.videos.forEach(function (v) { vids[v.id] = 1; }); });
    const sjson = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'eunacom_web', 'assets', 'data', 'secciones.json'), 'utf8'));
    const tids = {}, usados = {};
    sjson.secciones.forEach(function (sec) { sec.capitulos.forEach(function (cap) { cap.temas.forEach(function (t) { tids[t.id] = 1; (t.videos || []).forEach(function (v) { usados[v.id] = 1; }); }); }); });
    Object.keys(porVideo).forEach(function (v) { if (!vids[v]) console.warn('  ⚠ vídeo inexistente:', v); else if (!usados[v]) console.warn('  ⚠ vídeo no está en ningún tema:', v); });
    Object.keys(porTema).forEach(function (t2) { if (!tids[t2]) console.warn('  ⚠ tema inexistente:', t2); });
  } catch (e) { console.warn('  (no se pudo validar vídeos/temas:', e.message + ')'); }
  const ppts = { total: Object.keys(pptsUniq).length, porVideo: porVideo, porTema: porTema, extra: extra };
  const totalArchivos = carpetas.reduce(function (n, c) { return n + c.n; }, 0);
  const out = {
    v: 2,
    generado: new Date().toISOString(),
    rootId: ROOT_ID,
    rootUrl: 'https://drive.google.com/drive/folders/' + ROOT_ID,
    totalCarpetas: carpetas.length,
    totalArchivos: totalArchivos,
    carpetas: carpetas,
    ppts: ppts
  };
  fs.writeFileSync(OUT, JSON.stringify(out));
  console.log('PPT/PPTX únicos:', ppts.total, '· en vídeos:', Object.keys(porVideo).length, 'vídeos · en temas:', Object.keys(porTema).length, 'temas · extra:', extra.length);
  Object.keys(porVideo).forEach(function (v) { console.log('   ' + v + ' →', porVideo[v].map(function (p) { return p.n; }).join(' + ')); });
  Object.keys(porTema).forEach(function (t3) { console.log('   [tema] ' + t3 + ' →', porTema[t3].map(function (p) { return p.n; }).join(' + ')); });
  extra.forEach(function (p) { console.log('   [extra]', p.n); });
  console.log('carpetas:', carpetas.length, '· archivos:', totalArchivos, '· tamaño JSON:', (fs.statSync(OUT).size / 1024).toFixed(1) + ' KB');
  carpetas.forEach(function (c) {
    const k = {};
    c.archivos.forEach(function (a) { k[a.k] = (k[a.k] || 0) + 1; });
    console.log('  [' + (c.bloque === 'info' ? 'INFO' : 'ESTUDIO') + '] ' + c.nombre + ' (' + c.n + ') · ' + JSON.stringify(k) + (c.esp ? ' · ' + c.esp + (c.tipo ? ' · ' + c.tipo : '') : ''));
  });
}
main().catch(function (e) { console.error('ERROR', e); process.exit(1); });

