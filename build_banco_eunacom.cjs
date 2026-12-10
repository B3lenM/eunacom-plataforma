// Genera el BANCO EUNACOM INTERACTIVO dentro de la app.
// Fuente: eunacom-app-v2/public/data/questionDB.json (7.002 preguntas con clave,
// explicación de la correcta e explicación de cada alternativa incorrecta).
// Salida:  eunacom_web/assets/data/banco/<slug>.json  (bloques cargados bajo demanda)
//          + índice dentro de eunacom_web/assets/data/cuestionarios.json (clave "banco")
const fs = require('fs');
const path = require('path');
const { seccionDe, especialidadDe, limpia, norm } = require('./tools/clasificador.cjs');

const ORIGEN = 'eunacom-app-v2/public/data/questionDB.json';
const CUEST = path.join('eunacom_web', 'assets', 'data', 'cuestionarios.json');
const DIRBANCO = path.join('eunacom_web', 'assets', 'data', 'banco');

// topic del banco → sección del temario (ids del temario, sin tilde como el clasificador)
const TOPIC_SEC = {
  'Cardiología': 'cardio', 'Respiratorio': 'respiratorio', 'Gastroenterología': 'gastro',
  'Hematología': 'hemato', 'Nefrología': 'nefro', 'Reumatología': 'reuma', 'Infectología': 'infecto',
  'Neurología': 'neuro', 'Endocrinología': 'endocrino', 'Diabetes': 'diabetes',
  'Psiquiatría': 'psiquiatria', 'Salud Pública': 'saludpublica', 'Dermatología': 'dermato',
  'Oftalmología': 'oftalmo', 'Otorrinolaringología': 'otorrino', 'Traumatología': 'trauma',
  'Urología': 'uro', 'Cirugía y Anestesia': 'cxyanestesia', 'Obstetricia': 'obstetricia',
  'Ginecología': 'ginecologia', 'Pediatría': 'pediatria', 'Neonatología': 'pediatria',
};
const SEC_NOMBRE = {
  diabetes: 'Diabetes', respiratorio: 'Respiratorio', gastro: 'Gastroenterología', hemato: 'Hematología',
  nefro: 'Nefrología', reuma: 'Reumatología', cardio: 'Cardiología', infecto: 'Infectología',
  neuro: 'Neurología', endocrino: 'Endocrinología', psiquiatria: 'Psiquiatría', saludpublica: 'Salud Pública',
  dermato: 'Dermatología', otorrino: 'Otorrinolaringología', oftalmo: 'Oftalmología', trauma: 'Traumatología',
  uro: 'Urología', cxyanestesia: 'Cirugía y Anestesia', obstetricia: 'Obstetricia',
  ginecologia: 'Ginecología', pediatria: 'Pediatría', general: 'Medicina Interna (general)',
};

function seccionDePregunta(q) {
  const topic = String(q.topic || '');
  if (TOPIC_SEC[topic]) return { sec: TOPIC_SEC[topic], tema: topic };
  // tags del banco (array de strings) → primera que mapee a una especialidad conocida
  const tags = Array.isArray(q.tags) ? q.tags.map(String) : (typeof q.tags === 'string' ? [q.tags] : []);
  for (const t of tags) {
    const s = seccionDe(t) || (especialidadDe(t) !== 'general' ? especialidadDe(t) : null);
    if (s && SEC_NOMBRE[s]) return { sec: s, tema: topic };
  }
  const texto = [q.codigo_eunacom, q.question, (q.choices || []).map(function (c) { return c.text; }).join(' ')]
    .filter(Boolean).join(' ');
  const s2 = seccionDe(texto);
  if (s2 && SEC_NOMBRE[s2]) return { sec: s2, tema: topic };
  const s3 = especialidadDe(texto);
  if (s3 && s3 !== 'general' && SEC_NOMBRE[s3]) return { sec: s3, tema: topic };
  if (topic === 'Pediatría y Ginecología' || topic === 'Neonatología' || topic === 'Pediatría') {
    return { sec: 'pediatria', tema: topic };
  }
  return { sec: 'general', tema: topic || 'General' };
}


// Explicaciones por alternativa del banco. Formatos reales:
//   "*   **B: texto:** explicación"      → letra negrita + título + cuerpo
//   "a) **Hipertrigliceridemia:** ..."   → letra + título negrita + cuerpo
//   "**C:** texto" / "C) texto"
function parsearIncorrectas(txt, letras) {
  const out = {};
  const s = String(txt || '').replace(/\r/g, '').trim();
  if (!s) return out;
  const add = function (l, cuerpo) {
    l = String(l || '').toLowerCase();
    cuerpo = String(cuerpo || '').replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();
    if (letras.indexOf(l) < 0 || cuerpo.length <= 12) return;
    if (!out[l] || cuerpo.length > out[l].length) out[l] = limpia(cuerpo);
  };
  const bloques = s.split(/\n(?=(?:\s|\*)*[A-Ea-e]\s*[\).:\-])/);
  bloques.forEach(function (blq) {
    let m = blq.match(/^\s*\*+\s*\*\*\s*([A-Ea-e])\s*[\).:\-]?\s*([^*]{0,120}?)\*\*\s*([\s\S]*)$/);
    if (m) { add(m[1], m[2] + ' ' + m[3]); return; }
    m = blq.match(/^\s*(?:\*+\s*)?([A-Ea-e])\s*[\).:\-]\s*([\s\S]*)$/);
    if (m) { add(m[1], m[2]); return; }
    m = blq.match(/^\s*\*+\s*\*\*\s*([A-Ea-e])\s*[\).:]?\s*\*\*\s*([\s\S]*)$/);
    if (m) add(m[1], m[2]);
  });
  return out;
}

const db = JSON.parse(fs.readFileSync(ORIGEN, 'utf8'));
const base = JSON.parse(fs.readFileSync(CUEST, 'utf8'));
const vistos = {};
(base.cuestionarios || []).forEach(function (c) {
  (c.preguntas || []).forEach(function (q) { vistos[norm(String(q.enunciado || '')).slice(0, 90)] = true; });
});

const bloques = {};
let dup = 0;
db.forEach(function (q) {
  const enun = limpia(String(q.question || '').replace(/\n/g, ' '));
  const kk = norm(enun).slice(0, 90);
  if (!enun || kk.length < 25 || vistos[kk]) { dup++; return; }
  vistos[kk] = true;
  const r = seccionDePregunta(q);
  const alts = (q.choices || []).map(function (c) { return { letra: String(c.id || '').toLowerCase(), texto: limpia(c.text || '') }; })
    .filter(function (a) { return a.texto.length > 1; });
  const correcta = String(q.correctAnswer || '').toLowerCase();
  const letras = alts.map(function (a) { return a.letra; });
  if (alts.length < 2 || letras.indexOf(correcta) < 0) { dup++; return; }
  const explicaciones = parsearIncorrectas(q.incorrectExplanations, letras);
  if (q.explanation) explicaciones[correcta] = limpia(String(q.explanation));
  (bloques[r.sec] = bloques[r.sec] || []).push({
    id: '', n: 0,
    enunciado: enun, alternativas: alts, correcta: correcta,
    explicacion: limpia(String(q.explanation || '')),
    explicaciones: explicaciones,
    tema: r.tema || '', codigo: String(q.codigo_eunacom || ''), modulo: String(q.category || ''),
    especialidad: r.sec,
  });
});

if (!fs.existsSync(DIRBANCO)) fs.mkdirSync(DIRBANCO, { recursive: true });
fs.readdirSync(DIRBANCO).forEach(function (f) { if (/\.json$/.test(f)) fs.unlinkSync(path.join(DIRBANCO, f)); });

const indice = [];
const MAXP = 400;   // preguntas máximas por bloque (carga rápida en el navegador)
Object.keys(bloques).sort(function (a, b) { return bloques[b].length - bloques[a].length; }).forEach(function (sec) {
  const lista = bloques[sec];
  const partes = [];
  if (lista.length <= MAXP) partes.push(lista);
  else {
    // divide respetando el tema para que cada bloque sea coherente
    const porTema = {};
    lista.forEach(function (q) { const t = q.tema || 'Varios'; (porTema[t] = porTema[t] || []).push(q); });
    let acc = [];
    Object.keys(porTema).forEach(function (t) {
      if (acc.length && acc.length + porTema[t].length > MAXP) { partes.push(acc); acc = []; }
      acc = acc.concat(porTema[t]);
    });
    if (acc.length) partes.push(acc);
    if (partes.length === 1 && partes[0].length > MAXP) {
      const mitad = Math.ceil(partes[0].length / 2);
      partes.length = 0;
      partes.push(lista.slice(0, mitad), lista.slice(mitad));
    }
  }
  partes.forEach(function (preguntas, pi) {
    const slug = 'banco-' + sec.replace(/[^a-z]/g, '') + (partes.length > 1 ? '-p' + (pi + 1) : '');
    preguntas.forEach(function (q, i) { q.id = slug + '-' + (i + 1); q.n = i + 1; });
    const temas = [];
    preguntas.forEach(function (q) { if (q.tema && temas.indexOf(q.tema) < 0) temas.push(q.tema); });
    const nombre = 'Banco EUNACOM · ' + (SEC_NOMBRE[sec] || sec) + (partes.length > 1 ? ' (' + (pi + 1) + '/' + partes.length + ')' : '');
    const out = {
      id: slug, nombre: nombre, seccion: sec, seccionNombre: SEC_NOMBRE[sec] || sec,
      generado: new Date().toISOString().slice(0, 10), temas: temas, preguntas: preguntas,
    };
    fs.writeFileSync(path.join(DIRBANCO, slug + '.json'), JSON.stringify(out));
    indice.push({
      id: slug, nombre: nombre, slug: slug, archivo: 'assets/data/banco/' + slug + '.json',
      seccion: sec, seccionNombre: SEC_NOMBRE[sec] || sec,
      nPreguntas: preguntas.length, nConClave: preguntas.length,
      nConExplicacion: preguntas.filter(function (q) { return (q.explicacion || '').length > 30; }).length,
      nConAlternativas: preguntas.filter(function (q) { return Object.keys(q.explicaciones || {}).length > 1; }).length,
      temas: temas,
    });
  });
});

const totalBanco = indice.reduce(function (n, b) { return n + b.nPreguntas; }, 0);
base.banco = {
  generado: new Date().toISOString().slice(0, 10),
  fuente: 'Banco EUNACOM interactivo · ' + ORIGEN,
  totalBloques: indice.length, totalPreguntas: totalBanco,
  totalConAlternativas: indice.reduce(function (n, b) { return n + b.nConAlternativas; }, 0),
  descartadas: dup,
  bloques: indice,
};
fs.writeFileSync(CUEST, JSON.stringify(base));

console.log('BANCO EUNACOM INTERACTIVO');
console.log('  preguntas del origen:', db.length, '| descartadas (duplicadas/incompletas):', dup);
console.log('  preguntas integradas :', totalBanco, '| bloques:', indice.length);
console.log('  con explicación por alternativa:', base.banco.totalConAlternativas);
indice.slice().sort(function (a, b) { return b.nPreguntas - a.nPreguntas; }).forEach(function (b) {
  console.log('   ' + b.nombre.slice(0, 42).padEnd(44) + b.nPreguntas + 'p · ' + b.temas.slice(0, 3).join(', ').slice(0, 44));
});
console.log('OK ->', CUEST, '+ carpeta banco/');
