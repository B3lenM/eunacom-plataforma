// ══════════════════════════════════════════════════════════════
// reto.js · Reto diario: 10 preguntas de 10 especialidades distintas, una por día.
// Determinista (mismo reto todo el día), guardado en localStorage y conectado
// al motor global (respuestas, errores, historial y áreas de mejora).
// ══════════════════════════════════════════════════════════════
var RTO = { items: null, dia: '', cargando: false };

function rtoHash(str) {
  var h = 2166136261;
  for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function rtoHoy() { return (typeof hoyISO === 'function') ? hoyISO() : new Date().toISOString().slice(0, 10); }
function rtoEstado() {
  PROG.reto = PROG.reto || {};
  var d = rtoHoy();
  if (!PROG.reto[d] || typeof PROG.reto[d] !== 'object') PROG.reto[d] = { resp: {}, ids: [], done: false, ini: 0 };
  return PROG.reto[d];
}
function rtoHechosHoy() {
  var e = rtoEstado(), c = cuestProg(), n = 0;
  (e.ids || []).forEach(function (id) { if (c.resp[id] && c.resp[id].letra) n++; });
  return n;
}
function rtoTotalHoy() { var e = rtoEstado(); return (e.ids && e.ids.length) || 10; }

// selección determinista: 10 especialidades distintas → 1 tema → 1 pregunta
function rtoSeleccionar() {
  return loadPracticaIndex().then(function (idx) {
    var dia = rtoHoy();
    var con = ((idx && idx.temas) || []).filter(function (t) { return (t.nPreguntas || 0) > 0; });
    var por = {};
    con.forEach(function (t) { (por[t.seccion] = por[t.seccion] || []).push(t); });
    var specs = Object.keys(por).sort();
    if (!specs.length) return [];
    var off = rtoHash('off|' + dia) % specs.length;
    var elegidas = [];
    for (var i = 0; i < specs.length && elegidas.length < 10; i++) elegidas.push(specs[(off + i) % specs.length]);
    var promesas = elegidas.map(function (sp) {
      var temas = por[sp].slice().sort(function (a, b) { return a.id < b.id ? -1 : 1; });
      var t = temas[rtoHash(dia + '|' + sp) % temas.length];
      return practicaDe(t.id).then(function (pack) {
        if (!pack || !(pack.preguntas || []).length) return null;
        var qs = pack.preguntas;
        var q = qs[rtoHash(dia + '|' + sp + '|q') % qs.length];
        return { q: q, pack: pack, tema: t, esp: sp };
      }).catch(function () { return null; });
    });
    return Promise.all(promesas).then(function (arr) { return arr.filter(Boolean); });
  });
}
function rtoCargar(forzar) {
  var dia = rtoHoy();
  if (!forzar && RTO.items && RTO.dia === dia) return Promise.resolve(RTO.items);
  RTO.dia = dia; RTO.cargando = true;
  return rtoSeleccionar().then(function (items) {
    RTO.items = items; RTO.cargando = false;
    var e = rtoEstado();
    e.ids = items.map(function (x) { return x.q.id; });
    if (!e.ini) e.ini = Date.now();
    save();
    return items;
  }).catch(function () { RTO.cargando = false; RTO.items = []; return []; });
}

// ── corrección (misma persistencia del motor global) ──
function rtoClave(q) { var c = cuestProg(); return q.correcta || (c.claves && c.claves[q.id]) || null; }
function rtoResponder(q, letra) {
  var c = cuestProg(), clave = rtoClave(q), ya = c.resp[q.id];
  if (ya && ya.letra && clave) return;
  if (!clave) {   // autoevaluación: la clave elegida queda guardada
    c.resp[q.id] = c.resp[q.id] || { t: Date.now() };
    c.resp[q.id].letra = letra; c.resp[q.id].ok = null;
    c.claves[q.id] = letra; q.correcta = letra;
    save(); rtoRepintar(q.id); rtoRefrescarCab(); rtoAlCompletar();
    return;
  }
  var ok = (letra === clave);
  c.resp[q.id] = { letra: letra, ok: ok, t: Date.now(), esp: q.especialidad, tema: q.temaId };
  if (ok) { if (c.err[q.id]) c.err[q.id] = { veces: 0, limpia: Date.now(), esp: q.especialidad }; }
  else {
    var e = c.err[q.id] || { veces: 0 };
    e.veces = (e.veces || 0) + 1; e.ultima = Date.now(); e.esp = q.especialidad; e.tema = q.temaId;
    c.err[q.id] = e;
  }
  if (typeof marcarActividad === 'function') marcarActividad();
  save(); rtoRepintar(q.id); rtoRefrescarCab(); rtoAlCompletar();
  if (typeof srsRegistrar === 'function') srsRegistrar(q, ok, null);
}

function rtoCap(s) { s = String(s || '').trim(); return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''; }
// ── tarjeta de pregunta ──
function rtoCard(x, i) {
  var q = x.q, c = cuestProg();
  var resp = c.resp[q.id] || null;
  var clave = rtoClave(q);
  var flag = !!c.flags[q.id];
  var tach = c.tach[q.id] || [];
  var h = '<div class="card q-card rto-q' + (flag ? ' rto-flag' : '') + '" data-rto-q="' + esc(q.id) + '" data-rto-i="' + i + '">' +
    '<div class="q-head"><span class="q-num">Pregunta ' + (i + 1) + '</span>' +
    '<span class="badge tg">' + esc(rtoCap(x.pack.seccionNombre || x.esp)) + '</span>' +
    '<span class="badge soft">' + esc(x.tema.titulo || '') + '</span>' +
    '<span class="badge soft">' + esc(q.origen || 'práctica') + '</span>' +
    '<span class="pi-tools">' +
    '<button class="btn mini ghost' + (tach.length ? ' pi-on' : '') + '" data-rto-tach="' + esc(q.id) + '" title="Tachar distractores">' + ico('scissors', 12) + '</button>' +
    '<button class="btn mini ghost' + (flag ? ' pi-on' : '') + '" data-rto-flag="' + esc(q.id) + '" title="Marcar para repaso">' + ico('flag', 12) + '</button>' +
    '</span></div>' +
    '<div class="q-stem">' + esc(String(q.enunciado || '')) + '</div>' +
    '<div class="rto-alts" data-rto-alts="' + esc(q.id) + '">';
  (q.alternativas || []).forEach(function (a) {
    var cls = 'opt-main';
    if (tach.indexOf(a.letra) >= 0) cls += ' tach';
    if (resp && resp.letra && clave) {
      if (a.letra === clave) cls += ' good';
      else if (a.letra === resp.letra) cls += ' bad';
    }
    if (resp && resp.letra === a.letra) cls += ' sel';
    h += '<button class="' + cls + '" data-rto-opt="' + esc(q.id) + '|' + esc(a.letra) + '">' +
      '<span class="let">' + esc(String(a.letra).toUpperCase()) + '</span><span class="txt">' + esc(a.texto) + '</span></button>';
  });
  h += '</div>';
  if (resp && resp.letra && clave) {
    var bien = resp.letra === clave;
    h += '<div class="q-exp' + (bien ? '' : ' bad') + '"><h4>' + (bien ? '✓ Correcta' : '✗ Incorrecta · la correcta es ' + String(clave).toUpperCase()) + '</h4>' +
      (q.explicacion ? '<div>' + (typeof fmtExp === 'function' ? fmtExp(q.explicacion) : esc(q.explicacion)) + '</div>' : '') + '</div>';
  } else if (resp && resp.letra && !clave) {
    h += '<div class="q-exp"><h4>Autoevaluación</h4>Elegiste la alternativa <b>' + esc(String(resp.letra).toUpperCase()) + '</b>. Quedó guardada como clave de esta pregunta.</div>';
  }
  return h + '</div>';
}
function rtoRepintar(qid) {
  var idx = -1;
  (RTO.items || []).forEach(function (x, i) { if (x.q.id === qid) idx = i; });
  if (idx < 0) return;
  var el = document.querySelector('[data-rto-q="' + qid + '"]');
  if (el) el.outerHTML = rtoCard(RTO.items[idx], idx);
  refreshIcons();
}
function rtoAciertos() {
  var c = cuestProg(), n = 0;
  (RTO.items || []).forEach(function (x) { var r = c.resp[x.q.id]; if (r && r.ok === true) n++; });
  return n;
}
function rtoRefrescarCab() {
  var el = document.querySelector('[data-rto-progreso]');
  if (el) el.textContent = rtoHechosHoy() + ' / ' + (RTO.items ? RTO.items.length : rtoTotalHoy());
  var bar = document.querySelector('[data-rto-bar] i');
  if (bar) { var t = RTO.items ? RTO.items.length : 10; bar.style.width = Math.round(rtoHechosHoy() / (t || 1) * 100) + '%'; }
  var sc = document.querySelector('[data-rto-score]');
  if (sc) sc.textContent = rtoAciertos() + ' correctas';
  var ring = document.querySelector('.reto-ring b');
  if (ring) ring.textContent = rtoHechosHoy();
}


// cuando se responden las 10 → se guarda en el historial (entra en Puntuaciones y Áreas de mejora)
function rtoAlCompletar() {
  var e = rtoEstado(), items = RTO.items || [];
  if (!items.length || e.done) return;
  if (rtoHechosHoy() < items.length) return;
  var c = cuestProg();
  var ok = 0, total = 0, sinClave = 0, esp = {}, resp = {}, orden = [];
  items.forEach(function (x) {
    var q = x.q, r = c.resp[q.id] || {};
    orden.push(q.id);
    if (r.letra) resp[q.id] = { letra: r.letra };
    if (!q.correcta) { sinClave++; return; }
    var sec = q.especialidad || x.esp || 'general';
    esp[sec] = esp[sec] || { ok: 0, n: 0 };
    esp[sec].n++; total++;
    if (r.letra === q.correcta) { ok++; esp[sec].ok++; }
  });
  var pct = total ? Math.round(ok / total * 100) : 0;
  c.hist.unshift({
    id: 'rto' + Date.now(), cid: '@reto',
    nombre: 'Reto diario · ' + rtoHoy(), fecha: new Date().toISOString(), modo: 'reto',
    ok: ok, total: total, pct: pct, seg: Math.max(1, Math.round((Date.now() - (e.ini || Date.now())) / 1000)),
    porTiempo: false, aprobado: pct >= 60, esp: esp, sinClave: sinClave, orden: orden, resp: resp
  });
  if (c.hist.length > 200) c.hist = c.hist.slice(0, 200);
  c.ultimo = c.hist[0].id;
  e.done = true;
  if (typeof marcarActividad === 'function') marcarActividad();
  save();
  var cab = document.querySelector('[data-reto-fin]');
  if (cab) cab.outerHTML = rtoFinalHtml();
  refreshIcons();
}

function rtoFinalHtml() {
  var items = RTO.items || [];
  var hechos = rtoHechosHoy();
  if (!items.length) return '';
  if (hechos < items.length) {
    return '<div data-reto-fin class="reto-fin"><span class="badge soft">' + hechos + ' de ' + items.length +
      ' respondidas · completa el reto para registrar tu puntaje</span></div>';
  }
  var ok = rtoAciertos(), total = items.length;
  var pct = total ? Math.round(ok / total * 100) : 0;
  return '<div data-reto-fin class="reto-fin">' +
    '<div class="cuest-hero" style="margin:14px 0 0">' +
    '<div class="kpi"><b>' + ok + '/' + total + '</b><span>correctas hoy</span></div>' +
    '<div class="kpi"><b>' + pct + '%</b><span>de acierto</span></div>' +
    '<div class="kpi"><b>' + rachaDias() + '</b><span>días de racha</span></div>' +
    '<div class="row" style="margin-left:auto;flex-wrap:wrap;gap:8px">' +
    '<button class="btn mini" data-nav="cuestcfg|@errores">' + ico('target', 13) + ' Repasar mis errores</button>' +
    '<button class="btn mini soft" data-nav="prog|historial">' + ico('list-checks', 13) + ' Ver en mi historial</button>' +
    '<button class="btn mini ghost" data-nav="prog|areas">' + ico('activity', 13) + ' Áreas de mejora</button>' +
    '</div></div></div>';
}

function renderRetoDiario() {
  setCrumb('Reto diario');
  var dia = rtoHoy();
  if (!RTO.items || RTO.dia !== dia) {
    $('#content').innerHTML = '<div class="wrap">' +
      '<div class="h2">' + ico('flame', 20) + ' Reto diario</div>' +
      '<p class="sub">10 preguntas de 10 especialidades distintas, una vez al día. Preparando tu reto…</p>' +
      '<div class="grid">' + [1, 2, 3].map(function () { return '<div class="skel" style="height:120px"></div>'; }).join('') + '</div></div>';
    if (typeof pintarSubnav === 'function' && typeof subnavHtml === 'function') pintarSubnav(subnavHtml(PRAC_TABS, 'reto'));
    rtoCargar().then(function () { if (state.view === 'reto') renderRetoDiario(); });
    return;
  }
  var items = RTO.items;
  var hechos = rtoHechosHoy();
  var fechaLarga = new Date(dia + 'T12:00:00').toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long' });
  var h = '<div class="wrap">' +
    '<div class="reto-hero">' +
    '<div class="reto-hero-l">' +
    '<div class="reto-eyebrow">' + ico('flame', 14) + ' Reto diario · ' + esc(fechaLarga) + '</div>' +
    '<h1>10 preguntas, 10 especialidades</h1>' +
    '<p class="sub" style="margin:0">Una pregunta de cada especialidad, distinta cada día. Respondes y se corrige al instante; tu resultado queda en tu historial y en tus áreas de mejora.</p>' +
    '<div class="row" style="margin-top:12px;gap:8px">' +
    '<span class="badge ok">' + ico('check', 11) + ' <b data-rto-progreso>' + hechos + ' / ' + items.length + '</b></span>' +
    '<span class="badge tg">' + ico('target', 11) + ' <span data-rto-score>' + rtoAciertos() + ' correctas</span></span>' +
    '<span class="badge soft">' + ico('flame', 11) + ' ' + rachaDias() + ' días de racha</span>' +
    '<button class="btn mini ghost" data-rto-reiniciar="1">' + ico('rotate-ccw', 12) + ' Reiniciar hoy</button>' +
    '</div></div>' +
    '<div class="reto-ring"><b>' + hechos + '</b><span>/ ' + items.length + '</span></div>' +
    '</div>' +
    '<div class="progress" data-rto-bar style="margin:0 0 16px"><i style="width:' + Math.round(hechos / (items.length || 1) * 100) + '%"></i></div>';
  if (!items.length) {
    h += '<div class="card pract-empty"><div>' + ico('search-x', 22) + '</div><b>Hoy no se pudo armar el reto</b>' +
      '<p class="sub">Revisa tu conexión y vuelve a intentarlo.</p>' +
      '<button class="btn mini soft" data-rto-reintentar="1">' + ico('rotate-ccw', 13) + ' Reintentar</button></div>';
  } else {
    h += '<div class="rto-lista">' + items.map(function (x, i) { return rtoCard(x, i); }).join('') + '</div>';
    h += rtoFinalHtml();
  }
  $('#content').innerHTML = h + '</div>';
  if (typeof pintarSubnav === 'function' && typeof subnavHtml === 'function') pintarSubnav(subnavHtml(PRAC_TABS, 'reto'));
  refreshIcons();
}


// ── eventos del reto (delegación única, sin bucles) ──
document.addEventListener('click', function (e) {
  if (!e.target || !e.target.closest) return;
  var opt = e.target.closest('[data-rto-opt]');
  if (opt) {
    var p = (opt.getAttribute('data-rto-opt') || '').split('|');
    var qid = p[0], letra = p[1];
    var x = null;
    (RTO.items || []).forEach(function (it) { if (it.q.id === qid) x = it; });
    if (!x) return;
    var card = opt.closest('[data-rto-q]');
    if (card && card.classList.contains('rto-tachmode')) {   // modo tachar distractor
      var c = cuestProg(), us = (c.tach[qid] || []).slice();
      var i = us.indexOf(letra);
      if (i >= 0) us.splice(i, 1); else us.push(letra);
      c.tach[qid] = us; save();
      opt.classList.toggle('tach');
      return;
    }
    e.preventDefault();
    rtoResponder(x.q, letra);
    return;
  }
  var tg = e.target.closest('[data-rto-tach]');
  if (tg) {
    var card2 = document.querySelector('[data-rto-q="' + tg.getAttribute('data-rto-tach') + '"]');
    if (card2) card2.classList.toggle('rto-tachmode');
    tg.classList.toggle('pi-on');
    return;
  }
  var fl = e.target.closest('[data-rto-flag]');
  if (fl) {
    var c2 = cuestProg(), id2 = fl.getAttribute('data-rto-flag');
    if (c2.flags[id2]) delete c2.flags[id2]; else { c2.flags[id2] = Date.now(); if (typeof srsAnadirMarca === 'function') { var itx = (RTO.items || []).filter(function (x) { return x.q.id === id2; })[0]; if (itx) srsAnadirMarca(itx.q); } }
    save();
    var q2 = document.querySelector('[data-rto-q="' + id2 + '"]');
    if (q2) q2.classList.toggle('rto-flag');
    fl.classList.toggle('pi-on');
    return;
  }
  var rr = e.target.closest('[data-rto-reiniciar]');
  if (rr) {
    if (!confirm('¿Reiniciar tus respuestas de hoy en el Reto diario?')) return;
    var c3 = cuestProg(), e3 = rtoEstado();
    (e3.ids || []).forEach(function (id) { delete c3.resp[id]; delete c3.tach[id]; });
    e3.done = false; e3.ini = Date.now(); save();
    renderRetoDiario();
    return;
  }
  var ri = e.target.closest('[data-rto-reintentar]');
  if (ri) { RTO.items = null; RTO.dia = ''; rtoCargar(true).then(function () { renderRetoDiario(); }); }
});

