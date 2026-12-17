// ══════════════════════════════════════════════════════════════
// progreso-sync.js · Sincronización del progreso en Firestore (progreso/{uid})
//   · primera vez con progreso local y sin copia remota → sube (migración sin pérdida)
//   · dispositivo nuevo (sin progreso local) → baja la copia remota
//   · conflicto → gana la versión más reciente (por _sync.ts vs updatedAt)
//   · antes de pisar el progreso local se guarda una copia de respaldo en
//     localStorage 'eunacom_web_v1_pre_sync'
//   · tras cada save() se programa una subida (debounce 3,5 s)
// ══════════════════════════════════════════════════════════════
(function (root) {
  'use strict';
  var K_LOCAL = 'eunacom_web_v1';
  var K_BAK = 'eunacom_web_v1_pre_sync';

  function empaquetar(PROG, meta) {
    var copia = {};
    try { copia = JSON.parse(JSON.stringify(PROG || {})); } catch (e) { copia = {}; }
    try { delete copia._sync; } catch (e) { }
    var s = JSON.stringify(copia);
    if (s.length > 850000 && copia.cuest && Array.isArray(copia.cuest.hist)) {   // límite 1 MiB por documento
      copia.cuest.hist = copia.cuest.hist.slice(0, 25);
      s = JSON.stringify(copia);
    }
    return { v: 1, updatedAt: (meta && meta.ts) || Date.now(), deviceId: (meta && meta.deviceId) || '', data: s };
  }
  function desempaquetar(doc) {
    if (!doc || typeof doc.data !== 'string') return null;
    try { return { data: JSON.parse(doc.data), updatedAt: doc.updatedAt || 0, deviceId: doc.deviceId || '' }; }
    catch (e) { return null; }
  }
  function decidir(localTs, remoteTs) {
    if (!remoteTs) return 'subir';
    if (!localTs) return 'bajar';
    if (remoteTs > localTs) return 'bajar';
    if (localTs > remoteTs) return 'subir';
    return 'igual';
  }
  if (typeof window === 'undefined') { module.exports = { empaquetar: empaquetar, desempaquetar: desempaquetar, decidir: decidir }; return; }

  var SYNC = { activo: false, uid: '', timer: null, silencioso: false, estado: 'sin sesión', ultimo: 0 };
  root.SyncEstado = function () { return { activo: SYNC.activo, estado: SYNC.estado, ultimo: SYNC.ultimo, uid: SYNC.uid }; };

  function estadoAuth() { try { return (root.__auth && typeof root.__auth.estado === 'function') ? root.__auth.estado() : null; } catch (e) { return null; } }

  root.progresoSyncInit = async function () {
    if (typeof root.AuthBackend === 'undefined') return;
    var est = estadoAuth();
    if (!est || !est.uid) return;
    SYNC.uid = est.uid; SYNC.activo = true; SYNC.estado = 'conectando…';
    try {
      var doc = await root.AuthBackend.progresoGet(SYNC.uid);
      var rem = desempaquetar(doc);
      var localTs = (root.PROG && root.PROG._sync && root.PROG._sync.ts) || 0;
      var accion = decidir(localTs, rem ? rem.updatedAt : 0);
      if (accion === 'bajar') {
        try { localStorage.setItem(K_BAK, localStorage.getItem(K_LOCAL) || ''); } catch (e) { }   // respaldo antes de pisar
        var o = rem.data || {};
        SYNC.silencioso = true;
        try {
          Object.keys(o).forEach(function (k) { root.PROG[k] = o[k]; });
          root.PROG._sync = { ts: rem.updatedAt, deviceId: rem.deviceId || '' };
          try { localStorage.setItem(K_LOCAL, JSON.stringify(root.PROG)); } catch (e) { }
        } finally { SYNC.silencioso = false; }
        try { if (typeof root.render === 'function') root.render(); } catch (e) { }
        SYNC.estado = 'bajado de la nube';
      } else if (accion === 'subir') {
        var ok = await root.progresoSyncAhora();
        SYNC.estado = ok ? 'subido (migración inicial)' : SYNC.estado;
      } else {
        SYNC.estado = 'sincronizado';
      }
      SYNC.ultimo = Date.now();
    } catch (e) {
      SYNC.estado = 'error: ' + ((e && e.message) || e);
    }
  };
  root.progresoSyncProgramar = function () {
    if (!SYNC.activo || SYNC.silencioso) return;
    clearTimeout(SYNC.timer);
    SYNC.timer = setTimeout(function () { root.progresoSyncAhora(); }, 3500);
  };
  root.progresoSyncAhora = function () {
    if (!SYNC.activo || !SYNC.uid) return Promise.resolve(false);
    var ts = Date.now();
    SYNC.silencioso = true;
    try {
      root.PROG._sync = { ts: ts, deviceId: (root.PROG._sync && root.PROG._sync.deviceId) || '' };
      try { localStorage.setItem(K_LOCAL, JSON.stringify(root.PROG)); } catch (e) { }
    } finally { SYNC.silencioso = false; }
    var doc = empaquetar(root.PROG, root.PROG._sync);
    return root.AuthBackend.progresoSet(SYNC.uid, doc).then(function () {
      SYNC.ultimo = ts; SYNC.estado = 'subido';
      try { root.resumenSubir(); } catch (e) { }
      return true;
    }).catch(function (e) { SYNC.estado = 'error al subir: ' + ((e && e.message) || e); return false; });
  };
  // resumen ligero (contadores) para el panel ▸ Actividad de la administradora
  root.resumenSubir = function () {
    if (!SYNC.activo || !SYNC.uid || typeof root.AuthBackend.resumenSet !== 'function') return Promise.resolve(false);
    var a = null;
    try { if (typeof root.progAgg === 'function') a = root.progAgg(); } catch (e) { a = null; }
    if (!a) return Promise.resolve(false);
    var e = estadoAuth();
    return root.AuthBackend.resumenSet(SYNC.uid, { respondidas: a.respondidas, ok: a.ok, pct: a.pct, ultima: Date.now(), email: (e && e.email) || '' })
      .catch(function () { return false; });
  };
  root.progresoSyncApagar = function () { SYNC.activo = false; clearTimeout(SYNC.timer); SYNC.estado = 'sin sesión'; };
})(typeof window !== 'undefined' ? window : undefined);

// tarjeta de estado + botón «Sincronizar ahora» (se usa en Mi progreso ▸ Respaldo)
function syncCardHtml() {
  var e = (typeof window.SyncEstado === 'function') ? window.SyncEstado() : { estado: 'sin sesión' };
  var u = e.ultimo ? new Date(e.ultimo).toLocaleTimeString('es-CL') : '—';
  var ok = /subido|bajado|sincronizado/.test(e.estado);
  var err = /error/.test(e.estado);
  return '<div class="card" style="margin-bottom:16px"><h3>' + ico('cloud', 16) + ' Sincronización (Firestore)</h3>' +
    '<p class="sub">Tu progreso se sincroniza con tu cuenta: al entrar desde otro dispositivo se descarga automáticamente (y si este es nuevo, se sube). Antes de reemplazar el progreso local se guarda un respaldo.</p>' +
    '<div class="row" style="gap:8px"><span class="pill ' + (ok ? 'ok' : (err ? 'peach' : '')) + '">' + esc(e.estado) + '</span>' +
    '<span class="pill lav">última: ' + esc(u) + '</span>' +
    '<button class="btn mini" id="syncNow">' + ico('refresh-cw', 13) + ' Sincronizar ahora</button></div></div>';
}
if (typeof document !== 'undefined') document.addEventListener('click', function (e) {
  if (e.target && e.target.closest && e.target.closest('#syncNow')) {
    e.preventDefault();
    if (typeof window.progresoSyncAhora === 'function') window.progresoSyncAhora().then(function () { if (typeof renderProgreso === 'function') renderProgreso('datos'); });
  }
});

// borra TODO el progreso (local + Firestore) y cierra sesión — botón «Borrar mis datos»
window.borrarMisDatos = async function () {
  try {
    var est = (window.__auth && window.__auth.estado) ? window.__auth.estado() : null;
    if (est && est.uid && typeof window.AuthBackend !== 'undefined' && window.AuthBackend.progresoDel) await window.AuthBackend.progresoDel(est.uid);
  } catch (e) { }
  try { localStorage.removeItem('eunacom_web_v1'); localStorage.removeItem('eunacom_web_v1_pre_sync'); } catch (e) { }
  try { if (window.__auth && typeof window.__auth.cerrarSesion === 'function') await window.__auth.cerrarSesion(false); } catch (e) { }
  try { location.reload(); } catch (e) { }
};

