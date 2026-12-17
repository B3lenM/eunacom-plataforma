// ══════════════════════════════════════════════════════════════
// auth-guard.js · Puerta de acceso por invitación
//   · El contenido NO se inicializa ni se muestra hasta validar la sesión
//   · Login con CORREO + CÓDIGO (los códigos los asigna la administradora)
//   · Sesión única en tiempo real + bloqueo automático por uso compartido
//   · El SDK de Firebase se carga DINÁMICAMENTE y el MODO DEMO está desactivado
//     (window.AUTH_MODO_DEMO = false): sin credenciales válidas la puerta queda cerrada
// Requiere antes: firebase-config.js, email-config.js, auth-policy.js, auth-backend.js
// ══════════════════════════════════════════════════════════════
const P = window.AuthPolicy;
const BK = window.AuthBackend;
const CFG = window.FIREBASE_CONFIG || {};
const POL = Object.assign({ maxDispositivos24h: 2, coleccion: 'usuarios' }, window.AUTH_POLICY || {});
const ADMIN = window.ADMIN_EMAIL || '';

let auth = null, sdk = null, modo = 'demo';
let sessionId = P.leerSesion(sessionStorage) || '';
let device = { id: '' }, uidActual = '', hashCap = '', emailActual = '', adminLogueado = false;
let offUsuario = null, offCapacidad = null, listo = false;

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pantallas = ['agLoad', 'agLogin', 'agSolicitud', 'agBlock', 'agClosed', 'agConfig', 'agOffline'];
const iconos = () => { if (window.lucide) { try { window.lucide.createIcons(); } catch (e) { } } };
function mostrarPantalla(id) {
  pantallas.forEach((p) => { const el = document.getElementById(p); if (el) el.hidden = (p !== id); });
  const g = document.getElementById('authGate'); if (g) g.hidden = false;
  iconos();
}
function mensaje(id, texto, tipo) {
  const el = document.getElementById(id);
  if (!el) return;
  el.className = 'ag-msg' + (tipo ? ' ' + tipo : '');
  el.innerHTML = (tipo === 'error' ? '⚠ ' : tipo === 'ok' ? '✓ ' : '') + esc(texto || '');
  el.hidden = !texto;
}
function ocupado(idBoton, on, texto) {
  const b = document.getElementById(idBoton || 'agSubmit');
  if (!b) return;
  b.disabled = !!on; b.classList.toggle('loading', !!on);
  const l = document.getElementById((idBoton || 'agSubmit') + 'Txt') || document.getElementById('agSubmitTxt');
  if (l) l.textContent = on ? (texto || 'Verificando…') : (l.dataset.orig || 'Iniciar sesión');
}

// ── datos protegidos: en modo Firebase (producción) los JSON de assets/data/ se piden
//    a la Netlify Function /.netlify/functions/content con el ID token de la sesión.
//    En modo demo/local se usa fetch directo (los archivos son locales).
const CONTENT_FN = '/.netlify/functions/content';
function activarDataFetch() {
  if (modo !== 'firebase' || !sdk) { try { delete window.dataFetch; } catch (e) { } return; }
  window.dataFetch = async function (url, opts) {
    const u = String(url || '');
    if (u.indexOf('assets/data/') !== 0) return fetch(url, opts);
    const user = auth && auth.currentUser;
    if (!user) return new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401, headers: { 'Content-Type': 'application/json' } });
    const token = await user.getIdToken();
    const r = await fetch(CONTENT_FN + '?path=' + encodeURIComponent(u), { headers: { Authorization: 'Bearer ' + token } });
    // Hosting SIN Function (p. ej. GitHub Pages): la ruta devuelve 404/405/501 → se sirve el JSON estático.
    // En Netlify la Function existe: un 401/400 por token inválido NO entra aquí (sigue fail-closed).
    if (r.status === 404 || r.status === 405 || r.status === 501) return fetch(url, opts);
    return r;
  };
}
function desactivarDataFetch() { try { delete window.dataFetch; } catch (e) { } }

// ── bloqueo del contenido: se retira del DOM y no se vuelve a inicializar ──
function cerrarContenido(motivo) {
  window.__APP_LOCKED = true;
  desactivarDataFetch();
  try { if (typeof window.progresoSyncApagar === 'function') window.progresoSyncApagar(); } catch (e) { }
  try { if (typeof window.clearExamTimer === 'function') window.clearExamTimer(); } catch (e) { }
  const app = document.getElementById('app');
  if (app) { app.innerHTML = ''; app.hidden = true; }
  document.body.classList.remove('app-ready');
  document.body.classList.add('app-locked');
  if (motivo) console.warn('[auth] contenido bloqueado:', motivo);
}
function abrirContenido() {
  window.__APP_LOCKED = false;
  activarDataFetch();
  try { if (typeof window.progresoSyncInit === 'function') window.progresoSyncInit(); } catch (e) { }
  const g = document.getElementById('authGate'); if (g) g.hidden = true;
  const app = document.getElementById('app'); if (app) app.hidden = false;
  document.body.classList.remove('app-locked');
  document.body.classList.add('app-ready');
  // si el shell se había retirado (bloqueo/sesión anterior), se reconstruye para que
  // vuelvan la navegación, el contenido y los botones de la barra
  if (app && !app.querySelector('.app') && typeof window.initApp === 'function') {
    window._appInitialized = false;
    try { window.initApp(); } catch (e) { }
  }
  // el shell puede construirse un instante después: se reintenta inyectar los botones de la barra
  [150, 500, 1100, 2200, 3500].forEach(function (t) { setTimeout(ponerBotonesBarra, t); });
}
function pantallaBloqueo(motivo, titulo) {
  const t = document.getElementById('agBlockTxt'), h = document.getElementById('agBlockTitle');
  if (h && titulo) h.textContent = titulo;
  if (t) t.textContent = motivo || 'Acceso suspendido por detectar múltiples dispositivos distintos. Contacta al administrador para reactivar tu cuenta.';
  mostrarPantalla('agBlock');
}
function pantallaOffline(motivo) {
  const t = document.getElementById('agOfflineTxt');
  if (t) t.textContent = motivo || 'No se pudo verificar tu sesión. Revisa tu conexión y reintenta.';
  mostrarPantalla('agOffline');
}
function pantallaConfig() {
  const p = document.getElementById('agConfigProj');
  if (p) p.textContent = CFG.projectId && !/PEGA/.test(CFG.projectId) ? CFG.projectId : '(sin configurar)';
  mostrarPantalla('agConfig');
}


// ── 1 · carga dinámica del SDK · el MODO DEMO está desactivado en producción ──
// El modo demo (localStorage) SOLO puede activarse si:
//   a) window.AUTH_MODO_DEMO === true  (interruptor para probar en tu equipo), y
//   b) la página se abre desde local (localhost / 127.0.0.1 / file://).
// En cualquier hosting (Netlify, dominio propio) la condición (b) nunca se cumple:
// la puerta usa SIEMPRE Firebase; si faltan credenciales, queda cerrada (fail-closed).
const DEMO_PERMITIDO = (window.AUTH_MODO_DEMO === true) &&
  (location.protocol === 'file:' || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname));
async function cargarSDK() {
  if (DEMO_PERMITIDO) { modo = 'demo'; BK.init('demo'); return 'demo'; }
  if (!P.configLista(CFG)) {
    cerrarContenido('credenciales de Firebase ausentes o inválidas (modo demo desactivado)');
    pantallaConfig();
    return null;
  }
  const v = window.FIREBASE_SDK || '11.0.2';
  const base = 'https://www.gstatic.com/firebasejs/' + v + '/';
  try {
    const [appM, authM, fsM] = await Promise.all([
      import(base + 'firebase-app.js'),
      import(base + 'firebase-auth.js'),
      import(base + 'firebase-firestore.js'),
    ]);
    sdk = { appM: appM, authM: authM, fsM: fsM };
    const app = appM.initializeApp(CFG);
    auth = authM.getAuth(app);
    const db = fsM.getFirestore(app);
    try { authM.setPersistence(auth, authM.browserLocalPersistence); } catch (e) { }
    BK.init('firebase');
    BK.conectar({
      get: async (col, id) => { const s = await fsM.getDoc(fsM.doc(db, col, id)); return s.exists() ? s.data() : null; },
      set: async (col, id, datos, merge) => { await fsM.setDoc(fsM.doc(db, col, id), datos, merge ? { merge: true } : undefined); },
      update: async (col, id, datos) => { await fsM.updateDoc(fsM.doc(db, col, id), datos); },
      add: async (col, datos) => { const r = await fsM.addDoc(fsM.collection(db, col), datos); return r.id; },
      del: async (col, id) => { await fsM.deleteDoc(fsM.doc(db, col, id)); },
      query: async (col) => {
        const snap = await fsM.getDocs(fsM.collection(db, col));
        const out = []; snap.forEach((d) => out.push(Object.assign({ id: d.id }, d.data())));
        return out;
      },
      watch: (col, id, cb, onErr) => fsM.onSnapshot(fsM.doc(db, col, id), (s) => cb(s.data() || {}), onErr),
      adminAuth: {
        entrar: (email, pass) => authM.signInWithEmailAndPassword(auth, email, pass),
        salir: () => authM.signOut(auth),
        actual: () => auth.currentUser && auth.currentUser.email,
        anonimo: () => authM.signInAnonymously(auth),
        recuperar: (email) => authM.sendPasswordResetEmail(auth, email),
      },
    });
    return 'firebase';
  } catch (e) {
    cerrarContenido('SDK de Firebase no disponible');
    pantallaOffline('No se pudo cargar el módulo de seguridad (' + P.mensajeError(e) + '). Revisa tu conexión.');
    return null;
  }
}

// ── 2 · registro de la sesión del alumno (única + anti-compartición) ──
async function abrirSesionAlumno(verificacion) {
  hashCap = verificacion.hash;
  emailActual = P.normalizaEmail(verificacion.autorizado.email || '');
  device = P.asegurarDeviceId(window.localStorage);
  if (!sessionId) { sessionId = P.uuid(); P.guardarSesion(sessionStorage, sessionId); }

  if (modo === 'firebase') {
    if (!auth.currentUser) { const c = await sdk.authM.signInAnonymously(auth); uidActual = c.user.uid; }
    else uidActual = auth.currentUser.uid;
  } else {
    uidActual = 'demo-' + (P.normalizaEmail(emailActual).replace(/[^a-z0-9]/g, '').slice(0, 24) || 'alumno');
  }

  let datos = await BK.usuario(uidActual);
  if (!datos) {
    // las reglas de Firestore exigen uid + hashSesion (capacidad válida) al crear el documento
    await BK.crearUsuario(uidActual, { uid: uidActual, email: emailActual, hashSesion: hashCap, creadoAt: Date.now() });
    datos = await BK.usuario(uidActual) || {};
  }
  if (P.normalizaEmail(datos.email || '') !== emailActual || datos.uid !== uidActual || !datos.hashSesion) {
    await BK.guardarUsuario(uidActual, { uid: uidActual, email: emailActual, hashSesion: hashCap });
    datos.email = emailActual;
  }

  const veredicto = P.evaluarAcceso({
    data: datos, deviceId: device.id, sessionId: sessionId, ahora: Date.now(),
    maxDispositivos: POL.maxDispositivos24h, ua: navigator.userAgent,
  });
  if (veredicto.accion !== 'entrar') {
    try { await BK.guardarUsuario(uidActual, veredicto.escritura); } catch (e) { }
    cerrarContenido('uso compartido detectado');
    pantallaBloqueo('Acceso suspendido por detectar múltiples dispositivos distintos. Contacta al administrador para reactivar tu cuenta.', 'Acceso suspendido');
    return false;
  }
  try { await BK.guardarUsuario(uidActual, veredicto.escritura); }
  catch (e) { cerrarContenido('no se pudo registrar la sesión'); pantallaOffline('No se pudo registrar tu sesión (' + P.mensajeError(e) + ')'); return false; }

  vigilar(uidActual, hashCap);
  abrirContenido();
  if (!listo) { listo = true; if (typeof window.__authResolver === 'function') window.__authResolver(); }
  setTimeout(ponerBotonesBarra, 900);
  return true;
}

// ── 3 · vigilancia en tiempo real: sesión única + bloqueo desde el panel ──
function vigilar(uid, hash) {
  if (offUsuario) { try { offUsuario(); } catch (e) { } offUsuario = null; }
  if (offCapacidad) { try { offCapacidad(); } catch (e) { } offCapacidad = null; }
  const caer = function (motivo) {
    cerrarContenido(motivo);
    pantallaOffline('Se perdió la verificación de la sesión. Vuelve a iniciar sesión.');
  };
  offUsuario = BK.vigilarUsuario(uid, function (d) {
    if (d && d.bloqueado === true) {
      cerrarContenido('bloqueado por uso compartido');
      pantallaBloqueo('Acceso suspendido por detectar múltiples dispositivos distintos. Contacta al administrador para reactivar tu cuenta.', 'Acceso suspendido');
      if (offUsuario) { try { offUsuario(); } catch (e) { } offUsuario = null; }
      return;
    }
    if (P.otraSesionActiva(d, sessionId)) {         // entraron desde otro dispositivo
      cerrarContenido('sesión tomada por otro dispositivo');
      if (offUsuario) { try { offUsuario(); } catch (e) { } offUsuario = null; }
      if (modo === 'firebase' && sdk) { try { sdk.authM.signOut(auth); } catch (e) { } }
      mostrarPantalla('agClosed');
    }
  }, caer);

  offCapacidad = BK.vigilarCapacidad(hash, function (d) {   // el panel puede bloquear/revocar en caliente
    if (!d) return;
    if (d.bloqueado === true) {
      cerrarContenido('bloqueado desde el panel');
      pantallaBloqueo('Acceso suspendido por detectar múltiples dispositivos distintos. Contacta al administrador para reactivar tu cuenta.', 'Acceso suspendido');
    } else if (d.activo === false) {
      cerrarContenido('acceso revocado');
      pantallaBloqueo('Tu acceso fue revocado. Contacta al administrador para reactivarlo.', 'Acceso revocado');
    }
  }, caer);
}

// ── 4 · entrar con correo + código ──
async function entrar(email, codigo) {
  const em = P.normalizaEmail(email);
  if (!P.correoValido(em)) { mensaje('agError', P.ERRORES['auth/invalid-email'], 'error'); return; }
  if (!codigo) { mensaje('agError', 'Escribe tu código de acceso (te lo envía la administradora).', 'error'); return; }
  mensaje('agError', '', null); mensaje('agInfo', '', null);
  ocupado('agSubmit', true, 'Verificando código…');
  try {
    const v = await BK.verificarCodigo(em, codigo);
    if (!v.ok) {
      if (v.bloqueado) { cerrarContenido('cuenta bloqueada'); pantallaBloqueo(v.motivo); return; }
      mensaje('agError', v.motivo || 'Correo o código de acceso incorrectos.', 'error');
      return;
    }
    await abrirSesionAlumno(v);
  } catch (e) {
    mensaje('agError', P.mensajeError(e), 'error');
  } finally { ocupado('agSubmit', false, 'Iniciar sesión'); }
}

// ── 5 · entrar como administradora (correo + contraseña de Firebase) ──
async function entrarAdmin(email, pass) {
  const em = P.normalizaEmail(email);
  if (!P.esAdmin(em, ADMIN)) { mensaje('agErrorAdmin', 'Ese correo no es el de la administradora.', 'error'); return; }
  if (!pass) { mensaje('agErrorAdmin', 'Escribe la contraseña de tu cuenta de administración.', 'error'); return; }
  mensaje('agErrorAdmin', '', null);
  ocupado('agSubmitAdmin', true, 'Entrando…');
  try {
    if (modo === 'firebase') {
      await sdk.authM.signInWithEmailAndPassword(auth, em, pass);
      adminLogueado = true;
      uidActual = auth.currentUser.uid;
      await abrirContenidoAdmin();
    } else {
      // modo demo: la contraseña se comprueba contra su HASH (nunca está escrita en el código)
      const esperado = window.ADMIN_PASS_HASH || '';
      if (esperado) {
        const h = await P.hashTexto(pass, POL.pepper || '');
        if (h !== esperado) { mensaje('agErrorAdmin', 'Contraseña incorrecta.', 'error'); return; }
      }
      adminLogueado = true; uidActual = 'demo-admin';
      const veredicto = P.evaluarAcceso({ data: await BK.usuario('demo-admin') || {}, deviceId: device.id, sessionId: sessionId || (sessionId = P.uuid()), ahora: Date.now(), maxDispositivos: 99 });
      await BK.guardarUsuario('demo-admin', Object.assign({ email: em, admin: true }, veredicto.escritura));
      abrirContenido();
      if (!listo) { listo = true; if (typeof window.__authResolver === 'function') window.__authResolver(); }
      setTimeout(ponerBotonesBarra, 800);
    }
  } catch (e) {
    mensaje('agErrorAdmin', P.mensajeError(e), 'error');
  } finally { ocupado('agSubmitAdmin', false, 'Entrar como administradora'); }
}
function veredictoEscritura(v) { return (v && v.escritura) || {}; }
async function abrirContenidoAdmin() {
  await BK.guardarUsuario(uidActual, { email: P.normalizaEmail(ADMIN), admin: true, lastLoginAt: Date.now() });
  abrirContenido();
  if (!listo) { listo = true; if (typeof window.__authResolver === 'function') window.__authResolver(); }
  setTimeout(ponerBotonesBarra, 800);
}

// ── 6 · solicitar acceso (cualquiera puede pedirlo) ──
async function solicitar(nombre, email) {
  const v = P.validarSolicitud(nombre, email);
  if (!v.ok) { mensaje('agErrorSol', v.error, 'error'); return; }
  mensaje('agErrorSol', '', null);
  ocupado('agSubmitSol', true, 'Enviando…');
  try {
    const r = await BK.solicitar({ nombre: v.nombre, email: v.email });
    if (!r.ok) { mensaje('agErrorSol', r.error || 'No se pudo enviar la solicitud.', 'error'); return; }
    const ok = document.getElementById('agSolOk'); if (ok) ok.hidden = false;
    const f = document.getElementById('agFormSol'); if (f) f.reset();
    mensaje('agInfoSol', r.aviso === false
      ? 'Solicitud enviada. (El aviso por correo se activará cuando configures EmailJS.)'
      : 'Solicitud enviada. Recibirás tu código de acceso por correo una vez que sea aprobada.', 'ok');
    if (window.__panelRefrescar) window.__panelRefrescar();
  } catch (e) { mensaje('agErrorSol', P.mensajeError(e), 'error'); }
  finally { ocupado('agSubmitSol', false, 'Enviar solicitud'); }
}

// ── 7 · cerrar sesión ──
async function cerrarSesion(silencioso) {
  if (offUsuario) { try { offUsuario(); } catch (e) { } offUsuario = null; }
  if (offCapacidad) { try { offCapacidad(); } catch (e) { } offCapacidad = null; }
  try { if (typeof window.progresoSyncAhora === 'function') await window.progresoSyncAhora(); } catch (e) { }
  try {
    if (modo === 'firebase' && sdk && auth.currentUser) await sdk.authM.signOut(auth);
    if (uidActual && !adminLogueado) await BK.guardarUsuario(uidActual, { activeSessionId: '', lastLogoutAt: Date.now() });
  } catch (e) { }
  sessionId = ''; P.guardarSesion(sessionStorage, '');
  uidActual = ''; hashCap = ''; emailActual = ''; adminLogueado = false;
  cerrarContenido('cerrar sesión');
  if (!silencioso) { mostrarPantalla('agLogin'); mensaje('agInfo', 'Cerraste sesión correctamente.', 'ok'); }
}

// ── 8 · botones de la barra superior (salir + administrar accesos) ──
function ponerBotonesBarra() {
  const tb = document.querySelector('.topbar');
  if (!tb) return;
  if (!document.getElementById('authLogout')) {
    const b = document.createElement('button');
    b.className = 'iconbtn'; b.id = 'authLogout'; b.title = 'Cerrar sesión';
    b.setAttribute('aria-label', 'Cerrar sesión');
    b.innerHTML = '<i data-lucide="log-out"></i>';
    b.onclick = function () { if (window.confirm('¿Cerrar sesión en este dispositivo?')) cerrarSesion(false); };
    tb.appendChild(b);
  }
  const esAdmin = adminLogueado || P.esAdmin(emailActual, ADMIN);
  if (esAdmin && !document.getElementById('authAdmin')) {
    const a = document.createElement('button');
    a.className = 'iconbtn'; a.id = 'authAdmin'; a.title = 'Administrar accesos';
    a.setAttribute('aria-label', 'Administrar accesos');
    a.innerHTML = '<i data-lucide="users-round"></i>';
    a.onclick = function () { if (window.abrirPanelAccesos) window.abrirPanelAccesos(); };
    tb.insertBefore(a, document.getElementById('authLogout'));
  }
  iconos();
}

// ── 9 · pestañas y enlaces de la interfaz ──
function tab(nombre) {
  const login = nombre !== 'solicitud';
  const l = document.getElementById('agLogin'), s = document.getElementById('agSolicitud');
  if (l) l.hidden = !login;
  if (s) s.hidden = login;
  const tl = document.getElementById('agTabLogin'), ts = document.getElementById('agTabSolicitud');
  if (tl) tl.className = 'ag-tab' + (login ? ' on' : '');
  if (ts) ts.className = 'ag-tab' + (login ? '' : ' on');
  iconos();
}
function enlazarUI() {
  const f = document.getElementById('agForm');
  if (f) f.addEventListener('submit', function (e) {
    e.preventDefault();
    entrar(($('#agEmail') && $('#agEmail').value) || '', ($('#agPass') && $('#agPass').value) || '');
  });
  const fa = document.getElementById('agFormAdmin');
  if (fa) fa.addEventListener('submit', function (e) {
    e.preventDefault();
    entrarAdmin(($('#agEmailAdmin') && $('#agEmailAdmin').value) || '', ($('#agPassAdmin') && $('#agPassAdmin').value) || '');
  });
  const fs = document.getElementById('agFormSol');
  if (fs) fs.addEventListener('submit', function (e) {
    e.preventDefault();
    solicitar(($('#agNombreSol') && $('#agNombreSol').value) || '', ($('#agEmailSol') && $('#agEmailSol').value) || '');
  });
  const ver = document.getElementById('agVer');
  if (ver) ver.onclick = function () {
    const i = $('#agPass'); if (!i) return;
    const oculto = i.type === 'password';
    i.type = oculto ? 'text' : 'password';
    ver.innerHTML = '<i data-lucide="' + (oculto ? 'eye-off' : 'eye') + '"></i>';
    iconos(); if (i.focus) i.focus();
  };
  const olv = document.getElementById('agOlvido');
  if (olv) olv.onclick = function (e) {
    e.preventDefault();
    const em = (($('#agEmail') && $('#agEmail').value) || '').trim();
    if (!P.correoValido(em)) { mensaje('agError', 'Escribe tu correo y pide un código nuevo a la administradora.', 'error'); return; }
    mensaje('agInfo', 'Si aún no tienes código usa «Solicitar acceso». Si ya lo tenías, escribe a la administradora desde ' + em + '.', 'ok');
  };
  const l1 = document.getElementById('agTabLogin'); if (l1) l1.onclick = function (e) { e.preventDefault(); tab('login'); };
  const l2 = document.getElementById('agTabSolicitud'); if (l2) l2.onclick = function (e) { e.preventDefault(); tab('solicitud'); };
  const l3 = document.getElementById('agLinkSol'); if (l3) l3.onclick = function (e) { e.preventDefault(); tab('solicitud'); };
  const l4 = document.getElementById('agLinkLogin'); if (l4) l4.onclick = function (e) { e.preventDefault(); tab('login'); };
  ['agRetry', 'agRetry2'].forEach(function (id) { const b = document.getElementById(id); if (b) b.onclick = function () { location.reload(); }; });
  const vol = document.getElementById('agVolver'); if (vol) vol.onclick = function () { mostrarPantalla('agLogin'); };
  const aviso = document.getElementById('agDemo'); if (aviso) aviso.hidden = (modo !== 'demo');
}


// ── 10 · arranque ──
async function iniciarPuerta() {
  device = P.asegurarDeviceId(window.localStorage);
  const m = await cargarSDK();
  if (m === null) { window.__authCargado = true; return; }   // SDK caído o sin credenciales: cerrado y con aviso
  modo = m;
  // blindaje: el modo demo no puede activarse si está desactivado en la configuración
  if (modo === 'demo' && !DEMO_PERMITIDO) {
    cerrarContenido('modo demo desactivado');
    pantallaConfig();
    window.__authCargado = true;
    return;
  }
  enlazarUI();
  const aviso = document.getElementById('agDemo'); if (aviso) aviso.hidden = (modo !== 'demo');
  if (modo === 'demo') {
    cerrarContenido('modo demo: pendiente de acceso');   // el contenido no se muestra hasta entrar
    mostrarPantalla('agLogin');
    mensaje('agInfo', 'Modo demo (sin Firebase): solicita acceso, apruébalo en el panel y entra con tu código.', 'ok');
  } else {
    mostrarPantalla('agLoad');
    sdk.authM.onAuthStateChanged(auth, function (user) {
      if (!user) { cerrarContenido('sin usuario'); mostrarPantalla('agLogin'); return; }
      if (P.esAdmin(user.email || '', ADMIN)) { adminLogueado = true; uidActual = user.uid; abrirContenidoAdmin(); return; }
      mostrarPantalla('agLogin');   // sesión anónima sin código verificado: hay que entrar con el código
    });
  }
  window.__authCargado = true;
  setTimeout(ponerBotonesBarra, 1500);
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciarPuerta);
else iniciarPuerta();
document.addEventListener('click', function () {
  if (document.body.classList.contains('app-ready')) ponerBotonesBarra();
});

// ── 11 · contexto para el panel de administración y para las pruebas ──
window.__auth = {
  entrar: entrar, entrarAdmin: entrarAdmin, cerrarSesion: cerrarSesion, solicitar: solicitar,
  abrirSesionAlumno: abrirSesionAlumno,
  ctx: function () { return { modo: modo, sdk: sdk, backend: BK, policy: P, admin: ADMIN, uid: uidActual, email: emailActual, hash: hashCap, sessionId: sessionId, esAdmin: adminLogueado || P.esAdmin(emailActual, ADMIN) }; },
  estado: function () {
    return { modo: modo, sessionId: sessionId, deviceId: device.id, uid: uidActual, email: emailActual,
      hash: hashCap ? hashCap.slice(0, 10) + '…' : '', admin: adminLogueado, listo: listo, sdk: !!sdk };
  },
};
