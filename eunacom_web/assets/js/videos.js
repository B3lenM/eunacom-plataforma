// Videos del Excel (22 especialidades, ~886 videos con fachada de YouTube)
function loadVideos() {
  if (DATA.videos) return Promise.resolve(DATA.videos);
  return loadData('videos').then(function (d) {
    if (d) DATA.videos = d;
    return d;
  });
}
function renderVideos() {
  setCrumb('Videos');
  var specs = (DATA.videos || {}).especialidades || [];
  var h = '<div class="h2">' + ico('play-circle', 20) + ' Videos por especialidad</div><div class="sub">' + ((DATA.videos || {}).meta || {}).total_videos + ' videos en ' + specs.length + ' especialidades</div>';
  h += '<div class="grid">';
  specs.forEach(function (s, si) {
    var seen = s.videos.filter(function (v) { return PROG.videos[v.id]; }).length;
    h += '<div class="card click" data-nav="v|' + si + '"><img class="course-cover" src="' + coverFor(s.nombre) + '" alt="' + esc(s.nombre) + '">' +
      '<h3>' + esc(s.nombre) + '</h3><div class="meta"><span class="badge">' + s.videos.length + ' videos</span>' +
      (seen ? '<span class="badge ok">' + seen + '/' + s.videos.length + ' vistos</span>' : '') + '</div></div>';
  });
  h += '</div>';
  $('#content').innerHTML = '<div class="wrap">' + h + '</div>';
  refreshIcons();
}
function videoThumb(url, v) {
  return ytThumb(v);
}
function videoThumbLegacy(url, v) {
  if (v.youtubeId) return '<img loading="lazy" class="cover-thumb" src="https://img.youtube.com/vi/' + v.youtubeId + '/hqdefault.jpg" alt="' + esc(v.titulo) + '">';
  if (url.indexOf('drive.google') >= 0) return '<div class="cover-thumb" style="display:grid;place-items:center;color:var(--acc);background:var(--acc-soft)">' + ico('file-video', 22) + '</div>';
  return '<div class="cover-thumb" style="display:grid;place-items:center;color:var(--muted);background:var(--panel2)">' + ico('link', 22) + '</div>';
}
function openVideoSpec(vi) {
  state.vspec = vi;
  var s = (DATA.videos || {}).especialidades[vi];
  setCrumb('Videos · ' + s.nombre);
  var q = norm(state.q);
  var list = s.videos.filter(function (v) { return !q || norm(v.titulo + ' ' + (v.comentario || '')).indexOf(q) >= 0; });
  var seen = s.videos.filter(function (v) { return PROG.videos[v.id]; }).length;
  var h = '<div class="row" style="margin-bottom:12px"><button class="btn soft" data-nav="videos">&larr; Videos</button><span class="badge" style="margin-left:auto">' + seen + '/' + s.videos.length + ' vistos</span></div>';
  h += '<div class="h2">' + esc(s.nombre) + '</div><div class="sub">' + s.videos.length + ' videos</div>' + (function () { var f = findCapBySpec(s.nombre); return f ? '<a class="btn ghost" data-nav="l|' + f.mi + '|' + f.ci + '" style="margin-left:auto">' + ico('book', 15) + ' Libro (PDF) · ' + f.cap.n + '</a>' : ''; })() + '<img class="course-cover" src="' + coverFor(s.nombre) + '" alt="' + esc(s.nombre) + '" style="max-height:170px;aspect-ratio:auto">';
  h += '<div class="grid">';
  list.forEach(function (v) {
    var done = PROG.videos[v.id];
    h += '<div class="card" style="padding:12px"><div style="position:relative;cursor:pointer" data-play="' + esc(v.id) + '">' + videoThumb(v.url, v) +
      '<div style="position:absolute;inset:0;display:grid;place-items:center;background:rgba(15,23,42,.18);border-radius:9px">' + ico('play', 26) + '</div></div>' +
      '<h3 style="font-size:14px;margin-top:8px">' + esc(v.titulo) + '</h3>' +
      '<div class="meta">' + '<span class="badge soft">' + (v.youtubeId ? ico('youtube', 12) + ' se reproduce aquí' : ico('file-video', 12) + ' material de la plataforma') + '</span>' +
      '<button class="badge ' + (done ? 'ok' : 'soft') + '" data-vseen="' + esc(v.id) + '">' + (done ? '✓ Visto' : 'Marcar visto') + '</button></div>' +
      (v.comentario ? '<details style="margin-top:6px"><summary style="color:var(--warn);font-size:12px;font-weight:600">' + ico('lightbulb', 13) + ' Nota de estudio</summary><div class="callout warn" style="margin-top:6px">' + esc(v.comentario) + '</div></details>' : '') +
      '</div>';
  });
  h += '</div>';
  $('#content').innerHTML = '<div class="wrap">' + h + '</div>';
  refreshIcons();
  $$('[data-vseen]').forEach(function (b) { b.onclick = function () {
    var k = b.getAttribute('data-vseen');
    if (PROG.videos[k]) delete PROG.videos[k]; else PROG.videos[k] = Date.now();
    save(); openVideoSpec(vi);
  }; });
  $$('[data-play]').forEach(function (d) { d.onclick = function () {
    var v = s.videos.filter(function (x) { return x.id === d.getAttribute('data-play'); })[0];
    playVideo(v);
  }; });
}
function playVideo(v) {
  var overlay = document.createElement('div');
  overlay.style.cssText = 'position:fixed;inset:0;z-index:80;background:rgba(15,23,42,.75);display:grid;place-items:center;padding:16px';
  var yt = v.youtubeId || (function () {
    var m = String(v.url || '').match(/(?:youtu\.be\/|v=)([A-Za-z0-9_-]{11})/);
    return m ? m[1] : '';
  })();
  var embed = yt
    ? '<div style="position:relative;width:100%;max-width:880px;aspect-ratio:16/9"><iframe src="https://www.youtube.com/embed/' + yt + '?autoplay=1" style="position:absolute;inset:0;width:100%;height:100%;border:0;border-radius:12px" allow="autoplay; encrypted-media" allowfullscreen title="' + esc(v.titulo) + '"></iframe></div>'
    : '<div style="background:#fff;border-radius:12px;padding:26px;max-width:520px;text-align:center"><p style="font-weight:600;margin-bottom:8px">' + esc(v.titulo) + '</p><p class="sub" style="margin:0">Este material no tiene video embebido; su contenido está integrado en la plataforma (apuntes, documentos y cuestionarios).</p></div>';
  overlay.innerHTML = '<div style="width:100%;max-width:920px"><div class="row" style="margin-bottom:10px;color:#fff"><b style="font-size:15px">' + esc(v.titulo) + '</b>' +
    '<button class="btn soft" id="vcClose" style="margin-left:auto">Cerrar ✕</button></div>' + embed + '</div>';
  document.body.appendChild(overlay);
  overlay.onclick = function (e) { if (e.target === overlay) overlay.remove(); };
  $('#vcClose', overlay).onclick = function () { overlay.remove(); };
}