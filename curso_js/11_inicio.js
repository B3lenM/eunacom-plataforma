function renderInicio() {
  setCrumb('Inicio');
  var seen = seenCount(), tot = classTotals(), pct = tot ? Math.round(seen / tot * 100) : 0;
  var examsDone = Object.keys(PROG.exams).length;
  var exams = EXAM.reduce(function (n, m) { return n + m.specialties.reduce(function (x, s) { return x + s.exams.length; }, 0); }, 0);
  var favs = Object.keys(PROG.fav).length;
  var cont = null;
  for (var mi = 0; mi < CURSO.length && !cont; mi++) for (var si = 0; si < CURSO[mi].specialties.length && !cont; si++)
    for (var i = 0; i < CURSO[mi].specialties[si].classes.length; i++)
      if (!PROG.seen[ck(CURSO[mi].key, CURSO[mi].specialties[si].name, i)]) { cont = { mi: mi, si: si, i: i, c: CURSO[mi].specialties[si].classes[i], spec: CURSO[mi].specialties[si].name }; break; }
  var h = '<div class="hero"><span class="badge" style="margin-bottom:12px">Curso EUNACOM · completo y gratuito</span>' +
    '<h1>Todo el temario EUNACOM, en un solo lugar</h1>' +
    '<p>547 clases con artículos completos, 9254 preguntas en 350 exámenes, el Perfil de Conocimientos v3 (1556 códigos) y los temarios oficiales. Estudia, practica y mide tu avance sin conexión.</p>' +
    '<div class="row"><button class="btn" data-nav="curso">Empezar a estudiar →</button>' +
    '<button class="btn ghost" data-nav="examenes">Practicar con exámenes</button>' +
    '<button class="btn soft" data-nav="temario">Ver temario oficial</button></div></div>';
  h += '<div class="statcards">' +
    '<div class="statbox"><div class="v">' + pct + '%</div><div class="k">Clases vistas</div></div>' +
    '<div class="statbox"><div class="v">' + seen + '</div><div class="k">de ' + tot + ' clases</div></div>' +
    '<div class="statbox"><div class="v">' + answeredQuizCount() + '</div><div class="k">Preguntas de quiz</div></div>' +
    '<div class="statbox"><div class="v">' + examsDone + '</div><div class="k">de ' + exams + ' exámenes</div></div>' +
    '<div class="statbox"><div class="v">' + favs + '</div><div class="k">Favoritas</div></div></div>';
  if (cont) {
    h += '<div class="section-title">Continuar donde quedaste</div>' +
      '<div class="card click" data-nav="c|' + cont.mi + '|' + cont.si + '|' + cont.i + '"><h3>' + esc(cont.c.t) + '</h3><div class="meta"><span class="badge soft">' + esc(cont.spec) + '</span>' + (cont.c.code ? '<span class="badge">' + esc(cont.c.code) + '</span>' : '') + '</div><p>' + esc((cont.c.sum || cont.c.art || '').slice(0, 160)) + '…</p></div>';
  }
  h += '<div class="section-title">Explorar</div><div class="quick">' +
    '<div class="card click" data-nav="curso"><h3>📚 Curso completo</h3><p>547 clases agrupadas por módulo y especialidad.</p></div>' +
    '<div class="card click" data-nav="examenes"><h3>📝 Exámenes</h3><p>350 pruebas por tema con cronómetro y corrección.</p></div>' +
    '<div class="card click" data-nav="perfil"><h3>🎯 Perfil V3</h3><p>1556 códigos oficiales del Perfil de Conocimientos.</p></div>' +
    '<div class="card click" data-nav="temario"><h3>📑 Temario oficial</h3><p>' + TEMARIO.length + ' documentos oficiales.</p></div>' +
    '</div>';
  $('#content').innerHTML = '<div class="wrap">' + h + '</div>';
  renderFoot();
}