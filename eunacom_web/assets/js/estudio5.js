// Tema unificado: bindings locales
function bindTema(sec, cap, t, key, si, ci, ti, view) {
  $$('[data-tv]').forEach(function (b) { b.onclick = function () { openTema(si, ci, ti, b.getAttribute('data-tv')); }; });
  $$('[data-temaDone]').forEach(function (b) { b.onclick = function () {
    PROG.tema[key] = PROG.tema[key] || {};
    if (PROG.tema[key].leido) delete PROG.tema[key].leido; else PROG.tema[key].leido = Date.now();
    save(); openTema(si, ci, ti, view);
  }; });
  $$('[data-favTema]').forEach(function (b) { b.onclick = function () {
    var k = b.getAttribute('data-favTema');
    PROG.tema[k] = PROG.tema[k] || {};
    if (PROG.tema[k].fav) delete PROG.tema[k].fav; else PROG.tema[k].fav = Date.now();
    save(); openTema(si, ci, ti, view);
  }; });
  $$('[data-quiz]').forEach(function (b) { b.onclick = function () {
    PROG.quiz[b.getAttribute('data-quiz')] = b.getAttribute('data-a'); save(); openTema(si, ci, ti, view);
  }; });
  $$('#temaVideo [data-embed]').forEach(function (d) { d.onclick = function () {
    d.innerHTML = '<div style="position:relative;padding-bottom:56.25%;height:0;background:#000"><iframe src="https://www.youtube.com/embed/' + d.getAttribute('data-embed') + '?autoplay=1" style="position:absolute;inset:0;width:100%;height:100%;border:0" allow="autoplay; encrypted-media" allowfullscreen title="Video del tema"></iframe></div>';
    PROG.tema[key] = PROG.tema[key] || {};
    PROG.tema[key].video = Date.now();
    (t.videos || []).forEach(function (v) { if (v.youtubeId === d.getAttribute('data-embed')) PROG.videos[v.id] = Date.now(); });
    save();
  }; });
}
