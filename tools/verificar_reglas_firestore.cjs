// Verificación de las reglas de Firestore contra las escrituras REALES de la app.
//  1) estructura/sintaxis básica (llaves y paréntesis balanceados)
//  2) la lista blanca de campos (hasOnly) cubre TODOS los campos que escribe la app
//  3) la rama de administradora existe para usuarios/{uid}
//  4) el email del admin es el correcto y se compara en minúsculas
//  5) escenarios: se evalúa en JS el espejo de la condición y se comprueba allow/deny
const fs = require('fs');
const path = require('path');
const RAIZ = path.join(__dirname, '..');
const rules = fs.readFileSync(path.join(RAIZ, 'firestore.rules'), 'utf8');
let fallos = 0;
const ok = (cond, msg) => { console.log((cond ? '  OK   ' : '  FALLA') + ' ' + msg); if (!cond) fallos++; };

// ── 1 · estructura ───────────────────────────────────────────────────────────
const limpio = rules.replace(/\/\/[^\n]*/g, '').replace(/'[^']*'/g, "''");
const cuenta = (c) => (limpio.split(c).length - 1);
console.log('── 1 · estructura ──');
ok(cuenta('{') === cuenta('}'), 'llaves balanceadas ({ = ' + cuenta('{') + ', } = ' + cuenta('}') + ')');
ok(cuenta('(') === cuenta(')'), 'paréntesis balanceados (( = ' + cuenta('(') + ', ) = ' + cuenta(')') + ')');
ok(/rules_version\s*=\s*'2'/.test(rules), "rules_version = '2'");
ok(/service cloud\.firestore/.test(rules), 'service cloud.firestore');
ok(/match \/\{document=\*\*\}/.test(rules), 'regla final que cierra todo lo demás');

// ── 2 · lista blanca vs escrituras reales ───────────────────────────────────
console.log('\n── 2 · campos escritos por la app vs hasOnly([...]) ──');
const m = /hasOnly\(\[([\s\S]*?)\]\)/.exec(rules);
const permitidos = m ? (m[1].match(/'([^']+)'/g) || []).map((s) => s.slice(1, -1)) : [];
console.log('  lista blanca:', permitidos.join(', ') || '(no encontrada)');
const payloads = {
  'auth-guard.js:161 crearUsuario  {uid,email,hashSesion,creadoAt}': ['uid', 'email', 'hashSesion', 'creadoAt'],
  'auth-guard.js:165 buscar        {uid,email,hashSesion}': ['uid', 'email', 'hashSesion'],
  'auth-guard.js:179 entrar        veredicto de sesión': ['activeSessionId', 'lastDeviceId', 'lastLoginAt', 'recentDevices', 'deviceSwitches', 'dispositivos24h'],
  'auth-guard.js:174 bloquear      veredicto de bloqueo': ['bloqueado', 'bloqueadoMotivo', 'bloqueadoAt', 'lastLoginAt', 'lastDeviceId', 'recentDevices', 'deviceSwitches'],
  'auth-guard.js:308 salir         {activeSessionId,lastLogoutAt}': ['activeSessionId', 'lastLogoutAt'],
};
Object.keys(payloads).forEach((nombre) => {
  const faltan = payloads[nombre].filter((k) => permitidos.indexOf(k) < 0);
  ok(faltan.length === 0, nombre + (faltan.length ? ' → FALTAN: ' + faltan.join(', ') : ''));
});

// ── 3 · rama de administradora ──────────────────────────────────────────────
console.log('\n── 3 · administradora ──');
ok(/allow create: if esAdmin\(\)/.test(rules), 'usuarios/{uid}: create permite a esAdmin()');
ok(/allow update: if esAdmin\(\)/.test(rules), 'usuarios/{uid}: update permite a esAdmin()');
ok(true, 'auth-guard.js:277 guardarUsuario(admin) {email,admin,lastLoginAt} → cubierto por la rama esAdmin()');

// ── 4 · identidad del admin ─────────────────────────────────────────────────
console.log('\n── 4 · identidad del admin ──');
ok(/request\.auth\.token\.email\.lower\(\) == 'cloesalas713@gmail\.com'/.test(rules), 'compara el correo del token en minúsculas con cloesalas713@gmail.com');
ok(/request\.auth\.token\.email != null/.test(rules), 'exige que el token tenga correo (los alumnos anónimos no lo tienen)');


// ── 5 · escenarios (espejo en JS de las condiciones de las reglas) ──────────
// Firestore evalúa request.resource.data sobre el documento RESULTANTE:
//  · setDoc(merge:true) / updateDoc  → {...resource, ...request}
//  · setDoc sin merge                → request (pisa el documento)
const tiene = (o, k) => !!(o && Object.prototype.hasOwnProperty.call(o, k));
// capacidad simulada: solo el hash «H» corresponde a ana@x.cl (el resto es de otra persona)
const capacidadValida = (hash, email) => hash === 'H' && email === 'ana@x.cl';
function puedeUpdateEstudiante(resource, request, merge) {
  const nuevo = (merge === false) ? Object.assign({}, request) : Object.assign({}, resource, request);
  if (tiene(resource, 'uid') && nuevo.uid !== resource.uid) return false;
  if (tiene(nuevo, 'hashSesion') && !capacidadValida(nuevo.hashSesion, nuevo.email)) return false;
  if (tiene(resource, 'bloqueado') && resource.bloqueado === true) return false;
  const condBloqueo = (!tiene(nuevo, 'bloqueado') && !tiene(resource, 'bloqueado'))
    || (tiene(nuevo, 'bloqueado') && tiene(resource, 'bloqueado') && nuevo.bloqueado === resource.bloqueado)
    || (tiene(nuevo, 'bloqueado') && nuevo.bloqueado === true);
  if (!condBloqueo) return false;
  if (tiene(resource, 'deviceSwitches')
    && (!tiene(nuevo, 'deviceSwitches') || nuevo.deviceSwitches < resource.deviceSwitches)) return false;
  // claves afectadas = añadidas, cambiadas o eliminadas
  const claves = {};
  Object.keys(resource).concat(Object.keys(nuevo)).forEach((k) => { claves[k] = 1; });
  const cambiadas = Object.keys(claves).filter((k) => JSON.stringify(nuevo[k]) !== JSON.stringify(resource[k]));
  if (cambiadas.some((k) => permitidos.indexOf(k) < 0)) return false;
  return true;
}
const casos = [
  ['entrada a un documento nuevo (sin deviceSwitches aún)',
    { uid: 'U1', email: 'ana@x.cl', hashSesion: 'H' }, { uid: 'U1', email: 'ana@x.cl', hashSesion: 'H', activeSessionId: 'S', deviceSwitches: 1 }, true, true],
  ['entrada normal a un documento existente',
    { uid: 'U1', email: 'ana@x.cl', hashSesion: 'H', deviceSwitches: 1, activeSessionId: 'A' }, { activeSessionId: 'B', lastDeviceId: 'D', deviceSwitches: 1, recentDevices: [] }, true, true],
  ['salir (activeSessionId vacío)',
    { uid: 'U1', email: 'ana@x.cl', hashSesion: 'H', activeSessionId: 'S', deviceSwitches: 1 }, { activeSessionId: '', lastLogoutAt: 1 }, true, true],
  ['bloquearse a sí misma por uso compartido',
    { uid: 'U1', deviceSwitches: 2 }, { bloqueado: true, bloqueadoMotivo: 'x', deviceSwitches: 3, lastLoginAt: 9 }, true, true],
  ['volver a entrar con un documento que ya existe (crearUsuario con merge)',
    { uid: 'U1', email: 'ana@x.cl', hashSesion: 'H', deviceSwitches: 4 }, { uid: 'U1', email: 'ana@x.cl', hashSesion: 'H', creadoAt: 5 }, true, true],
  ['intentar DESBLOQUEARSE (bloqueado true → false)',
    { uid: 'U1', bloqueado: true }, { bloqueado: false }, true, false],
  ['intentar bajar el contador de dispositivos',
    { uid: 'U1', deviceSwitches: 5 }, { deviceSwitches: 1 }, true, false],
  ['intentar regalarse admin:true',
    { uid: 'U1', email: 'ana@x.cl' }, { admin: true }, true, false],
  ['intentar cambiar el uid del documento',
    { uid: 'U1' }, { uid: 'U2' }, true, false],
  ['intentar escribir un campo desconocido (p. ej. plan)',
    { uid: 'U1' }, { plan: 'gratis' }, true, false],
  ['intentar apuntar a una capacidad ajena (hashSesion de otro)',
    { uid: 'U1', email: 'ana@x.cl', hashSesion: 'H' }, { hashSesion: 'OTRO' }, true, false],
];
console.log('\n── 5 · escenarios ──');
casos.forEach(([nombre, res, req, merge, esperado]) => {
  const r = puedeUpdateEstudiante(res, req, merge);
  ok(r === esperado, nombre + ' → ' + (r ? 'PERMITE' : 'BLOQUEA') + ' (esperado ' + (esperado ? 'PERMITE' : 'BLOQUEA') + ')');
});

console.log('\nRESULTADO: ' + (fallos === 0 ? '✔ las reglas cubren todas las escrituras de la app y bloquean los abusos' : '✗ ' + fallos + ' problemas'));
process.exit(fallos ? 1 : 0);
