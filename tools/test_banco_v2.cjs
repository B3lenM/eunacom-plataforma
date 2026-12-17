// Test unitario · Banco v2 + importador CSV/JSON (sin navegador)
const fs = require('fs'), path = require('path'), os = require('os');
const imp = require('./importar_banco.cjs');
const FIX = path.join(__dirname, 'fixtures', 'banco_v2_demo.csv');
const TMP = path.join(os.tmpdir(), 'banco_v2_test_' + Date.now() + '.json');
let ok = 0, fail = 0;
function T(name, cond, extra) { if (cond) { ok++; console.log('OK  ' + name); } else { fail++; console.log('FAIL ' + name + (extra ? ' :: ' + extra : '')); } }

// 1) parseo CSV
const csv = imp.parseCSV(fs.readFileSync(FIX, 'utf8'));
T('parseCSV: cabeceras y 6 filas', csv.headers.length >= 15 && csv.items.length === 6, 'items=' + csv.items.length);

// 2) validación por fila
const v = csv.items.map(function (r, i) { return imp.validarPregunta(r, i); });
T('3 filas válidas', v.filter(function (x) { return x.ok; }).length === 3);
T('fila 4 inválida: correcta fuera de rango', !v[3].ok && /correcta/.test(v[3].errores.join(' ')));
T('fila 5 inválida: 3 alternativas', !v[4].ok && /5 alternativas/.test(v[4].errores.join(' ')));
T('fila 6 inválida: sin referencia/año', !v[5].ok && /referencia/.test(v[5].errores.join(' ')) && /año/.test(v[5].errores.join(' ')));
T('fila 2: aviso por falta de explicación por alternativa', v[1].avisos.some(function (a) { return /explicación por alternativa/.test(a); }));
T('área por sección «cardio» → mi (Medicina Interna)', v[1].q.area === 'mi', v[1].q.area);
T('área «saludpublica» → sp', v[2].q.area === 'sp', v[2].q.area);
T('dificultad vacía → null y 2 → 2', v[2].q.dificultad === null && v[0].q.dificultad === 2);
T('referencia con año', v[0].q.referencia && v[0].q.referencia.anio === 2024 && /prueba de formato/i.test(v[0].q.referencia.fuente));
T('tags separados por ;', v[0].q.tags.length === 2);
T('id estable imp-…', /^imp-[0-9a-f]{10}$/.test(v[0].q.id));
T('campos compatibles con el motor (especialidad/tema/explicaciones)', v[0].q.especialidad === 'mi' && v[0].q.tema === 'Formato' && Object.keys(v[0].q.explicaciones).length === 5);

// 3) importación: entra como borrador y no se muestra
let rep = imp.importar(FIX, { out: TMP });
T('importar (borrador): 3 nuevas, 3 errores', rep.nuevas === 3 && rep.errores.length === 3 && rep.actualizadas === 0, JSON.stringify({ n: rep.nuevas, e: rep.errores.length }));
let b = JSON.parse(fs.readFileSync(TMP, 'utf8'));
T('banco escrito v2 con 3 preguntas en borrador', b.v === 2 && b.preguntas.length === 3 && b.meta.porEstado.borrador === 2 && b.meta.porEstado.aprobada === 1, JSON.stringify(b.meta.porEstado));

// 4) idempotencia: misma fixture otra vez → actualizadas, no duplica
rep = imp.importar(FIX, { out: TMP });
T('re-importar: 0 nuevas y 3 actualizadas', rep.nuevas === 0 && rep.actualizadas === 3 && rep.errores.length === 3, JSON.stringify({ n: rep.nuevas, a: rep.actualizadas }));

// 5) --publicar deja todas como aprobada
rep = imp.importar(FIX, { out: TMP, publicar: true });
b = JSON.parse(fs.readFileSync(TMP, 'utf8'));
T('--publicar: las 3 quedan aprobadas', b.preguntas.every(function (q) { return q.estadoRevision === 'aprobada'; }));

// 6) entrada JSON (misma pregunta expresada en JSON)
const jsonIn = path.join(os.tmpdir(), 'banco_v2_in_' + Date.now() + '.json');
fs.writeFileSync(jsonIn, JSON.stringify([{
  enunciado: 'PRUEBA DE FORMATO (no clínica): fila ingresada como JSON con alternativas a-e.',
  alternativas: [{ letra: 'a', texto: 'A' }, { letra: 'b', texto: 'B' }, { letra: 'c', texto: 'C' }, { letra: 'd', texto: 'D' }, { letra: 'e', texto: 'E' }],
  correcta: 'c', explicacion: 'Explicación de prueba de formato (JSON).',
  area: 'cir', subarea: 'Formato', dificultad: 3, referencia: 'Documento de prueba 2025', anio: 2025, tags: ['formato']
}]));
const TMP2 = path.join(os.tmpdir(), 'banco_v2_test2_' + Date.now() + '.json');
rep = imp.importar(jsonIn, { out: TMP2, dry: false });
T('entrada JSON: 1 nueva válida', rep.nuevas === 1 && rep.errores.length === 0, JSON.stringify(rep.errores));

// 7) dry: no escribe
const TMP3 = path.join(os.tmpdir(), 'banco_v2_test3_' + Date.now() + '.json');
rep = imp.importar(FIX, { out: TMP3, dry: true });
T('--dry no crea archivo', !fs.existsSync(TMP3) && rep.nuevas === 3);

// limpieza
[FIX].concat([TMP, TMP2, TMP3, jsonIn]).forEach(function (f) { if (f.indexOf('fixtures') < 0) { try { fs.unlinkSync(f); } catch (e) { } } });

console.log('\n' + ok + ' OK · ' + fail + ' FAIL');
process.exit(fail ? 1 : 0);
