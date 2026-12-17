// Vista unificada del tema: Video | Libro (PDF) | Apuntes (+ split)
function openTema(si, ci, ti, view) {
  var sec = (DATA.secciones || [])[si]; if (!sec) return;
  var cap = sec.capitulos[ci]; if (!cap) return;
  var t = cap.temas[ti]; if (!t) return;
  state.view = 'tema'; state.tema = { si: si, ci: ci, ti: ti }; state.ci = ci; state.ti = ti;
  var key = temaKey(sec, cap, t);
  var p = PROG.tema[key] || {};
  if (!view) view = state.temaView || ((t.videos || []).length ? 'video' : (t.pdf ? 'libro' : 'apuntes'));
  state.temaView = view;
  setCrumb('Estudio · ' + sec.nombre + ' › ' + cap.nombre + ' › ' + t.titulo);
  // el índice de práctica se carga bajo demanda (una vez) y re-renderiza con el tab disponible
  if (typeof loadPracticaIndex === 'function' && !PRACT_INDEX) {
    loadPracticaIndex().then(function () { if (state.view === 'tema') openTema(si, ci, ti, view); });
  }
  var hayPractica = (typeof practItem === 'function') && !!practItem(t.id);
  var tabs = [['video', 'play-circle', 'Video'], ['libro', 'file-text', 'Libro (PDF)'], ['apuntes', 'notebook-pen', 'Apuntes']];
  if (hayPractica) tabs.splice(1, 0, ['practica', 'clipboard-list', 'Práctica (' + (practItem(t.id).nPreguntas || 20) + ')']);
  if (window.innerWidth >= 1100 && t.pdf && (t.videos || []).length) tabs.push(['split', 'columns-2', 'Split']);
  var tabsHtml = tabs.map(function (x) {
    return '<button class="tab2' + (view === x[0] ? ' on' : '') + '" data-tv="' + x[0] + '">' + ico(x[1], 15) + ' ' + x[2] + '</button>';
  }).join('');
  var h = '<div class="row" style="margin-bottom:10px"><button class="btn soft" data-nav="sec|' + si + '">&larr; ' + esc(cap.nombre) + '</button>' +
    '<div class="row" style="margin-left:auto;gap:4px">' + tabsHtml + '</div></div>';
  h += '<div class="h2" style="font-size:22px">' + esc(t.titulo) + '</div>' +
    '<div class="meta" style="display:flex;gap:8px;flex-wrap:wrap;margin:4px 0 12px">' +
    (t.code ? '<span class="badge">' + esc(t.code) + '</span>' : '') +
    '<span class="badge soft">' + esc(sec.nombre) + ' · ' + esc(cap.nombre) + '</span>' +
    '<button class="badge ' + (p.leido ? 'ok' : 'soft') + '" data-temaDone="' + esc(key) + '" style="cursor:pointer">' + (p.leido ? '✓ Tema completo' : 'Marcar tema completo') + '</button>' +
    (typeof cuestTieneDe === 'function' && cuestTieneDe(sec.id) ? '<button class="btn mini" data-nav="cuestcfg|@sec-' + sec.id + '" style="margin-left:6px">' + ico('clipboard-list', 13) + ' Practicar cuestionarios de ' + esc(sec.nombre) + '</button>' : '') +
    '<button class="badge ' + (p.fav ? 'warn' : 'soft') + '" data-favTema="' + esc(key) + '" style="cursor:pointer">' + (p.fav ? '★ Favorito' : '☆ Favorito') + '</button></div>';

  function panelVideo(cls) {
    var out = '<div class="' + cls + '" id="temaVideo">';
    if (!(t.videos || []).length) {
      out += '<div class="empty" style="padding:22px">Sin video para este tema (ver "General" en la sección).</div>';
      if (typeof dmPptDeTema === 'function') out += dmPptDeTema(t.id);      // PPT del tema cuando no hay vídeo
    } else (t.videos || []).forEach(function (v) {
      out += (t.videos.length > 1 ? '<div class="badge soft" style="margin:8px 0 4px">' + esc(v.titulo) + '</div>' : '') + videoEmbed(v);
      if (typeof dmPptDeVideo === 'function') out += dmPptDeVideo(v.id);   // PPT de apoyo DEBAJO del vídeo
    });
    var tgT = (typeof tgPorTema === 'function') ? tgPorTema(t.id) : [];
    if (!tgT.length && typeof tgPorCapitulo === 'function' && cap) tgT = tgPorCapitulo(cap.id).slice(0, 6);
    if (tgT.length) {
      out += '<div style="margin-top:12px"><div class="section-title" style="margin:6px 0 8px">' + ico('send', 13) + ' Aportes del canal (Telegram)</div>' +
        tgT.map(function (r) { return tgFila(r); }).join('') + '</div>';
    }
    if (t.videos.length && t.videos[0].comentario) out += '<details style="margin-top:10px"><summary style="color:var(--warn)">' + ico('lightbulb', 14) + ' Nota de estudio</summary><div class="callout warn" style="margin-top:6px">' + esc(t.videos[0].comentario) + '</div></details>';
    return out + '</div>';
  }
  function panelLibro(cls) {
    var out = '<div class="' + cls + '">';
    out += t.pdf ? '<div id="temaPdfWrap"></div>' : '<div class="empty" style="padding:22px">Sin PDF para este tema.</div>';
    return out + '</div>';
  }
  function panelApuntes(cls) {
    var out = '<div class="' + cls + '"><div class="article">';
    if (t.clase && t.clase.sum) out += '<div class="card" style="background:var(--panel2);margin:10px 0"><div style="font-weight:700;color:var(--acc);margin-bottom:4px">Resumen</div><div style="white-space:pre-wrap">' + esc(t.clase.sum) + '</div></div>';
    out += ((t.clase.art || '') ? md(t.clase.art) : '<p class="empty">Sin apuntes.</p>');
    if ((t.clase.pts || []).length) out += '<div class="section-title">Puntos clave</div><ul class="kp">' + t.clase.pts.map(function (k) { return '<li>' + esc(k) + '</li>'; }).join('') + '</ul>';
    out += '</div>';
    if ((t.clase.quiz || []).length) {
      out += '<div class="quiz"><div class="h2" style="font-size:17px">Quiz del tema (' + t.clase.quiz.length + ')</div>';
      (t.clase.quiz || []).forEach(function (qz, qi) {
        var qkey = key + '|q' + qi, got = PROG.quiz[qkey], right = qz.opts.filter(function (o) { return o.ok; })[0];
        if (!right) return;
        out += '<div class="qq"><div class="stem">' + (qi + 1) + '. ' + esc(qz.q) + '</div>';
        qz.opts.forEach(function (o) {
          var cls = ''; if (got) { if (o.ok) cls = ' good'; else if (o.id === got) cls = ' bad'; }
          out += '<button class="opt' + cls + '" data-quiz="' + esc(qkey) + '" data-a="' + esc(o.id) + '"' + (got ? ' disabled' : '') + '>' + esc(o.id) + ') ' + esc(o.t) + '</button>';
        });
        if (got) out += '<div class="expl' + (got === right.id ? '' : ' bad') + '"><strong>' + (got === right.id ? '✓ Correcta' : '✗ Incorrecta · correcta: ' + esc(right.id)) + '</strong>' + (right.e ? '<div style="margin-top:4px">' + md(right.e) + '</div>' : '') + '</div>';
        out += '</div>';
      });
      out += '</div>';
    }
    if (t.clase.tr) out += '<details style="margin-top:12px"><summary>Transcripción</summary><div class="card" style="margin-top:8px"><div class="article">' + esc(t.clase.tr).replace(/\n/g, '<br>') + '</div></div></details>';
    return out + '</div>';
  }
  function panelPractica(cls) {
    var pack = (typeof practicaLista === 'function') ? practicaLista(t.id) : null;
    var out = '<div class="' + cls + '">';
    if (!pack) {
      // reintento ACOTADO: si el paquete no carga, se muestra el aviso y NO se re-renderiza en bucle
      var intentos = state.practIntentos || {};
      intentos[t.id] = (intentos[t.id] || 0) + 1;
      state.practIntentos = intentos;
      if (intentos[t.id] > 2) {
        return '<div class="card pract-empty"><div>' + ico('alert-triangle', 22) + '</div>' +
          '<b>No se pudieron cargar las preguntas de este tema</b>' +
          '<p class="sub" style="margin:6px 0 0">Revisa tu conexión (o sirve la carpeta por HTTP) y vuelve a intentarlo.</p>' +
          '<button class="btn mini soft" style="margin-top:10px" data-pract-retry="' + esc(t.id) + '">' + ico('refresh-cw', 13) + ' Reintentar</button></div>';
      }
      out += '<div class="empty" style="padding:22px">' + ico('loader', 16) + ' Cargando las preguntas del tema…</div></div>';
      if (typeof practicaDe === 'function') practicaDe(t.id).then(function () {
        if (state.view === 'tema' && state.temaView === 'practica' && practicaLista(t.id)) openTema(si, ci, ti, 'practica');
      });
      return out;
    }
    state.practIntentos = {};
    out += practicaTab(t.id, state.practTabFiltro) + '</div>';
    return out;
  }
  var body;
  if (view === 'split') body = '<div class="split-grid">' + panelVideo('panel half') + panelLibro('panel half') + '</div>' + panelApuntes('');
  else if (view === 'libro') body = panelLibro('');
  else if (view === 'apuntes') body = panelApuntes('');
  else if (view === 'practica') body = panelPractica('');
  else body = panelVideo('');
  var all = [];
  sec.capitulos.forEach(function (c2, ci2) { c2.temas.forEach(function (t2, ti2) { all.push([ci2, ti2]); }); });
  var myIdx = all.findIndex(function (a) { return a[0] === ci && a[1] === ti; });
  var prevT = myIdx > 0 ? all[myIdx - 1] : null, nextT = myIdx < all.length - 1 ? all[myIdx + 1] : null;
  h += body;
  if (hayPractica) h += '<div id="temaPracticaBloque" style="margin-top:14px">' + practicaBloque(t) + '</div>';
  h += '<div class="row" style="margin-top:16px">' +
    (prevT ? '<button class="btn soft" data-nav="tema|' + si + '|' + prevT[0] + '|' + prevT[1] + '">&larr; Anterior</button>' : '') +
    (nextT ? '<button class="btn" data-nav="tema|' + si + '|' + nextT[0] + '|' + nextT[1] + '" style="margin-left:auto">Siguiente tema &rarr;</button>' : '') + '</div>';
  $('#content').innerHTML = '<div class="wrap" style="max-width:1080px">' + h + '</div>';
  setTabs(); renderNav(); refreshIcons();
  if (view === 'libro' || view === 'split') embedPdfInTema(sec, cap, t, key, p);
  bindTema(sec, cap, t, key, si, ci, ti, view);
  renderFoot();
}