#!/usr/bin/env node
// ══════════════════════════════════════════════════════════════
// importar_banco.cjs · Importador del Banco v2 (CSV o JSON)
//   node tools/importar_banco.cjs <archivo.csv|json> [--publicar] [--dry] [--out ruta]
//   --publicar  deja las preguntas nuevas como 'aprobada' (por defecto entran como 'borrador')
//   --dry       valida y muestra el reporte sin escribir nada
//
// Esquema v2 de cada pregunta:
//   enunciado, a..e (5 alternativas), correcta (a-e), explicacion,
//   explicacion_a..e (opcional), area, subarea, dificultad (1-3),
//   referencia (guía/norma/texto) + anio, imagen (opcional), tags, estadoRevision
// Salida: eunacom_web/assets/data/banco_importado.json (sólo se muestran las 'aprobada')
// ══════════════════════════════════════════════════════════════
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const DATA = path.join(ROOT, 'eunacom_web', 'assets', 'data');
const DEF_OUT = path.join(DATA, 'banco_importado.json');
let CFG = { areas: [] };
try { CFG = JSON.parse(fs.readFileSync(path.join(DATA, 'examen_config.json'), 'utf8')); } catch (e) { }

function norm(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim(); }

// parser CSV mínimo con comillas dobles
function parseCSV(txt) {
  const rows = []; let row = [], cell = '', q = false;
  txt = String(txt || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  for (let i = 0; i < txt.length; i++) {
    const ch = txt[i];
    if (q) {
      if (ch === '"') { if (txt[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell.length || row.length) { row.push(cell); rows.push(row); }
  if (!rows.length) return { headers: [], items: [] };
  const headers = rows[0].map(function (h) { return norm(h).replace(/\s+/g, '_'); });
  const items = rows.slice(1).filter(function (r) { return r.some(function (c) { return String(c).trim(); }); }).map(function (r) {
    const o = {}; headers.forEach(function (h, j) { o[h] = (r[j] === undefined ? '' : String(r[j])).trim(); });
    return o;
  });
  return { headers: headers, items: items };
}

// área: acepta id del config (mi, ped…) o una de sus secciones (cardio, pediatria…)
function mapArea(v) {
  const k = norm(v).replace(/\s+/g, '');
  if (!k) return null;
  for (const a of CFG.areas || []) {
    if (norm(a.id) === k || norm(a.nombre).replace(/\s+/g, '') === k) return a.id;
    for (const s of (a.secciones || [])) if (norm(s).replace(/\s+/g, '') === k) return a.id;
  }
  return null;
}

function validarPregunta(raw, i, opts) {
  const errores = [], avisos = [];
  const r = {};
  Object.keys(raw || {}).forEach(function (k) { r[norm(k).replace(/\s+/g, '_')] = raw[k]; });
  if (Array.isArray(r.alternativas)) {   // forma JSON: [{letra, texto}]
    r.alternativas.forEach(function (al) { if (al && al.letra !== undefined) r[String(al.letra).toLowerCase()] = al.texto || al.text || ''; });
  }
  const txt = function (k) { return String(r[k] === undefined || r[k] === null ? '' : r[k]).trim(); };

  const enunciado = txt('enunciado');
  if (enunciado.length < 20) errores.push('enunciado ausente o demasiado corto (' + enunciado.length + ' car.)');

  const alternativas = [];
  ['a', 'b', 'c', 'd', 'e'].forEach(function (l) {
    const t = txt(l) || txt('alternativa_' + l) || txt('opcion_' + l);
    if (t) alternativas.push({ letra: l, texto: t });
  });
  if (alternativas.length !== 5) errores.push('se requieren 5 alternativas (a-e); hay ' + alternativas.length);

  const correcta = norm(txt('correcta')).slice(0, 1);
  if (!/^[a-e]$/.test(correcta)) errores.push('«correcta» debe ser una letra a-e (viene: "' + txt('correcta') + '")');

  const explicacion = txt('explicacion');
  if (explicacion.length < 15) errores.push('explicacion de la correcta ausente o muy corta');

  const explicaciones = {};
  ['a', 'b', 'c', 'd', 'e'].forEach(function (l) { const e = txt('explicacion_' + l); if (e) explicaciones[l] = e; });
  if (r.explicaciones && typeof r.explicaciones === 'object') Object.keys(r.explicaciones).forEach(function (l) { if (r.explicaciones[l]) explicaciones[norm(l).slice(0, 1)] = String(r.explicaciones[l]).trim(); });
  const faltan = ['a', 'b', 'c', 'd', 'e'].filter(function (l) { return !explicaciones[l]; });
  if (faltan.length) avisos.push('sin explicación por alternativa en: ' + faltan.join(', '));

  const area = mapArea(txt('area') || txt('especialidad'));
  if (!area) errores.push('«area» inválida: "' + txt('area') + '" (usa mi/ped/obgyn/cir/psq/esp/sp o una sección)');
  const subarea = txt('subarea') || txt('subárea') || txt('tema');

  let dificultad = null;
  if (txt('dificultad')) {
    const d = parseInt(txt('dificultad'), 10);
    if (isNaN(d) || d < 1 || d > 3) errores.push('dificultad debe ser 1, 2 o 3'); else dificultad = d;
  }

  const referencia = txt('referencia');
  const anio = parseInt(txt('anio') || txt('año'), 10);
  if (!referencia) errores.push('falta la referencia (guía/norma/texto)');
  if (isNaN(anio) || anio < 1950 || anio > 2100) errores.push('falta el año de la referencia (anio entre 1950 y 2100)');

  const imagen = txt('imagen');
  if (imagen && !/^(https?:\/\/|\/|assets\/)/i.test(imagen)) errores.push('imagen debe ser una URL o ruta válida');

  const tags = txt('tags').split(/[;|]/).map(function (s) { return s.trim(); }).filter(Boolean);
  // caso clínico seriado (viñeta compartida por varias preguntas: caso_id + caso_orden)
  let caso = null, serie = null;
  const casoId = txt('caso_id');
  if (casoId) {
    const vin = txt('caso_vineta');
    if (!vin) avisos.push('caso_id sin caso_vineta (la viñeta no se mostrará)');
    else if (vin.length < 80) avisos.push('viñeta muy corta (' + vin.length + ' car.)');
    caso = { id: casoId.slice(0, 40), titulo: txt('caso_titulo').slice(0, 120), vineta: vin.slice(0, 2000) };
    const ord = parseInt(txt('caso_orden'), 10);
    if (isFinite(ord)) serie = ord;
  }
  let estado = (txt('estado_revision') || txt('estadorevision') || txt('estado') || 'borrador').toLowerCase();
  if (['borrador', 'aprobada', 'rechazada'].indexOf(estado) < 0) errores.push('estadoRevision inválido: "' + estado + '" (borrador|aprobada|rechazada)');
  if (opts && opts.publicar) estado = 'aprobada';

  const id = 'imp-' + crypto.createHash('sha1').update(norm(enunciado)).digest('hex').slice(0, 10);
  const q = {
    id: id, enunciado: enunciado, alternativas: alternativas, correcta: correcta,
    explicacion: explicacion, explicaciones: explicaciones,
    area: area, subarea: subarea, dificultad: dificultad,
    referencia: { fuente: referencia, anio: isNaN(anio) ? null : anio },
    imagen: imagen, tags: tags, estadoRevision: estado, origen: 'importado',
    caso: caso, serie: serie,
    // compatibilidad con el motor de cuestionarios existente
    especialidad: area, tema: subarea, codigo: String(referencia || '').slice(0, 60), tieneImagen: !!imagen
  };
  return { linea: i + 1, q: q, errores: errores, avisos: avisos, ok: errores.length === 0 };
}



// ── importación completa ──
function leerEntrada(archivo) {
  const txt = fs.readFileSync(archivo, 'utf8');
  if (/\.json$/i.test(archivo)) {
    const j = JSON.parse(txt);
    return Array.isArray(j) ? j : (j.preguntas || []);
  }
  return parseCSV(txt).items;
}
function leerBanco(out) {
  try {
    const j = JSON.parse(fs.readFileSync(out, 'utf8'));
    if (j && Array.isArray(j.preguntas)) return j;
  } catch (e) { }
  return { v: 2, meta: { total: 0 }, preguntas: [] };
}
function normEnun(s) { return norm(String(s || '')).replace(/[^a-z0-9]/g, '').slice(0, 90); }
function enunExistentes() {
  const set = new Set();
  try {
    const c = JSON.parse(fs.readFileSync(path.join(DATA, 'cuestionarios.json'), 'utf8'));
    ((c.cuestionarios) || []).forEach(function (cu) { (cu.preguntas || []).forEach(function (q) { set.add(normEnun(q.enunciado)); }); });
  } catch (e) { }
  return set;
}

function importar(archivo, opts) {
  opts = opts || {};
  const out = opts.out || DEF_OUT;
  const raw = leerEntrada(archivo);
  const banco = leerBanco(out);
  const porId = {}, porEnun = {};
  banco.preguntas.forEach(function (q) { porId[q.id] = q; porEnun[normEnun(q.enunciado)] = q; });
  const externos = enunExistentes();
  const rep = { filas: raw.length, nuevas: 0, actualizadas: 0, ok: 0, errores: [], avisos: [] };
  raw.forEach(function (r, i) {
    const v = validarPregunta(r, i, opts);
    if (!v.ok) { rep.errores.push('fila ' + v.linea + ': ' + v.errores.join(' · ')); return; }
    rep.ok++;
    v.avisos.forEach(function (a) { rep.avisos.push('fila ' + v.linea + ' (' + v.q.id + '): ' + a); });
    const k = normEnun(v.q.enunciado);
    if (externos.has(k)) rep.avisos.push('fila ' + v.linea + ' (' + v.q.id + '): posible duplicado con un cuestionario existente');
    const dupId = porId[v.q.id];
    const dupEnun = porEnun[k] && porEnun[k].id !== v.q.id ? porEnun[k] : null;
    if (dupId || dupEnun) {
      const target = dupId || dupEnun;
      target.enunciado = v.q.enunciado; target.alternativas = v.q.alternativas; target.correcta = v.q.correcta;
      target.explicacion = v.q.explicacion; target.explicaciones = v.q.explicaciones;
      target.area = v.q.area; target.subarea = v.q.subarea; target.dificultad = v.q.dificultad;
      target.referencia = v.q.referencia; target.imagen = v.q.imagen; target.tags = v.q.tags;
      if (opts.publicar) target.estadoRevision = 'aprobada';
      target.especialidad = v.q.especialidad; target.tema = v.q.tema; target.codigo = v.q.codigo; target.tieneImagen = v.q.tieneImagen;
      rep.actualizadas++;
      return;
    }
    banco.preguntas.push(v.q);
    porId[v.q.id] = v.q; porEnun[k] = v.q;
    rep.nuevas++;
  });
  const porEstado = {}, porArea = {};
  banco.preguntas.forEach(function (q) { porEstado[q.estadoRevision] = (porEstado[q.estadoRevision] || 0) + 1; porArea[q.area] = (porArea[q.area] || 0) + 1; });
  banco.v = 2; banco.generado = new Date().toISOString();
  banco.meta = { total: banco.preguntas.length, porEstado: porEstado, porArea: porArea };
  if (!opts.dry) fs.writeFileSync(out, JSON.stringify(banco));
  return rep;
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const arch = args.filter(function (a) { return !a.startsWith('--'); })[0];
  if (!arch) { console.error('Uso: node tools/importar_banco.cjs <archivo.csv|json> [--publicar] [--dry] [--out ruta]'); process.exit(2); }
  const iOut = args.indexOf('--out');
  const opts = { publicar: args.indexOf('--publicar') >= 0, dry: args.indexOf('--dry') >= 0, out: iOut >= 0 ? args[iOut + 1] : undefined };
  let rep;
  try { rep = importar(arch, opts); } catch (e) { console.error('Error:', e.message); process.exit(2); }
  console.log('Filas leídas:', rep.filas, '· válidas:', rep.ok, '· nuevas:', rep.nuevas, '· actualizadas:', rep.actualizadas, '· con errores:', rep.errores.length);
  if (rep.avisos.length) { console.log('\nAvisos (' + rep.avisos.length + '):'); rep.avisos.forEach(function (a) { console.log('  ⚠', a); }); }
  if (rep.errores.length) { console.log('\nErrores (' + rep.errores.length + '):'); rep.errores.forEach(function (e) { console.log('  ✗', e); }); }
  if (opts.dry) console.log('\n(--dry: no se escribió nada)');
  else console.log('\nEscrito en:', opts.out || DEF_OUT);
  process.exitCode = rep.errores.length ? 1 : 0;
}

module.exports = { parseCSV: parseCSV, mapArea: mapArea, validarPregunta: validarPregunta, importar: importar, normEnun: normEnun };
