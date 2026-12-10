function renderCursoList() {
  var m = CURSO[state.mod] || CURSO[0], s = m.specialties[state.spec] || m.specialties[0];
  setCrumb('Curso · ' + m.name + ' › ' + s.name);
  var q = norm(state.q);
  var list = s.classes.map(function (c, i) { return { i: i, c: c }; }).filter(function (o) {
    return !q || norm(o.c.t + ' ' + (o.c.code || '') + ' ' + (o.c.sum || '') + ' ' + (o.c.art || '')).indexOf(q) >= 0;
  });
  var h = '<div class="h2">' + esc(s.name) + '</div><div class="sub">' + esc(m.name) + ' · ' + s.classes.length + ' clases</div>';
  if (q) h += '<div class="sub" style="color:var(--acc)">' + list.length + ' resultado(s) para «' + esc(state.q) + '»</div>';
  h += '<div class="grid">';
  list.forEach(function (o) {
    var c = o.c, seen = PROG.seen[ck(m.key, s.name, o.i)], fav = PROG.fav[ck(m.key, s.name, o.i)];
    h += '<div class="card click" data-nav="c|' + state.mod + '|' + state.spec + '|' + o.i + '"><h3>' + esc(c.t) + '</h3>' +
      '<div class="meta">' + (c.code ? '<span class="badge">' + esc(c.code) + '</span>' : '') + (c.sit ? '<span class="badge soft">' + esc(c.sit) + '</span>' : '') +
      (c.quiz.length ? '<span class="badge warn">quiz ' + c.quiz.length + '</span>' : '') +
      (fav ? '<span class="badge ok">★</span>' : '') + (seen ? '<span class="badge soft">visto</span>' : '') +
      '</div><p>' + esc((c.sum || c.art || '').slice(0, 150)) + '…</p></div>';
  });
  h += '</div>';
  $('#content').innerHTML = '<div class="wrap">' + h + '</div>';
}
function nextCls(d) {
  var s = CURSO[state.mod].specialties[state.spec];
  var i = state.cls + d;
  return (i >= 0 && i < s.classes.length) ? i : state.cls;
}