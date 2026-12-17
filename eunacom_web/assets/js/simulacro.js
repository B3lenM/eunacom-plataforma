// ══════════════════════════════════════════════════════════════
// simulacro.js · Simulacro oficial EUNACOM-ST
//   180 preguntas · 2 bloques de 90 · 1h45 cada uno · pesos oficiales por área
//   · pausa entre bloques · autoguardado/reanudación · resultado por área vs peso
// Configuración editable: assets/data/examen_config.json
// ══════════════════════════════════════════════════════════════
var SIM_DEF = { preguntas: 180, bloques: 2, preguntasPorBloque: 90, minutosPorBloque: 105 };

function simCfg() {
  var d = DATA.examen_config || {};
  var s = Object.assign({}, SIM_DEF, d.simulacro || {});
  return {
    fecha: (d.examen || {}).fecha || null,
    corte: ((d.aprobacion || {}).corte !== undefined ? (d.aprobacion || {}).corte : null),
    simulacro: s, areas: d.areas || []
  };
}
function simAreaDe(sec) {
  var areas = simCfg().areas;
  for (var i = 0; i < areas.length; i++) if (areas[i].secciones.indexOf(sec) >= 0) return areas[i];
  return null;
}
// cuotas por área con el método del mayor resto (suma exacta = total)
function simCuotas(total) {
  var areas = simCfg().areas, sum = 0;
  areas.forEach(function (a) { sum += a.peso; });
  if (!sum) return {};
  var base = areas.map(function (a) {
    var ex = Math.round(total * a.peso / sum * 1e6) / 1e6;      // sin ruido de coma flotante
    return { id: a.id, piso: Math.floor(ex), resto: +(ex - Math.floor(ex)).toFixed(6) };
  });
  var asignado = 0; base.forEach(function (b) { asignado += b.piso; });
  base.slice().sort(function (p, q) { return q.resto - p.resto; }).forEach(function (x) {
    if (asignado < total) { base.filter(function (b) { return b.id === x.id; })[0].piso++; asignado++; }
  });
  var out = {}; base.forEach(function (b) { out[b.id] = b.piso; });
  return out;
}
function simFechaTexto() {
  var f = simCfg().fecha;
  if (!f) return null;
  var d = new Date(f + 'T12:00:00');
  if (isNaN(d)) return null;
  return d.toLocaleDateString('es-CL', { day: 'numeric', month: 'long', year: 'numeric' });
}
function simDiasParaExamen() {
  var f = simCfg().fecha; if (!f) return null;
  var d = new Date(f + 'T00:00:00'); if (isNaN(d)) return null;
  return Math.ceil((d - new Date()) / 86400000);
}
function simMinutosTxt(m) { return m >= 60 ? (Math.floor(m / 60) + ' h ' + (m % 60 ? (m % 60) + ' min' : '')).trim() : m + ' min'; }

// ── armado de las 180 preguntas (packs de práctica, únicas, con clave, por área) ──
function simClaveQ(q) { return norm(String(q.enunciado || '')).replace(/[^a-z0-9]/g, '').slice(0, 70); }
function simArmar() {
  return loadPracticaIndex().then(function (idx) {
    var cfg = simCfg(), s = cfg.simulacro;
    var cuotas = simCuotas(s.preguntas);
    var porArea = {};
    cfg.areas.forEach(function (a) { porArea[a.id] = []; });
    (idx.temas || []).forEach(function (t) {
      if (!(t.nPreguntas > 0)) return;
      var a = simAreaDe(t.seccion);
      if (a && porArea[a.id]) porArea[a.id].push(t);
    });
    Object.keys(porArea).forEach(function (k) { porArea[k].sort(function () { return Math.random() - 0.5; }); });
    var vistos = {};
    var promesas = cfg.areas.map(function (a) {
      var falta = cuotas[a.id] || 0, out = [], temas = porArea[a.id].slice();
      function paso() {
        if (falta <= 0 || !temas.length) return Promise.resolve(out);
        var lote = temas.splice(0, 4);
        return Promise.all(lote.map(function (t) { return practicaDe(t.id).then(function (p) { return { t: t, p: p }; }); }))
          .then(function (res) {
            res.forEach(function (x) {
              if (!x.p) return;
              (x.p.preguntas || []).forEach(function (q) {
                if (falta <= 0 || !q.correcta) return;
                var k = simClaveQ(q);
                if (!k || vistos[k]) return;
                vistos[k] = 1; out.push({ c: x.p, q: q }); falta--;
              });
            });
            return paso();
          });
      }
      return paso();
    });
    return Promise.all(promesas).then(function (arr) {
      var sel = [];
      arr.forEach(function (l) { l.forEach(function (x) { sel.push(x); }); });
      return sel.sort(function () { return Math.random() - 0.5; });
    });
  });
}
function simIniciar() {
  loading('Armando tu simulacro oficial (180 preguntas)…');
  setCrumb('Simulacro oficial');
  refreshIcons();
  return simArmar().then(function (sel) {
    var s = simCfg().simulacro;
    if (sel.length < s.preguntas) {
      $('#content').innerHTML = '<div class="wrap"><div class="card pract-empty"><div>' + ico('alert-triangle', 22) + '</div>' +
        '<b>No se pudieron reunir las ' + s.preguntas + ' preguntas (' + sel.length + ')</b>' +
        '<p class="sub">Revisa tu conexión e inténtalo de nuevo.</p>' +
        '<button class="btn mini soft" data-nav="simulacro">Volver</button></div></div>';
      refreshIcons(); return;
    }
    var c = cuestProg(), shuffle = {};
    sel.forEach(function (x) { shuffle[x.q.id] = x.q.alternativas.map(function (_, i) { return i; }).sort(function () { return Math.random() - 0.5; }); });
    c.run = {
      cid: '@simulacro', nombre: 'Simulacro oficial EUNACOM', modo: 'simulacro',
      bloques: s.bloques, porBloque: s.preguntasPorBloque, bloque: 0, enPausa: false,
      ini: Date.now(), limite: s.minutosPorBloque * 60,
      orden: sel.map(function (x) { return x.q.id; }), de: sel.map(function (x) { return x.c.id; }),
      resp: {}, tach: {}, flags: {}, idx: 0, aleatAlts: true, shuffle: shuffle, verResp: false
    };
    save();
    navigate('run');
  }).catch(function (e) {
    console.error('[simulacro] error al armar:', e);
    $('#content').innerHTML = '<div class="wrap"><div class="empty">No se pudo armar el simulacro. Vuelve a intentarlo.<br><button class="btn" style="margin-top:10px" data-nav="simulacro">Volver</button></div></div>';
    refreshIcons();
  });
}
// rehidrata los packs de un simulacro en curso tras recargar la página
function simHidratar(r) {
  if (!r || !r.de) return Promise.resolve();
  var ids = [];
  r.de.forEach(function (id) { if (id && ids.indexOf(id) < 0) ids.push(id); });
  var faltan = ids.filter(function (id) { return !practicaLista(id); });
  if (!faltan.length) return Promise.resolve();
  return Promise.all(faltan.map(function (id) { return practicaDe(id); }));
}


// ── bloques: pausa entre el bloque 1 y el 2 ──
function simIrAPausa(porTiempo) {
  var c = cuestProg(), r = c.run;
  if (!r || !r.bloques) return;
  if (typeof clearExamTimer === 'function') clearExamTimer();
  r.enPausa = true; r.pausa = Date.now(); r.pausaPorTiempo = !!porTiempo;
  save();
  if (typeof renderCuestRun === 'function') renderCuestRun();
}
function simComenzarBloque() {
  var c = cuestProg(), r = c.run; if (!r) return;
  r.bloque = Math.min((r.bloque || 0) + 1, (r.bloques || 2) - 1);
  r.idx = r.bloque * r.porBloque;
  r.ini = Date.now();
  r.limite = (simCfg().simulacro.minutosPorBloque || 105) * 60;
  r.enPausa = false;
  save();
  state.view = 'run';
  renderCuestRun();
  window.scrollTo(0, 0);
}
function simPausaHtml(r) {
  var s = simCfg().simulacro;
  var b0 = (r.bloque + 1) * r.porBloque;
  var respondidas = 0;
  for (var i = r.bloque * r.porBloque; i < b0; i++) if (r.resp[r.orden[i]] && r.resp[r.orden[i]].letra) respondidas++;
  var total = r.orden.length;
  var sig = r.bloque + 2;
  return '<div class="reto-hero" style="margin-bottom:16px">' +
    '<div class="reto-hero-l">' +
    '<div class="reto-eyebrow">' + ico('timer', 14) + ' Simulacro oficial EUNACOM</div>' +
    '<h1>Bloque ' + (r.bloque + 1) + ' de ' + r.bloques + (r.pausaPorTiempo ? ' finalizado por tiempo' : ' completado') + '</h1>' +
    '<p class="sub" style="margin:0">Respondiste ' + respondidas + ' de ' + r.porBloque + ' preguntas de este bloque. Tómate un descanso breve; cuando quieras continúas con el bloque ' + sig + ' (preguntas ' + ((r.bloque + 2) * r.porBloque - r.porBloque + 1) + ' a ' + Math.min(total, (r.bloque + 2) * r.porBloque) + ' de ' + total + ').</p>' +
    '</div>' +
    '<div class="reto-ring"><b>' + respondidas + '</b><span>/ ' + r.porBloque + '</span></div>' +
    '</div>' +
    '<div class="card" style="max-width:680px">' +
    '<h3>' + ico('play-circle', 16) + ' Bloque ' + sig + '</h3>' +
    '<p class="sub">' + r.porBloque + ' preguntas · ' + simMinutosTxt(s.minutosPorBloque) + '. El cronómetro del bloque ' + sig + ' empieza a correr al pulsar el botón. No se muestran las claves hasta entregar.</p>' +
    '<div class="row" style="gap:8px">' +
    '<button class="btn" data-sim-bloque="1">' + ico('play', 15) + ' Comenzar bloque ' + sig + '</button>' +
    '<button class="btn soft" data-nav="practicar|banco">' + ico('save', 14) + ' Guardar y salir (continúas después)</button>' +
    '</div></div>';
}

// ── resultado: rendimiento por área oficial vs peso ──
function simRankingPorArea(h) {
  var idx = (typeof cuestIdxMap === 'function') ? cuestIdxMap() : {};
  var out = {};
  (h.orden || []).forEach(function (qid) {
    var it = idx[qid]; if (!it) return;
    var a = simAreaDe(it.q.especialidad) || { id: 'otro', nombre: 'Otras', peso: 0 };
    var r = (h.resp || {})[qid] || {};
    if (!out[a.id]) out[a.id] = { id: a.id, nombre: a.nombre, peso: a.peso, n: 0, ok: 0, mal: 0, blanco: 0 };
    var o = out[a.id]; o.n++;
    if (!it.q.correcta) { o.blanco++; return; }
    if (r.letra === it.q.correcta) o.ok++; else if (r.letra) o.mal++; else o.blanco++;
  });
  return Object.keys(out).map(function (k) {
    var o = out[k]; o.pct = o.n ? Math.round(o.ok / o.n * 100) : 0;
    o.pesoN = h.total ? o.n / h.total : 0;
    return o;
  }).sort(function (a, b) { return b.peso - a.peso; });
}
function simResultadoHtml(h) {
  var cfg = simCfg();
  var filas = simRankingPorArea(h);
  var corte = (cfg.corte != null) ? ('<b>' + Math.round(cfg.corte * 100) + '%</b>') : '<b>sin definir</b> <span class="sub" style="margin:0">(pendiente confirmar en ASOFAMECH)</span>';
  var out = '<div class="card" style="margin-bottom:16px"><div class="h2" style="font-size:17px">' + ico('target', 16) + ' Rendimiento por área oficial</div>' +
    '<div class="sub" style="margin:0 0 12px">Puntaje del simulacro: <b>' + h.ok + ' / ' + h.total + ' (' + h.pct + '%)</b> · corte de aprobación: ' + corte + '</div>';
  filas.forEach(function (f) {
    var cls = f.pct < 60 ? 'crit' : f.pct <= 75 ? 'med' : 'bien';
    var tag = f.pct < 60 ? 'Área crítica' : f.pct <= 75 ? 'En proceso' : 'Dominada';
    out += '<div class="area-row"><span class="nm">' + esc(f.nombre) + '</span>' +
      '<div class="area-bar"><i class="' + cls + '" style="width:' + f.pct + '%"></i></div>' +
      '<span class="pill ' + (f.pct < 60 ? 'peach' : f.pct <= 75 ? '' : 'ok') + '">' + f.pct + '% · ' + tag + '</span>' +
      '<span class="pill lav" title="Peso oficial en el examen: ' + Math.round(f.peso * 100) + '%">' + f.n + ' preg (' + Math.round(f.pesoN * 100) + '% del simulacro)</span></div>';
  });
  out += '<div class="sub" style="margin-top:10px">Las preguntas se sortearon respetando los pesos oficiales por área. Este resultado es una estimación orientativa.</div></div>';
  return out;
}


// ── página del simulacro (#simulacro) ──
function renderSimulacro() {
  setCrumb('Practicar · Simulacro oficial');
  var cfg = simCfg(), s = cfg.simulacro;
  var c = cuestProg(), run = c.run;
  var hayCurso = !!(run && run.cid === '@simulacro');
  var fecha = simFechaTexto(), dias = simDiasParaExamen();
  var cuotas = simCuotas(s.preguntas);
  var h = '<div class="row" style="margin-bottom:10px"><button class="btn soft" data-nav="practicar|banco">&larr; Practicar</button></div>';
  h += '<div class="h2">' + ico('timer', 20) + ' Simulacro oficial EUNACOM-ST</div>' +
    '<div class="sub">' + s.preguntas + ' preguntas en ' + s.bloques + ' bloques de ' + s.preguntasPorBloque + ' · ' +
    simMinutosTxt(s.minutosPorBloque) + ' por bloque · sin claves hasta entregar.</div>';
  h += '<div class="cuest-hero">' +
    '<div class="kpi"><b>' + s.preguntas + '</b><span>preguntas</span></div>' +
    '<div class="kpi"><b>' + s.bloques + '×' + s.preguntasPorBloque + '</b><span>bloques</span></div>' +
    '<div class="kpi"><b>' + simMinutosTxt(s.minutosPorBloque * s.bloques) + '</b><span>tiempo total</span></div>' +
    '<div class="kpi"><b>' + (fecha ? esc(fecha) : '—') + '</b><span>fecha del examen' +
      (dias != null ? ' · ' + (dias >= 0 ? 'faltan ' + dias + ' días' : 'fue hace ' + Math.abs(dias) + ' días') : '') + '</span></div>' +
    '<div class="kpi"><b>' + (cfg.corte != null ? Math.round(cfg.corte * 100) + '%' : '—') + '</b><span>corte de aprobación' +
      (cfg.corte == null ? ' (por definir)' : '') + '</span></div>' +
    '</div>';
  h += '<div class="card"><h3>' + ico('pie-chart', 16) + ' Pesos oficiales por área</h3><div style="margin-top:8px">';
  (cfg.areas || []).forEach(function (a) {
    h += '<div class="area-row"><span class="nm">' + esc(a.nombre) + '</span>' +
      '<div class="area-bar"><i class="med" style="width:' + Math.round(a.peso * 100) + '%"></i></div>' +
      '<span class="pill">' + Math.round(a.peso * 100) + '%</span>' +
      '<span class="pill lav">' + (cuotas[a.id] || 0) + ' preguntas</span></div>';
  });
  h += '</div><p class="sub" style="margin:10px 0 0">Editable en <code>assets/data/examen_config.json</code> (fecha del examen, corte y pesos). El corte se mostrará cuando se confirme en la normativa oficial de ASOFAMECH.</p></div>';
  h += '<div class="card" style="border-color:var(--acc)"><h3>' + ico('info', 16) + ' Cómo funciona</h3>' +
    '<ul class="kp">' +
    '<li>Bloque 1: preguntas 1–' + s.preguntasPorBloque + ' con cronómetro de ' + simMinutosTxt(s.minutosPorBloque) + '. Al terminar (o al agotarse el tiempo) se abre una pausa.</li>' +
    '<li>Bloque 2: preguntas ' + (s.preguntasPorBloque + 1) + '–' + s.preguntas + ' con su propio cronómetro.</li>' +
    '<li>El progreso se guarda solo: si cierras la pestaña vuelves a «Continuar simulacro en curso» y el cronómetro sigue donde iba.</li>' +
    '<li>Al entregar ves el puntaje, el rendimiento por área frente a los pesos oficiales y la revisión pregunta por pregunta.</li>' +
    '<li>Las preguntas se sortean al azar entre el banco, respetando los pesos por área.</li></ul></div>';
  h += '<div class="row" style="margin-top:14px">' +
    (hayCurso ? '<button class="btn" data-nav="run">' + ico('play', 15) + ' Continuar simulacro en curso</button>' : '') +
    '<button class="btn' + (hayCurso ? ' ghost' : '') + '" data-sim-iniciar="1">' + ico(hayCurso ? 'rotate-ccw' : 'play', 15) + ' ' +
    (hayCurso ? 'Empezar uno nuevo' : 'Comenzar simulacro') + '</button></div>';
  $('#content').innerHTML = '<div class="wrap">' + h + '</div>';
  refreshIcons();
}

// ── eventos del simulacro (delegación) ──
document.addEventListener('click', function (e) {
  if (!e.target || !e.target.closest) return;
  var ini = e.target.closest('[data-sim-iniciar]');
  if (ini) {
    e.preventDefault();
    var r = cuestProg().run;
    if (r && r.cid === '@simulacro' && !confirm('Ya tienes un simulacro en curso. ¿Empezar uno nuevo (se pierde el actual)?')) return;
    if (r && r.cid !== '@simulacro' && !confirm('Tienes otro cuestionario en curso. ¿Empezar el simulacro lo reemplaza?')) return;
    simIniciar();
    return;
  }
  if (e.target.closest('[data-sim-bloque]')) { e.preventDefault(); simComenzarBloque(); }
});

