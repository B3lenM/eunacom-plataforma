// Render de página y búsqueda interna del PDF
function renderPdfPage(n) {
  var s = PDF_STATE;
  PROG.pdf[s.key] = n; save();
  var pgo = $('#pgo'); if (pgo) pgo.value = n;                 // la vista puede haber cambiado ya
  var msg = $('#pmsg'); if (msg) msg.style.display = 'grid';
  var wrap = (s.wrapEl && s.wrapEl.isConnected) ? s.wrapEl : $('#pcwrap');
  if (!wrap || !wrap.isConnected) return;                      // visor desmontado: nada que pintar
  var canvas = wrap.querySelector('.pdf-canvas') || wrap.querySelector('#pcanvas');
  if (!canvas) return;
  // pdf.js no libera el canvas hasta que la tarea anterior termina: se ENCOLAN los renders
  // (una sola tarea de render por canvas → nunca «Cannot use the same canvas during multiple render()»)
  var pintar = function () {
    if (!canvas.isConnected) return Promise.resolve();
    return s.doc.getPage(n).then(function (page) {
      if (!canvas.isConnected) return null;
      var scale = s.scale;
      if (s.fit) {
        var base = page.getViewport({ scale: 1 });
        scale = Math.max(0.4, Math.min(3, (wrap.clientWidth - 24) / base.width));
        s.scale = scale;
        var zv = $('#pzoomVal'); if (zv) zv.textContent = Math.round(scale * 100) + '%';
      }
      var dpr = window.devicePixelRatio || 1;
      var vp = page.getViewport({ scale: scale * dpr });
      var ctx = canvas.getContext('2d');
      canvas.width = vp.width; canvas.height = vp.height;
      canvas.style.width = Math.floor(vp.width / dpr) + 'px';
      canvas.style.height = Math.floor(vp.height / dpr) + 'px';
      return page.render({ canvasContext: ctx, viewport: vp }).promise.then(function () {
        if (msg) msg.style.display = 'none';
      }).catch(function (e) {
        if (e && e.name === 'RenderingCancelledException') return;   // cancelado a propósito
        console.error(e);
      });
    }).catch(function (e) { console.error(e); });
  };
  canvas.__cola = (canvas.__cola || Promise.resolve()).then(pintar, pintar);
}
function pdfSearch(q) {
  var s = PDF_STATE; if (!q) return;
  s.lastQ = q;
  var pc0 = $('#pcount'); if (pc0) pc0.textContent = 'buscando…';
  var pages = [], jobs = [];
  for (var i = 1; i <= s.numPages; i++) jobs.push(s.doc.getPage(i).then(function (pg) {
    return pg.getTextContent().then(function (tc) {
      var txt = tc.items.map(function (it) { return it.str; }).join(' ');
      if (norm(txt).indexOf(norm(q)) >= 0) pages.push(pg.pageNumber);
    });
  }));
  Promise.all(jobs).then(function () {
    s.hits = pages.sort(function (a, b) { return a - b; });
    $('#pcount').textContent = s.searchMsg = s.hits.length ? s.hits.length + ' pag. con coincidencias' : 'sin coincidencias';
    var pc2 = $('#pcount'); if (pc2) pc2.textContent = s.searchMsg;
    if (s.hits.length) { s.hitIdx = 0; s.page = s.hits[0]; renderPdfViewer(); }
  });
}