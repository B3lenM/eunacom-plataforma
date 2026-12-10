// Integridad de los packs de práctica en la web: sin huérfanos, sin faltantes,
// sin alternativas con letras duplicadas (rompían la corrección: marcaba dos correctas).
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'eunacom_web', 'assets', 'data', 'practica');
const idx = require(path.join(__dirname, '..', 'eunacom_web', 'assets', 'data', 'practica_index.json'));
const esperados = new Set(idx.temas.map((t) => t.id + '.json'));
let huerfanos = 0, faltantes = 0, preguntas = 0, dupLetras = 0, sinClave = 0;
idx.temas.forEach((t) => { if (!fs.existsSync(path.join(dir, t.id + '.json'))) { faltantes++; console.log('FALTA', t.id); } });
fs.readdirSync(dir).forEach((f) => {
  if (!esperados.has(f)) { fs.unlinkSync(path.join(dir, f)); huerfanos++; return; }
  const p = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
  (p.preguntas || []).forEach((q) => {
    preguntas++;
    if (!q.correcta) sinClave++;
    const l = (q.alternativas || []).map((a) => a.letra);
    if (new Set(l).size !== l.length) dupLetras++;
    if (q.correcta && l.indexOf(q.correcta) < 0) console.log('CLAVE FUERA DE ALTERNATIVAS', q.id);
  });
});
console.log('temas:', idx.temas.length, '· huérfanos borrados:', huerfanos, '· faltantes:', faltantes);
console.log('preguntas:', preguntas, '· con letras duplicadas:', dupLetras, '· sin clave (autoevaluación):', sinClave);
process.exit(faltantes || dupLetras ? 1 : 0);
