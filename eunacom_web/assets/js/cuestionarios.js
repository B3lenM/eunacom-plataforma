// ══════════════════════════════════════════════════════════════
// Motor de cuestionarios: catálogo, configuración, runner, resultados
// ══════════════════════════════════════════════════════════════
// caso clínico seriado: viñeta colapsable compartida por varias preguntas (q.caso = {id,titulo,vineta})
function casoHtml(q) {
  if (!q || !q.caso || !q.caso.vineta) return '';
  var t = q.caso.titulo ? ' · ' + esc(q.caso.titulo) : '';
  return '<details class="pi-caso" open data-caso="' + esc(q.caso.id || '') + '">' +
    '<summary>' + ico('file-text', 13) + ' Caso clínico' + t + '</summary>' +
    '<p>' + esc(String(q.caso.vineta)) + '</p></details>';
}

function loadCuest() {
  if (DATA.cuestionarios) return Promise.resolve(DATA.cuestionarios);
  var gf = (typeof loadGforms === 'function') ? loadGforms() : Promise.resolve(null);
  var eb = (typeof AuthBackend !== 'undefined' && AuthBackend.bancoEstados) ? AuthBackend.bancoEstados().catch(function () { return {}; }) : Promise.resolve({});
  return Promise.all([loadData('cuestionarios'), gf, loadData('banco_importado'), eb]).then(function (r) {
    var d = r[0] || { cuestionarios: [] };
    var g = r[1];
    var bv = r[2];
    var estB = r[3] || {};
    // estados de revisión de la administradora (override de estadoRevision)
    if (bv && Array.isArray(bv.preguntas)) bv.preguntas.forEach(function (q) { var o = estB[q.id]; if (o && o.estado) q.estadoRevision = o.estado; });
    d.cuestionarios = d.cuestionarios || [];
    var ya = {};
    d.cuestionarios.forEach(function (c) { ya[c.id] = 1; });
    ((g && g.cuestionarios) || []).forEach(function (c) {
      if (ya[c.id]) return;
      d.cuestionarios.push({
        id: c.id, nombre: c.nombre, grupo: 'nativo', grupoNombre: 'Cuestionarios nativos',
        origen: c.origen || 'Cuestionario nativo de la plataforma', tipo: 'examen',
        seccion: c.seccion || 'general', seccionNombre: c.seccionNombre || 'General',
        soloEnlace: false,
        preguntas: c.preguntas || [], nPreguntas: (c.preguntas || []).length,
        nConClave: c.nConClave || 0, nConExplicacion: c.nConExplicacion || 0, nConImagen: c.nConImagen || 0,
      });
      ya[c.id] = 1;
    });
    // Banco v2 importado: SOLO las preguntas con revisión médica aprobada ('aprobada')
    if (bv && Array.isArray(bv.preguntas) && !ya['banco-importado']) {
      var aprob = bv.preguntas.filter(function (q) { return q.estadoRevision === 'aprobada'; });
      if (aprob.length) {
        d.cuestionarios.push({
          id: 'banco-importado', nombre: 'Banco v2 · preguntas importadas (revisión aprobada)',
          grupo: 'importado', grupoNombre: 'Banco v2 (importado)',
          origen: 'Banco v2 · esquema validado · revisión médica aprobada',
          tipo: 'banco', seccion: 'general', seccionNombre: 'General', soloEnlace: false,
          preguntas: aprob, nPreguntas: aprob.length,
          nConClave: aprob.filter(function (q) { return !!q.correcta; }).length,
          nConExplicacion: aprob.filter(function (q) { return (q.explicacion || '').length > 30; }).length,
          nConImagen: aprob.filter(function (q) { return !!q.imagen; }).length
        });
        ya['banco-importado'] = 1;
      }
    }
    DATA.cuestionarios = d;
    return d;
  });
}
// ── banco EUNACOM interactivo (bloques cargados bajo demanda) ──
function cuestBanco() { return (DATA.cuestionarios || {}).banco || null; }
function cuestBloques() {
  if (DATA.cuestBloques) return DATA.cuestBloques;   // memoizado: conserva preguntas y estado cargado
  const b = cuestBanco();
  if (!b || !b.bloques) return [];                   // datos aún sin cargar: no cachear
  DATA.cuestBloques = b.bloques.map(function (x) {
    return {
      id: x.id, nombre: x.nombre, grupo: 'eunacom', grupoNombre: 'Banco EUNACOM interactivo',
      origen: 'Banco interactivo · explicación de la respuesta correcta y de cada alternativa',
      tipo: 'banco', seccion: x.seccion, seccionNombre: x.seccionNombre,
      banco: true, archivo: x.archivo, temas: x.temas || [], cargado: false,
      nPreguntas: x.nPreguntas, nConClave: x.nConClave, nConExplicacion: x.nConExplicacion,
      nConAlternativas: x.nConAlternativas || 0, preguntas: [],
    };
  });
  return DATA.cuestBloques;
}
function cuestLista() {
  return (((DATA.cuestionarios || {}).cuestionarios) || []).concat(cuestBloques());
}
function cuestMeta() { return (DATA.cuestionarios || {}).meta || {}; }
function cuestPorId(id) { return cuestLista().filter(function (c) { return c.id === id; })[0] || null; }
// índice de preguntas ya cargadas (los bloques del banco se indexan al abrirse)
function cuestIndexar(cuest) {
  DATA.cuestQidx = DATA.cuestQidx || {};
  (cuest.preguntas || []).forEach(function (q) { DATA.cuestQidx[q.id] = { c: cuest, q: q }; });
}
function cuestIdxMap() {
  if (!DATA.cuestQidx) { DATA.cuestQidx = {}; (((DATA.cuestionarios || {}).cuestionarios) || []).forEach(cuestIndexar); }
  return DATA.cuestQidx;
}
// carga perezosa: descarga el bloque del banco la primera vez que se abre
function cuestCargar(cuest, cb) {
  if (!cuest.banco || cuest.cargado) { cb(); return; }
  dfetch(cuest.archivo).then(function (r) {
    if (!r.ok) throw new Error('HTTP ' + r.status + ' · ' + cuest.archivo);
    return r.json();
  }).then(function (d) {
    cuest.preguntas = d.preguntas || [];
    cuest.cargado = true;
    cuest.nPreguntas = cuest.preguntas.length;
    cuestIndexar(cuest);
    cb();
  }).catch(function (e) {
    console.error('banco', cuest.id, e);
    $('#content').innerHTML = '<div class="wrap"><div class="empty">No se pudo cargar el bloque «' + esc(cuest.nombre) +
      '». Revisa tu conexión e inténtalo de nuevo.<br><button class="btn" style="margin-top:12px" data-nav="cuest">Volver a Cuestionarios</button></div></div>';
    refreshIcons();
  });
}
function espNombre(k) { return (cuestMeta().especialidades || {})[k] || k; }
function cuestProg() {
  PROG.cuest = PROG.cuest || {};
  const c = PROG.cuest;
  if (!Array.isArray(c.hist)) c.hist = [];
  ['resp', 'flags', 'tach', 'notas', 'err', 'resalt', 'racha', 'claves'].forEach(function (k) { if (!c[k] || typeof c[k] !== 'object') c[k] = {}; });
  if (!c.meta) c.meta = { diaria: 20 };
  if (c.run === undefined) c.run = null;
  return c;
}
function hoyISO() { return new Date().toISOString().slice(0, 10); }
function cuestStats() {
  const c = cuestProg();
  let respondidas = 0, ok = 0;
  Object.keys(c.resp).forEach(function (qid) { const r = c.resp[qid]; if (r && r.letra) { respondidas++; if (r.ok) ok++; } });
  const errores = Object.keys(c.err).filter(function (k) { return (c.err[k] || {}).veces > 0; }).length;
  const marcadas = Object.keys(c.flags).filter(function (k) { return c.flags[k]; }).length;
  return { respondidas: respondidas, ok: ok, pct: respondidas ? Math.round(ok / respondidas * 100) : 0, errores: errores, marcadas: marcadas };
}
function rachaDias() {
  const c = cuestProg();
  let n = 0, d = new Date();
  for (let i = 0; i < 400; i++) {
    const iso = d.toISOString().slice(0, 10);
    if (c.racha[iso]) n++;
    else if (i > 0) break;
    d.setDate(d.getDate() - 1);
  }
  return n;
}
function marcarActividad() {
  const c = cuestProg();
  c.racha[hoyISO()] = (c.racha[hoyISO()] || 0) + 1;
  save();
}

// ── catálogo de cuestionarios ──
function renderCuestCatalogo() {
  setCrumb('Cuestionarios');
  const lista = cuestLista(), m = cuestMeta(), st = cuestStats(), bn = cuestBanco() || {};
  const totPreg = (m.totalPreguntas || 0) + (bn.totalPreguntas || 0);
  const totCuest = (m.totalCuestionarios || 0) + (bn.totalBloques || 0) + ((typeof gformLista === 'function') ? gformLista().length : 0);
  const totAlts = bn.totalConAlternativas || 0;
  const f = state.cuestFiltro || { grupo: 'todos', q: '' };
  state.cuestFiltro = f;
  const grupos = {};
  lista.forEach(function (c) { grupos[c.grupo] = (grupos[c.grupo] || 0) + 1; });
  let h = '<div class="h2">' + ico('clipboard-list', 20) + ' Cuestionarios</div>' +
    '<div class="sub">Banco interactivo: ensayos, pruebas de módulo, pediatría, repasos y reconstrucciones oficiales + banco EUNACOM por especialidad, con corrección inmediata, <b>explicación de cada alternativa</b> y analítica.</div>';
  h += '<div class="cuest-hero">' +
    '<div class="kpi"><b>' + totPreg.toLocaleString('es-CL') + '</b><span>preguntas en el banco</span></div>' +
    '<div class="kpi"><b>' + totCuest + '</b><span>cuestionarios</span></div>' +
    (totAlts ? '<div class="kpi"><b>' + totAlts.toLocaleString('es-CL') + '</b><span>con explicación de cada alternativa</span></div>' : '') +
    '<div class="kpi"><b>' + st.respondidas + '</b><span>respondidas por ti</span></div>' +
    '<div class="kpi"><b>' + st.pct + '%</b><span>acierto global</span></div>' +
    '<div class="kpi"><b>' + st.errores + '</b><span>banco de errores</span></div>' +
    '<div class="kpi"><b>' + rachaDias() + '</b><span>días de racha</span></div>' +
    '<div style="margin-left:auto" class="row">' +
    '<button class="btn soft" data-nav="amedida">' + ico('sliders-horizontal', 15) + ' Test a medida</button>' +
    '<button class="btn" data-nav="simulacro">' + ico('timer', 15) + ' Simulacro oficial (180)</button>' +
    '<button class="btn soft" data-nav="prog">' + ico('chart-line', 15) + ' Mi progreso</button>' +
    (st.errores ? '<button class="btn soft" data-nav="cuestcfg|@errores">' + ico('target', 15) + ' Practicar mis errores (' + st.errores + ')</button>' : '') +
    '</div></div>';
  const c = cuestProg();
  if (c.run && c.run.orden && c.run.orden.length) {
    const hechas = Object.keys(c.run.resp || {}).length;
    h += '<div class="card click" style="border-color:var(--acc);margin-bottom:14px" data-nav="run"><div class="row">' +
      ico('play-circle', 18) + '<b>Continuar cuestionario en curso</b> · ' + esc((cuestPorId(c.run.cid) || {}).nombre || 'Banco de errores') +
      ' — pregunta ' + Math.min(hechas + 1, c.run.orden.length) + ' de ' + c.run.orden.length +
      '<span class="badge" style="margin-left:auto">' + (c.run.modo === 'simulacro' ? 'Simulacro' : 'Modo estudio') + '</span></div></div>';
  }
  h += '<div class="row" style="margin-bottom:12px"><div class="chips">' +
    '<button class="chip' + (f.grupo === 'todos' ? ' on' : '') + '" data-cfiltro="todos">Todos (' + lista.length + ')</button>';
  Object.keys(grupos).forEach(function (g) {
    const nombre = ((lista.filter(function (x) { return x.grupo === g; })[0] || {}).grupoNombre) || g;
    h += '<button class="chip' + (f.grupo === g ? ' on' : '') + '" data-cfiltro="' + esc(g) + '">' + esc(nombre) + ' (' + grupos[g] + ')</button>';
  });
  h += '</div><div style="margin-left:auto;min-width:220px;flex:1;max-width:340px"><input id="cuestQ" type="search" aria-label="Buscar cuestionario o especialidad" placeholder="Buscar cuestionario o especialidad…" value="' + esc(f.q) + '" style="width:100%;padding:9px 13px;border-radius:999px;border:1px solid var(--line);font-size:13.5px"></div></div>';
  const q = norm(f.q);
  const filtrados = lista.filter(function (x) {
    if (f.grupo !== 'todos' && x.grupo !== f.grupo) return false;
    if (q && norm(x.nombre + ' ' + x.grupoNombre + ' ' + x.seccionNombre + ' ' + x.origen).indexOf(q) < 0) return false;
    return true;
  });
  var tgCu = (typeof tgPosiblesCuestionarios === 'function') ? tgPosiblesCuestionarios() : [];
  if (tgCu.length) {
    h += '<div class="card" style="margin-bottom:14px"><details open><summary><b style="font-size:15.5px">' + ico('send', 15) + ' Aportes del canal (Telegram)</b> ' +
      '<span class="badge tg">' + tgCu.length + ' posibles cuestionarios</span></summary>' +
      '<div style="display:grid;gap:7px;margin-top:10px">' + tgCu.map(function (r) { return tgFila(r); }).join('') + '</div>' +
      '<p class="sub" style="margin:10px 0 0">Estos aportes se revisan desde su widget y se marcan para convertirlos al formato interactivo.</p></details></div>';
  }
  h += '<div class="grid">';
  filtrados.forEach(function (x) {
    const pref = x.banco ? (x.id + '-') : ((x.preguntas && x.preguntas[0]) ? String(x.preguntas[0].id).replace(/-\d+$/, '') + '-' : (x.id + '#'));
    const done = Object.keys(c.resp).filter(function (k) { return k.indexOf(pref) === 0; }).length;
    const pct = x.nPreguntas ? Math.round(done / x.nPreguntas * 100) : 0;
    h += '<div class="cuest-card"><div class="cuest-tag">' + esc(x.grupoNombre) + ' · ' + esc(x.seccionNombre) + '</div>' +
      '<h3>' + esc(x.nombre) + '</h3>' +
      '<div class="pillbar"><span class="pill acc">' + x.nPreguntas + ' preguntas</span>' +
      (x.nConClave ? '<span class="pill ok">' + x.nConClave + ' con clave</span>' : '') +
      (x.nConExplicacion ? '<span class="pill lav">' + x.nConExplicacion + ' con explicación</span>' : '') +
      (x.nConAlternativas ? '<span class="pill acc">' + x.nConAlternativas + ' con explicación por alternativa</span>' : '') +
      (x.banco && x.temas && x.temas.length ? '<span class="pill">' + esc(x.temas.slice(0, 2).join(' · ')) + '</span>' : '') +
      (x.nConImagen ? '<span class="pill peach">' + x.nConImagen + ' con imagen</span>' : '') + '</div>' +
      (done ? '<div class="progress" style="height:6px"><i style="width:' + pct + '%"></i></div><div class="pillbar"><span class="pill">' + done + '/' + x.nPreguntas + ' realizadas</span></div>' : '') +
      '<div class="row" style="margin-top:auto">' +
      '<button class="btn mini" data-nav="cuestcfg|' + esc(x.id) + '">' + ico('play', 13) + ' Practicar</button>' +
      (x.nConClave ? '<button class="btn mini soft" data-nav="cuestcfg|' + esc(x.id) + '|simulacro">' + ico('timer', 13) + ' Simulacro</button>' : '') +
      '</div></div>';
  });
  h += '</div>';
  if (!filtrados.length) h += '<div class="empty">Sin cuestionarios para ese filtro.</div>';
  $('#content').innerHTML = '<div class="wrap">' + h + '</div>';
  refreshIcons();
  $$('[data-cfiltro]').forEach(function (b) { b.onclick = function () { state.cuestFiltro = { grupo: b.getAttribute('data-cfiltro'), q: f.q }; renderCuestCatalogo(); }; });
  const inp = $('#cuestQ');
  if (inp) inp.oninput = function () {
    clearTimeout(inp._t);
    inp._t = setTimeout(function () { state.cuestFiltro = { grupo: f.grupo, q: inp.value }; renderCuestCatalogo(); const i2 = $('#cuestQ'); if (i2) { i2.focus(); i2.setSelectionRange(i2.value.length, i2.value.length); } }, 280);
  };
}

// ── preguntas según el alcance pedido ──
function cuestSecAlias(id) {
  const mapa = { 'geriatría': 'neuro', geriatria: 'neuro', 'saludpública': 'saludpublica', 'psiquiatría': 'psiquiatria',
    'pediatría': 'pediatria', 'oftalmología': 'oftalmo', cxyanestesia: 'cxyanestesia', respiratorio: 'respiratorio',
    gastroenterología: 'gastro', 'endocrinología': 'endocrino', 'hematología': 'hemato', 'nefrología': 'nefro',
    'reumatología': 'reuma', 'infectología': 'infecto', 'dermatología': 'dermato', 'otorrinolaringología': 'otorrino',
    'traumatología': 'trauma', 'urología': 'uro', obstetricia: 'obstetricia', ginecologia: 'ginecologia',
    cardiología: 'cardio', diabetes: 'diabetes', neurología: 'neuro', cirugia: 'cxyanestesia' };
  return mapa[id] || id;
}
function cuestTieneDe(secId) {
  const k = cuestSecAlias(secId);
  return cuestLista().some(function (x) { return x.seccion === k; });
}
function cuestPreguntasDe(cid) {
  const c = cuestProg(), out = [];
  const push = function (x, q) { out.push({ c: x, q: q }); };
  if (cid === '@errores') {
    cuestLista().forEach(function (x) { x.preguntas.forEach(function (q) { if ((c.err[q.id] || {}).veces > 0) push(x, q); }); });
    return out;
  }
  if (cid === '@marcadas') {
    cuestLista().forEach(function (x) { x.preguntas.forEach(function (q) { if (c.flags[q.id]) push(x, q); }); });
    return out;
  }
  if (cid.indexOf('@sec-') === 0) {
    const sec = cuestSecAlias(cid.slice(5));
    cuestLista().filter(function (x) { return x.seccion === sec; }).forEach(function (x) { x.preguntas.forEach(function (q) { push(x, q); }); });
    return out;
  }
  // práctica de un tema/clase concreta (≥20 preguntas reales por tema)
  if (cid.indexOf('@tema-') === 0) {
    const tid = cid.slice(6);
    const pack = (DATA.practica && DATA.practica[tid]) || null;
    if (pack) {
      const cu = { id: tid, nombre: pack.titulo, seccion: pack.seccion, linkPdfOriginal: null, tipoOrigenPack: true };
      (pack.preguntas || []).forEach(function (q) { push(cu, q); });
    }
    return out;
  }
  // una sola pregunta (desde la lista de un tema)
  if (cid.indexOf('@preg~') === 0) {
    const qid = cid.slice(6);
    cuestLista().forEach(function (x) { x.preguntas.forEach(function (q) { if (q.id === qid) push(x, q); }); });
    if (!out.length) {
      Object.keys((DATA.practica || {})).forEach(function (k) {
        const pk = DATA.practica[k];
        (pk.preguntas || []).forEach(function (q) { if (q.id === qid) push({ id: pk.id, nombre: pk.titulo, seccion: pk.seccion, tipoOrigenPack: true }, q); });
      });
    }
    return out;
  }
  const c1 = cuestPorId(cid);
  if (c1) c1.preguntas.forEach(function (q) { push(c1, q); });
  return out;
}
function cuestFiltrarAlcance(todas, alcance) {
  const c = cuestProg();
  if (alcance === 'nuevas') return todas.filter(function (x) { return !(c.resp[x.q.id] || {}).letra; });
  if (alcance === 'falladas') return todas.filter(function (x) { const r = c.resp[x.q.id]; return r && r.letra && !r.ok; });
  if (alcance === 'marcadas') return todas.filter(function (x) { return !!c.flags[x.q.id]; });
  if (alcance === 'conexp') return todas.filter(function (x) { return (x.q.explicacion || '').length > 30; });
  return todas;
}
function cuestSetup(cid, modoInicial, origenFiltro) {
  const esBanco = cid.indexOf('@') === 0;
  const cuest = esBanco ? null : cuestPorId(cid);
  if (!cuest && !esBanco) { $('#content').innerHTML = '<div class="wrap"><div class="empty">Cuestionario no encontrado.</div></div>'; return; }
  // práctica de un tema/clase: carga sus preguntas bajo demanda
  if (cid.indexOf('@tema-') === 0) {
    const tid = cid.slice(6);
    if (!practicaLista(tid)) {
      $('#content').innerHTML = '<div class="wrap"><div class="empty">' + ico('loader', 18) + ' Cargando las preguntas del tema…</div></div>';
      setCrumb('Práctica del tema');
      refreshIcons();
      practicaDe(tid).then(function () { cuestSetup(cid, modoInicial, origenFiltro); });
      return;
    }
    cuestIndexar(practicaLista(tid));   // imprescindible: el runner indexa por id de pregunta
  }
  if (cid.indexOf('@preg~') === 0) {
    const qid = cid.slice(6);
    // la pregunta puede venir de un paquete de práctica (cuestIndexar) → se busca en el índice real,
    // nunca en cuestLista() (que no incluye los packs). Reintento ACOTADO: sin esto se recursaba sin fin.
    const enIndice = !!cuestIdxMap()[qid];
    if (!enIndice) {
      const intentos = state.pregIntentos || {};
      intentos[qid] = (intentos[qid] || 0) + 1;
      state.pregIntentos = intentos;
      if (intentos[qid] > 2) {
        setCrumb('Práctica del tema');
        $('#content').innerHTML = '<div class="wrap"><div class="card pract-empty"><div>' + ico('alert-triangle', 22) + '</div>' +
          '<b>No se pudo abrir esta pregunta</b><p class="sub" style="margin:6px 0 0">Vuelve a la pestaña Práctica del tema e inténtalo otra vez.</p>' +
          '<button class="btn mini soft" style="margin-top:10px" data-nav="estudio">' + ico('arrow-left', 13) + ' Volver a Estudio</button></div></div>';
        refreshIcons();
        return;
      }
      loading('Cargando la pregunta…');
      setCrumb('Práctica del tema');
      practicaDe(qid.replace(/-\d+$/, '')).then(function () { cuestSetup(cid, modoInicial, origenFiltro); });
      return;
    }
    state.pregIntentos = {};
  }
  if (cuest && cuest.banco && !cuest.cargado) {   // carga perezosa del bloque del banco
    $('#content').innerHTML = '<div class="wrap"><div class="empty">' + ico('loader', 18) + ' Cargando «' + esc(cuest.nombre) + '» …<br><span class="sub">Bloque de ' + cuest.nPreguntas + ' preguntas con explicación de cada alternativa.</span></div></div>';
    refreshIcons();
    setCrumb('Cuestionarios · ' + cuest.nombre);
    cuestCargar(cuest, function () { cuestSetup(cid, modoInicial); });
    return;
  }
  // repaso por especialidad: carga los bloques del banco de esa especialidad que falten
  if (cid.indexOf('@sec-') === 0) {
    const pend = cuestBloques().filter(function (b) { return b.seccion === cuestSecAlias(cid.slice(5)) && !b.cargado; });
    if (pend.length) {
      const paso = function (i) {
        if (i >= pend.length) { cuestSetup(cid, modoInicial); return; }
        $('#content').innerHTML = '<div class="wrap"><div class="empty">' + ico('loader', 18) + ' Cargando banco de la especialidad… (' + (i + 1) + '/' + pend.length + ')</div></div>';
        setCrumb('Cuestionarios · repaso por especialidad');
        refreshIcons();
        cuestCargar(pend[i], function () { paso(i + 1); });
      };
      paso(0);
      return;
    }
  }
  const todas = cuestPreguntasDe(cid);
  const nombre = cuest ? cuest.nombre : (cid === '@errores' ? 'Banco de errores' : cid === '@marcadas' ? 'Preguntas marcadas'
    : cid.indexOf('@tema-') === 0 ? ((practicaLista(cid.slice(6)) || {}).titulo || 'Práctica del tema')
    : cid.indexOf('@preg~') === 0 ? 'Pregunta suelta' : 'Cuestionario por especialidad');
  setCrumb('Cuestionarios · ' + nombre);
  const prev = state.cuestCfg && state.cuestCfg.cid === cid ? state.cuestCfg : null;
  const esPreg = cid.indexOf('@preg~') === 0;
  const cfg = { cid: cid, alcance: esPreg ? 'todas' : (prev ? prev.alcance : 'todas'), n: esPreg ? 1 : Math.min(todas.length, 40), aleat: !esPreg, aleatAlts: false, modo: modoInicial || 'estudio', tiempo: 0, origenFiltro: origenFiltro || (prev ? prev.origenFiltro : 'todas') || 'todas' };
  state.cuestCfg = cfg;
  const sinClave = todas.filter(function (x) { return !x.q.correcta; }).length;
  const conExp = todas.filter(function (x) { return (x.q.explicacion || '').length > 30; }).length;
  const conAlt = todas.filter(function (x) { return cuestHayAlternativas(x.q); }).length;
  const conImg = todas.filter(function (x) { return x.q.tieneImagen; }).length;
  let h = '<div class="row" style="margin-bottom:10px"><button class="btn soft" data-nav="cuest">&larr; Cuestionarios</button></div>';
  h += '<div class="h2">' + ico('settings', 20) + ' ' + esc(nombre) + '</div>' +
    '<div class="sub">' + esc(cuest ? cuest.origen : 'Preguntas recopiladas de todos los cuestionarios') + '</div>';
  h += '<div class="cuest-hero"><div class="kpi"><b>' + todas.length + '</b><span>preguntas disponibles</span></div>' +
    '<div class="kpi"><b>' + (todas.length - sinClave) + '</b><span>con respuesta correcta</span></div>' +
    '<div class="kpi"><b>' + conExp + '</b><span>con explicación</span></div>' +
    (conAlt ? '<div class="kpi"><b>' + conAlt + '</b><span>con explicación por alternativa</span></div>' : '') +
    (conImg ? '<div class="kpi"><b>' + conImg + '</b><span>con imagen en el PDF</span></div>' : '') + '</div>';
  h += '<div class="card"><h3>' + ico('book-open', 16) + ' Modo</h3><div class="chips" style="margin-top:8px">' +
    '<button class="chip' + (cfg.modo === 'estudio' ? ' on' : '') + '" data-modo="estudio">Estudio · corrección inmediata</button>' +
    '<button class="chip' + (cfg.modo === 'simulacro' ? ' on' : '') + '" data-modo="simulacro">Simulacro · sin claves</button>' +
    '</div><p class="sub" style="margin:10px 0 0">En <b>Estudio</b> ves la explicación al responder. En <b>Simulacro</b> se corrige al entregar y corre el temporizador.</p></div>';
  h += '<div class="card"><h3>' + ico('list-filter', 16) + ' Alcance</h3><div class="chips" style="margin-top:8px">' +
    '<button class="chip' + (cfg.alcance === 'todas' ? ' on' : '') + '" data-alc="todas">Todas (' + todas.length + ')</button>' +
    '<button class="chip' + (cfg.alcance === 'nuevas' ? ' on' : '') + '" data-alc="nuevas">No respondidas</button>' +
    '<button class="chip' + (cfg.alcance === 'falladas' ? ' on' : '') + '" data-alc="falladas">Solo incorrectas</button>' +
    '<button class="chip' + (cfg.alcance === 'marcadas' ? ' on' : '') + '" data-alc="marcadas">Solo marcadas</button>' +
    '<button class="chip' + (cfg.alcance === 'conexp' ? ' on' : '') + '" data-alc="conexp">Con explicación</button>' +
    '</div>';
  // filtro por origen (práctica por tema: reconstrucciones / pruebas por especialidad / mis errores)
  if (cid.indexOf('@tema-') === 0 || cid.indexOf('@sec-') === 0) {
    const orig = {};
    todas.forEach(function (x) { const k = x.q.tipoOrigen || 'otro'; orig[k] = (orig[k] || 0) + 1; });
    const lbl = { reconstruccion: 'Reconstrucciones', prueba_especialidad: 'Pruebas por especialidad', prueba_pediatria: 'Pruebas de Pediatría',
      ensayo: 'Ensayos', repaso: 'Repasos', banco: 'Banco EUNACOM', form: 'Cuestionarios nativos', pdf: 'PDF (Drive)', otro: 'Otros' };
    h += '<h3 style="margin-top:14px;font-size:14px">' + ico('layers', 15) + ' Origen de las preguntas</h3><div class="chips" style="margin-top:8px">' +
      '<button class="chip' + (cfg.origenFiltro === 'todas' ? ' on' : '') + '" data-origen="todas">Todas (' + todas.length + ')</button>' +
      Object.keys(orig).sort(function (a, b) { return orig[b] - orig[a]; }).map(function (k) {
        return '<button class="chip' + (cfg.origenFiltro === k ? ' on' : '') + '" data-origen="' + esc(k) + '">' + esc(lbl[k] || k) + ' (' + orig[k] + ')</button>';
      }).join('') +
      '<button class="chip' + (cfg.origenFiltro === 'errores' ? ' on' : '') + '" data-origen="errores">Mis errores en este tema</button></div>';
  }
  h += '</div>';
  h += '<div class="card"><h3>' + ico('hash', 16) + ' Cantidad y orden</h3>' +
    '<div class="row" style="margin-top:8px"><label style="font-size:13.5px">Preguntas: <input id="cfgN" type="number" min="1" max="' + todas.length + '" value="' + cfg.n + '" style="width:84px;padding:7px 10px;border-radius:10px;border:1px solid var(--line)"></label>' +
    '<button class="chip" data-preset="10">10</button><button class="chip" data-preset="20">20</button><button class="chip" data-preset="40">40</button><button class="chip" data-preset="9999">Todas</button></div>' +
    '<div class="row" style="margin-top:10px"><label style="font-size:13.5px"><input type="checkbox" id="cfgAleat"' + (cfg.aleat ? ' checked' : '') + '> Mezclar preguntas</label>' +
    '<label style="font-size:13.5px"><input type="checkbox" id="cfgAlts"' + (cfg.aleatAlts ? ' checked' : '') + '> Mezclar alternativas</label></div></div>';
  h += '<div class="card"><h3>' + ico('timer', 16) + ' Simulacro EUNACOM</h3>' +
    '<p class="sub" style="margin:8px 0">Tiempo estándar: <b>1,5 min por pregunta</b>. Corte de aprobación: <b>60%</b>.</p>' +
    '<div class="row"><label style="font-size:13.5px">Minutos: <input id="cfgT" type="number" min="0" max="400" value="' + (cfg.tiempo || 0) + '" style="width:84px;padding:7px 10px;border-radius:10px;border:1px solid var(--line)"></label>' +
    '<button class="chip" data-tiempo="auto">Auto (1,5 min × pregunta)</button><button class="chip" data-tiempo="0">Sin límite</button></div></div>';
  h += '</div>';
  h += '<div class="row" style="margin-top:16px"><button class="btn" id="cfgGo" style="padding:12px 22px">' + ico('play', 15) + ' Comenzar</button>' +
    '' +
    '<span class="sub" style="margin:0">Atajos: <span class="kbd">A</span>–<span class="kbd">E</span> responder · <span class="kbd">&larr;</span> <span class="kbd">&rarr;</span> navegar · <span class="kbd">F</span> marcar · <span class="kbd">T</span> tachar · <span class="kbd">Enter</span> siguiente</span></div>';
  // práctica por especialidad: además del bloque configurado, las preguntas se responden
  // y se corrigen aquí mismo (mismo componente inline usado en todos los temas)
  if (cid.indexOf('@sec-') === 0 && typeof piPanelEspecialidadInline === 'function') {
    h += piPanelEspecialidadInline(cid.slice(5));
  }
  $('#content').innerHTML = '<div class="wrap">' + h + '</div>';
  refreshIcons();
  if (cid.indexOf('@sec-') === 0 && typeof piPanelEspecialidadInline === 'function') {
    // el panel necesita el índice de práctica cargado: se asegura y luego se monta/refresca.
    // Se ancla al contenedor real de la vista (el que contiene «Comenzar»).
    const montarPanel = function (intentos) {
      intentos = intentos || 0;
      const go = document.getElementById('cfgGo');
      const ancla = (go && (go.closest('.wrap') || go.parentElement)) || document.querySelector('#content');
      if (!ancla) { if (intentos < 8) setTimeout(function () { montarPanel(intentos + 1); }, 300); return; }
      if (!document.querySelector('[data-pi-sec]')) {
        const extra = piPanelEspecialidadInline(cid.slice(5));
        if (extra) ancla.insertAdjacentHTML('beforeend', extra);
      }
      return piCargarEspecialidad(cid.slice(5)).then(function () {
        var r = document.querySelector('[data-pi-sec]');
        if (r) { r.innerHTML = piPanelEspecialidadHtml(cid.slice(5)); refreshIcons(); }
      });
    };
    if (typeof loadPracticaIndex === 'function') loadPracticaIndex().then(function () { montarPanel(0); }); else montarPanel(0);
  }
  $$('[data-modo]').forEach(function (b) { b.onclick = function () { cfg.modo = b.getAttribute('data-modo'); cuestSetup(cid, cfg.modo); }; });
  $$('[data-alc]').forEach(function (b) { b.onclick = function () { cfg.alcance = b.getAttribute('data-alc'); cuestSetup(cid, cfg.modo, cfg.origenFiltro); }; });
  $$('[data-origen]').forEach(function (b) { b.onclick = function () { cfg.origenFiltro = b.getAttribute('data-origen'); cuestSetup(cid, cfg.modo, cfg.origenFiltro); }; });
  $$('[data-preset]').forEach(function (b) { b.onclick = function () { cfg.n = Math.min(+b.getAttribute('data-preset') || 1, todas.length); cuestSetup(cid, cfg.modo); }; });
  $$('[data-tiempo]').forEach(function (b) { b.onclick = function () {
    const t = b.getAttribute('data-tiempo');
    cfg.tiempo = t === 'auto' ? Math.round(cfg.n * 1.5) : 0;
    if (cfg.tiempo) cfg.modo = 'simulacro';
    cuestSetup(cid, cfg.modo);
  }; });
  const go = $('#cfgGo');
  if (go) go.onclick = function () {
    const nEl = $('#cfgN'), aEl = $('#cfgAleat'), tEl = $('#cfgT');
    cfg.n = nEl ? Math.max(1, Math.min(+nEl.value || 1, todas.length)) : cfg.n;
    cfg.aleat = aEl ? aEl.checked : cfg.aleat;
    cfg.aleatAlts = $('#cfgAlts') ? $('#cfgAlts').checked : false;
    cfg.tiempo = tEl ? (+tEl.value || 0) : cfg.tiempo;
    cuestIniciar(cfg);
  };
}

// ── iniciar sesión de práctica ──
function cuestIniciar(cfg) {
  cuestAplicarClaves();
  let todas = cuestFiltrarAlcance(cuestPreguntasDe(cfg.cid), cfg.alcance);
  if (cfg.origenFiltro && cfg.origenFiltro !== 'todas') {
    todas = todas.filter(function (x) {
      if (cfg.origenFiltro === 'errores') return (cuestProg().err[x.q.id] || {}).veces > 0;
      return (x.q.tipoOrigen || '') === cfg.origenFiltro;
    });
  }
  if (!todas.length) {
    // sin preguntas para ese filtro: aviso DENTRO de la página (nunca un alert bloqueante)
    const c0 = $('#content');
    if (c0) {
      const aviso = document.createElement('div');
      aviso.className = 'card';
      aviso.style.cssText = 'margin-top:12px;border-color:var(--warn,#E5B98B);background:var(--peach)';
      aviso.innerHTML = ico('info', 14) + ' <b>No hay preguntas con ese filtro.</b> Prueba con «Todas» o cambia el alcance.';
      c0.insertBefore(aviso, c0.firstChild);
      if (typeof refreshIcons === 'function') refreshIcons();
    }
    return;
  }
  let sel = todas.slice();
  if (cfg.aleat) sel = sel.map(function (x) { return { x: x, r: Math.random() }; }).sort(function (a, b) { return a.r - b.r; }).map(function (o) { return o.x; });
  sel = sel.slice(0, Math.max(1, Math.min(cfg.n, sel.length)));
  const c = cuestProg();
  const shuffle = {};
  sel.forEach(function (x) {
    if (cfg.aleatAlts) shuffle[x.q.id] = x.q.alternativas.map(function (_, i) { return i; }).sort(function () { return Math.random() - 0.5; });
  });
  c.run = {
    cid: cfg.cid, modo: cfg.modo, alcance: cfg.alcance, ini: Date.now(),
    limite: cfg.tiempo ? cfg.tiempo * 60 : 0,
    orden: sel.map(function (x) { return x.q.id; }),
    de: sel.map(function (x) { return x.c.id; }),
    resp: {}, tach: {}, flags: {}, idx: 0, aleatAlts: !!cfg.aleatAlts, shuffle: shuffle,
    verResp: cfg.modo === 'estudio'
  };
  save();
  navigate('run');
}
function cuestGuardarSalir() {
  const c = cuestProg();
  if (c.run) { c.run.pausa = Date.now(); save(); }
  navigate('cuest');
}

// ── resaltado persistente del enunciado ──
function resaltar(qid, texto) {
  const c = cuestProg();
  let html = esc(texto);
  (c.resalt[qid] || []).forEach(function (m) {
    const t = esc(m.texto || '');
    if (t && html.indexOf(t) >= 0) html = html.replace(t, '<mark class="' + (m.color || 'c1') + '">' + t + '</mark>');
  });
  return html;
}
function aplicarResaltado(qid, color) {
  const sel = window.getSelection();
  const txt = sel ? String(sel.toString() || '').trim() : '';
  if (!txt || txt.length < 3) {
    // aviso no bloqueante: el usuario ve el mensaje sin que la página se quede esperando un diálogo
    const bar = document.querySelector('.q-tools, .cuest-tools') || $('#content');
    if (bar) {
      const n = document.createElement('div');
      n.className = 'badge warn';
      n.style.cssText = 'margin:6px 0';
      n.textContent = 'Selecciona primero un fragmento del enunciado (mín. 3 letras) para resaltarlo.';
      bar.insertBefore(n, bar.firstChild);
      setTimeout(function () { n.remove(); }, 3500);
    }
    return;
  }
  const c = cuestProg();
  c.resalt[qid] = c.resalt[qid] || [];
  c.resalt[qid].push({ texto: txt, color: color });
  save();
  renderCuestRun();
}
// ── explicación de cada alternativa (banco EUNACOM interactivo) ──
// formatea el texto de las explicaciones (viene en markdown) sin perder la seguridad de esc()
function fmtExp(t) {
  return esc(String(t || ''))
    .replace(/\*\*([^*\n]{1,200})\*\*/g, '<b>$1</b>')
    .replace(/(^|\n)\s*[*\u2022-]\s+/g, '$1\u2022 ')
    .replace(/(^|\s)\*([^*\n]{3,90})\*/g, '$1<i>$2</i>');
}
function explDe(q, letra) {
  const e = (q && q.explicaciones) || {};
  return e[String(letra || '').toLowerCase()] || '';
}
function cuestHayAlternativas(q) { return !!q && Object.keys(q.explicaciones || {}).length > 1; }
function bloqueAlternativas(q, elegida) {
  const texto = function (l) { return esc((((q.alternativas || []).filter(function (x) { return x.letra === l; })[0]) || {}).texto || ''); };
  const item = function (l, cls, titulo) {
    const e = explDe(q, l);
    if (!e) return '';
    return '<div class="altexp-item ' + cls + '"><span class="let">' + esc(String(l).toUpperCase()) + '</span><div>' +
      '<span class="cap">' + esc(titulo) + '</span><div class="txt">' + texto(l) + '</div><div class="exp">' + fmtExp(e) + '</div></div></div>';
  };
  let out = '<div class="altexp"><div class="altexp-h">' + ico('lightbulb', 13) + ' Por qué cada alternativa</div>';
  out += item(q.correcta, 'good', 'Respuesta correcta');
  const otras = (q.alternativas || []).map(function (a) { return a.letra; }).filter(function (l) { return l !== q.correcta; });
  if (elegida && elegida !== q.correcta) out += item(elegida, 'bad', 'Tu elección');
  const restantes = otras.filter(function (l) { return l !== elegida && explDe(q, l); });
  if (restantes.length) {
    out += '<details class="altexp-mas"><summary>Ver por qué fallan las otras ' + restantes.length + ' alternativa' + (restantes.length > 1 ? 's' : '') + '</summary>';
    restantes.forEach(function (l) { out += item(l, 'neu', 'Alternativa descartada'); });
    out += '</details>';
  }
  out += '</div>';
  return out;
}

// claves definidas por el usuario (autoevaluación) para preguntas que venían sin clave
function cuestAplicarClaves() {
  const c = cuestProg();
  const idx = cuestIdxMap();
  const p = (DATA.practica && Object.keys(DATA.practica)) || [];
  const fuentes = cuestLista().concat(p.map(function (k) { return DATA.practica[k]; }));
  fuentes.forEach(function (x) {
    (x.preguntas || []).forEach(function (q) {
      if (!q.correcta && c.claves[q.id]) q.correcta = c.claves[q.id];
    });
  });
  return idx;
}
function cuestDefinirClave(qid, letra) {
  const c = cuestProg();
  const idx = cuestIdxMap();
  let it = idx[qid];
  if (!it) {
    const p = (DATA.practica && Object.keys(DATA.practica)) || [];
    for (let i = 0; i < p.length; i++) {
      const q = (DATA.practica[p[i]].preguntas || []).filter(function (x) { return x.id === qid; })[0];
      if (q) { it = { q: q }; break; }
    }
  }
  if (!it) return;
  if (letra) { c.claves[qid] = letra; it.q.correcta = letra; } else { delete c.claves[qid]; it.q.correcta = null; }
  save();
  renderCuestRun();
}

// ── runner ──
function renderCuestRun() {
  const c = cuestProg(), r = c.run;
  if (!r || !r.orden || !r.orden.length) {
    $('#content').innerHTML = '<div class="wrap"><div class="empty">No hay un cuestionario en curso.<br><button class="btn" style="margin-top:12px" data-nav="cuest">Ir a Cuestionarios</button></div></div>';
    refreshIcons(); return;
  }
  if (r.enPausa && typeof simPausaHtml === 'function') {            // pausa entre bloques del simulacro
    $('#content').innerHTML = '<div class="wrap">' + simPausaHtml(r) + '</div>';
    refreshIcons(); return;
  }
  const idx = cuestIdxMap();
  const total = r.orden.length;
  if (r.idx >= total) r.idx = total - 1;
  const qid = r.orden[r.idx];
  if (window._qStarted !== qid) { window._qStarted = qid; window._qStart = Date.now(); }   // tiempo por pregunta
  const item = idx[qid];
  if (!item && (r.cid === '@simulacro' || r.cid === '@amedida') && typeof simHidratar === 'function' && !state.simHidr) {
    // simulacro en curso tras recargar la página: se vuelven a cargar los packs usados
    state.simHidr = true;
    $('#content').innerHTML = '<div class="wrap"><div class="empty">' + ico('loader', 18) + ' Cargando tu simulacro en curso…</div></div>';
    refreshIcons();
    simHidratar(r).then(function () { state.simHidr = false; if (state.view === 'run') renderCuestRun(); });
    return;
  }
  if (!item) {
    // guarda anti-recursión: si el índice no tiene la pregunta, avisa en vez de reintentar sin fin
    r.saltos = (r.saltos || 0) + 1;
    if (r.saltos > 5) {
      $('#content').innerHTML = '<div class="wrap"><div class="empty">No se pudieron cargar las preguntas de esta práctica.<br>' +
        '<button class="btn" style="margin-top:12px" data-nav="cuest">Volver a Cuestionarios</button></div></div>';
      refreshIcons(); return;
    }
    r.idx = Math.min(r.idx + 1, total - 1); save(); return renderCuestRun();
  }
  r.saltos = 0;
  const q = item.q, cuest = item.c;
  const resp = r.resp[qid] || {};
  const mostrar = r.verResp || r.modo === 'estudio';
  let restante = '';
  if (r.limite) {
    const left = r.limite - Math.floor((Date.now() - r.ini) / 1000);
    if (left <= 0) {
      if (r.bloques && r.bloque < r.bloques - 1 && typeof simIrAPausa === 'function') { simIrAPausa(true); return; }
      cuestFinalizar(true); return;
    }
    restante = Math.floor(left / 60) + ':' + ('0' + (left % 60)).slice(-2);
  }
  setCrumb('Cuestionarios · ' + cuest.nombre);
  const hechas = Object.keys(r.resp).length;
  let h = '<div class="runbar">' +
    '<span class="tit">' + esc(cuest.nombre) + '</span>' +
    '<span class="pill ' + (r.modo === 'simulacro' ? 'peach' : 'acc') + '">' + (r.modo === 'simulacro' ? 'Simulacro' : 'Estudio') + '</span>' +
    (r.bloques ? '<span class="pill acc">Bloque ' + (r.bloque + 1) + '/' + r.bloques + '</span>' : '') +
    '<span class="pill">' + (r.idx + 1) + ' / ' + total + '</span>' +
    (r.limite ? '<span class="timer" id="cuestTimer">' + restante + '</span>' : '') +
    '<div class="progline"><i style="width:' + Math.round(hechas / total * 100) + '%"></i></div>' +
    '<span class="pill">' + hechas + ' respondidas</span>' +
    '<button class="btn mini soft" id="cuestPause">' + ico('save', 13) + ' Guardar y salir</button>' +
    '<button class="btn mini" id="cuestFin">' + ico('flag', 13) + ' Entregar</button></div>';
  h += '<div class="q-layout" style="display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:16px;align-items:start"><div>';
  h += '<div class="q-card">' +
    '<div class="q-head"><span class="q-num">Pregunta ' + (r.idx + 1) + ' de ' + total + '</span>' +
    '<span class="pill lav">' + esc(espNombre(q.especialidad)) + '</span>' +
    (q.tema ? '<span class="pill">' + esc(q.tema) + '</span>' : '') +
    (q.codigo ? '<span class="pill">' + esc(String(q.codigo).slice(0, 34)) + '</span>' : '') +
    (q.correcta ? '' : '<span class="pill peach">' + (c.claves[qid] ? 'clave definida por ti' : 'sin clave · autoevaluación') + '</span>') +
    (q.tieneImagen ? '<span class="pill peach">' + ico('image', 11) + ' con imagen en el PDF</span>' : '') +
    '<button class="chip' + (r.flags[qid] ? ' on' : '') + '" id="qFlag" style="margin-left:auto">' + ico('flag', 13) + ' Marcar (F)</button>' +
    '<button class="chip" id="qReport" title="Reportar un error en esta pregunta">' + ico('message-square-warning', 13) + ' Reportar error</button></div>' +
    '<div class="q-stem" id="qStem">' + casoHtml(q) + resaltar(qid, q.enunciado) + '</div>' +
    (q.imagen ? '<img class="q-img" data-zoom src="' + esc(q.imagen) + '" alt="Imagen de la pregunta" loading="lazy">' : '') +
    '<div class="resalt-tools">' + ico('highlighter', 13) + ' <span style="font-size:12px;color:var(--muted)">Selecciona texto y elige un color:</span>' +
    '<span class="sw c1" data-hl="c1"></span><span class="sw c2" data-hl="c2"></span><span class="sw c3" data-hl="c3"></span><span class="sw c4" data-hl="c4"></span>' +
    '<button class="chip" id="hlClear">Limpiar</button></div>';
  let alts = q.alternativas.slice();
  if (r.aleatAlts && r.shuffle && r.shuffle[qid]) alts = r.shuffle[qid].map(function (i) { return q.alternativas[i]; });
  const tach = r.tach[qid] || [];
  h += '<div style="margin-top:14px">';
  alts.forEach(function (a) {
    const sel = resp.letra === a.letra;
    let cls = 'opt-main' + (sel ? ' sel' : '');
    if (mostrar && resp.letra) { if (a.letra === q.correcta) cls += ' good'; else if (sel) cls += ' bad'; }
    if (tach.indexOf(a.letra) >= 0) cls += ' tach';
    h += '<div class="opt-row"><button class="' + cls + '" data-opt="' + esc(a.letra) + '"' + (mostrar && resp.letra ? ' disabled' : '') + '>' +
      '<span class="let">' + esc(a.letra.toUpperCase()) + '</span><span class="txt">' + esc(a.texto) + '</span></button>' +
      '<button class="opt-x' + (tach.indexOf(a.letra) >= 0 ? ' on' : '') + '" data-tach="' + esc(a.letra) + '" title="Tachar distractor (T)">' + ico('x', 15) + '</button></div>';
  });
  h += '</div>';
  // autoevaluación: preguntas sin clave (Google Forms no las expone) → el usuario define la correcta
  if (!q.correcta) {
    h += '<div class="q-exp" style="background:var(--panel3);border-color:var(--line)">' +
      '<h4>' + ico('pencil-line', 12) + ' Autoevaluación · define la clave</h4>' +
      '<div class="sub" style="margin:0 0 8px">Este formulario no expone la respuesta correcta. Elígela aquí: se guarda en tu navegador y pasa a contar en tu puntaje, banco de errores y analítica.</div>' +
      '<div class="chips">' + q.alternativas.map(function (a) {
        const on = c.claves[qid] === a.letra ? ' on' : '';
        return '<button class="chip' + on + '" data-clave="' + esc(qid) + '|' + esc(a.letra) + '">' + esc(a.letra.toUpperCase()) + ') ' + esc(String(a.texto).slice(0, 46)) + '</button>';
      }).join('') + (c.claves[qid] ? '<button class="chip" data-clave="' + esc(qid) + '|">Quitar clave</button>' : '') + '</div></div>';
  }
  if (mostrar && resp.letra) {
    const ok = resp.letra === q.correcta;
    const hayAlt = cuestHayAlternativas(q);
    const txtCorr = q.correcta ? (((q.alternativas.filter(function (x) { return x.letra === q.correcta; })[0]) || {}).texto) : null;
    h += '<div class="q-exp' + (ok ? '' : ' bad') + '"><h4>' + (ok ? '&check; Correcta' : '&cross; Incorrecta') + '</h4>' +
      (!ok && txtCorr ? '<div style="margin-bottom:6px"><b>Respuesta correcta (' + q.correcta.toUpperCase() + '):</b> ' + esc(txtCorr) + '</div>' : '') +
      (hayAlt ? '<div style="opacity:.85">Tienes la explicación de <b>cada alternativa</b> justo debajo.</div>'
        : (q.explicacion ? '<div>' + fmtExp(q.explicacion) + '</div>' : '<div style="opacity:.85">Este PDF no trae explicación para esta pregunta; puedes verla en el PDF original.</div>')) +
      (q.tieneImagen ? '<div style="margin-top:8px;font-size:12.5px">Incluye imagen en el PDF original.</div>' : '') + '</div>';
    if (hayAlt) h += bloqueAlternativas(q, resp.letra);
    if (q.correcta && r.modo === 'estudio') {
      const conf = (resp.conf || (c.resp[qid] && c.resp[qid].conf) || '');
      const rtRes = (typeof rutaTemaPorId === 'function') ? rutaTemaPorId(q.temaId || '') : '';
      h += '<div class="row" style="gap:6px;margin-top:8px;align-items:center"><span class="sub" style="margin:0">¿Qué tan seguro estabas?</span>' +
        '<button class="chip' + (conf === 'seguro' ? ' on' : '') + '" data-conf="seguro">' + ico('badge-check', 12) + ' Seguro</button>' +
        '<button class="chip' + (conf === 'dudo' ? ' on' : '') + '" data-conf="dudo">' + ico('help-circle', 12) + ' Dudé</button>' +
        '<button class="btn mini soft" data-flash-from="' + esc(qid) + '" title="Crear una flashcard con esta pregunta">' + ico('plus', 12) + ' Crear flashcard</button>' +
        (rtRes ? '<button class="btn mini soft" data-nav="' + esc(rtRes) + '">' + ico('book-open', 12) + ' Ver resumen del tema</button>' : '') +
        '<button class="btn mini ghost" data-ia="' + esc(qid) + '">' + ico('sparkles', 12) + ' Explicar con IA</button>' +
        '</div><div id="iaBox" hidden></div>';
    }
  }
  h += '<div class="q-note"><label style="font-size:11.5px;letter-spacing:.06em;text-transform:uppercase;color:var(--faint)">Mi nota</label>' +
    '<textarea id="qNota" placeholder="Apunta lo que necesites recordar de esta pregunta…">' + esc(c.notas[qid] || '') + '</textarea></div>';
  h += '<div class="q-nav">' +
    '<button class="btn soft" id="qPrev"' + (r.idx === 0 ? ' disabled' : '') + '>&larr; Anterior</button>' +
    '<button class="btn" id="qNext">' + (r.idx === total - 1 ? 'Ver resultados' : 'Siguiente') + ' &rarr;</button>' +
    (q.correcta ? '' : '<span class="sub" style="margin:0">Sin clave: no cuenta para el puntaje.</span>') + '</div></div></div>';
  h += '<div>' +
    '<div class="aside-card"><h4>Mapa de preguntas</h4><div class="qmap">';
  r.orden.forEach(function (id2, i) {
    const rr = r.resp[id2] || {}, ii = idx[id2];
    let cls = (i === r.idx ? ' cur' : '');
    if (mostrar && rr.letra && ii && ii.q.correcta) cls += (rr.letra === ii.q.correcta ? ' ok' : ' no');
    if (r.flags[id2]) cls += ' flag';
    const enBloque = !r.bloques || (i >= r.bloque * r.porBloque && i < (r.bloque + 1) * r.porBloque);
    h += enBloque ? '<button class="' + cls.trim() + '" data-go="' + i + '">' + (i + 1) + '</button>'
      : '<button class="' + cls.trim() + '" disabled style="opacity:.3" title="Otro bloque">' + (i + 1) + '</button>';
  });
  h += '</div></div>' +
    '<div class="aside-card"><h4>Resumen</h4><div style="font-size:13px;color:var(--muted);line-height:1.9">' +
    '<div>Respondidas: <b>' + hechas + '</b> / ' + total + '</div>' +
    '<div>Marcadas: <b>' + Object.keys(r.flags).filter(function (k) { return r.flags[k]; }).length + '</b></div>' +
    '<div>' + (r.modo === 'simulacro' ? 'Claves ocultas hasta entregar' : 'Corrección inmediata activada') + '</div></div></div>' +
    '' +
    '<div class="aside-card"><h4>Atajos</h4><div style="font-size:12.5px;color:var(--muted);line-height:2">' +
    '<span class="kbd">A</span>–<span class="kbd">E</span> o <span class="kbd">1</span>–<span class="kbd">5</span> responder · <span class="kbd">F</span> marcar<br>' +
    '<span class="kbd">T</span> tachar · <span class="kbd">&larr;</span><span class="kbd">&rarr;</span> navegar · <span class="kbd">Enter</span> siguiente</div></div>' +
    '</div></div>';
  $('#content').innerHTML = '<div class="wrap">' + h + '</div>';
  refreshIcons();
  bindCuestRun(r, qid, item);
}

function guardarNota(qid, valor) {
  const c = cuestProg();
  const el = $('#qNota');
  const v = String(valor !== undefined ? valor : (el ? el.value : '')).trim();
  if (v) c.notas[qid] = v; else delete c.notas[qid];
  save();
}
// «Reportar error en esta pregunta»: queda una cola local (PROG.cuest.reportes) para la bandeja de la administradora
function qReportar(qid, btn) {
  const c = cuestProg(), it = cuestIdxMap()[qid];
  const txt0 = window.prompt('¿Qué error tiene esta pregunta? (errata, clave, explicación, imagen…)', '');
  if (txt0 === null) return;
  const txt = String(txt0).trim();
  if (!txt) return;
  c.reportes = c.reportes || [];
  c.reportes.push({
    qid: qid, texto: txt, cid: (c.run && c.run.cid) || '',
    enunciado: it ? String(it.q.enunciado || '').slice(0, 140) : '',
    fecha: new Date().toISOString(), estado: 'pendiente'
  });
  save();
  try { if (typeof AuthBackend !== 'undefined' && AuthBackend.reporteAdd) AuthBackend.reporteAdd(c.reportes[c.reportes.length - 1]).catch(function () { }); } catch (e) { }
  if (btn) { btn.innerHTML = ico('check', 13) + ' Reportada'; btn.disabled = true; }
  if (typeof refreshIcons === 'function') refreshIcons();
}
function cuestFlag(qid) {
  const c = cuestProg(), r = c.run;
  if (!r) return;
  r.flags[qid] = !r.flags[qid];
  if (r.flags[qid]) { c.flags[qid] = Date.now(); if (typeof srsAnadirMarca === 'function') { const itf = cuestIdxMap()[qid]; if (itf) srsAnadirMarca(itf.q); } } else delete c.flags[qid];
  save(); renderCuestRun();
}
function cuestSiguiente() {
  const c = cuestProg(), r = c.run;
  if (!r) return;
  if (r.bloques && r.bloque < r.bloques - 1 && r.idx === (r.bloque + 1) * r.porBloque - 1 && typeof simIrAPausa === 'function') { simIrAPausa(false); return; }
  if (r.idx >= r.orden.length - 1) { cuestFinalizar(false); return; }
  r.idx++; save(); renderCuestRun();
}
function cuestResponder(letra) {
  const c = cuestProg(), r = c.run;
  if (!r) return;
  const qid = r.orden[r.idx];
  const idx = cuestIdxMap();
  const item = idx[qid];
  if (!item) return;
  const ya = r.resp[qid];
  if (ya && ya.letra && (r.verResp || r.modo === 'estudio')) return;
  const correcta = item.q.correcta;
  const ok = correcta ? (letra === correcta) : null;
  r.resp[qid] = { letra: letra, ok: ok, t: Date.now(), esp: item.q.especialidad };
  if (ok === true) {
    c.resp[qid] = { letra: letra, ok: true, t: Date.now(), esp: item.q.especialidad };
    if (c.err[qid]) c.err[qid] = { veces: 0, limpia: Date.now(), esp: item.q.especialidad };
  } else if (ok === false) {
    c.resp[qid] = { letra: letra, ok: false, t: Date.now(), esp: item.q.especialidad };
    const e = c.err[qid] || { veces: 0 };
    e.veces = (e.veces || 0) + 1; e.ultima = Date.now(); e.esp = item.q.especialidad; e.cid = item.c.id;
    c.err[qid] = e;
  } else {
    c.resp[qid] = { letra: letra, ok: null, t: Date.now(), esp: item.q.especialidad };
  }
  // analítica: tiempo por pregunta + tema/subárea (para cobertura, calor y tiempo medio)
  const msQ = Math.max(0, Math.min(3600000, Date.now() - (window._qStart || Date.now())));
  const temaQ = item.q.tema || item.q.subarea || item.q.temaId || '';
  if (r.resp[qid]) { r.resp[qid].ms = msQ; r.resp[qid].tema = temaQ; }
  if (c.resp[qid]) { c.resp[qid].ms = msQ; c.resp[qid].tema = temaQ; }
  marcarActividad(); save();
  if (typeof srsRegistrar === 'function') srsRegistrar(item.q, ok, null);
  if (r.modo === 'estudio') renderCuestRun();
  else {
    if (r.bloques && r.bloque < r.bloques - 1 && r.idx === (r.bloque + 1) * r.porBloque - 1 && typeof simIrAPausa === 'function') { simIrAPausa(false); return; }
    if (r.idx < r.orden.length - 1) r.idx++;
    save(); renderCuestRun();
  }
}
function bindCuestRun(r, qid, item) {
  const c = cuestProg();
  $$('[data-opt]').forEach(function (b) { b.onclick = function () { cuestResponder(b.getAttribute('data-opt')); }; });
  $$('[data-tach]').forEach(function (b) { b.onclick = function (e) {
    e.preventDefault(); e.stopPropagation();
    const l = b.getAttribute('data-tach');
    r.tach[qid] = r.tach[qid] || [];
    const i = r.tach[qid].indexOf(l);
    if (i >= 0) r.tach[qid].splice(i, 1); else r.tach[qid].push(l);
    c.tach[qid] = r.tach[qid];
    save(); renderCuestRun();
  }; });
  $$('[data-go]').forEach(function (b) { b.onclick = function () { r.idx = +b.getAttribute('data-go'); save(); renderCuestRun(); }; });
  $$('[data-clave]').forEach(function (b) { b.onclick = function () {
    const parts = (b.getAttribute('data-clave') || '').split('|');
    cuestDefinirClave(parts[0], parts[1] || null);
  }; });
  const fl = $('#qFlag'); if (fl) fl.onclick = function () { cuestFlag(qid); };
  const rp = $('#qReport'); if (rp) rp.onclick = function () { qReportar(qid, rp); };
  $$('[data-conf]').forEach(function (b) { b.onclick = function () {
    const cf = b.getAttribute('data-conf'), cc = cuestProg();
    if (r.resp[qid]) r.resp[qid].conf = cf;
    if (cc.resp[qid]) cc.resp[qid].conf = cf;
    save(); renderCuestRun();
  }; });
  const pr = $('#qPrev'); if (pr) pr.onclick = function () { if (r.idx > 0) { r.idx--; save(); renderCuestRun(); } };
  const nx = $('#qNext'); if (nx) nx.onclick = function () { guardarNota(qid); cuestSiguiente(); };
  const pa = $('#cuestPause'); if (pa) pa.onclick = function () { guardarNota(qid); cuestGuardarSalir(); };
  const fi = $('#cuestFin'); if (fi) fi.onclick = function () { guardarNota(qid); cuestFinalizar(false); };
  const nb = $('#qNota'); if (nb) nb.onblur = function () { guardarNota(qid, nb.value); };
  $$('[data-hl]').forEach(function (s) { s.onclick = function () { aplicarResaltado(qid, s.getAttribute('data-hl')); }; });
  const hc = $('#hlClear'); if (hc) hc.onclick = function () { cuestProg().resalt[qid] = []; save(); renderCuestRun(); };
  clearExamTimer();
  if (r.limite) {
    window._examTimer = setInterval(function () {
      if (state.view !== 'run') { clearExamTimer(); return; }
      const left = r.limite - Math.floor((Date.now() - r.ini) / 1000);
      const el = $('#cuestTimer');
      if (el) el.textContent = Math.max(0, Math.floor(left / 60)) + ':' + ('0' + Math.max(0, left % 60)).slice(-2);
      if (left <= 0) {
        clearExamTimer();
        if (r.bloques && r.bloque < r.bloques - 1 && typeof simIrAPausa === 'function') { simIrAPausa(true); return; }
        cuestFinalizar(true);
      }
    }, 1000);
  }
  if (window._cuestKey) document.removeEventListener('keydown', window._cuestKey);
  window._cuestKey = function (e) {
    if (state.view !== 'run') return;                 // solo dentro del motor
    const rr = cuestProg().run;
    if (!rr) return;
    const el = e.target;
    const tag = ((el && el.tagName) || '').toLowerCase();
    const editando = tag === 'textarea' || tag === 'input' || tag === 'select' || tag === 'option' ||
      (el && (el.isContentEditable || /button|^a$/i.test(tag) || el.getAttribute('role') === 'button'));
    if (editando) return;                             // nunca robar Enter al escribir ni a un botón enfocado
    const k = (e.key || '').toLowerCase();
    // Enter/espacio repetidos por mantener la tecla pulsada no deben disparar en cadena
    if ((k === 'enter' || k === ' ') && e.repeat) return;
    if (k >= 'a' && k <= 'e') { e.preventDefault(); cuestResponder(k); }
    else if (k >= '1' && k <= '5') { e.preventDefault(); cuestResponder('abcde'.charAt(k - 1)); }
    else if (k === 'arrowright' || k === 'enter') { e.preventDefault(); cuestSiguiente(); }
    else if (k === 'arrowleft') { e.preventDefault(); if (rr.idx > 0) { rr.idx--; save(); renderCuestRun(); } }
    else if (k === 'f') { e.preventDefault(); cuestFlag(rr.orden[rr.idx]); }
    else if (k === 't') {
      e.preventDefault();
      const qid2 = rr.orden[rr.idx], it2 = cuestIdxMap()[qid2];
      if (!it2) return;
      const usadas = rr.tach[qid2] || [];
      const libre = it2.q.alternativas.map(function (a) { return a.letra; }).filter(function (l) { return usadas.indexOf(l) < 0; })[0];
      if (libre) { rr.tach[qid2] = usadas.concat([libre]); save(); renderCuestRun(); }
    }
  };
  document.addEventListener('keydown', window._cuestKey);
}
// ── fin de sesión y ranking por especialidad ──
function cuestFinalizar(porTiempo) {
  const c = cuestProg(), r = c.run;
  if (!r) return;
  clearExamTimer();
  if (window._cuestKey) { document.removeEventListener('keydown', window._cuestKey); window._cuestKey = null; }
  const idx = cuestIdxMap();
  let ok = 0, total = 0, sinClave = 0;
  const esp = {};
  r.orden.forEach(function (qid) {
    const it = idx[qid]; if (!it) return;
    if (!it.q.correcta) { sinClave++; return; }
    const resp = r.resp[qid] || {};
    const e = it.q.especialidad || 'general';
    esp[e] = esp[e] || { ok: 0, n: 0 };
    esp[e].n++; total++;
    if (resp.letra === it.q.correcta) { ok++; esp[e].ok++; }
  });
  const pct = total ? Math.round(ok / total * 100) : 0;
  const cuest = cuestPorId(r.cid);
  const h = {
    id: 'h' + Date.now(), cid: r.cid,
    nombre: cuest ? cuest.nombre : (r.cid === '@simulacro' ? 'Simulacro oficial EUNACOM' : r.cid === '@amedida' ? 'Test a medida' : r.cid === '@errores' ? 'Banco de errores' : r.cid === '@marcadas' ? 'Preguntas marcadas' : 'Cuestionario por especialidad'),
    fecha: new Date().toISOString(), modo: r.modo, ok: ok, total: total, pct: pct,
    seg: Math.round((Date.now() - r.ini) / 1000), porTiempo: !!porTiempo, aprobado: pct >= 60,
    esp: esp, sinClave: sinClave, orden: r.orden, resp: r.resp,
  };
  c.hist.unshift(h);
  if (c.hist.length > 200) c.hist = c.hist.slice(0, 200);
  c.ultimo = h.id; c.run = null;
  marcarActividad(); save();
  navigate('res');
}
function cuestRanking(h) {
  const idx = cuestIdxMap(), rank = {};
  Object.keys(h.resp || {}).forEach(function (qid) {
    const it = idx[qid]; if (!it || !it.q.correcta) return;
    const e = it.q.especialidad || 'general';
    rank[e] = rank[e] || { ok: 0, n: 0 };
    rank[e].n++;
    if (h.resp[qid].letra === it.q.correcta) rank[e].ok++;
  });
  return Object.keys(rank).map(function (k) { return { esp: k, ok: rank[k].ok, n: rank[k].n, pct: Math.round(rank[k].ok / rank[k].n * 100) }; }).sort(function (a, b) { return a.pct - b.pct; });
}
function renderCuestResultado() {
  const c = cuestProg();
  const h = c.hist.filter(function (x) { return x.id === (state.cuestHistId || c.ultimo); })[0] || c.hist[0];
  if (!h) { $('#content').innerHTML = '<div class="wrap"><div class="empty">Aún no hay resultados.</div></div>'; return; }
  setCrumb('Resultados · ' + h.nombre);
  const idx = cuestIdxMap();
  const areas = cuestRanking(h);
  const mins = Math.floor(h.seg / 60), segs = h.seg % 60;
  let out = '<div class="score-hero"><div class="big">' + h.pct + '%</div>' +
    '<div class="lbl">' + h.ok + ' / ' + h.total + ' correctas' + (h.sinClave ? ' · ' + h.sinClave + ' sin clave' : '') + '</div>' +
    '<div class="row" style="justify-content:center;margin-top:12px">' +
    '<span class="pill ' + (h.aprobado ? 'ok' : 'peach') + '">' + (h.aprobado ? 'Aprobado (60% o más)' : 'Por reforzar (menos de 60%)') + '</span>' +
    '<span class="pill lav">' + (h.modo === 'simulacro' ? 'Simulacro' : 'Modo estudio') + '</span>' +
    '<span class="pill">' + mins + ' min ' + segs + ' s</span>' + (h.porTiempo ? '<span class="pill peach">tiempo agotado</span>' : '') + '</div>' +
    '<div class="row" style="justify-content:center;margin-top:14px">' +
    '<button class="btn" data-nav="' + (h.cid === '@simulacro' ? 'simulacro' : ('cuestcfg|' + esc(h.cid))) + '">' + ico('rotate-ccw', 14) + ' Reintentar</button>' +
    '<button class="btn soft" data-nav="cuestcfg|@errores">' + ico('target', 14) + ' Repasar solo mis errores</button>' +
    '<button class="btn ghost" data-nav="prog">' + ico('chart-line', 14) + ' Ver analítica</button>' +
    '<button class="btn ghost" data-nav="cuest">' + ico('clipboard-list', 14) + ' Más cuestionarios</button></div></div>';
  if (h.cid === '@simulacro' && typeof simResultadoHtml === 'function') out += simResultadoHtml(h);
  out += '<div class="card" style="margin-bottom:16px"><div class="h2" style="font-size:17px">' + ico('activity', 16) + ' Desempeño por especialidad</div>';
  areas.forEach(function (a) {
    const cls = a.pct < 60 ? 'crit' : a.pct <= 75 ? 'med' : 'bien';
    const tag = a.pct < 60 ? 'Área crítica' : a.pct <= 75 ? 'En proceso' : 'Dominada';
    out += '<div class="area-row"><span class="nm">' + esc(espNombre(a.esp)) + '</span>' +
      '<div class="area-bar"><i class="' + cls + '" style="width:' + a.pct + '%"></i></div>' +
      '<span class="pill ' + (a.pct < 60 ? 'peach' : a.pct <= 75 ? '' : 'ok') + '">' + a.pct + '% · ' + tag + '</span>' +
      '<button class="btn mini soft" data-nav="cuestcfg|@errores">Practicar errores</button></div>';
  });
  out += '</div>';
  out += '<div class="card"><div class="h2" style="font-size:17px">' + ico('list-checks', 16) + ' Revisión detallada</div>' +
    '<div style="overflow-x:auto"><table class="hist-table"><thead><tr><th>#</th><th>Pregunta</th><th>Tu resp.</th><th>Correcta</th><th></th></tr></thead><tbody>';
  h.orden.forEach(function (qid, i) {
    const it = idx[qid]; if (!it) return;
    const resp = h.resp[qid] || {};
    const ok = it.q.correcta ? (resp.letra === it.q.correcta) : null;
    out += '<tr><td>' + (i + 1) + '</td><td><div style="max-width:440px">' + esc(it.q.enunciado.slice(0, 115)) + (it.q.enunciado.length > 115 ? '…' : '') +
      '<div class="pillbar" style="margin-top:5px"><span class="pill lav">' + esc(espNombre(it.q.especialidad)) + '</span>' +
      (c.flags[qid] ? '<span class="pill peach">marcada</span>' : '') + '</div></div></td>' +
      '<td>' + (resp.letra ? esc(resp.letra.toUpperCase()) : '—') + '</td>' +
      '<td>' + (it.q.correcta ? esc(it.q.correcta.toUpperCase()) : 's/clave') + '</td>' +
      '<td>' + (ok === null ? '<span class="pill">n/c</span>' : ok ? '<span class="pill ok">correcta</span>' : '<span class="pill peach">error</span>') +
      ' <button class="btn mini ghost" data-revisar="' + esc(qid) + '">Ver</button></td></tr>';
  });
  out += '</tbody></table></div></div>';
  $('#content').innerHTML = '<div class="wrap">' + out + '</div>';
  refreshIcons();
  $$('[data-revisar]').forEach(function (b) { b.onclick = function () { cuestVerPregunta(b.getAttribute('data-revisar')); }; });
}
function cuestVerPregunta(qid) {
  const it = cuestIdxMap()[qid];
  if (!it) return;
  const c = cuestProg();
  const r = c.resp[qid] || {};
  let h = '<div class="row" style="margin-bottom:10px"><button class="btn soft" data-nav="res">&larr; Volver a resultados</button></div>';
  h += '<div class="q-card"><div class="q-head"><span class="q-num">' + esc(it.c.nombre) + '</span>' +
    '<span class="pill lav">' + esc(espNombre(it.q.especialidad)) + '</span>' +
    (c.flags[qid] ? '<span class="pill peach">marcada</span>' : '') + '</div>' +
    '<div class="q-stem">' + resaltar(qid, it.q.enunciado) + '</div><div style="margin-top:12px">';
  it.q.alternativas.forEach(function (a) {
    let cls = 'opt-main';
    if (a.letra === it.q.correcta) cls += ' good';
    else if (a.letra === r.letra) cls += ' bad';
    const e = explDe(it.q, a.letra);
    h += '<div class="opt-row"><div class="' + cls + '"><span class="let">' + esc(a.letra.toUpperCase()) + '</span><span class="txt">' + esc(a.texto) + '</span></div></div>' +
      (e ? '<div class="opt-exp ' + (a.letra === it.q.correcta ? 'good' : 'bad') + '">' + fmtExp(e) + '</div>' : '');
  });
  h += '</div>' + (cuestHayAlternativas(it.q)
    ? ''
    : (it.q.explicacion
      ? '<div class="q-exp"><h4>Explicación</h4><div>' + fmtExp(it.q.explicacion) + '</div></div>'
      : '<div class="q-exp"><h4>Sin explicación en el PDF</h4><div>Consulta el PDF original para revisar este tema.</div></div>'));
  if (c.notas[qid]) h += '<div class="q-note"><label style="font-size:11.5px;letter-spacing:.06em;text-transform:uppercase;color:var(--faint)">Mi nota</label><div class="card" style="margin-top:6px">' + esc(c.notas[qid]) + '</div></div>';
  h += '<div class="q-nav">' +
    '<button class="btn soft" id="revFlag">' + ico('flag', 14) + ' ' + (c.flags[qid] ? 'Quitar marca' : 'Marcar para repasar') + '</button>' +
    '<button class="btn soft" id="revErr">' + ico('target', 14) + ' ' + ((c.err[qid] || {}).veces ? 'Quitar del banco de errores' : 'Añadir al banco de errores') + '</button>' +
    '' +
    '</div></div>';
  $('#content').innerHTML = '<div class="wrap">' + h + '</div>';
  refreshIcons();
  const rf = $('#revFlag');
  if (rf) rf.onclick = function () { const cc = cuestProg(); if (cc.flags[qid]) delete cc.flags[qid]; else cc.flags[qid] = Date.now(); save(); cuestVerPregunta(qid); };
  const re2 = $('#revErr');
  if (re2) re2.onclick = function () {
    const cc = cuestProg();
    if ((cc.err[qid] || {}).veces) cc.err[qid] = { veces: 0 }; else cc.err[qid] = { veces: 1, manual: true, esp: it.q.especialidad, cid: it.c.id };
    save(); cuestVerPregunta(qid);
  };
}