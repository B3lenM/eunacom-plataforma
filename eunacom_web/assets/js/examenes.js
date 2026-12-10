function clearExamTimer() { if (window._et) { clearInterval(window._et); window._et = null; } }
function renderExamenes() {
  clearExamTimer();
  var m = DATA.examenes[state.m] || DATA.examenes[0], s = m.specialties[state.s] || m.specialties[0];
  setCrumb('Exámenes · ' + m.name + ' › ' + s.name);
  var h = '<div class="h2">' + esc(s.name) + '</div><div class="sub">' + s.exams.length + ' exámenes · ' + s.exams.reduce(function (n, e) { return n + e.q.length; }, 0) + ' preguntas</div>';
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
  var s = DATA.examenes[state.m].specialties[state.s], ex = s.exams[ei];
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
function renderExam() {
  var ex = state.exam, exam = DATA.examenes[state.m].specialties[state.s].exams[state.e], qq = exam.q[ex.idx];
  setCrumb('Examen · ' + exam.n);
  var answered = Object.keys(ex.answers).length;
  var dots = exam.q.map(function (_, i) { return '<span class="' + (i === ex.idx ? 'on' : (ex.answers[i] ? 'done' : '')) + '" data-goto="' + i + '">' + (i + 1) + '</span>'; }).join('');
  var h = '<div class="exam-toolbar"><span style="font-weight:700">' + esc(exam.n) + '</span>' +
    '<span class="badge soft">' + (ex.idx + 1) + ' / ' + ex.total + '</span>' +
    '<span class="badge soft">' + answered + '</span>' +
    '<span class="timer" id="timer">' + fmtTime(ex.remaining) + '</span>' +
    '<button class="btn" id="finish">Finalizar</button></div>';
  h += '<div class="card" style="margin-bottom:12px"><div style="color:var(--faint);font-size:12px;margin-bottom:6px">Pregunta ' + (ex.idx + 1) + ' de ' + ex.total + '</div>' +
    '<div style="font-weight:600;white-space:pre-wrap;margin-bottom:12px">' + esc(qq.q) + '</div>';
  qq.opts.forEach(function (o) {
    var sel = ex.answers[ex.idx] === o.id;
    h += '<button class="opt" style="background:' + (sel ? 'var(--acc)' : 'var(--panel)') + ';color:' + (sel ? '#fff' : 'var(--txt)') + '" data-opta="' + esc(o.id) + '">' + esc(o.id) + ') ' + esc(o.t) + '</button>';
  });
  h += '</div><div class="dots">' + dots + '</div>' +
    '<div class="row" style="margin-top:14px">' +
    '<button class="btn soft" id="prev"' + (ex.idx === 0 ? ' disabled style="opacity:.4"' : '') + '>&larr; Anterior</button>' +
    '<button class="btn" id="next">' + (ex.idx === ex.total - 1 ? 'Terminar ✓' : 'Siguiente &rarr;') + '</button></div>';
  $('#content').innerHTML = '<div class="wrap" style="max-width:760px">' + h + '</div>';
  $('#prev').onclick = function () { if (ex.idx > 0) { ex.idx--; renderExam(); } };
  $('#next').onclick = function () { if (ex.idx < ex.total - 1) { ex.idx++; renderExam(); } else finishExam(); };
  $('#finish').onclick = function () { finishExam(); };
  $$('.dots span').forEach(function (d) { d.onclick = function () { ex.idx = +d.getAttribute('data-goto'); renderExam(); }; });
  $$('[data-opta]').forEach(function (b) { b.onclick = function () { ex.answers[ex.idx] = b.getAttribute('data-opta'); renderExam(); }; });
}
function finishExam(auto) {
  clearExamTimer();
  var exam = DATA.examenes[state.m].specialties[state.s].exams[state.e], ex = state.exam || {};
  var correct = 0, total = exam.q.length;
  exam.q.forEach(function (q, i) { if (ex.answers[i] === q.a) correct++; });
  PROG.exams[exam.id] = { correct: correct, total: total, answers: ex.answers || {}, ts: Date.now() };
  save();
  var pct = total ? Math.round(correct / total * 100) : 0;
  var color = pct >= 80 ? 'var(--ok)' : (pct >= 55 ? 'var(--warn)' : 'var(--bad)');
  var h = '<div class="score"><div class="big" style="color:' + color + '">' + pct + '%</div>' +
    '<p class="sub">' + correct + ' de ' + total + ' correctas' + (auto ? ' · tiempo agotado' : '') + '</p>' +
    '<div class="row" style="justify-content:center"><button class="btn" data-nav="x|' + state.m + '|' + state.s + '">Volver a exámenes</button>' +
    '<button class="btn soft" id="repeat">Repetir</button></div></div>';
  $('#content').innerHTML = '<div class="wrap" style="max-width:760px">' + h + '<div class="section-title">Revisión de respuestas</div>' +
    exam.q.map(function (q, i) {
      var got = ex.answers[i], ok = got === q.a;
      return '<div class="card qq"><div class="stem">' + (i + 1) + '. ' + esc(q.q) + '</div>' +
        '<div style="font-size:13px;margin:6px 0">' + (ok ? '<span class="badge ok">✓ Correcta</span>' : (got == null ? '<span class="badge soft">Sin responder</span>' : '<span class="badge" style="background:#fdecec;color:var(--bad)">✗ ' + esc(got) + '</span>')) +
        ' <span class="badge">Correcta: ' + esc(q.a) + '</span></div>' +
        '<div class="expl' + (ok ? '' : ' bad') + '">' + md(q.e) + (q.we ? '<div style="margin-top:6px">' + md(q.we) + '</div>' : '') + '</div></div>';
    }).join('') + '</div>';
  $('#repeat').onclick = function () { runExam(state.e); };
  renderFoot();
}