// ══════════════════════════════════════════════════════════════
// libro_errores.js · «Libro de errores»: listado filtrable + exportación a PDF (ventana imprimible)
// ══════════════════════════════════════════════════════════════
function libroErroresLista(filtro) {
  var c = (typeof cuestProg === 'function') ? cuestProg() : { err: {}, notas: {} };
  var idx = (typeof cuestIdxMap === 'function') ? cuestIdxMap() : {};
  var t = (typeof norm === 'function') ? norm(filtro || '') : '';
  var ids = Object.keys(c.err || {}).filter(function (k) { return (c.err[k] || {}).veces > 0 && idx[k]; });
  if (t) ids = ids.filter(function (k) { var q = idx[k].q; return (typeof norm === 'function' ? norm(q.enunciado + ' ' + (q.especialidad || '') + ' ' + (q.tema || '')) : '').indexOf(t) >= 0; });
  return ids.map(function (k) { return { qid: k, it: idx[k], veces: c.err[k].veces || 1, nota: (c.notas || {})[k] || '' }; });
}
function libroErroresHtml() {
  var L = libroErroresLista('');
  var fecha = new Date().toLocaleDateString('es-CL');
  var s = '<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>Libro de errores · EUNACOM</title>' +
    '<style>body{font-family:-apple-system,Segoe UI,Roboto,sans-serif;color:#2D1F27;margin:28px;line-height:1.5}' +
    'h1{font-size:22px;margin:0 0 4px}h2{font-size:15px;margin:22px 0 6px;border-bottom:1px solid #EEE;padding-bottom:3px}' +
    '.q{border:1px solid #E5D5DC;border-radius:10px;padding:10px 12px;margin:10px 0;page-break-inside:avoid}' +
    '.q b{display:block;margin-bottom:6px}.opt{margin:2px 0;font-size:13px}.ok{color:#1F7A52;font-weight:700}.bad{color:#B24459;font-weight:700}' +
    '.exp{margin-top:6px;font-size:13px;color:#444}.meta{font-size:11.5px;color:#7A6672}.nota{margin-top:4px;font-size:12.5px;color:#5B4660}' +
    '@media print{body{margin:14mm}}</style></head><body>' +
    '<h1>Libro de errores · EUNACOM</h1><div class="meta">Generado el ' + fecha + ' · ' + L.length + ' pregunta(s) fallada(s)</div>';
  if (!L.length) s += '<p>Aún no tienes errores guardados.</p>';
  L.forEach(function (x, i) {
    var q = x.it.q;
    s += '<div class="q"><b>' + (i + 1) + '. ' + esc(q.enunciado) + '</b>' +
      '<div class="meta">' + esc(espNombre ? espNombre(q.especialidad) : (q.especialidad || '')) + (q.tema ? ' · ' + esc(q.tema) : '') + ' · ' + x.veces + ' fallo(s)</div>';
    (q.alternativas || []).forEach(function (a) {
      var cls = (q.correcta === a.letra) ? 'ok' : '';
      s += '<div class="opt ' + cls + '">' + String(a.letra).toUpperCase() + ') ' + esc(a.texto) + (q.correcta === a.letra ? ' ✓' : '') + '</div>';
    });
    if (q.explicacion) s += '<div class="exp"><b>Explicación:</b> ' + esc(q.explicacion) + '</div>';
    if (x.nota) s += '<div class="nota"><b>Mi nota:</b> ' + esc(x.nota) + '</div>';
    s += '</div>';
  });
  return s + '</body></html>';
}
function libroErroresImprimir() {
  try {
    var w = window.open('', '_blank');
    if (!w) { alert('Permite las ventanas emergentes para exportar el PDF.'); return; }
    w.document.write(libroErroresHtml()); w.document.close();
    setTimeout(function () { try { w.focus(); w.print(); } catch (e) { } }, 500);
  } catch (e) { console.error('libroErroresImprimir', e); }
}
