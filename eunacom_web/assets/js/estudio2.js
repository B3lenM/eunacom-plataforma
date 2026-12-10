function openSeccion(si, ci) {
  state.view = 'sec'; state.sec = si; state.ci = (typeof ci === 'number' && !isNaN(ci)) ? ci : -1; state.ti = null;
  var sec = (DATA.secciones || [])[si];
  if (!sec) { $('#content').innerHTML = '<div class="wrap"><div class="empty">Sección no encontrada.</div></div>'; return; }
  setCrumb('Estudio · ' + sec.nombre);
  var st = secStats(sec);
  var pct = st.temas ? Math.round(st.completos / st.temas * 100) : 0;
  var h = '<div class="row" style="margin-bottom:12px"><button class="btn soft" data-nav="estudio">&larr; Estudio</button>' +
    '<span class="badge" style="margin-left:auto">' + pct + '% completado</span>' +
    (typeof cuestTieneDe === 'function' && cuestTieneDe(sec.id) ? '<button class="btn" data-nav="cuestcfg|@sec-' + sec.id + '">' + ico('clipboard-list', 14) + ' Practicar cuestionarios</button>' : '') +
    '</div>';
  h += '<div class="tg-filtro">' +
    ['todos', 'videos', 'pdf', 'imagenes', 'apuntes', 'aportes', 'pruebas'].map(function (k) {
      const lbl = { todos: 'Todos', videos: 'Videos', pdf: 'PDFs / Libros', imagenes: 'Imágenes / Esquemas', apuntes: 'Apuntes', aportes: 'Aportes', pruebas: 'Cuestionarios' }[k];
      const ic = { todos: 'layout-grid', videos: 'play-circle', pdf: 'file-text', imagenes: 'image', apuntes: 'notebook-pen', aportes: 'send', pruebas: 'clipboard-list' }[k];
      return '<button class="chip' + ((state.secFiltro || 'todos') === k ? ' on' : '') + '" data-secfiltro="' + k + '">' + ico(ic, 12) + ' ' + lbl + '</button>';
    }).join('') + '</div>';
  h += '<div class="hero" style="padding:22px 26px"><div style="display:flex;gap:20px;align-items:flex-start;flex-wrap:wrap">' +
    '<img class="course-cover" src="' + esc(sec.cover) + '" alt="' + esc(sec.nombre) + '" style="width:230px;aspect-ratio:3/4;margin:0">' +
    '<div style="flex:1;min-width:260px"><h1 style="font-size:24px;margin:0 0 8px">' + esc(sec.nombre) + '</h1>' +
    '<div class="meta" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px"><span class="badge">' + sec.capitulos.length + ' capítulos</span><span class="badge">' + st.temas + ' temas</span><span class="badge">' + st.videos + ' videos</span><span class="badge">' + st.pdfs + ' PDFs</span></div>' +
    '<div style="height:8px;background:var(--panel2);border-radius:6px;overflow:hidden"><div style="height:100%;width:' + pct + '%;background:var(--acc);border-radius:6px"></div></div>' +
    '<div class="meta" style="margin-top:8px">' + st.completos + '/' + st.temas + ' temas completos · ' + st.videosVistos + ' videos vistos · ' + st.leidos + ' PDFs leídos</div></div></div></div>';

  // PDFs del capítulo que no quedaron en un tema (por si el lesson no existe)
  var vacia = sec.capitulos.every(function (c2) { return !c2.temas.length; });
  var tgSecCount = (typeof tgPorSeccion === 'function') ? tgPorSeccion(sec.id).length : 0;
  var aviso = sec.fundamentos
    ? 'Sección de ciencias básicas: material complementario clasificado por tema (no tiene temas del libro).'
    : 'Sección con contenido en video (sin temas de texto)';
  if (vacia) h = h.replace('<div class="meta" style="margin-top:8px">', '<div class="badge warn" style="display:inline-block;margin:2px 0 4px">' + aviso + '</div><div class="meta" style="margin-top:8px">');
  sec.capitulos.forEach(function (c, ci) {
    if (vacia && !c.temas.length) return;
    var st2 = temaStats(c);
    var open = c.id !== (sec.id + '-extra');
    var hCap = '<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><b style="font-size:15.5px;flex:1">' + esc(c.nombre) + '</b>' +
      '<span class="badge soft">' + st2.temas + ' temas</span>' +
      (st2.videos ? '<span class="badge soft">' + ico('play-circle', 12) + ' ' + st2.videos + '</span>' : '') +
      (st2.pdfs ? '<span class="badge soft">' + ico('file-text', 12) + ' ' + st2.pdfs + '</span>' : '') + '</div>';
    var body = '<div style="display:grid;gap:7px;margin-top:10px">';
    c.temas.forEach(function (t, ti) {
      var key = temaKey(sec, c, t), p = PROG.tema[key] || {};
      var done = p.leido && ((t.videos || []).length === 0 || p.video) && (p.pdfPage || !t.pdf);
      body += '<div class="card click" style="padding:10px 14px;display:flex;gap:10px;align-items:center" data-nav="tema|' + si + '|' + ci + '|' + ti + '">' +
        (done ? ico('check-circle', 16) : ico('circle', 16)) +
        '<div style="flex:1"><b style="font-size:13.5px">' + esc(t.titulo) + '</b></div>' +
        '<div class="meta" style="margin:0">' +
        ((t.videos || []).length ? '<span class="badge soft">' + ico('play-circle', 12) + ' ' + t.videos.length + '</span>' : '') +
        (t.pdf ? '<span class="badge soft">' + ico('file-text', 12) + '</span>' : '') +
        ((t.clase && t.clase.art) ? '<span class="badge soft">' + ico('notebook-pen', 12) + '</span>' : '') + '</div></div>';
    });
    body += '</div>';
    h += '<div class="card" style="margin-bottom:12px"><details' + (open ? ' open' : '') + '><summary>' + hCap + '</summary>' + body + '</details></div>';
  });
  // ── Aportes del canal de Telegram (integrados en su especialidad) ──
  var tgSec = (typeof tgPorSeccion === 'function') ? tgPorSeccion(sec.id) : [];
  if (tgSec.length) {
    var cf = (typeof tgConteoFormatos === 'function') ? tgConteoFormatos(tgSec) : { total: tgSec.length };
    var desglose = [['video', 'video', 'videos'], ['pdf', 'file-text', 'PDFs'], ['imagen', 'image', 'imágenes'], ['texto', 'notebook-pen', 'apuntes'], ['audio', 'headphones', 'audios']]
      .filter(function (d) { return cf[d[0]]; })
      .map(function (d) { return '<span class="badge soft">' + ico(d[1], 11) + ' ' + cf[d[0]] + ' ' + d[2] + '</span>'; }).join('');
    var tgb = '<div style="display:grid;gap:7px;margin-top:10px" data-grupo="aportes">';
    tgSec.forEach(function (r) { tgb += tgFila(r); });
    tgb += '</div>';
    h += '<div class="card" style="margin-bottom:12px" data-grupo="aportes"><details open><summary><b style="font-size:15.5px">' +
      ico('send', 15) + ' Aportes del canal (Telegram)</b> <span class="badge tg">' + tgSec.length + ' recursos</span> ' + desglose + '</summary>' + tgb + '</details></div>';
  }
  var gv = (sec.general.videos || []), gp = (sec.general.pdfs || []);
  if (gv.length || gp.length) {
    var gb = '<div style="display:grid;gap:7px;margin-top:10px">';
    gv.forEach(function (v) {
      gb += '<div class="card" style="padding:10px 14px;display:flex;gap:12px;align-items:center;flex-wrap:wrap"><div style="cursor:pointer;flex:0 0 150px;max-width:100%" data-gplay="' + esc(v.id) + '">' + ytThumb(v) + '</div>' +
        '<div style="flex:1"><b style="font-size:13.5px">' + esc(v.titulo) + '</b><div class="meta" style="margin:2px 0 0"><span class="badge soft">Video complementario</span></div></div>' +
        '<span class="badge soft">' + ico('play-circle', 12) + ' dentro de la plataforma</span></div>';
    });
    gp.forEach(function (p) {
      gb += '<div class="card click" style="padding:10px 14px;display:flex;gap:10px;align-items:center" data-nav="pdfdir|' + esc(p.capDir) + '|' + esc(p.file) + '|' + esc(p.titulo) + '">' + ico('file-text', 20) +
        '<div style="flex:1"><b style="font-size:13.5px">' + esc(p.titulo) + '</b><div class="meta" style="margin:2px 0 0"><span class="badge soft">PDF complementario</span></div></div>' + ico('chevron-right', 15) + '</div>';
    });
    gb += '</div>';
    h += '<div class="card" style="margin-bottom:12px"><details open><summary><b style="font-size:15.5px">Videos y material complementario</b> ' +
      '<span class="badge soft">' + (gv.length + gp.length) + ' recursos</span></summary>' + gb + '</details></div>';
  }
  $('#content').innerHTML = '<div class="wrap" style="max-width:980px">' + h + '</div>';
  setTabs(); renderNav(); refreshIcons();
  $$('[data-secfiltro]').forEach(function (b) { b.onclick = function () {
    state.secFiltro = b.getAttribute('data-secfiltro');
    openSeccion(si, ci);
  }; });
  aplicarFiltroSec();
  $$('[data-gplay]').forEach(function (d) { d.onclick = function () {
    var v = (sec.general.videos || []).filter(function (x) { return x.id === d.getAttribute('data-gplay'); })[0];
    if (v) playVideo(v);
  }; });
}