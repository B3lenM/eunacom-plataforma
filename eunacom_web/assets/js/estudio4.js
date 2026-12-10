// Tema unificado: fachadas de video y visor PDF embebido
function openPdfDirect(capDir, file, titulo) {
  resolveLibroRoot().then(function (root) {
    var url = root + encodeURI(capDir + '/' + file);
    if (!window.pdfjsLib) { $('#content').innerHTML = '<div class="wrap"><div class="empty">El visor de documentos no está disponible en este navegador.</div></div>'; return; }
    loading('Cargando PDF…');
    pdfjsLib.getDocument({ url: url }).promise.then(function (doc) {
      PDF_STATE = { doc: doc, numPages: doc.numPages, page: 1, scale: 1.2, fit: true, key: 'libro:' + capDir + '/' + file, url: url, title: titulo || 'PDF', searchMsg: '', lastQ: '' };
      renderPdfViewer();
    }).catch(function () {
      PDF_STATE = { doc: null, numPages: 0, page: 1, scale: 1.2, fit: true, key: 'libro:' + capDir + '/' + file, url: url, title: titulo || 'PDF', searchMsg: '', lastQ: '' };
      $('#content').innerHTML = '<div class="wrap"><div class="row" style="margin-bottom:10px"><button class="btn soft" data-nav="libros">&larr; Biblioteca</button></div>' +
        '<div class="card pract-empty" style="gap:6px"><div>' + ico('file-warning', 22) + '</div>' +
        '<b>No se pudo abrir este documento dentro de la plataforma</b>' +
        '<p class="sub" style="margin:4px 0 0">Puedes abrirlo en una pestaña nueva o descargarlo.</p>' +
        '<div class="row" style="gap:8px;justify-content:center;margin-top:8px;flex-wrap:wrap">' +
        '<a class="btn mini" href="' + url + '" target="_blank" rel="noopener">' + ico('external-link', 13) + ' Abrir PDF en nueva pestaña</a>' +
        '<a class="btn mini soft" href="' + url + '" download>' + ico('download', 13) + ' Descargar</a></div></div></div>';
      refreshIcons();
    });
  });
}
function videoEmbed(v) {
  if (v.youtubeId) {
    return '<div style="position:relative;cursor:pointer;border-radius:10px;overflow:hidden;border:1px solid var(--line)" data-embed="' + esc(v.youtubeId) + '">' +
      '<img src="https://img.youtube.com/vi/' + esc(v.youtubeId) + '/hqdefault.jpg" loading="lazy" alt="' + esc(v.titulo) + '" style="width:100%;aspect-ratio:16/9;object-fit:cover;display:block">' +
      '<div style="position:absolute;inset:0;display:grid;place-items:center;background:rgba(15,23,42,.2)"><div style="width:58px;height:40px;border-radius:10px;background:var(--acc);display:grid;place-items:center;color:#fff">' + ico('play', 20) + '</div></div></div>';
  }
  return '<div class="card" style="display:flex;gap:10px;align-items:center;padding:12px 14px"><div style="color:var(--acc)">' + ico('file-video', 22) + '</div><div style="flex:1"><b style="font-size:13.5px">' + esc(v.titulo) + '</b><div class="sub" style="margin:2px 0 0">Clase en video de la plataforma</div></div></div>';
}
function syncTemaPdf(key, page) {
  PROG.tema[key] = PROG.tema[key] || {};
  PROG.tema[key].pdfPage = page;
  save();
}
function embedPdfInTema(sec, cap, t, key, p) {
  var wrapEl = $('#temaPdfWrap');
  if (!wrapEl) return;
  wrapEl.innerHTML = '<div class="empty">Cargando PDF…</div>';
  resolveLibroRoot().then(function (root) {
    var url = root + encodeURI(t.pdf.capDir + '/' + t.pdf.file);
    if (!window.pdfjsLib) {
      wrapEl.innerHTML = '<div class="card" style="padding:0;overflow:hidden"><iframe src="' + url + '" style="width:100%;height:70vh;border:0" title="' + esc(t.titulo) + '"></iframe></div>';
      return;
    }
    pdfjsLib.getDocument({ url: url }).promise.then(function (doc) {
      PDF_STATE = { doc: doc, numPages: doc.numPages, page: p.pdfPage || 1, scale: 1.2, fit: true, key: key, url: url, title: t.titulo, searchMsg: '', lastQ: '' };
      var h = '<div class="pdf-toolbar" style="position:static">' +
        '<b class="pdf-name" title="' + esc(t.titulo) + '">' + esc(t.titulo) + '</b><span class="pbtn-spacer"></span>' +
        '<button class="pbtn" id="pzoomOut">' + ico('zoom-out', 15) + '</button>' +
        '<span class="pdf-zoom" id="pzoomVal">' + Math.round(PDF_STATE.scale * 100) + '%</span>' +
        '<button class="pbtn" id="pzoomIn">' + ico('zoom-in', 15) + '</button>' +
        '<button class="pbtn" id="pfit">' + ico('move-horizontal', 15) + '</button>' +
        '<span class="pdf-page">Página <input id="pgo" type="number" min="1" max="' + doc.numPages + '" value="' + PDF_STATE.page + '"> / ' + doc.numPages + '</span>' +
        '<button class="pbtn" id="pprev">' + ico('chevron-left', 15) + '</button><button class="pbtn" id="pnext">' + ico('chevron-right', 15) + '</button>' +
        '<button class="pbtn" id="psearchBtn">' + ico('search', 15) + '</button>' +
        '<button class="pbtn" id="pfull">' + ico('maximize', 15) + '</button>' +
        '<span class="pbtn-spacer"></span>' +
        '<a class="pbtn" href="' + url + '" download title="Descargar para estudiar sin conexión">' + ico('download', 15) + '</a>' +
        '<button class="pbtn" id="pread">' + ico('check-circle', 15) + '</button></div>' +
        '<div class="pdf-searchbar" id="psearchBar" style="display:' + (PDF_STATE.searchMsg ? 'flex' : 'none') + '"><input id="pq" type="search" placeholder="Buscar en el PDF…" style="flex:1" value="' + esc(PDF_STATE.lastQ) + '"><span id="pcount">' + esc(PDF_STATE.searchMsg) + '</span><button class="btn ghost" id="pclose">✕</button></div>' +
        '<div class="pdf-canvas-wrap" id="pcwrap" style="min-height:320px"><canvas id="pcanvas" class="pdf-canvas"></canvas></div>';
      wrapEl.innerHTML = h;
      PDF_STATE.wrapEl = wrapEl.querySelector('#pcwrap');
      function go(n) { PDF_STATE.page = Math.min(Math.max(1, n), PDF_STATE.numPages); syncTemaPdf(key, PDF_STATE.page); renderPdfPage(PDF_STATE.page); }
      // se busca dentro de wrapEl y con guardas: si la vista ya cambió (fragmento desmontado),
      // no se debe reventar con «Cannot set properties of null»
      var q = function (sel) { return wrapEl.querySelector(sel); };
      var on = function (sel, ev, fn) { var el = q(sel); if (el) el['on' + ev] = fn; };
      on('#pprev', 'click', function () { go(PDF_STATE.page - 1); });
      on('#pnext', 'click', function () { go(PDF_STATE.page + 1); });
      on('#pgo', 'change', function () { go(+q('#pgo').value || 1); });
      on('#pzoomIn', 'click', function () { PDF_STATE.fit = false; PDF_STATE.scale = Math.min(3, PDF_STATE.scale + 0.2); renderPdfPage(PDF_STATE.page); });
      on('#pzoomOut', 'click', function () { PDF_STATE.fit = false; PDF_STATE.scale = Math.max(0.5, PDF_STATE.scale - 0.2); renderPdfPage(PDF_STATE.page); });
      on('#pfit', 'click', function () { PDF_STATE.fit = true; renderPdfPage(PDF_STATE.page); });
      on('#pfull', 'click', function () { var el = q('#pcwrap'); if (el) (el.requestFullscreen || el.webkitRequestFullscreen || function () {}).call(el); });
      on('#pread', 'click', function () { PROG.pdfRead[PDF_STATE.key] = Date.now(); PROG.tema[key] = PROG.tema[key] || {}; PROG.tema[key].leido = Date.now(); save(); });
      on('#psearchBtn', 'click', function () { var b = q('#psearchBar'); if (!b) return; b.style.display = b.style.display === 'flex' ? 'none' : 'flex'; var i = q('#pq'); if (i) i.focus(); });
      on('#pclose', 'click', function () { var b = q('#psearchBar'); if (b) b.style.display = 'none'; });
      on('#pq', 'keydown', function (e) { if (e.key === 'Enter') pdfSearch(q('#pq').value); });
      renderPdfPage(PDF_STATE.page);
      refreshIcons();
    }).catch(function (e) {
      // Respaldo visible: si la previsualización falla, siempre se puede abrir/descargar el PDF
      console.error(e);
      wrapEl.innerHTML = '<div class="card pract-empty" style="gap:6px"><div>' + ico('file-warning', 22) + '</div>' +
        '<b>No se pudo previsualizar el PDF aquí dentro</b>' +
        '<p class="sub" style="margin:4px 0 0">Ábrelo en una pestaña nueva o descárgalo para estudiarlo sin conexión.</p>' +
        '<div class="row" style="gap:8px;justify-content:center;margin-top:8px;flex-wrap:wrap">' +
        '<a class="btn mini" href="' + url + '" target="_blank" rel="noopener">' + ico('external-link', 13) + ' Abrir PDF en nueva pestaña</a>' +
        '<a class="btn mini soft" href="' + url + '" download>' + ico('download', 13) + ' Descargar</a></div></div>';
      if (typeof refreshIcons === 'function') refreshIcons();
    });
  });
}