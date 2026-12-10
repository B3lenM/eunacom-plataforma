#!/usr/bin/env node
// Pruebas de la política de acceso (auth-policy.js) — sin Firebase
const path = require('path');
const P = require(path.join(__dirname, '..', 'eunacom_web/assets/js/auth-policy.js'));
let ok = 0, fallos = 0;
const check = function (nombre, cond, extra) {
  if (cond) { ok++; console.log('  ✔ ' + nombre + (extra ? ' · ' + extra : '')); }
  else { fallos++; console.log('  ✗ ' + nombre + (extra ? ' · ' + extra : '')); }
};
const A = Date.now(), H = 3600000;

console.log('══ auth-policy · reglas anti-compartición ══');
check('sin datos de Firestore → entra', P.evaluarAcceso({ data: {}, deviceId: 'd1', sessionId: 's1', ahora: A }).accion === 'entrar');
check('cuenta bloqueada → bloqueado', P.evaluarAcceso({ data: { bloqueado: true }, deviceId: 'd1', sessionId: 's1', ahora: A }).accion === 'bloqueado');
const r1 = P.evaluarAcceso({ data: { recentDevices: [{ deviceId: 'd1', ts: A - H }, { deviceId: 'd2', ts: A - 2 * H }] }, deviceId: 'd1', sessionId: 's1', ahora: A });
check('2 dispositivos distintos en 24 h → entra', r1.accion === 'entrar', 'switches=' + r1.escritura.deviceSwitches);
const r2 = P.evaluarAcceso({ data: { recentDevices: [{ deviceId: 'd1', ts: A - H }, { deviceId: 'd2', ts: A - 2 * H }, { deviceId: 'd3', ts: A - 3 * H }] }, deviceId: 'd3', sessionId: 's1', ahora: A });
check('3 dispositivos distintos en 24 h → BLOQUEA', r2.accion === 'bloquear', r2.motivo);
check('el bloqueo escribe bloqueado:true', !!(r2.escritura && r2.escritura.bloqueado === true));
const r3 = P.evaluarAcceso({ data: { recentDevices: [{ deviceId: 'd1', ts: A - 30 * H }, { deviceId: 'd2', ts: A - 40 * H }] }, deviceId: 'd3', sessionId: 's1', ahora: A });
check('dispositivos viejos (>24 h) no cuentan', r3.accion === 'entrar' && r3.escritura.deviceSwitches === 1, 'switches=' + r3.escritura.deviceSwitches);
const r4 = P.evaluarAcceso({ data: { deviceSwitches: 4, recentDevices: [] }, deviceId: 'd1', sessionId: 's1', ahora: A });
check('deviceSwitches monótono (no baja)', r4.escritura.deviceSwitches >= 4, 'switches=' + r4.escritura.deviceSwitches);
check('guarda activeSessionId y lastDeviceId', r4.escritura.activeSessionId === 's1' && r4.escritura.lastDeviceId === 'd1');
check('sesión ajena detectada (takeover)', P.otraSesionActiva({ activeSessionId: 'otro' }, 's1') === true);
check('sesión propia no dispara takeover', P.otraSesionActiva({ activeSessionId: 's1' }, 's1') === false);
check('sin activeSessionId no hay takeover', P.otraSesionActiva({ activeSessionId: '' }, 's1') === false);
check('sesionVigente() correcto', P.sesionVigente({ activeSessionId: 's1' }, 's1') === true && P.sesionVigente({ activeSessionId: 'x' }, 's1') === false);
check('error wrong-password en español', /contraseña incorrecta/i.test(P.mensajeError({ code: 'auth/wrong-password' })));
check('error invalid-email en español', /formato válido/i.test(P.mensajeError({ code: 'auth/invalid-email' })));
check('error too-many-requests en español', /demasiados intentos/i.test(P.mensajeError({ code: 'auth/too-many-requests' })));
check('config con placeholders → NO lista (fail-closed)', P.configLista({ apiKey: 'PEGA_TU_API_KEY', authDomain: 'x', projectId: 'y', appId: 'z' }) === false);
check('config real → lista', P.configLista({ apiKey: 'AIzaSyX', authDomain: 'a.firebaseapp.com', projectId: 'p', appId: '1:2:web:3' }) === true);
check('correo inválido detectado', P.correoValido('a@b') === false && P.correoValido('ana@eunacom.cl') === true);

// deviceId persistente
const fake = (function () { const m = {}; return { getItem: function (k) { return m[k] || null; }, setItem: function (k, v) { m[k] = String(v); } }; })();
const d1 = P.asegurarDeviceId(fake), d2 = P.asegurarDeviceId(fake);
check('deviceId se guarda y reutiliza', d1.id === d2.id && d1.nuevo === true && d2.nuevo === false, d1.id);
const s1 = P.uuid();
check('uuid() devuelve un id único', typeof s1 === 'string' && s1.length >= 16 && s1 !== P.uuid());

console.log('\n' + (fallos ? '✗ FALLOS: ' + fallos : '✔ TODO OK') + ' · ' + ok + ' comprobaciones');
process.exit(fallos ? 1 : 0);
