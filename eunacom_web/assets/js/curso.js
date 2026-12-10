function renderCursoList() {
  var m = DATA.curso[state.mod] || DATA.curso[0], s = m.specialties[state.spec] || m.specialties[0];
  setCrumb('Curso · ' + m.name + ' › ' + s.name);
  var q = norm(state.q);
  var list = s.classes.map(function (c, i) { return { i: i, c: c }; }).filter(function (o) {
    return !q || norm(o.c.t + ' ' + (o.c.code || '') + ' ' + (o.c.sum || '') + ' ' + (o.c.art || '')).indexOf(q) >= 0;
  });
  var h = '<div class="h2">' + esc(s.name) + '</div><div class="sub">' + esc(m.name) + ' · ' + s.classes.length + ' clases</div>';
  h += '<img class="course-cover" src="' + coverFor(s.name) + '" alt="' + esc(s.name) + '" style="max-height:180px;aspect-ratio:auto;object-fit:cover">';
  if (q) h += '<div class="sub" style="color:var(--acc)">' + list.length + ' resultado(s)</div>';
  h += '<div class="grid">';
  list.forEach(function (o) {
    var c = o.c, seen = PROG.seen[ck(m.key, s.name, o.i)], fav = PROG.fav[ck(m.key, s.name, o.i)];
    h += '<div class="card click" data-nav="c|' + state.mod + '|' + state.spec + '|' + o.i + '"><h3>' + esc(c.t) + '</h3>' +
      '<div class="meta">' + (c.code ? '<span class="badge">' + esc(c.code) + '</span>' : '') + (c.sit ? '<span class="badge soft">' + esc(c.sit) + '</span>' : '') +
      (c.quiz.length ? '<span class="badge warn">quiz ' + c.quiz.length + '</span>' : '') +
      (fav ? '<span class="badge ok">★</span>' : '') + (seen ? '<span class="badge soft">visto</span>' : '') +
      '</div><p>' + esc((c.sum || c.art || '').slice(0, 140)) + '…</p></div>';
  });
  h += '</div>';
  $('#content').innerHTML = '<div class="wrap">' + h + '</div>';
}
function nextCls(d) {
  var s = DATA.curso[state.mod].specialties[state.spec];
  var i = state.cls + d;
  return (i >= 0 && i < s.classes.length) ? i : state.cls;
}
function renderClase() {
  var m = DATA.curso[state.mod], s = m.specialties[state.spec], c = s.classes[state.cls];
  var key = ck(m.key, s.name, state.cls);
  PROG.seen[key] = Date.now(); save();
  setCrumb(m.name + ' › ' + s.name + ' › ' + c.t);
  var fav = PROG.fav[key];
  var h = '<div class="row" style="margin-bottom:14px"><button class="btn soft" data-nav="c|' + state.mod + '|' + state.spec + '">&larr; ' + esc(s.name) + '</button>' +
    '<button class="btn ghost" id="favbtn">' + (fav ? '★ Favorita' : '☆ Guardar') + '</button>' +
    (function () { var p = window.specPdfFor ? specPdfFor(s.name, c.n) : null; return p ? '<a class="btn ghost" data-nav="pdf|' + p.mi + '|' + p.ci + '|' + p.idx + '" style="margin-left:auto">' + ico('file-text', 15) + ' PDF del tema</a>' : ''; })() +
    '<button class="btn soft" data-nav="c|' + state.mod + '|' + state.spec + '|' + nextCls(1) + '" style="margin-left:auto">Siguiente &rarr;</button></div>';
  h += '<div class="article"><div class="h2" style="font-size:24px">' + esc(c.t) + '</div>';
  h += '<div class="meta" style="display:flex;gap:8px;flex-wrap:wrap;margin:6px 0 14px">';
  if (c.code) h += '<span class="badge">' + esc(c.code) + '</span>';
  if (c.sit) h += '<span class="badge soft">' + esc(c.sit) + '</span>';
  h += '<span class="badge soft">' + esc(m.name) + ' · ' + esc(s.name) + '</span></div>';
  if (c.sum) h += '<div class="card" style="margin:10px 0;background:var(--panel2)"><div style="font-weight:700;color:var(--acc);margin-bottom:4px">Resumen</div><div style="white-space:pre-wrap">' + esc(c.sum) + '</div></div>';
  h += (c.art ? md(c.art) : '<p class="empty">Sin artículo disponible.</p>');
  if (c.pts.length) h += '<div class="section-title">Puntos clave</div><ul class="kp">' + c.pts.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') + '</ul>';
  h += '</div>';
  if (c.quiz.length) {
    h += '<div class="quiz"><div class="h2" style="font-size:18px">Quiz de la clase (' + c.quiz.length + ')</div>';
    c.quiz.forEach(function (qz, qi) {
      var qkey = key + '|q' + qi, got = PROG.quiz[qkey], right = qz.opts.filter(function (o) { return o.ok; })[0];
      if (!right) return;
      h += '<div class="qq"><div class="stem">' + (qi + 1) + '. ' + esc(qz.q) + '</div>';
      qz.opts.forEach(function (o) {
        var cls = '';
        if (got) { if (o.ok) cls = ' good'; else if (o.id === got) cls = ' bad'; }
        h += '<button class="opt' + cls + '" data-quiz="' + esc(qkey) + '" data-a="' + esc(o.id) + '"' + (got ? ' disabled' : '') + '>' + esc(o.id) + ') ' + esc(o.t) + '</button>';
      });
      if (got) h += '<div class="expl' + (got === right.id ? '' : ' bad') + '"><strong>' + (got === right.id ? '✓ Correcta' : '✗ Incorrecta · la correcta es ' + esc(right.id)) + '</strong>' + (right.e ? '<div style="margin-top:4px">' + md(right.e) + '</div>' : '') + '</div>';
      h += '</div>';
    });
    h += '</div>';
  }
  if (c.tr) h += '<div class="section-title">Transcripción</div><details style="margin-bottom:12px"><summary>Ver transcripción</summary><div class="card" style="margin-top:8px"><div class="article">' + esc(c.tr).replace(/\n/g, '<br>') + '</div></div></details>';
  $('#content').innerHTML = '<div class="wrap">' + h + '</div>';
  renderFoot();
  var fb = $('#favbtn');
  if (fb) fb.onclick = function () { if (PROG.fav[key]) delete PROG.fav[key]; else PROG.fav[key] = Date.now(); save(); renderClase(); renderNav(); };
}