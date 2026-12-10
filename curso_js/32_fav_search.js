function renderFav() {
  setCrumb('⭐ Favoritas');
  var items = [];
  CURSO.forEach(function (m, mi) { m.specialties.forEach(function (s, si) {
    s.classes.forEach(function (c, i) { if (PROG.fav[ck(m.key, s.name, i)]) items.push({ m: mi, s: si, i: i, c: c, spec: s.name }); });
  }); });
  var h = '<div class="h2">⭐ Favoritas</div><div class="sub">' + items.length + ' clases guardadas</div>';
  if (!items.length) { $('#content').innerHTML = '<div class="wrap">' + h + '<div class="empty">Aún no guardas clases. Abre una clase y pulsa "☆ Guardar".</div></div>'; return; }
  h += '<div class="grid">' + items.map(function (o) {
    return '<div class="card click" data-nav="c|' + o.m + '|' + o.s + '|' + o.i + '"><h3>' + esc(o.c.t) + '</h3><div class="meta"><span class="badge soft">' + esc(o.spec) + '</span>' + (o.c.code ? '<span class="badge">' + esc(o.c.code) + '</span>' : '') + '</div><p>' + esc((o.c.sum || o.c.art || '').slice(0, 140)) + '…</p></div>';
  }).join('') + '</div>';
  $('#content').innerHTML = '<div class="wrap">' + h + '</div>';
}
function renderSearch(q) {
  setCrumb('Búsqueda: «' + state.q + '»');
  var nq = norm(q);
  var hits = [];
  CURSO.forEach(function (m, mi) { m.specialties.forEach(function (s, si) {
    s.classes.forEach(function (c, i) {
      if (norm(c.t + ' ' + (c.code || '') + ' ' + (c.sum || '') + ' ' + (c.art || '')).indexOf(nq) >= 0) hits.push({ m: mi, s: si, i: i, c: c, spec: s.name });
    });
  }); });
  var qhits = [];
  EXAM.forEach(function (m) { m.specialties.forEach(function (s) { s.exams.forEach(function (e) {
    e.q.forEach(function (qq) { if (norm(qq.q + ' ' + (qq.e || '')).indexOf(nq) >= 0) qhits.push({ q: qq, spec: s.name }); });
  }); }); });
  var h = '<div class="h2">Resultados para «' + esc(state.q) + '»</div>';
  h += '<div class="sub">' + hits.length + ' clases · ' + qhits.length + ' preguntas de examen</div>';
  if (hits.length) {
    h += '<div class="section-title">Clases (' + hits.length + ')</div><div class="grid">' + hits.slice(0, 60).map(function (o) {
      return '<div class="card click" data-nav="c|' + o.m + '|' + o.s + '|' + o.i + '"><h3>' + esc(o.c.t) + '</h3><div class="meta"><span class="badge soft">' + esc(o.spec) + '</span>' + (o.c.code ? '<span class="badge">' + esc(o.c.code) + '</span>' : '') + '</div><p>' + esc((o.c.sum || o.c.art || '').slice(0, 140)) + '…</p></div>';
    }).join('') + '</div>';
  }
  if (qhits.length) {
    h += '<div class="section-title">Preguntas relacionadas (' + qhits.length + ')</div>' + qhits.slice(0, 40).map(function (o) {
      return '<div class="card"><div style="font-weight:600">' + esc(o.q.q) + '</div><div class="meta" style="margin-top:8px"><span class="badge soft">' + esc(o.spec) + '</span><span class="badge">' + esc(o.q.a) + '</span></div></div>';
    }).join('');
  }
  if (!hits.length && !qhits.length) h += '<div class="empty">Sin resultados. Prueba con otro término.</div>';
  $('#content').innerHTML = '<div class="wrap">' + h + '</div>';
}