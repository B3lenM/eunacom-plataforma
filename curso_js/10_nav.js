function navItem(ico, label, count, key, on) {
  return '<button class="item' + (on ? ' on' : '') + '" data-nav="' + esc(key) + '"><span class="ico">' + ico + '</span>' + esc(label) + (count != null ? '<span class="count">' + count + '</span>' : '') + '</button>';
}
function setCrumb(t) { var el = $('#crumb'); if (el) el.textContent = t; }
function renderFoot() {
  var seen = seenCount(), tot = classTotals(), pct = tot ? Math.round(seen / tot * 100) : 0;
  var examsDone = Object.keys(PROG.exams).length;
  $('#foot').innerHTML = '<div style="margin-bottom:6px">Progreso: <b>' + pct + '%</b> (' + seen + '/' + tot + ' clases)</div>' +
    '<div style="height:6px;background:var(--panel2);border-radius:5px;overflow:hidden"><div style="height:100%;width:' + pct + '%;background:linear-gradient(90deg,var(--acc),var(--acc2));border-radius:5px;transition:.4s"></div></div>' +
    '<div style="margin-top:8px;color:var(--faint)">Exámenes hechos: <b style="color:var(--txt)">' + examsDone + '</b></div>';
}
function renderNav() {
  var n = $('#nav'), html = '';
  if (state.view === 'inicio') {
    html += navItem('🏠', 'Inicio', null, 'home', true);
    html += navItem('📚', 'Curso (547 clases)', null, 'curso');
    html += navItem('📝', 'Exámenes y simulacros', null, 'examenes');
    html += navItem('🎯', 'Perfil V3 (temario)', null, 'perfil');
    html += navItem('📑', 'Temario oficial', null, 'temario');
    html += '<div class="lbl" style="margin-top:20px">Atajos</div>';
    html += navItem('⭐', 'Favoritas', Object.keys(PROG.fav).length, 'fav');
  } else if (state.view === 'curso') {
    CURSO.forEach(function (m, mi) {
      html += '<div class="lbl">' + esc(m.name) + '</div>';
      m.specialties.forEach(function (s, si) {
        var done = s.classes.filter(function (c, i) { return PROG.seen[ck(m.key, s.name, i)]; }).length;
        html += navItem('·', s.name, done + '/' + s.classes.length, 'c|' + mi + '|' + si, mi === state.mod && si === state.spec);
      });
    });
  } else if (state.view === 'examenes') {
    EXAM.forEach(function (m, mi) {
      html += '<div class="lbl">' + esc(m.name) + '</div>';
      m.specialties.forEach(function (s, si) {
        var done = s.exams.filter(function (e) { return PROG.exams[e.id]; }).length;
        html += navItem('·', s.name, done + '/' + s.exams.length, 'e|' + mi + '|' + si, mi === state.m && si === state.s);
      });
    });
  } else if (state.view === 'perfil') {
    PERFIL.forEach(function (a, ai) {
      html += '<div class="lbl">' + esc(a.name) + '</div>';
      a.specialties.forEach(function (s, si) {
        var n = 0; Object.keys(s.sections).forEach(function (k) { n += s.sections[k].length; });
        html += navItem('·', s.name, n, 'p|' + ai + '|' + si, ai === state.area && si === state.aspec);
      });
    });
  } else if (state.view === 'temario') {
    TEMARIO.forEach(function (d, di) {
      html += navItem('📄', d.t, null, 't|' + di, di === state.doc);
    });
  }
  n.innerHTML = html;
}