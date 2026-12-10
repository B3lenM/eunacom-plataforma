// Visor de PDF (PDF.js de Mozilla, fallback iframe/PDFObject)
var PDF_STATE = null;
function openPdf(mi, ci, idx) {
  var mods = DATA.libros.modulos, m = mods[mi], c = m.capitulos[ci], p = c.pdfs[idx];
  var key = m.modulo + '/' + c.dir + '/' + p.file;
  setCrumb('PDF · ' + p.titulo);
  $('#content').innerHTML = '<div class="wrap"><div class="empty">Cargando visor…</div></div>';
  resolveLibroRoot().then(function (root) {
    var url = root + encodeURI(c.dir + '/' + p.file);
    if (!window.pdfjsLib) return pdfFallback(url, p.titulo, key);
    pdfjsLib.getDocument({ url: url }).promise.then(function (doc) {
      PDF_STATE = { doc: doc, numPages: doc.numPages, page: (PROG.pdf && PROG.pdf[key]) || 1, scale: 1.2, fit: true, key: key, cap: c, mi: mi, ci: ci, idx: idx, url: url, title: p.titulo };
      renderPdfViewer();
    }).catch(function (e) { console.error(e); pdfFallback(url, p.titulo, key); });
  });
}
function pdfFallback(url, title, key) {
  // respaldo tipo PDFObject: el PDF siempre se ve aunque falle PDF.js (p. ej. file://)
  var h = '<div class="row" style="margin-bottom:10px"><button class="btn soft" data-nav="libros">&larr; Biblioteca</button>' +
    '<b style="font-size:14px;margin-left:6px">' + esc(title) + '</b>' +
    '<span class="pbtn-spacer" style="flex:1"></span>' +
    '<a class="btn mini" href="' + url + '" target="_blank" rel="noopener">' + ico('external-link', 13) + ' Abrir PDF en nueva pestaña</a>' +
    '<a class="btn mini soft" href="' + url + '" download>' + ico('download', 13) + ' Descargar</a></div>' +
    '<div class="card" style="padding:0;overflow:hidden"><iframe src="' + url + '" style="width:100%;height:78vh;border:0" title="' + esc(title) + '"></iframe></div>' +
    '<div class="sub" style="margin-top:8px">Visor simple (respaldo). Si tu navegador bloquea la vista integrada, usa «Abrir PDF en nueva pestaña» o «Descargar».</div>';
  $('#content').innerHTML = '<div class="wrap" style="max-width:1000px">' + h + '</div>';
  if (typeof refreshIcons === 'function') refreshIcons();
}
function renderPdfViewer() {
  var s = PDF_STATE;
  var h = '<div class="pdf-toolbar">' +
    '<button class="pbtn" data-nav="l|' + s.mi + '|' + s.ci + '" title="Volver">' + ico('arrow-left', 16) + '</button>' +
    '<b class="pdf-name" title="' + esc(s.title) + '">' + esc(s.title) + '</b>' +
    '<span class="pbtn-spacer"></span>' +
    '<button class="pbtn" id="pzoomOut" title="Reducir">' + ico('zoom-out', 16) + '</button>' +
    '<span class="pdf-zoom" id="pzoomVal">' + Math.round(s.scale * 100) + '%</span>' +
    '<button class="pbtn" id="pzoomIn" title="Ampliar">' + ico('zoom-in', 16) + '</button>' +
    '<button class="pbtn" id="pfit" title="Ajustar al ancho">' + ico('move-horizontal', 16) + '</button>' +
    '<span class="pdf-page">Página <input id="pgo" type="number" min="1" max="' + s.numPages + '" value="' + s.page + '"> / ' + s.numPages + '</span>' +
    '<button class="pbtn" id="pprev" title="Anterior">' + ico('chevron-left', 16) + '</button>' +
    '<button class="pbtn" id="pnext" title="Siguiente">' + ico('chevron-right', 16) + '</button>' +
    '<span class="pbtn-spacer"></span>' +
    '<button class="pbtn" id="psearchBtn" title="Buscar en el PDF">' + ico('search', 16) + '</button>' +
    '<button class="pbtn" id="pfull" title="Pantalla completa">' + ico('maximize', 16) + '</button>' +
    '<a class="pbtn" href="' + s.url + '" download title="Descargar para estudiar sin conexión">' + ico('download', 16) + '</a>' +
    '<button class="pbtn" id="pread" title="Marcar como leído">' + ico('check-circle', 16) + '</button>' +
    '</div>' +
    '<div class="pdf-searchbar" id="psearchBar" style="display:' + (s.searchMsg ? 'flex' : 'none') + '"><input id="pq" type="search" placeholder="Buscar en el PDF…" style="flex:1" value="' + esc(s.lastQ || '') + '"><span id="pcount">' + esc(s.searchMsg || '') + '</span><button class="btn ghost" id="pclose">✕</button></div>' +
    '<div class="pdf-canvas-wrap" id="pcwrap"><canvas id="pcanvas" class="pdf-canvas"></canvas><div class="empty" id="pmsg">Renderizando…</div></div>';
  $('#content').innerHTML = '<div class="wrap" style="max-width:1080px;padding-top:10px">' + h + '</div>';
  PDF_STATE.wrapEl = document.querySelector('#pcwrap');
  refreshIcons();
  bindPdfToolbar();
  renderPdfPage(s.page);
}
function bindPdfToolbar() {
  var s = PDF_STATE;
  $('#pzoomIn').onclick = function () { s.fit = false; s.scale = Math.min(3, s.scale + 0.2); renderPdfViewer(); };
  $('#pzoomOut').onclick = function () { s.fit = false; s.scale = Math.max(0.5, s.scale - 0.2); renderPdfViewer(); };
  $('#pfit').onclick = function () { s.fit = true; renderPdfViewer(); };
  $('#pprev').onclick = function () { if (s.page > 1) { s.page--; renderPdfViewer(); } };
  $('#pnext').onclick = function () { if (s.page < s.numPages) { s.page++; renderPdfViewer(); } };
  $('#pgo').onchange = function () { s.page = Math.min(Math.max(1, +$('#pgo').value || 1), s.numPages); renderPdfViewer(); };
  $('#pfull').onclick = function () { var el = $('#pcwrap'); (el.requestFullscreen || el.webkitRequestFullscreen || function () {}).call(el); };
  $('#pread').onclick = function () { PROG.pdfRead[s.key] = Date.now(); save(); renderPdfViewer(); };
  $('#psearchBtn').onclick = function () { var b = $('#psearchBar'); b.style.display = b.style.display === 'flex' ? 'none' : 'flex'; $('#pq').focus(); };
  $('#pclose').onclick = function () { $('#psearchBar').style.display = 'none'; };
  $('#pq').onkeydown = function (e) { if (e.key === 'Enter') pdfSearch($('#pq').value); };
}