#!/usr/bin/env node
// Ubica en su especialidad V3 los aportes de Telegram con especialidad clara
// (los ensayos/reconstrucciones/banco global se quedan en «general», que es lo correcto).
// Escribe/actualiza data/overrides_v3.json por itemId.
const fs = require('fs');
const path = require('path');
const BASE = path.join(__dirname, '..');
const tg = JSON.parse(fs.readFileSync(path.join(BASE, 'data/telegram_eunacom2026.json'), 'utf8'));
const OV = path.join(BASE, 'data/overrides_v3.json');
const overrides = JSON.parse(fs.readFileSync(OV, 'utf8'));

// regla por nombre de archivo → sección V3 + bloque (capítulo) del temario
const REGLAS = [
  [/manual\s*ekg|\bekg\b|electrocardiograma/i, 'cardio', '1. Arritmias y Paro Cardiorrespiratorio'],
  [/tomograf[ií]a\s*de\s*cr[aá]neo|tc\s*de\s*cr[aá]neo/i, 'neuro', '1.'],
  [/vacunas?.*(pni|programa nacional|inmunizaciones)/i, 'pediatria', null],
  [/gu[ií]a de preguntas diabetes/i, 'diabetes', null],
  [/semiolog[ií]a\s*card[ií]aca|diapositivas\s*cardiolog/i, 'cardio', null],
  [/hemograma/i, 'hemato', null],
  [/resumen\s*bacterias|bacterias y antibi[oó]ticos/i, 'infecto', null],
];

let n = 0;
tg.recursos.forEach(function (r) {
  const nom = String(r.nombreArchivo || r.titulo || '');
  for (let i = 0; i < REGLAS.length; i++) {
    if (REGLAS[i][0].test(nom)) {
      overrides[r.id] = { seccionV3: REGLAS[i][1], capituloV3: REGLAS[i][2], temaV3: null,
        regla: 'telegram: ' + nom.slice(0, 46), fuente: 'sync_telegram' };
      console.log('  →', nom.slice(0, 52).padEnd(54), '⇒', REGLAS[i][1]);
      n++;
      return;
    }
  }
});
fs.writeFileSync(OV, JSON.stringify(overrides, null, 1));
console.log('\noverrides añadidos/actualizados:', n, '· total en el archivo:', Object.keys(overrides).length);
// resumen del estado actual de los aportes
const gen = tg.recursos.filter(function (r) { return !r.seccionId || r.seccionId === 'general'; }).length;
console.log('aportes:', tg.recursos.length, '· en general antes de reclasificar:', gen,
  '(los ensayos/reconstrucciones/banco global se quedan ahí a propósito)');
