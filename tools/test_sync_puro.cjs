// Test unitario · funciones puras de progreso-sync.js (empaquetar/desempaquetar/decidir)
const sy = require('../eunacom_web/assets/js/progreso-sync.js');
let ok = 0, fail = 0;
function T(n, c, e) { if (c) { ok++; console.log('OK  ' + n); } else { fail++; console.log('FAIL ' + n + (e ? ' :: ' + e : '')); } }

const p = { seen: { a: 1 }, cuest: { hist: new Array(40).fill({ x: 1 }), resp: { q: { letra: 'a' } } }, _sync: { ts: 111 } };
const doc = sy.empaquetar(p, { ts: 222, deviceId: 'dev1' });
T('empaquetar v1 con updatedAt y deviceId', doc.v === 1 && doc.updatedAt === 222 && doc.deviceId === 'dev1' && typeof doc.data === 'string');
T('no incluye _sync dentro de data', !/_sync/.test(doc.data));
const back = sy.desempaquetar(doc);
T('desempaquetar devuelve los datos', back && back.data.cuest.resp.q.letra === 'a' && back.updatedAt === 222);

const grande = { cuest: { hist: new Array(5000).fill({ nombre: 'x'.repeat(220), resp: { a: 1 } }) } };
const dg = sy.empaquetar(grande, { ts: 1 });
T('recorta historial si supera ~850k', dg.data.length < 900000 && JSON.parse(dg.data).cuest.hist.length === 25, dg.data.length);

T('decidir: sin remoto → subir', sy.decidir(0, 0) === 'subir');
T('decidir: remoto sin local → bajar', sy.decidir(0, 100) === 'bajar');
T('decidir: remoto más nuevo → bajar', sy.decidir(100, 200) === 'bajar');
T('decidir: local más nuevo → subir', sy.decidir(300, 200) === 'subir');
T('decidir: iguales → igual', sy.decidir(200, 200) === 'igual');
T('desempaquetar basura → null', sy.desempaquetar({ data: 'no-json' }) === null && sy.desempaquetar(null) === null);

console.log('\n' + ok + ' OK · ' + fail + ' FAIL');
process.exit(fail ? 1 : 0);
