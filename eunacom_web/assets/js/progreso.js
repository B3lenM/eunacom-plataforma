// ══════════════════════════════════════════════════════════════
// Mi Progreso y Analítica: puntuaciones, áreas de mejora, banco de errores, respaldo
// ══════════════════════════════════════════════════════════════
function progAgg() {
  // agrega respuestas y errores globales por especialidad
  const c = cuestProg();
  const porEsp = {};
  Object.keys(c.resp).forEach(function (qid) {
    const r = c.resp[qid] || {};
    const e = r.esp || 'general';
    porEsp[e] = porEsp[e] || { ok: 0, n: 0, mal: 0 };
    if (r.letra) { porEsp[e].n++; if (r.ok) porEsp[e].ok++; else if (r.ok === false) porEsp[e].mal++; }
  });
  const areas = Object.keys(porEsp).map(function (k) {
    const a = porEsp[k];
    return { esp: k, ok: a.ok, n: a.n, mal: a.mal, pct: a.n ? Math.round(a.ok / a.n * 100) : 0 };
  }).sort(function (x, y) { return x.pct - y.pct; });
  let respondidas = 0, ok = 0;
  Object.keys(c.resp).forEach(function (qid) { const r = c.resp[qid]; if (r.letra) { respondidas++; if (r.ok) ok++; } });
  return { areas: areas, respondidas: respondidas, ok: ok, pct: respondidas ? Math.round(ok / respondidas * 100) : 0 };
}
function progHoy() {
  const c = cuestProg();
  const hoy = hoyISO();
  return Object.keys(c.resp).filter(function (k) { return (c.resp[k].t || 0) >= new Date(hoy + 'T00:00:00').getTime(); }).length;
}
function progMejor(cid) {
  const c = cuestProg();
  const hs = c.hist.filter(function (h) { return h.cid === cid; });
  if (!hs.length) return null;
  return hs.reduce(function (a, b) { return (b.pct > a.pct ? b : a); });
}

// ══ Analítica extendida (Fase 1): subárea/tema, tiempo, cobertura, calibración, estimador ══
function wilsonPct(ok, n) {
  if (!n) return { pct: 0, low: 0, high: 0 };
  const z = 1.96, p = ok / n, den = 1 + z * z / n;
  const center = (p + z * z / (2 * n)) / den;
  const half = (z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))) / den;
  return { pct: Math.round(p * 100), low: Math.max(0, Math.round((center - half) * 100)), high: Math.min(100, Math.round((center + half) * 100)) };
}
function progAggExt() {
  const c = cuestProg();
  const idx = (typeof cuestIdxMap === 'function') ? cuestIdxMap() : {};
  const sub = {}, conf = { seguroOk: 0, seguroMal: 0, dudoOk: 0, dudoMal: 0 };
  let nMs = 0, sumMs = 0;
  Object.keys(c.resp).forEach(function (qid) {
    const r = c.resp[qid] || {}; if (!r.letra) return;
    const it = idx[qid];
    const tema = r.tema || (it && it.q ? (it.q.tema || it.q.subarea || it.q.temaId || '') : '');
    const k = tema ? ('t:' + tema) : ('e:' + (r.esp || 'general'));
    if (!sub[k]) sub[k] = { nombre: tema || espNombre(r.esp || 'general'), tipo: tema ? 'tema' : 'especialidad', ok: 0, n: 0 };
    sub[k].n++; if (r.ok === true) sub[k].ok++;
    if (r.conf === 'seguro') { if (r.ok === true) conf.seguroOk++; else if (r.ok === false) conf.seguroMal++; }
    else if (r.conf === 'dudo') { if (r.ok === true) conf.dudoOk++; else if (r.ok === false) conf.dudoMal++; }
    if (typeof r.ms === 'number' && r.ms > 0) { nMs++; sumMs += r.ms; }
  });
  const subareas = Object.keys(sub).map(function (k) { const o = sub[k]; o.pct = o.n ? Math.round(o.ok / o.n * 100) : 0; return o; })
    .sort(function (a, b) { return a.pct - b.pct || b.n - a.n; });
  return { subareas: subareas, conf: conf, msProm: nMs ? Math.round(sumMs / nMs) : null, nMs: nMs };
}
function progCobertura() {
  const c = cuestProg();
  const respondidas = Object.keys(c.resp).filter(function (k) { return c.resp[k] && c.resp[k].letra; }).length;
  let total = 0;
  try {
    const meta = cuestMeta(), bn = cuestBanco() || {};
    total = (meta.totalPreguntas || 0) + (bn.totalPreguntas || 0);
    if (!total && typeof cuestLista === 'function') cuestLista().forEach(function (x) { total += (x.nPreguntas || ((x.preguntas || []).length) || 0); });
  } catch (e) { }
  return { respondidas: respondidas, total: total, pct: total ? Math.round(respondidas / total * 100) : 0 };
}
function progEstimador() {
  const c = cuestProg();
  let ok = 0, n = 0;
  Object.keys(c.resp).forEach(function (k) { const r = c.resp[k]; if (r && r.letra && typeof r.ok === 'boolean') { n++; if (r.ok) ok++; } });
  if (!n) return null;
  const w = wilsonPct(ok, n);
  let ponderado = null, pesoCubierto = 0;
  try {
    if (typeof simCfg === 'function' && typeof simAreaDe === 'function') {
      const por = {};
      Object.keys(c.resp).forEach(function (k) {
        const r = c.resp[k]; if (!r || !r.letra || typeof r.ok !== 'boolean') return;
        const a = simAreaDe(r.esp || ''); if (!a) return;
        if (!por[a.id]) por[a.id] = { ok: 0, n: 0, peso: a.peso }; por[a.id].n++; if (r.ok) por[a.id].ok++;
      });
      let num = 0, den = 0;
      Object.keys(por).forEach(function (id) { const o = por[id]; if (o.n >= 5) { num += o.peso * (o.ok / o.n); den += o.peso; } });
      if (den > 0) { ponderado = Math.round(num / den * 100); pesoCubierto = Math.round(den * 100); }
    }
  } catch (e) { }
  return { n: n, ok: ok, pct: w.pct, low: w.low, high: w.high, margen: Math.max(w.pct - w.low, w.high - w.pct), ponderado: ponderado, pesoCubierto: pesoCubierto };
}
function renderProgreso(tab) {
  tab = tab || state.progTab || 'resumen';
  state.progTab = tab;
  setCrumb('Mi progreso y analítica');
  const c = cuestProg();
  const agg = progAgg();
  const m = cuestMeta();
  const meta = c.meta.diaria || 20;
  const hoy = progHoy();
  let h = '<div class="h2">' + ico('chart-line', 20) + ' Mi progreso y analítica</div>' +
    '<div class="sub">Puntuaciones, áreas de mejora, banco de errores y respaldo de tu avance.</div>';
  h += '<div class="chips" style="margin-bottom:16px">' +
    [['resumen', 'Resumen', 'gauge'], ['historial', 'Historial', 'list-checks'], ['areas', 'Áreas de mejora', 'activity'], ['analitica', 'Analítica', 'pie-chart'], ['plan', 'Plan', 'calendar'], ['logros', 'Logros', 'award'], ['banco', 'Banco de errores', 'target'], ['datos', 'Respaldo', 'database']]
      .map(function (t) { return '<button class="chip' + (tab === t[0] ? ' on' : '') + '" data-ptab="' + t[0] + '">' + ico(t[2], 13) + ' ' + t[1] + '</button>'; }).join('') +
    '<button class="btn mini soft" style="margin-left:auto" data-nav="cuest">' + ico('clipboard-list', 13) + ' Ir a cuestionarios</button></div>';
  if (tab === 'resumen') {
    const metaPct = Math.min(100, Math.round(hoy / meta * 100));
    h += '<div class="cuest-hero">' +
      '<div class="kpi"><b>' + rachaDias() + '</b><span>días de racha</span></div>' +
      '<div class="kpi"><b>' + agg.respondidas.toLocaleString('es-CL') + '</b><span>preguntas respondidas</span></div>' +
      '<div class="kpi"><b>' + agg.pct + '%</b><span>acierto global</span></div>' +
      '<div class="kpi"><b>' + c.hist.length + '</b><span>cuestionarios rendidos</span></div>' +
      '<div class="kpi"><b>' + Object.keys(c.flags).length + '</b><span>marcadas para repasar</span></div>' +
      '<div class="kpi"><b>' + agg.areas.filter(function (a) { return a.pct < 60 && a.n >= 3; }).length + '</b><span>áreas críticas</span></div>' +
      '<div class="kpi"><b>' + tgStats().vistos + '/' + tgStats().total + '</b><span>aportes del canal</span></div>' +
      '</div>';
    h += '<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr))">';
    h += '<div class="card"><h3>' + ico('target', 16) + ' Meta diaria</h3>' +
      '<p class="sub" style="margin:8px 0">Hoy: <b>' + hoy + '</b> de <b>' + meta + '</b> preguntas</p>' +
      '<div class="progress" style="height:10px"><i style="width:' + metaPct + '%"></i></div>' +
      '<div class="row" style="margin-top:12px"><label style="font-size:13.5px">Meta: <input id="metaDia" type="number" min="5" max="300" value="' + meta + '" style="width:90px;padding:7px 10px;border-radius:10px;border:1px solid var(--line)"></label>' +
      '<button class="btn mini" id="metaGo">Guardar</button>' + (hoy >= meta ? '<span class="pill ok">¡Meta cumplida!</span>' : '<span class="pill">Faltan ' + (meta - hoy) + '</span>') + '</div></div>';
    h += '<div class="card"><h3>' + ico('flame', 16) + ' Constancia (14 días)</h3><div id="chartRacha" style="margin-top:8px"><canvas class="chart" id="cvRacha" height="150"></canvas></div></div>';
    h += '<div class="card"><h3>' + ico('pie-chart', 16) + ' Distribución de respuestas</h3><div id="chartDonut" style="margin-top:8px"><canvas class="chart" id="cvDonut" height="180"></canvas></div></div>';
    h += '<div class="card"><h3>' + ico('trending-down', 16) + ' Tus 5 áreas más débiles</h3>';
    agg.areas.slice(0, 5).forEach(function (a) {
      const cls = a.pct < 60 ? 'crit' : a.pct <= 75 ? 'med' : 'bien';
      h += '<div class="area-row"><span class="nm">' + esc(espNombre(a.esp)) + '</span><div class="area-bar"><i class="' + cls + '" style="width:' + a.pct + '%"></i></div><span class="pill">' + a.pct + '%</span>' +
        '<button class="btn mini soft" data-nav="cuestcfg|@errores">Practicar</button></div>';
    });
    if (!agg.areas.length) h += '<p class="sub">Aún no hay datos: responde tu primer cuestionario.</p>';
    h += '</div></div>';
  }
  if (tab === 'historial') {
    h += '<div class="card"><div class="h2" style="font-size:17px">' + ico('list-checks', 16) + ' Historial de cuestionarios</div>';
    if (!c.hist.length) h += '<div class="empty">Todavía no has rendido ningún cuestionario.</div>';
    else {
      h += '<div style="overflow-x:auto"><table class="hist-table"><thead><tr><th>Cuestionario</th><th>Fecha</th><th>Modo</th><th>Puntaje</th><th>%</th><th>Tiempo</th><th>Estado</th><th>Mejor</th><th></th></tr></thead><tbody>';
      c.hist.forEach(function (x) {
        const mejor = progMejor(x.cid);
        const f = new Date(x.fecha);
        const fecha = f.toLocaleDateString('es-CL') + ' ' + f.toLocaleTimeString('es-CL').slice(0, 5);
        h += '<tr><td><b>' + esc(x.nombre) + '</b></td><td>' + fecha + '</td>' +
          '<td><span class="pill ' + (x.modo === 'simulacro' ? 'peach' : 'lav') + '">' + (x.modo === 'simulacro' ? 'Simulacro' : 'Estudio') + '</span></td>' +
          '<td>' + x.ok + ' / ' + x.total + '</td><td><b>' + x.pct + '%</b></td>' +
          '<td>' + Math.floor(x.seg / 60) + ' min ' + (x.seg % 60) + ' s</td>' +
          '<td><span class="pill ' + (x.aprobado ? 'ok' : 'peach') + '">' + (x.aprobado ? 'Aprobado' : 'Por reforzar') + '</span></td>' +
          '<td>' + (mejor ? mejor.pct + '%' : '—') + '</td>' +
          '<td class="row" style="gap:6px"><button class="btn mini ghost" data-ver="' + esc(x.id) + '">Revisión</button>' +
          '<button class="btn mini soft" data-nav="cuestcfg|' + esc(x.cid) + '">Reintentar</button>' +
          '<button class="btn mini soft" data-nav="cuestcfg|@errores">Errores</button></td></tr>';
      });
      h += '</tbody></table></div>';
    }
    h += '</div>';
  }
  if (tab === 'areas') {
    h += '<div class="card" style="margin-bottom:16px"><div class="h2" style="font-size:17px">' + ico('activity', 16) + ' Dominio por especialidad</div>' +
      '<p class="sub">Ordenado de menor a mayor rendimiento. <span class="pill peach">menos de 60% área crítica</span> <span class="pill">60–75% en proceso</span> <span class="pill ok">más de 75% dominada</span></p>';
    if (!agg.areas.length) h += '<div class="empty">Responde preguntas para ver tu diagnóstico.</div>';
    agg.areas.forEach(function (a) {
      const cls = a.pct < 60 ? 'crit' : a.pct <= 75 ? 'med' : 'bien';
      const tag = a.pct < 60 ? 'Área crítica' : a.pct <= 75 ? 'En proceso' : 'Dominada';
      h += '<div class="area-row"><span class="nm">' + esc(espNombre(a.esp)) + '</span>' +
        '<div class="area-bar"><i class="' + cls + '" style="width:' + a.pct + '%"></i></div>' +
        '<span class="pill ' + (a.pct < 60 ? 'peach' : a.pct <= 75 ? '' : 'ok') + '">' + a.pct + '% · ' + tag + '</span>' +
        '<span class="pill">' + a.ok + '/' + a.n + '</span>' +
        '<button class="btn mini soft" data-nav="cuestcfg|@errores">Practicar mis errores</button>' +
        '<button class="btn mini ghost" data-nav="sec|' + esc(a.esp) + '">Ir al estudio</button></div>';
    });
    h += '</div>' +
      '<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(320px,1fr))">' +
      '<div class="card"><h3>' + ico('bar-chart-3', 16) + ' Rendimiento por especialidad</h3><canvas class="chart" id="cvBarras" height="260"></canvas></div>' +
      '<div class="card"><h3>' + ico('radar', 16) + ' Perfil de dominio</h3><canvas class="chart" id="cvRadar" height="260"></canvas></div></div>';
  }
  if (tab === 'analitica') {
    const ex = progAggExt(), cob = progCobertura(), est = progEstimador();
    h += '<div class="cuest-hero">' +
      '<div class="kpi"><b>' + (est ? est.pct + '%' : '—') + '</b><span>estimación orientativa</span></div>' +
      (est ? '<div class="kpi"><b>±' + est.margen + '</b><span>margen IC 95% (' + est.low + '–' + est.high + '%)</span></div>' : '') +
      '<div class="kpi"><b>' + (ex.msProm != null ? (ex.msProm / 1000).toFixed(1) + ' s' : '—') + '</b><span>tiempo medio / pregunta</span></div>' +
      '<div class="kpi"><b>' + cob.pct + '%</b><span>cobertura del banco</span></div>' +
      '<div class="kpi"><b>' + cob.respondidas.toLocaleString('es-CL') + ' / ' + cob.total.toLocaleString('es-CL') + '</b><span>preguntas vistas</span></div></div>';
    h += '<div class="card" style="margin-bottom:16px"><h3>' + ico('info', 16) + ' Estimador de puntaje <span class="pill">orientativo</span></h3>' +
      (est ? '<p class="sub" style="margin:8px 0 0">' + est.ok + ' aciertos en ' + est.n + ' respuestas con clave: <b>' + est.pct + '%</b> (IC 95%: ' + est.low + '% – ' + est.high + '%).' +
        (est.ponderado != null ? ' Ponderado por los pesos oficiales (cubre ' + est.pesoCubierto + '% del examen): <b>' + est.ponderado + '%</b>.' : '') + '</p>'
        : '<p class="sub">Responde preguntas con clave para ver una estimación.</p>') +
      '<p class="sub" style="margin:6px 0 0">Es una referencia estadística de tus respuestas; no predice el resultado oficial del EUNACOM-ST.</p>' +
      '<div class="progress" style="height:8px;margin-top:10px"><i style="width:' + cob.pct + '%"></i></div>' +
      '<div class="sub" style="margin:6px 0 0">Cobertura del banco: ' + cob.respondidas + ' de ' + cob.total + ' preguntas (' + cob.pct + '%).</div></div>';
    const cf = ex.conf, totC = cf.seguroOk + cf.seguroMal + cf.dudoOk + cf.dudoMal;
    h += '<div class="card" style="margin-bottom:16px"><h3>' + ico('brain', 16) + ' Calibración de confianza</h3>';
    if (!totC) h += '<p class="sub" style="margin:8px 0 0">Aún no hay respuestas con «¿Seguro? / Dudé». Responde en Modo estudio y marca tu confianza para ver si coincide con tus aciertos.</p>';
    else {
      const pctC = function (v) { return totC ? Math.round(v / totC * 100) : 0; };
      [['Acertó seguro', cf.seguroOk, 'ok', 'bien'], ['Acertó dudando', cf.dudoOk, 'lav', 'bien'],
       ['Falló seguro (exceso de confianza)', cf.seguroMal, 'peach', 'crit'], ['Falló dudando', cf.dudoMal, '', 'med']].forEach(function (r2) {
        h += '<div class="area-row"><span class="nm">' + r2[0] + '</span><div class="area-bar"><i class="' + r2[3] + '" style="width:' + pctC(r2[1]) + '%"></i></div>' +
          '<span class="pill ' + r2[2] + '">' + r2[1] + ' · ' + pctC(r2[1]) + '%</span></div>';
      });
    }
    h += '</div>';
    h += '<div class="card"><div class="h2" style="font-size:17px">' + ico('flame', 16) + ' Mapa de calor: temas y subáreas más débiles</div>';
    if (!ex.subareas.length) h += '<div class="empty">Sin datos por tema todavía.</div>';
    else {
      h += '<p class="sub">Ordenado de menor a mayor rendimiento.</p>';
      ex.subareas.slice(0, 20).forEach(function (a) {
        const cls = a.pct < 60 ? 'crit' : a.pct <= 75 ? 'med' : 'bien';
        h += '<div class="area-row"><span class="nm">' + esc(a.nombre) + '</span><div class="area-bar"><i class="' + cls + '" style="width:' + a.pct + '%"></i></div>' +
          '<span class="pill ' + (a.pct < 60 ? 'peach' : a.pct <= 75 ? '' : 'ok') + '">' + a.pct + '%</span><span class="pill">' + a.ok + '/' + a.n + '</span>' +
          '<button class="btn mini soft" data-nav="cuestcfg|@errores">Practicar errores</button></div>';
      });
    }
    h += '</div>';
  }
  if (tab === 'banco') {
    const errIds = Object.keys(c.err).filter(function (k) { return (c.err[k] || {}).veces > 0; });
    const marcadas = Object.keys(c.flags).filter(function (k) { return c.flags[k]; });
    const idx = cuestIdxMap();
    const fLibro = state.libroQ || '';
    const libro = (typeof libroErroresLista === 'function') ? libroErroresLista(fLibro) : [];
    h += '<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(320px,1fr))">';
    h += '<div class="card"><h3>' + ico('target', 16) + ' Libro de errores (' + errIds.length + ')</h3>' +
      '<p class="sub">Se alimenta solo con lo que fallaste; al acertarla en un repaso posterior se limpia automáticamente.</p>' +
      '<div class="row" style="margin-bottom:10px">' +
      (errIds.length ? '<button class="btn" data-nav="cuestcfg|@errores">Practicar los ' + errIds.length + '</button>' +
        '<button class="btn mini soft" id="libroPdf">' + ico('file-text', 13) + ' Exportar libro de errores (PDF)</button>' +
        '<button class="btn mini soft" id="errClean">Marcar todos como repasados</button>' : '<span class="pill ok">Sin errores pendientes</span>') + '</div>' +
      (errIds.length ? '<div class="row" style="margin-bottom:8px"><input id="libroQ" type="search" aria-label="Filtrar errores" placeholder="Filtrar por texto, especialidad o tema…" value="' + esc(fLibro) + '" style="flex:1;min-width:180px;padding:8px 11px;border-radius:999px;border:1px solid var(--line);background:var(--panel);color:var(--txt);font-size:13px"><span class="pill">' + libro.length + ' / ' + errIds.length + '</span></div>' : '');
    if (errIds.length) {
      libro.slice(0, 40).forEach(function (x) {
        var q3 = x.it.q;
        h += '<div class="area-row"><span class="nm" style="font-weight:500;font-size:13px">' + esc(String(q3.enunciado || '').slice(0, 82)) + '…</span>' +
          '<span class="pill peach">' + x.veces + ' fallo(s)</span>' +
          '<span class="pill lav">' + esc(espNombre(q3.especialidad)) + '</span>' +
          (x.nota ? '<span class="pill">' + ico('notebook-pen', 11) + ' nota</span>' : '') +
          '<button class="btn mini ghost" data-revisar="' + esc(x.qid) + '">Ver</button></div>';
      });
      if (!libro.length) h += '<p class="sub" style="margin:8px 0 0">Ningún error coincide con «' + esc(fLibro) + '».</p>';
      if (libro.length > 40) h += '<p class="sub" style="margin:8px 0 0">Mostrando 40 de ' + libro.length + ' (el PDF incluye todos).</p>';
    }
    h += '</div>';
    h += '<div class="card"><h3>' + ico('flag', 16) + ' Preguntas marcadas (' + marcadas.length + ')</h3>' +
      '<p class="sub">Marca con <span class="kbd">F</span> durante la práctica para volver a ellas.</p>' +
      '<div class="row" style="margin-bottom:10px">' + (marcadas.length ? '<button class="btn" data-nav="cuestcfg|@marcadas">Practicar las ' + marcadas.length + '</button>' : '<span class="pill">Ninguna marcada</span>') + '</div>';
    marcadas.slice(0, 12).forEach(function (qid) {
      const it = idx[qid]; if (!it) return;
      h += '<div class="area-row"><span class="nm" style="font-weight:500;font-size:13px">' + esc(it.q.enunciado.slice(0, 82)) + '…</span>' +
        '<span class="pill lav">' + esc(espNombre(it.q.especialidad)) + '</span>' +
        '<button class="btn mini ghost" data-revisar="' + esc(qid) + '">Ver</button></div>';
    });
    h += '</div></div>';
    h += '<div class="card" style="margin-top:16px"><h3>' + ico('notebook-pen', 16) + ' Mis notas de estudio (' + Object.keys(c.notas).length + ')</h3>';
    const nk = Object.keys(c.notas);
    if (!nk.length) h += '<p class="sub">Aún no escribes notas por pregunta.</p>';
    nk.slice(0, 20).forEach(function (qid) {
      const it = idx[qid];
      h += '<div class="area-row"><span class="nm" style="font-weight:500;font-size:13px">' + esc((it ? it.q.enunciado.slice(0, 68) : qid) + '…') + '</span>' +
        '<span class="pill lav">' + esc(c.notas[qid].slice(0, 70)) + '</span></div>';
    });
    h += '</div>';
  }
  if (tab === 'datos') {
    const bytes = JSON.stringify(PROG).length;
    h += (typeof syncCardHtml === 'function' ? syncCardHtml() : '');
    h += '<div class="card" style="margin-bottom:16px"><h3>' + ico('shield-check', 16) + ' Privacidad y tus datos</h3>' +
      '<p class="sub">Qué guardamos: tu progreso de estudio en este navegador (<code>localStorage</code>) y una copia en tu cuenta de <b>Firestore</b> (<code>progreso/{uid}</code>) para sincronizar entre dispositivos. No vendemos ni compartimos datos; el contenido de estudio no es público (requiere sesión). Puedes exportar o borrar todo en cualquier momento.</p>' +
      '<div class="row" style="gap:8px"><button class="btn mini soft" id="rstMios">' + ico('trash-2', 13) + ' Borrar mis datos y cerrar sesión</button></div>' +
      '<p class="sub" style="margin:8px 0 0">Borra tu progreso local y tu copia en Firestore, y cierra la sesión.</p></div>';
    h += '<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr))">' +
      '<div class="card"><h3>' + ico('download', 16) + ' Respaldo portátil</h3>' +
      '<p class="sub">Exporta todo tu progreso (cuestionarios, notas, marcadas, errores, videos vistos, PDFs leídos) a un archivo <b>.json</b> y restáuralo en otro navegador o computador.</p>' +
      '<div class="row"><button class="btn" id="expAll">' + ico('download', 14) + ' Exportar mi progreso (.json)</button>' +
      '<label class="btn soft" style="cursor:pointer">' + ico('upload', 14) + ' Importar respaldo (.json)<input id="impFile" type="file" accept="application/json,.json" style="display:none"></label></div>' +
      '<p class="sub" style="margin-top:10px">Tamaño actual del progreso: <b>' + (bytes / 1024).toFixed(1) + ' KB</b></p></div>' +
      '<div class="card"><h3>' + ico('shield-alert', 16) + ' Reiniciar estadísticas</h3>' +
      '<p class="sub">Borra puntajes, historial, banco de errores y notas. También puedes reiniciar todo el avance de la plataforma.</p>' +
      '<div class="row"><button class="btn soft" id="rstCuest">' + ico('rotate-ccw', 14) + ' Reiniciar solo cuestionarios</button>' +
      '<button class="btn soft" id="rstAll">' + ico('trash-2', 14) + ' Reiniciar todo</button></div></div>' +
      '<div class="card"><h3>' + ico('info', 16) + ' Resumen del progreso</h3><table class="t">' +
      '<tr><td>Preguntas respondidas</td><td><b>' + agg.respondidas + '</b></td></tr>' +
      '<tr><td>Acierto global</td><td><b>' + agg.pct + '%</b></td></tr>' +
      '<tr><td>Cuestionarios rendidos</td><td><b>' + c.hist.length + '</b></td></tr>' +
      '<tr><td>Errores en banco</td><td><b>' + Object.keys(c.err).filter(function (k) { return (c.err[k] || {}).veces > 0; }).length + '</b></td></tr>' +
      '<tr><td>Notas guardadas</td><td><b>' + Object.keys(c.notas).length + '</b></td></tr>' +
      '<tr><td>Videos vistos</td><td><b>' + Object.keys(PROG.videos || {}).length + '</b></td></tr>' +
      '<tr><td>PDFs leídos</td><td><b>' + Object.keys(PROG.pdfRead || {}).length + '</b></td></tr>' +
      '<tr><td>Aportes de Telegram revisados</td><td><b>' + tgStats().vistos + ' / ' + tgStats().total + '</b></td></tr>' +
      '</table></div></div>';
  }
  if (tab === 'plan' && typeof planHtml === 'function') h += planHtml();
  if (tab === 'logros' && typeof logrosHtml === 'function') h += logrosHtml();
  $('#content').innerHTML = '<div class="wrap">' + h + '</div>';
  refreshIcons();
  $$('[data-ptab]').forEach(function (b) { b.onclick = function () { renderProgreso(b.getAttribute('data-ptab')); }; });
  $$('[data-ver]').forEach(function (b) { b.onclick = function () { state.cuestHistId = b.getAttribute('data-ver'); navigate('res'); }; });
  $$('[data-revisar]').forEach(function (b) { b.onclick = function () { cuestVerPregunta(b.getAttribute('data-revisar')); }; });
  const mg = $('#metaGo');
  if (mg) mg.onclick = function () { const v = +($('#metaDia') || {}).value || 20; cuestProg().meta.diaria = v; save(); renderProgreso('resumen'); };
  const lq = $('#libroQ');
  if (lq) {
    let lt = null;
    lq.oninput = function () {
      state.libroQ = lq.value;
      clearTimeout(lt);
      lt = setTimeout(function () {
        renderProgreso('banco');
        setTimeout(function () { var i2 = document.getElementById('libroQ'); if (i2) { i2.focus(); try { i2.setSelectionRange(i2.value.length, i2.value.length); } catch (e) { } } }, 0);
      }, 300);
    };
  }
  const lp = $('#libroPdf');
  if (lp) lp.onclick = function () { if (typeof libroErroresImprimir === 'function') libroErroresImprimir(); };
  const rm = $('#rstMios');
  if (rm) rm.onclick = function () {
    if (!confirm('¿Borrar TODO tu progreso (local y en tu cuenta) y cerrar sesión? No se puede deshacer.')) return;
    if (typeof window.borrarMisDatos === 'function') window.borrarMisDatos();
  };
  const ec = $('#errClean');
  if (ec) ec.onclick = function () { const cc = cuestProg(); Object.keys(cc.err).forEach(function (k) { cc.err[k] = { veces: 0 }; }); save(); renderProgreso('banco'); };
  const ex = $('#expAll'); if (ex) ex.onclick = function () { exportarProgreso(); };
  const im = $('#impFile'); if (im) im.onchange = function (e) { importarProgreso(e.target.files[0]); };
  const rc = $('#rstCuest');
  if (rc) rc.onclick = function () {
    if (confirm('¿Borrar historial, errores, notas y marcadas de cuestionarios? No se puede deshacer.')) {
      PROG.cuest = { hist: [], resp: {}, flags: {}, tach: {}, notas: {}, err: {}, resalt: {}, racha: {}, run: null, meta: { diaria: 20 } };
      save(); renderProgreso('datos');
    }
  };
  const ra = $('#rstAll');
  if (ra) ra.onclick = function () {
    if (confirm('¿Reiniciar TODO el progreso (cuestionarios, videos, libro, exámenes)? No se puede deshacer.')) {
      PROG = { seen: {}, fav: {}, quiz: {}, exams: {}, fc: {}, rec: {}, videos: {}, hecho: {}, pdf: {}, pdfRead: {}, tema: {}, tg: {} };
      save(); renderProgreso('datos');
    }
  };
  dibujarGraficos(tab);
}

// ── respaldo portátil ──
function exportarProgreso() {
  const payload = {
    app: 'eunacom-web', version: 1, exportado: new Date().toISOString(),
    progreso: PROG,
  };
  const blob = new Blob([JSON.stringify(payload, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'eunacom-progreso-' + hoyISO() + '.json';
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(function () { URL.revokeObjectURL(a.href); }, 3000);
}
function importarProgreso(file) {
  if (!file) return;
  const rd = new FileReader();
  rd.onload = function () {
    try {
      const data = JSON.parse(rd.result);
      const p = data && (data.progreso || data);
      if (!p || typeof p !== 'object') throw new Error('formato inválido');
      if (!confirm('Se reemplazará el progreso actual por el del respaldo (' + Object.keys(p.cuest && p.cuest.hist || []).length + ' cuestionarios). ¿Continuar?')) return;
      PROG = p;
      ['seen', 'fav', 'quiz', 'exams', 'fc', 'rec', 'videos', 'hecho', 'pdf', 'pdfRead', 'tema'].forEach(function (k) { if (!PROG[k]) PROG[k] = {}; });
      save();
      alert('Respaldo importado correctamente.');
      renderProgreso('datos');
    } catch (e) {
      alert('No se pudo importar el archivo: ' + e.message);
    }
  };
  rd.readAsText(file);
}
// ── gráficos (Chart.js, paleta pastel) ──
function pastel(i) {
  const pal = ['#E598B2', '#C3A8E0', '#F0B48C', '#9FD3B8', '#F2A8B8', '#A8C8E8', '#E0CFA8', '#B8A8E0'];
  return pal[i % pal.length];
}
function dibujarGraficos(tab) {
  if (typeof Chart === 'undefined') return;
  const agg = progAgg();
  const c = cuestProg();
  const grid = { color: 'rgba(120,72,92,.08)' }, ticks = { color: '#6E5A65', font: { size: 11 } };
  if (tab === 'resumen') {
    const cv = document.getElementById('cvRacha');
    if (cv) {
      const dias = [], vals = [];
      for (let i = 13; i >= 0; i--) {
        const d = new Date(); d.setDate(d.getDate() - i);
        const iso = d.toISOString().slice(0, 10);
        dias.push(d.toLocaleDateString('es-CL', { day: '2-digit', month: '2-digit' }));
        vals.push(c.racha[iso] || 0);
      }
      new Chart(cv, { type: 'bar', data: { labels: dias, datasets: [{ label: 'Preguntas respondidas', data: vals, backgroundColor: '#E598B2', borderRadius: 6, maxBarThickness: 22 }] },
        options: { plugins: { legend: { display: false } }, scales: { x: { grid: { display: false }, ticks: ticks }, y: { beginAtZero: true, grid: grid, ticks: ticks } } } });
    }
    const dv = document.getElementById('cvDonut');
    if (dv) {
      const top = agg.areas.slice().sort(function (a, b) { return b.n - a.n; }).slice(0, 6);
      new Chart(dv, { type: 'doughnut', data: { labels: top.map(function (a) { return espNombre(a.esp); }),
        datasets: [{ data: top.map(function (a) { return a.n; }), backgroundColor: top.map(function (_, i) { return pastel(i); }), borderColor: '#fff', borderWidth: 2 }] },
        options: { plugins: { legend: { position: 'bottom', labels: { color: '#6E5A65', font: { size: 11 }, boxWidth: 12 } } }, cutout: '58%' } });
    }
  }
  if (tab === 'areas') {
    const bv = document.getElementById('cvBarras');
    if (bv) {
      const a = agg.areas.slice(0, 12);
      new Chart(bv, { type: 'bar', data: { labels: a.map(function (x) { return espNombre(x.esp); }),
        datasets: [{ label: '% de acierto', data: a.map(function (x) { return x.pct; }),
          backgroundColor: a.map(function (x) { return x.pct < 60 ? '#E88AA6' : x.pct <= 75 ? '#E9B57F' : '#8FC7A8'; }), borderRadius: 8, maxBarThickness: 24 }] },
        options: { indexAxis: 'y', plugins: { legend: { display: false }, tooltip: { callbacks: {} } }, scales: { x: { beginAtZero: true, max: 100, grid: grid, ticks: ticks }, y: { grid: { display: false }, ticks: ticks } } } });
    }
    const rv = document.getElementById('cvRadar');
    if (rv) {
      const a = agg.areas.slice(0, 9);
      new Chart(rv, { type: 'radar', data: { labels: a.map(function (x) { return espNombre(x.esp); }),
        datasets: [{ label: 'Dominio', data: a.map(function (x) { return x.pct; }), backgroundColor: 'rgba(229,152,178,.28)', borderColor: '#E598B2', pointBackgroundColor: '#D47A99', borderWidth: 2 }] },
        options: { plugins: { legend: { display: false } }, scales: { r: { beginAtZero: true, max: 100, grid: { color: 'rgba(120,72,92,.12)' }, angleLines: { color: 'rgba(120,72,92,.12)' }, pointLabels: { color: '#6E5A65', font: { size: 10 } }, ticks: { display: false } } } } });
    }
  }
}