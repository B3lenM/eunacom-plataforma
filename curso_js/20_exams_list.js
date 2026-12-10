function clearExamTimer() { if (window._et) { clearInterval(window._et); window._et = null; } }
function renderExamenes() {
  clearExamTimer();
  var m = EXAM[state.m] || EXAM[0], s = m.specialties[state.s] || m.specialties[0];
  setCrumb('Exámenes · ' + m.name + ' › ' + s.name);
  var h = '<div class="h2">📝 ' + esc(s.name) + '</div><div class="sub">' + s.exams.length + ' exámenes · ' + s.exams.reduce(function (n, e) { return n + e.q.length; }, 0) + ' preguntas</div>';
  h += '<div class="grid">';
  s.exams.forEach(function (e, ei) {
    var done = PROG.exams[e.id];
    h += '<div class="card click" data-nav="x|' + state.m + '|' + state.s + '|' + ei + '"><h3>' + esc(e.n) + '</h3>' +
      '<div class="meta"><span class="badge soft">' + e.q.length + ' preguntas</span>' +
      (done ? '<span class="badge ok">✓ ' + done.correct + '/' + done.total + '</span>' : '<span class="badge">sin hacer</span>') + '</div>' +
      '<p>' + (done ? 'Volver a intentar' : 'Comenzar examen cronometrado') + '</p></div>';
  });
  h += '</div>';
  $('#content').innerHTML = '<div class="wrap">' + h + '</div>';
}
function fmtTime(sec) { var m2 = Math.floor(sec / 60), s2 = sec % 60; return m2 + ':' + (s2 < 10 ? '0' : '') + s2; }
function runExam(ei) {
  clearExamTimer();
  var m = EXAM[state.m], s = m.specialties[state.s], ex = s.exams[ei];
  state.e = ei;
  state.exam = { answers: {}, idx: 0, total: ex.q.length, remaining: ex.q.length * 60 };
  renderExam();
  startExamTimer(state.exam);
}
function startExamTimer(ex) {
  clearExamTimer();
  window._et = setInterval(function () {
    ex.remaining--;
    var t = $('#timer'); if (t) { t.textContent = fmtTime(Math.max(0, ex.remaining)); if (ex.remaining <= 90) t.classList.add('danger'); }
    if (ex.remaining <= 0) finishExam(true);
  }, 1000);
}