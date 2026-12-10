#!/usr/bin/env node
// Genera eunacom_web/assets/data/cuestionarios.json — banco interactivo dentro de la app
const fs = require('fs');
const path = require('path');
const { seccionDe, especialidadDe, limpia, norm } = require('./tools/clasificador.cjs');

const R = (p, d) => (fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : d);
const parsed = R('tools/parsed_pdfs.json', {});
const ocr = R('tools/ocr_lia_preguntas.json', {});
const forms = R('tools/forms_preguntas.json', {});

const GRUPOS = {
  ensayos: { nombre: 'Ensayos del curso', origen: 'Drive · Ensayos y repasos de módulo', tipo: 'ensayo' },
  pediatria_pruebas: { nombre: 'Pruebas de Pediatría', origen: 'Drive · Pruebas Pediatría', tipo: 'practica' },
  repasos: { nombre: 'Repasos por área', origen: 'Drive · Repasos', tipo: 'repaso' },
  recon_repasos: { nombre: 'Reconstrucciones oficiales', origen: 'Drive · Ensayos oficiales EUNACOM', tipo: 'examen' },
  lia: { nombre: 'Cuestionarios por especialidad', origen: 'PDF escaneado (OCR)', tipo: 'practica' },
  forms: { nombre: 'Formularios EUNACOM', origen: 'Google Forms convertido', tipo: 'examen' },
};
const ESP_NOMBRE = {
  cardio: 'Cardiología', respiratorio: 'Respiratorio', gastro: 'Gastroenterología', hemato: 'Hematología',
  nefro: 'Nefrología', reuma: 'Reumatología', neuro: 'Neurología', endocrino: 'Endocrinología',
  diabetes: 'Diabetes', infecto: 'Infectología', psiquiatria: 'Psiquiatría', pediatria: 'Pediatría',
  ginecologia: 'Ginecología', obstetricia: 'Obstetricia', dermato: 'Dermatología', oftalmo: 'Oftalmología',
  otorrino: 'Otorrinolaringología', trauma: 'Traumatología', uro: 'Urología', cxyanestesia: 'Cirugía y Anestesia',
  saludpublica: 'Salud Pública', laboratorio: 'Laboratorio', imagenologia: 'Imagenología', general: 'General',
};
function tituloArchivo(nombre) {
  let t = String(nombre).replace(/\.pdf$/i, '');
  t = t.replace(/^(pediatria_pruebas|ensayos|repasos|recon_repasos|documentos)__/, '');
  t = t.replace(/_+/g, ' ').trim();
  // si el nombre es solo un número/etiqueta corta, se conserva tal cual
  const corto = t.replace(/[^0-9A-Za-z]/g, '');
  if (corto.length <= 3) return 'Prueba ' + t;
  t = t.replace(/^\d+[\.\s]+(?=[A-Za-zÁÉÍÓÚÑ])/, '');
  t = t.replace(/\s*CUESTIONARIOS?\s*/i, ' ').replace(/\s*RESPUESTAS?\s*/i, ' ').trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
}
function idSeguro(s) { return norm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60); }

// ── 1. PDFs con texto ──
const cuestionarios = [];
Object.keys(parsed).forEach(function (nombre) {
  const p = parsed[nombre];
  if (!p || !p.preguntas) return;
  const grupo = nombre.split('__')[0];
  const meta = GRUPOS[grupo] || { nombre: grupo, origen: 'Drive', tipo: 'practica' };
  const preguntas = [];
  (p.detalle || []).forEach(function (q, i) {
    const enun = limpia(q.enunciado);
    const alts = (q.alternativas || []).map(function (a) { return { letra: a.letra, texto: limpia(a.texto) }; }).filter(function (a) { return a.texto.length > 1; });
    if (enun.length < 20 || alts.length < 3) return;
    preguntas.push({
      id: nombre.replace(/\W/g, '').slice(0, 24) + '-' + (i + 1),
      n: q.n || (i + 1), enunciado: enun, alternativas: alts,
      correcta: q.correcta || null, explicacion: limpia(q.explicacion || ''),
      tieneImagen: !!q.tieneImagen,
      especialidad: especialidadDe(enun + ' ' + (q.explicacion || '')),
    });
  });
  if (preguntas.length < 3) return;
  const sec = seccionDe(nombre) || 'general';
  cuestionarios.push({
    id: idSeguro(grupo + ' ' + String(nombre).replace(/\.pdf$/i, '')),
    nombre: tituloArchivo(nombre) || nombre,
    grupo: grupo, grupoNombre: meta.nombre, origen: meta.origen, tipo: meta.tipo,
    seccion: sec, seccionNombre: ESP_NOMBRE[sec] || sec,
    pdfLocal: 'pruebas_pdf_drive/' + nombre, linkPdfOriginal: p.archivo || null,
    preguntas: preguntas, nPreguntas: preguntas.length,
    nConClave: preguntas.filter(function (x) { return x.correcta; }).length,
    nConExplicacion: preguntas.filter(function (x) { return x.explicacion.length > 30; }).length,
    nConImagen: preguntas.filter(function (x) { return x.tieneImagen; }).length,
  });

// ── 2. Cuestionarios escaneados procesados por OCR ──
Object.keys(ocr).forEach(function (clave) {
  const o = ocr[clave];
  if (!o || !o.preguntas || !o.preguntas.length) return;
  const preguntas = [];
  o.preguntas.forEach(function (q, i) {
    const enun = limpia((q.enun || []).join(' '));
    const alts = (q.alts || []).map(function (a) { return { letra: a.letra, texto: limpia((a.texto || []).join(' ')) }; }).filter(function (a) { return a.texto.length > 1; });
    if (enun.length < 15 || alts.length < 3) return;
    preguntas.push({
      id: 'lia-' + clave + '-' + (q.n || i + 1), n: q.n || (i + 1),
      enunciado: enun, alternativas: alts, correcta: q.correcta || null,
      explicacion: '', tieneImagen: false,
      especialidad: especialidadDe(enun) !== 'general' ? especialidadDe(enun) : clave,
    });
  });
  if (preguntas.length < 3) return;
  cuestionarios.push({
    id: 'lia-' + idSeguro(clave),
    nombre: 'Cuestionario de ' + (ESP_NOMBRE[clave] || clave),
    grupo: 'lia', grupoNombre: GRUPOS.lia.nombre, origen: GRUPOS.lia.origen, tipo: 'practica',
    seccion: clave, seccionNombre: ESP_NOMBRE[clave] || clave,
    pdfLocal: 'eunacom-app-v2/testmodule one/' + o.archivo,
    linkPdfOriginal: 'eunacom-app-v2/testmodule one/' + o.archivo,
    preguntas: preguntas, nPreguntas: preguntas.length,
    nConClave: preguntas.filter(function (x) { return x.correcta; }).length,
    nConExplicacion: 0, nConImagen: 0,
  });
});

// ── 3. Google Forms convertidos ──
Object.keys(forms).forEach(function (k) {
  const f = forms[k];
  if (!f || !f.preguntas || f.preguntas.length < 3) return;
  const preguntas = f.preguntas.map(function (q, i) {
    return {
      id: 'form-' + idSeguro(k) + '-' + (i + 1), n: i + 1,
      enunciado: limpia(q.enunciado),
      alternativas: (q.alternativas || []).map(function (a, j) { return { letra: String.fromCharCode(97 + j), texto: limpia(a) }; }),
      correcta: q.correcta || null, explicacion: limpia(q.explicacion || ''),
      tieneImagen: false, especialidad: especialidadDe(q.enunciado),
    };
  });
  const sec = seccionDe(k) || 'general';
  cuestionarios.push({
    id: 'form-' + idSeguro(k), nombre: f.nombre || k, grupo: 'forms',
    grupoNombre: GRUPOS.forms.nombre, origen: GRUPOS.forms.origen, tipo: 'examen',
    seccion: sec, seccionNombre: ESP_NOMBRE[sec], linkPdfOriginal: f.url || null,
    preguntas: preguntas, nPreguntas: preguntas.length,
    nConClave: preguntas.filter(function (x) { return x.correcta; }).length,
    nConExplicacion: preguntas.filter(function (x) { return x.explicacion.length > 30; }).length, nConImagen: 0,
  });
});

// ── deduplicación final (por id y por nombre+grupo) ──
function dedupeFinal(lista) {
  const porId = {}, out = [];
  lista.forEach(function (c) {
    const k = c.id + '|' + c.grupo;
    if (porId[k]) {  // fusiona preguntas no repetidas
      const prev = porId[k];
      const vistos = {};
      prev.preguntas.forEach(function (q) { vistos[q.enunciado.slice(0, 80)] = true; });
      c.preguntas.forEach(function (q) { if (!vistos[q.enunciado.slice(0, 80)]) prev.preguntas.push(q); });
      prev.nPreguntas = prev.preguntas.length;
      prev.nConClave = prev.preguntas.filter(function (x) { return x.correcta; }).length;
      prev.nConExplicacion = prev.preguntas.filter(function (x) { return (x.explicacion || '').length > 30; }).length;
      prev.nConImagen = prev.preguntas.filter(function (x) { return x.tieneImagen; }).length;
      return;
    }
    // ids duplicados con contenidos distintos: se distinguen con sufijo
    let k2 = k, n = 2;
    while (porId[k2]) { k2 = k + ' (' + (n++) + ')'; c.id = c.id + '-' + (n - 1); }
    porId[k2] = c;
    out.push(c);
  });
  return out;
}
// ── índice y salida ──
const cuestionariosFinal = dedupeFinal(cuestionarios);
cuestionarios.length = 0; cuestionariosFinal.forEach(function (c) { cuestionarios.push(c); });
const totalPreguntas = cuestionarios.reduce(function (n, c) { return n + c.nPreguntas; }, 0);
const porEspecialidad = {}, porGrupo = {};
cuestionarios.forEach(function (c) {
  porGrupo[c.grupo] = (porGrupo[c.grupo] || 0) + c.nPreguntas;
  c.preguntas.forEach(function (q) { porEspecialidad[q.especialidad] = (porEspecialidad[q.especialidad] || 0) + 1; });
});
const out = {
  v: 1, generado: new Date().toISOString().slice(0, 10),
  meta: {
    totalCuestionarios: cuestionarios.length, totalPreguntas: totalPreguntas,
    conClave: cuestionarios.reduce(function (n, c) { return n + c.nConClave; }, 0),
    conExplicacion: cuestionarios.reduce(function (n, c) { return n + c.nConExplicacion; }, 0),
    conImagen: cuestionarios.reduce(function (n, c) { return n + c.nConImagen; }, 0),
    porGrupo: porGrupo, porEspecialidad: porEspecialidad, especialidades: ESP_NOMBRE,
  },
  cuestionarios: cuestionarios,
};
const salida = path.join('eunacom_web', 'assets', 'data', 'cuestionarios.json');
fs.writeFileSync(salida, JSON.stringify(out));
console.log('OK ->', salida);
console.log('cuestionarios:', cuestionarios.length, '| preguntas:', totalPreguntas,
  '| con clave:', out.meta.conClave, '| con explicación:', out.meta.conExplicacion, '| con imagen:', out.meta.conImagen);
cuestionarios.slice().sort(function (a, b) { return b.nPreguntas - a.nPreguntas; }).slice(0, 12).forEach(function (c) {
  console.log('  ' + c.nombre.slice(0, 42).padEnd(44) + c.nPreguntas + 'p · clave:' + c.nConClave + ' · expl:' + c.nConExplicacion);
});
});