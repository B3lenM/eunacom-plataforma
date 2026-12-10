// Informe de la purga global: por especialidad (eliminadas) + muestra aleatoria de 5 temas
// validando que el 100 % de sus preguntas corresponden realmente al tema.
const fs = require('fs');
const P = 'data/preguntas_por_tema.json';
const out = JSON.parse(fs.readFileSync(P, 'utf8'));
const temas = Object.values(out.temas);

const norm = (s) => String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const STOP = new Set(('de la el los las y o u en del al por para con sin sobre entre que cual cuales como cuando donde se su sus un una unos unas es son ser esta este esto estos estas son mas menos muy tipo tipos clase clases general generalidades generalidad parte partes otro otra otros' + ' paciente pacientes caso casos año años presentacion presenta cuadro manejo tratamiento diagnostico diagnostica clinica clinico abordaje introduccion repaso resumen actualizacion').split(/\s+/));
const tk = (s) => new Set(norm(s).replace(/[^a-z0-9ñ ]/g, ' ').split(/\s+/).filter((w) => w.length > 3 && !STOP.has(w)));

// tokens de la especialidad (se descuentan de los del tema)
const secTok = (t) => tk((t.seccionNombre || '') + ' ' + (t.seccion || ''));
// tokens del tema = título del tema + títulos de sus videos (misma evidencia que usa el mapeador)
function propios(t) {
  const s = secTok(t);
  const r = new Set();
  tk(t.titulo + ' ' + (t.videos || []).map((v) => (v && v.titulo) || v || '').join(' ')).forEach((w) => { if (!s.has(w)) r.add(w); });
  return r;
}

const pct = (n, d) => (d ? (100 * n / d).toFixed(1) : '0.0');
console.log('══ PURGA GLOBAL · ' + out.generado + ' (sin relleno: ' + (out.sinRelleno ? 'sí' : 'no') + ') ══\n');
const filas = (out.purga && out.purga.porEspecialidad) || [];
const pad = (s, n, al = false) => { s = String(s); return al ? s.padEnd(n) : s.padStart(n); };
console.log(pad('especialidad', 24) + pad('pool', 8) + pad('atingentes', 12) + pad('eliminadas', 12) + pad('tasa', 8));
filas.slice().sort((a, b) => b.eliminadas - a.eliminadas).forEach((f) => {
  console.log(pad(f.seccion, 24) + pad(f.pool, 8) + pad(f.atingentes, 12) + pad(f.eliminadas, 12) + pad(pct(f.eliminadas, f.pool) + '%', 8));
});
const T = out.purga.totalAtingentes + out.purga.totalEliminadas;
console.log(pad('TOTAL', 24) + pad(T, 8) + pad(out.purga.totalAtingentes, 12) + pad(out.purga.totalEliminadas, 12) + pad(pct(out.purga.totalEliminadas, T) + '%', 8) + '\n');

// ── muestra: Tipos de Diabetes + 4 al azar de especialidades distintas ──
const diabetes = temas.filter((t) => /tipos de diabetes|clasificaci[oó]n de la diabetes/i.test(t.titulo));
const muestra = diabetes.slice(0, 1);
const usadas = new Set(muestra.map((t) => t.seccion));
const pool = temas.filter((t) => t.nPreguntas >= 3 && !usadas.has(t.seccion));
while (muestra.length < 5 && pool.length) {
  const t = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
  if (usadas.has(t.seccion)) continue;
  usadas.add(t.seccion); muestra.push(t);
}
console.log('── MUESTRA DE 5 TEMAS · verificación de correspondencia ──');
let malas = 0, total = 0;
muestra.forEach((t) => {
  const pr = propios(t);
  const sinEvidencia = (t.preguntas || []).filter((q) => {
    const qt = tk(String(q.enunciado || '') + ' ' + (q.alternativas || []).map((a) => a.texto).join(' '));
    let n = 0; pr.forEach((w) => { if (qt.has(w)) n++; });
    return n === 0;
  });
  total += (t.preguntas || []).length; malas += sinEvidencia.length;
  const ej = (t.preguntas || [])[0] || {};
  console.log('\n· ' + t.titulo + '  [' + t.seccion + ' · ' + (t.capituloNombre || t.capitulo || '—') + ']');
  console.log('   preguntas: ' + t.nPreguntas + ' · propias del tema: ' + t.nPropias + ' · sin evidencia de tema: ' + sinEvidencia.length);
  console.log('   tokens del tema: ' + [...pr].slice(0, 8).join(', '));
  console.log('   ej: ' + String(ej.enunciado || '').replace(/\s+/g, ' ').slice(0, 150) + '…');
  sinEvidencia.slice(0, 2).forEach((q) => console.log('   ⚠ sin evidencia: ' + String(q.enunciado).slice(0, 110)));
});
console.log('\nRESULTADO: ' + (total - malas) + '/' + total + ' preguntas de la muestra con evidencia directa del tema (' +
  (total ? (100 * (total - malas) / total).toFixed(1) : '0') + ' % correspondencia)');
const conPreguntas = temas.filter((t) => t.nPreguntas > 0).length;
console.log('temas con preguntas atingentes: ' + conPreguntas + '/' + temas.length + ' · vacíos (0, sin relleno): ' + (temas.length - conPreguntas));
console.log('sin ningún rastro de relleno: ' + (temas.every((t) => (t.nMismoCapitulo || 0) === 0 && (t.nMismaEspecialidad || 0) === 0) ? 'SÍ' : 'NO'));
process.exit(malas ? 1 : 0);
