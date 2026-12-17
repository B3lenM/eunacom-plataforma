// ══════════════════════════════════════════════════════════════
// amedida.js · «Test a medida»: nº de preguntas + áreas oficiales + dificultad (opcional)
//   · reutiliza los packs de práctica (únicos, con clave) y el banco v2 importado (aprobadas)
//   · reparte las preguntas entre las áreas elegidas según sus pesos oficiales
//   · el runner es el mismo del simulacro (estudio o simulacro)
// ══════════════════════════════════════════════════════════════
function amEstado() {
  if (!state.amedida) state.amedida = { areas: null, n: 30, dif: '', modo: 'estudio' };
  if (!state.amedida.areas) state.amedida.areas = (simCfg().areas || []).map(function (a) { return a.id; });
  return state.amedida;
}
function amCuotas(ids, n) {
  var sel = (simCfg().areas || []).filter(function (a) { return ids.indexOf(a.id) >= 0; });
  var sum = sel.reduce(function (x, a) { return x + a.peso; }, 0) || 1;
  var base = sel.map(function (a) { var ex = Math.round(n * a.peso / sum * 1e6) / 1e6; return { id: a.id, piso: Math.floor(ex), resto: +(ex - Math.floor(ex)).toFixed(6) }; });
  var asig = base.reduce(function (x, b) { return x + b.piso; }, 0);
  base.slice().sort(function (p, q) { return q.resto - p.resto; }).forEach(function (x) {
    if (asig < n) { base.filter(function (b) { return b.id === x.id; })[0].piso++; asig++; }
  });
  var out = {}; base.forEach(function (b) { out[b.id] = b.piso; });
  return out;
}
function amArmar(ids, n, dif) {
  return loadPracticaIndex().then(function (idx) {
    var cuotas = amCuotas(ids, n);
    var porArea = {};
    ids.forEach(function (id) { porArea[id] = []; });
    ((idx && idx.temas) || []).forEach(function (t) {
      if (!(t.nPreguntas > 0)) return;
      var a = simAreaDe(t.seccion);
      if (a && porArea[a.id]) porArea[a.id].push(t);
    });
    Object.keys(porArea).forEach(function (k) { porArea[k].sort(function () { return Math.random() - 0.5; }); });
    var vistos = {};
    var promesas = ids.map(function (id) {
      var falta = cuotas[id] || 0, out = [], temas = porArea[id].slice();
      if (!falta) return Promise.resolve(out);
      function paso() {
        if (falta <= 0 || !temas.length) return Promise.resolve(out);
        var lote = temas.splice(0, 4);
        return Promise.all(lote.map(function (t) { return practicaDe(t.id); })).then(function (res) {
          res.forEach(function (p) {
            if (!p) return;
            (p.preguntas || []).forEach(function (q) {
              if (falta <= 0 || !q.correcta) return;
              if (dif && q.dificultad !== dif) return;
              var k = simClaveQ(q); if (!k || vistos[k]) return;
              vistos[k] = 1; out.push({ c: p, q: q }); falta--;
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
      // banco v2 importado (aprobadas) — tiene dificultad
      var bv = DATA.banco_importado;
      ((bv && bv.preguntas) || []).forEach(function (q) {
        if (q.estadoRevision !== 'aprobada' || !q.correcta) return;
        var a = simAreaDe(q.area || q.especialidad || '');
        if (!a || ids.indexOf(a.id) < 0) return;
        if (dif && q.dificultad !== dif) return;
        var k = simClaveQ(q); if (!k || vistos[k]) return;
        vistos[k] = 1; sel.push({ c: { id: 'banco-importado', nombre: 'Banco v2', seccion: q.area }, q: q });
      });
      return sel.sort(function () { return Math.random() - 0.5; }).slice(0, n);
    });
  });
}
function amIniciar() {
  var e = amEstado();
  if (!e.areas.length) { amAviso('Elige al menos un área.'); return; }
  loading('Armando tu test a medida…');
  setCrumb('Test a medida');
  refreshIcons();
  amArmar(e.areas, e.n, e.dif ? +e.dif : '').then(function (sel) {
    if (!sel.length) { amAviso('No hay preguntas con esos filtros' + (e.dif ? ' (dificultad ' + e.dif + ')' : '') + '. Prueba con otra dificultad o más áreas.'); return; }
    var c = cuestProg(), shuffle = {};
    sel.forEach(function (x) { shuffle[x.q.id] = x.q.alternativas.map(function (_, i) { return i; }).sort(function () { return Math.random() - 0.5; }); });
    c.run = {
      cid: '@amedida', nombre: 'Test a medida', modo: e.modo,
      ini: Date.now(), limite: e.modo === 'simulacro' ? Math.round(sel.length * 90) : 0,
      orden: sel.map(function (x) { return x.q.id; }), de: sel.map(function (x) { return x.c.id; }),
      resp: {}, tach: {}, flags: {}, idx: 0, aleatAlts: true, shuffle: shuffle, verResp: e.modo === 'estudio'
    };
    save();
    navigate('run');
  }).catch(function (err) { console.error('[amedida]', err); amAviso('No se pudo armar el test. Inténtalo otra vez.'); });
}
function amAviso(txt) {
  $('#content').innerHTML = '<div class="wrap"><div class="card pract-empty"><div>' + ico('alert-triangle', 22) + '</div><b>' + esc(txt) + '</b>' +
    '<button class="btn mini soft" style="margin-top:10px" data-nav="amedida">Volver</button></div></div>';
  refreshIcons();
}

// ── UI del test a medida (#amedida) ──
function renderAmedida() {
  setCrumb('Practicar · Test a medida');
  var e = amEstado(), cfg = simCfg();
  var cuotas = amCuotas(e.areas, e.n);
  var h = '<div class="row" style="margin-bottom:10px"><button class="btn soft" data-nav="practicar|banco">&larr; Practicar</button></div>';
  h += '<div class="h2">' + ico('sliders-horizontal', 20) + ' Test a medida</div>' +
    '<div class="sub">Elige áreas, cuántas preguntas y (opcional) la dificultad. Corrige al instante en modo Estudio o con cronómetro en Simulacro.</div>';
  h += '<div class="card" style="margin-bottom:14px"><h3>' + ico('pie-chart', 16) + ' Áreas</h3><div class="chips" style="margin-top:8px">';
  (cfg.areas || []).forEach(function (a) {
    var on = e.areas.indexOf(a.id) >= 0;
    h += '<button class="chip' + (on ? ' on' : '') + '" data-am-area="' + esc(a.id) + '">' + esc(a.nombre) + ' · ' + Math.round(a.peso * 100) + '%' + (on ? ' · ' + (cuotas[a.id] || 0) : '') + '</button>';
  });
  h += '</div><p class="sub" style="margin:10px 0 0">El reparto entre las áreas elegidas es proporcional a sus pesos oficiales.</p></div>';
  h += '<div class="card" style="margin-bottom:14px"><h3>' + ico('hash', 16) + ' Preguntas</h3>' +
    '<div class="row" style="gap:8px;margin-top:8px">' +
    '<label style="font-size:13.5px">Cantidad: <input id="amN" type="number" min="5" max="180" value="' + e.n + '" style="width:84px;padding:7px 10px;border-radius:10px;border:1px solid var(--line);background:var(--panel);color:var(--txt)"></label>' +
    [10, 20, 30, 60].map(function (v) { return '<button class="chip' + (e.n === v ? ' on' : '') + '" data-am-n="' + v + '">' + v + '</button>'; }).join('') +
    '</div></div>';
  h += '<div class="card" style="margin-bottom:14px"><h3>' + ico('gauge', 16) + ' Dificultad y modo</h3><div class="row" style="gap:8px;margin-top:8px">' +
    ['', '1', '2', '3'].map(function (d) { var lbl = d === '' ? 'Cualquiera' : (d === '1' ? 'Fácil' : d === '2' ? 'Media' : 'Difícil'); return '<button class="chip' + (String(e.dif) === d ? ' on' : '') + '" data-am-dif="' + d + '">' + lbl + '</button>'; }).join('') +
    '</div><div class="row" style="gap:8px;margin-top:10px">' +
    '<button class="chip' + (e.modo === 'estudio' ? ' on' : '') + '" data-am-modo="estudio">Estudio · corrección inmediata</button>' +
    '<button class="chip' + (e.modo === 'simulacro' ? ' on' : '') + '" data-am-modo="simulacro">Simulacro · cronometrado</button></div>' +
    '<p class="sub" style="margin:8px 0 0">La dificultad solo existe en preguntas con esquema v2 (banco importado).</p></div>';
  h += '<div class="row"><button class="btn" id="amGo">' + ico('play', 15) + ' Comenzar test a medida (' + esc(String(e.n)) + ')</button></div>';
  $('#content').innerHTML = '<div class="wrap">' + h + '</div>';
  refreshIcons();
}
document.addEventListener('click', function (e2) {
  if (!e2.target || !e2.target.closest) return;
  var a = e2.target.closest('[data-am-area]');
  if (a) {
    var id = a.getAttribute('data-am-area'), e = amEstado();
    var i = e.areas.indexOf(id);
    if (i >= 0) e.areas.splice(i, 1); else e.areas.push(id);
    renderAmedida(); return;
  }
  var n = e2.target.closest('[data-am-n]'); if (n) { amEstado().n = +n.getAttribute('data-am-n'); renderAmedida(); return; }
  var d = e2.target.closest('[data-am-dif]'); if (d) { amEstado().dif = d.getAttribute('data-am-dif'); renderAmedida(); return; }
  var m = e2.target.closest('[data-am-modo]'); if (m) { amEstado().modo = m.getAttribute('data-am-modo'); renderAmedida(); return; }
  if (e2.target.closest('#amGo')) {
    e2.preventDefault();
    var nEl = document.getElementById('amN');
    if (nEl) amEstado().n = Math.max(5, Math.min(180, +nEl.value || 30));
    amIniciar();
  }
});

