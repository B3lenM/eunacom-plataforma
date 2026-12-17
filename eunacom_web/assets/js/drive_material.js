// ══════════════════════════════════════════════════════════════
// drive_material.js · Biblioteca ▸ Material de curso (Google Drive)
// Catálogo de carpetas + lista de archivos + visor embebido (/preview).
// Los archivos NO se alojan en la web: se enlazan por ID de Google Drive.
// ══════════════════════════════════════════════════════════════
function dmData() { return DATA.drive_material || { carpetas: [] }; }
function dmCarpeta(id) { return (dmData().carpetas || []).filter(function (c) { return c.id === id; })[0] || null; }
function dmArchivo(id) {
  var cs = dmData().carpetas || [];
  for (var i = 0; i < cs.length; i++) {
    for (var j = 0; j < cs[i].archivos.length; j++) if (cs[i].archivos[j].id === id) return cs[i].archivos[j];
  }
  return null;
}
var DM_ICONO = { pdf: 'file-text', video: 'play-circle', doc: 'file-type', ppt: 'presentation', xls: 'table-2', html: 'code', zip: 'file-archive', imagen: 'image', otro: 'file' };
var DM_TIPO = { pdf: 'PDF', video: 'Video', doc: 'Documento', ppt: 'Presentación', xls: 'Planilla', html: 'Página web', zip: 'Comprimido', imagen: 'Imagen', otro: 'Archivo' };
function dmIco(a) { return DM_ICONO[a.k] || 'file'; }
function dmTipo(a) { return DM_TIPO[a.k] || (a.ext ? a.ext.toUpperCase() : 'Archivo'); }
function dmResumen(c) {
  var k = {};
  (c.archivos || []).forEach(function (a) { k[a.k] = (k[a.k] || 0) + 1; });
  return Object.keys(k).sort(function (a, b) { return k[b] - k[a]; }).map(function (x) { return k[x] + ' ' + (DM_TIPO[x] || x); }).join(' · ');
}

// ── PPT/PPTX de apoyo que van DEBAJO de cada vídeo (clasificados por vídeo/tema) ──
function dmPptCard(p) {
  return '<div class="dm-ppt" data-dm-ppt="' + esc(p.id) + '">' +
    '<span class="dm-ico dm-k-ppt">' + ico('presentation', 16) + '</span>' +
    '<div class="dm-ppt-n"><span>Apoyo de clase · PPT' + (p.carpetas && p.carpetas.length ? ' · ' + esc(p.carpetas[0]) : '') + '</span><b>' + esc(p.n) + '</b></div>' +
    '<a class="btn mini soft" href="' + esc(p.abrir) + '" target="_blank" rel="noopener noreferrer">' + ico('external-link', 12) + ' Abrir en Drive</a>' +
    '<a class="btn mini ghost" href="' + esc(p.descargar) + '" target="_blank" rel="noopener noreferrer">' + ico('download', 12) + ' Descargar</a>' +
    '</div>';
}
function dmPptDeVideo(videoId) {
  var p = (((dmData().ppts || {}).porVideo) || {})[videoId];
  if (!p || !p.length) return '';
  return '<div class="dm-ppts" data-ppt-video="' + esc(videoId) + '">' + p.map(dmPptCard).join('') + '</div>';
}
function dmPptDeTema(temaId) {
  var p = (((dmData().ppts || {}).porTema) || {})[temaId];
  if (!p || !p.length) return '';
  return '<div class="dm-ppts" data-ppt-tema="' + esc(temaId) + '">' + p.map(dmPptCard).join('') + '</div>';
}
function dmPptsExtra() { return ((dmData().ppts || {}).extra) || []; }

// ── catálogo de carpetas (Biblioteca ▸ Material de curso) ──
function renderDriveMaterial() {
  setCrumb('Biblioteca · Material de curso');
  var d = dmData();
  var cs = d.carpetas || [];
  var estudio = cs.filter(function (c) { return c.bloque !== 'info'; });
  var info = cs.filter(function (c) { return c.bloque === 'info'; });
  var h = '<div class="h2">' + ico('folder-open', 20) + ' Material de curso</div>' +
    '<div class="sub">' + (d.totalArchivos || 0) + ' archivos en ' + (d.totalCarpetas || cs.length) +
    ' carpetas · capítulos teóricos y prácticos, guías, casos y documentos de rotación. Se abren desde Google Drive (no se copian a la web).</div>';
  h += '<div class="row" style="gap:8px;margin-bottom:8px">' +
    '<a class="btn mini soft" href="' + esc(d.rootUrl || '#') + '" target="_blank" rel="noopener noreferrer">' + ico('external-link', 13) + ' Abrir carpeta original en Drive</a>' +
    '<span class="badge soft">Los PDF y videos se ven dentro de la plataforma</span></div>';

  function bloque(titulo, lista) {
    if (!lista.length) return '';
    var s = '<div class="section-title">' + esc(titulo) + '</div><div class="dm-grid">';
    lista.forEach(function (c) {
      s += '<div class="card click dm-card" data-nav="biblioteca|drive|' + esc(c.id) + '">' +
        '<div class="dm-card-top"><span class="dm-ico">' + ico(c.bloque === 'info' ? 'clipboard-list' : 'folder', 18) + '</span>' +
        '<span class="badge ok" style="margin-left:auto">' + c.n + ' archivos</span></div>' +
        '<h3>' + esc(c.nombre) + '</h3>' +
        '<div class="meta">' + (c.esp ? '<span class="badge tg">' + esc(c.esp) + '</span>' : '') +
        (c.tipo ? '<span class="badge soft">' + esc(c.tipo) + '</span>' : '') + '</div>' +
        '<p class="sub" style="margin:6px 0 0;font-size:12px">' + esc(dmResumen(c)) + '</p>' +
        '</div>';
    });
    return s + '</div>';
  }
  h += bloque('Capítulos y rotaciones', estudio);
  h += bloque('Información y rotaciones', info);
  var extra = dmPptsExtra();
  if (extra.length) {
    h += '<div class="section-title">Material extra (PPT sin vídeo asociado)</div><div class="dm-rows">' + extra.map(dmFila).join('') + '</div>';
  }
  $('#content').innerHTML = '<div class="wrap">' + h + '</div>';
  refreshIcons();
}

// ── archivos de una carpeta ──
function dmFila(a) {
  var vis = a.vista === 'preview' && a.preview;
  return '<div class="dm-row" data-dm-id="' + esc(a.id) + '">' +
    '<span class="dm-ico dm-k-' + esc(a.k) + '">' + ico(dmIco(a), 17) + '</span>' +
    '<div class="dm-n"><span>' + esc(a.n) + '</span>' +
    '<div class="dm-meta" style="margin-top:4px">' +
    '<span class="badge soft">' + esc(dmTipo(a)) + '</span>' +
    (vis ? '<span class="badge ok">' + ico('eye', 11) + ' se ve aquí</span>' : '<span class="badge soft">' + ico('external-link', 11) + ' se abre en Drive</span>') +
    (a.tambien && a.tambien.length ? '<span class="badge tg" title="También en: ' + esc(a.tambien.join(', ')) + '">' + ico('copy', 11) + ' también en ' + esc(a.tambien[0].slice(0, 28)) + '</span>' : '') +
    (a.carpetas && a.carpetas.length ? '<span class="badge soft">' + ico('folder', 11) + ' ' + esc(a.carpetas[0].slice(0, 34)) + '</span>' : '') +
    '</div></div>' +
    (vis ? '<button class="btn mini" data-dm-prev="' + esc(a.id) + '">' + ico('eye', 13) + ' Ver aquí</button>' : '') +
    '<a class="btn mini soft" href="' + esc(a.abrir) + '" target="_blank" rel="noopener noreferrer">' + ico('external-link', 13) + ' Abrir en Drive</a>' +
    '<a class="btn mini ghost" href="' + esc(a.descargar) + '" target="_blank" rel="noopener noreferrer">' + ico('download', 13) + ' Descargar</a>' +
    '</div>';
}
function renderDriveCarpeta(id) {
  var c = dmCarpeta(id);
  if (!c) { renderDriveMaterial(); return; }
  setCrumb('Material de curso · ' + c.nombre);
  var h = '<div class="row" style="margin-bottom:10px"><button class="btn mini soft" data-nav="biblioteca|drive">' + ico('arrow-left', 13) + ' Todas las carpetas</button>' +
    '<a class="btn mini ghost" href="https://drive.google.com/drive/folders/' + esc(c.id) + '" target="_blank" rel="noopener noreferrer">' + ico('external-link', 13) + ' Abrir carpeta en Drive</a></div>' +
    '<div class="h2">' + ico('folder-open', 20) + ' ' + esc(c.nombre) + '</div>' +
    '<div class="sub">' + c.n + ' archivos' + (c.esp ? ' · ' + esc(c.esp) : '') + (c.tipo ? ' · ' + esc(c.tipo) : '') + '. Los PDF y videos se ven dentro de la plataforma; el resto se abre en Drive.</div>';
  h += '<div class="dm-rows">' + (c.archivos || []).map(dmFila).join('') + '</div>';
  $('#content').innerHTML = '<div class="wrap">' + h + '</div>';
  refreshIcons();
}

// ── visor embebido de Drive (/preview) ──
function dmCerrar() {
  var o = document.getElementById('dmOverlay');
  if (o) o.remove();
  document.body.style.overflow = '';
}
function dmAbrir(id) {
  var a = dmArchivo(id);
  if (!a || !a.preview) return;
  dmCerrar();
  var o = document.createElement('div');
  o.className = 'dm-overlay'; o.id = 'dmOverlay';
  o.innerHTML = '<div class="dm-modal" role="dialog" aria-modal="true" aria-label="Visor de documento">' +
    '<div class="dm-head">' + ico(dmIco(a), 16) + '<b title="' + esc(a.n) + '">' + esc(a.n) + '</b>' +
    '<a class="btn mini soft" href="' + esc(a.abrir) + '" target="_blank" rel="noopener noreferrer">' + ico('external-link', 13) + ' Abrir en Drive</a>' +
    '<a class="btn mini ghost" href="' + esc(a.descargar) + '" target="_blank" rel="noopener noreferrer">' + ico('download', 13) + ' Descargar</a>' +
    '<button class="iconbtn" data-dm-close="1" aria-label="Cerrar">' + ico('x', 16) + '</button></div>' +
    '<iframe class="dm-frame" src="' + esc(a.preview) + '" allow="autoplay; fullscreen" loading="lazy" title="' + esc(a.n) + '"></iframe>' +
    '</div>';
  document.body.appendChild(o);
  document.body.style.overflow = 'hidden';
  refreshIcons();
}
document.addEventListener('click', function (e) {
  if (!e.target || !e.target.closest) return;
  var p = e.target.closest('[data-dm-prev]');
  if (p) { e.preventDefault(); dmAbrir(p.getAttribute('data-dm-prev')); return; }
  if (e.target.closest('[data-dm-close]') || e.target.id === 'dmOverlay') { dmCerrar(); }
});
document.addEventListener('keydown', function (e) {
  if (e.key === 'Escape' && document.getElementById('dmOverlay')) dmCerrar();
});

