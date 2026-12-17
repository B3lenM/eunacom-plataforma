// ══════════════════════════════════════════════════════════════
// plan.js · Planificador de estudio (semanal) + panel «¿Qué hago hoy?»
//   · se recalcula con el rendimiento real (progAgg) y los pesos oficiales (examen_config)
//   · meta diaria (cuestProg().meta.diaria) y horas/semana (PROG.planCfg.horasSemana)
// ══════════════════════════════════════════════════════════════
function planCfg() { PROG.planCfg = PROG.planCfg || {}; if (!(PROG.planCfg.horasSemana > 0)) PROG.planCfg.horasSemana = 7; return PROG.planCfg; }
function planPrioridades() {
  var cfg = (typeof simCfg === 'function') ? simCfg() : { areas: [] };
  var agg = (typeof progAgg === 'function') ? progAgg() : { areas: [] };
  var byArea = {};
  (cfg.areas || []).forEach(function (a) { byArea[a.id] = { id: a.id, nombre: a.nombre, peso: a.peso, secciones: a.secciones || [], ok: 0, n: 0, pct: null }; });
  agg.areas.forEach(function (x) {
    var a = (typeof simAreaDe === 'function') ? simAreaDe(x.esp || '') : null;
    if (!a || !byArea[a.id]) return;
    byArea[a.id].ok += x.ok; byArea[a.id].n += x.n;
  });
  return Object.keys(byArea).map(function (k) {
    var o = byArea[k];
    if (o.n >= 3) o.pct = Math.round(o.ok / o.n * 100);
    o.prioridad = o.peso * (o.pct === null ? 1 : Math.max(0.15, 1 - o.pct / 100));
    return o;
  }).sort(function (a, b) { return b.prioridad - a.prioridad; });
}
function planSemana() {
  var p = planPrioridades();
  var c = (typeof cuestProg === 'function') ? cuestProg() : { meta: { diaria: 20 } };
  var meta = (c.meta && c.meta.diaria) || 20;
  var due = (typeof srsDue === 'function') ? srsDue().length : 0;
  var tot = p.reduce(function (n, x) { return n + x.prioridad; }, 0) || 1;
  var base = p.map(function (a) { var ex = meta * a.prioridad / tot; return { id: a.id, nombre: a.nombre, pct: a.pct, prioridad: a.prioridad, secciones: a.secciones, piso: Math.floor(ex), resto: ex - Math.floor(ex) }; });
  var asig = base.reduce(function (n, b) { return n + b.piso; }, 0);
  base.slice().sort(function (x, y) { return y.resto - x.resto; }).forEach(function (x) {
    if (asig < meta) { base.filter(function (b) { return b.id === x.id; })[0].piso++; asig++; }
  });
  var bloques = base.filter(function (b) { return b.piso > 0; }).sort(function (a, b) { return b.piso - a.piso; });
  return { meta: meta, bloques: bloques, due: due, prioridades: p };
}

function planHtml() {
  var p = planSemana(), cfg = planCfg();
  var dias = (typeof simDiasParaExamen === 'function') ? simDiasParaExamen() : null;
  var fecha = (typeof simFechaTexto === 'function') ? simFechaTexto() : null;
  var h = '<div class="cuest-hero">' +
    '<div class="kpi"><b>' + (dias != null ? Math.max(0, dias) : '—') + '</b><span>días para el examen' + (fecha ? ' (' + esc(fecha) + ')' : ' (fecha sin definir)') + '</span></div>' +
    '<div class="kpi"><b>' + p.meta + '</b><span>preguntas / día</span></div>' +
    '<div class="kpi"><b>' + esc(String(cfg.horasSemana)) + ' h</b><span>horas / semana</span></div>' +
    '<div class="kpi"><b>' + p.due + '</b><span>repasos SRS pendientes</span></div></div>';
  h += '<div class="card" style="margin-bottom:14px"><h3>' + ico('settings', 16) + ' Ajustes del plan</h3>' +
    '<div class="row" style="gap:10px;margin-top:8px;align-items:center">' +
    '<label style="font-size:13.5px">Preguntas por día: <input id="planMeta" type="number" min="5" max="300" value="' + p.meta + '" style="width:84px;padding:7px 10px;border-radius:10px;border:1px solid var(--line);background:var(--panel);color:var(--txt)"></label>' +
    '<label style="font-size:13.5px">Horas por semana: <input id="planHoras" type="number" min="1" max="60" value="' + (cfg.horasSemana || 7) + '" style="width:84px;padding:7px 10px;border-radius:10px;border:1px solid var(--line);background:var(--panel);color:var(--txt)"></label>' +
    '<button class="btn mini" id="planGo">' + ico('save', 13) + ' Guardar y recalcular</button>' +
    '<button class="btn mini soft" id="pwaNotif">' + ico('bell', 13) + ' Activar recordatorios de repaso</button></div>' +
    '<p class="sub" style="margin:8px 0 0">El plan se recalcula en cada visita con tu rendimiento real y los pesos oficiales (37/16/16/12/8/6/5).</p></div>';
  h += '<div class="card" style="margin-bottom:14px"><h3>' + ico('target', 16) + ' Plan de hoy</h3>';
  if (p.due) h += '<div class="area-row"><span class="nm">Repaso espaciado (SRS)</span><span class="pill ok">' + p.due + ' pendientes</span><button class="btn mini" data-nav="repaso|srs">Repasar</button></div>';
  p.bloques.forEach(function (b) {
    h += '<div class="area-row"><span class="nm">' + esc(b.nombre) + '</span>' +
      (b.pct === null ? '<span class="pill lav">sin datos</span>' : '<span class="pill ' + (b.pct < 60 ? 'peach' : b.pct <= 75 ? '' : 'ok') + '">' + b.pct + '%</span>') +
      '<span class="pill">' + b.piso + ' preguntas</span><span class="pill soft">prioridad ' + Math.round(b.prioridad * 100) + '</span>' +
      '<button class="btn mini" data-nav="practicar|banco">Practicar</button></div>';
  });
  if (!p.bloques.length) h += '<p class="sub">Sin áreas configuradas.</p>';
  h += '</div>';
  h += '<div class="card"><h3>' + ico('calendar', 16) + ' Tu semana</h3><div style="margin-top:8px">';
  for (var i = 0; i < 7; i++) {
    var d = new Date(); d.setDate(d.getDate() + i);
    var nom = d.toLocaleDateString('es-CL', { weekday: 'short', day: 'numeric' });
    var b = p.bloques.length ? p.bloques[i % p.bloques.length] : null;
    var b2 = p.bloques.length > 1 ? p.bloques[(i + 1) % p.bloques.length] : null;
    h += '<div class="area-row"><span class="nm" style="font-weight:600;text-transform:capitalize">' + esc(nom) + (i === 0 ? ' · hoy' : '') + '</span>' +
      (b ? '<span class="pill tg">' + esc(b.nombre) + ' · ' + b.piso + '</span>' : '') +
      (b2 ? '<span class="pill">' + esc(b2.nombre) + ' · ' + Math.max(1, Math.ceil(b2.piso / 2)) + '</span>' : '') +
      (p.due ? '<span class="pill lav">SRS ' + p.due + '</span>' : '') + '</div>';
  }
  h += '</div></div>';
  return h;
}


// panel compacto para Inicio: «¿Qué hago hoy?»
function planHoyHtml() {
  var p = planSemana();
  var hoy = (typeof progHoy === 'function') ? progHoy() : 0;
  var falta = Math.max(0, p.meta - hoy);
  var retoPend = (typeof rtoHechoHoy === 'function' && typeof rtoTotalHoy === 'function') ? Math.max(0, rtoTotalHoy() - rtoHechoHoy()) : 0;
  var debil = (typeof progAgg === 'function') ? progAgg().areas.filter(function (a) { return a.n >= 3; })[0] : null;
  var items = [];
  if (p.due) items.push({ n: 'Repaso de hoy', t: p.due + ' pregunta' + (p.due === 1 ? '' : 's') + ' en repetición espaciada', nav: 'repaso|srs', ico: 'repeat' });
  if (retoPend) items.push({ n: 'Reto diario', t: 'te faltan ' + retoPend + ' preguntas de hoy', nav: 'reto', ico: 'flame' });
  if (falta) items.push({ n: 'Meta diaria', t: 'te faltan ' + falta + ' para tu meta de ' + p.meta, nav: 'practicar|banco', ico: 'target' });
  if (debil) items.push({ n: 'Área más débil: ' + (typeof espNombre === 'function' ? espNombre(debil.esp) : debil.esp), t: debil.pct + '% · súbela practicando', nav: 'cuestcfg|@errores', ico: 'activity' });
  if (p.bloques.length) items.push({ n: 'Plan de hoy: ' + p.bloques[0].nombre, t: p.bloques[0].piso + ' preguntas sugeridas', nav: 'prog|plan', ico: 'calendar' });
  if (!items.length) items.push({ n: 'Todo al día', t: 'Avanza con Estudio o el Reto diario', nav: 'estudio', ico: 'check-check' });
  var h = '<div class="card home-hoy" style="margin:0 0 14px"><div class="row" style="gap:8px;align-items:center;margin-bottom:4px"><b>' + ico('sparkles', 16) + ' ¿Qué hago hoy?</b></div>';
  items.slice(0, 4).forEach(function (it) {
    h += '<div class="area-row"><span class="nm">' + ico(it.ico, 14) + ' ' + esc(it.n) + '</span><span class="pill">' + esc(it.t) + '</span>' +
      '<button class="btn mini" data-nav="' + esc(it.nav) + '">Ir</button></div>';
  });
  return h + '</div>';
}

// guardar ajustes del plan (delegado)
document.addEventListener('click', function (e) {
  if (e.target && e.target.closest && e.target.closest('#planGo')) {
    e.preventDefault();
    var m = document.getElementById('planMeta'), hh = document.getElementById('planHoras');
    if (m) { var v = Math.max(5, Math.min(300, +m.value || 20)); cuestProg().meta.diaria = v; }
    if (hh) { PROG.planCfg = PROG.planCfg || {}; PROG.planCfg.horasSemana = Math.max(1, Math.min(60, +hh.value || 7)); }
    save();
    if (typeof renderProgreso === 'function') renderProgreso('plan');
  }
});

