function renderInicio() {
  setCrumb('Inicio');
  var seen = seenCount(), tot = countClasses(DATA.curso || []), pct = tot ? Math.round(seen / tot * 100) : 0;
  var exams = (DATA.examenes || []).reduce(function (n, m) { return n + m.specialties.reduce(function (x, s) { return x + s.exams.length; }, 0); }, 0);
  var fcTotal = (DATA['flashcards-index'] || []).reduce(function (n, f) { return n + (f.count || 0); }, 0);
  var h = '<div class="hero"><span class="badge" style="margin-bottom:12px">Plataforma EUNACOM · gratuita</span>' +
    '<h1>Todo tu estudio EUNACOM, en un solo lugar</h1>' +
    '<p>547 clases con artículos completos, 9.254 preguntas en 350 exámenes, 19 reconstrucciones reales, ' + fcTotal.toLocaleString('es-CL') + ' flashcards, el Perfil V3 y MedLingo interactivo. Sin registros ni pagos.</p>' +
    '<div class="row"><button class="btn" data-nav="estudio">Empezar a estudiar →</button>' +
    '<button class="btn ghost" data-nav="examenes">Practicar exámenes</button></div></div>';
  h += '<div class="statcards">' +
    '<div class="statbox"><div class="v">' + pct + '%</div><div class="k">Clases vistas</div></div>' +
    '<div class="statbox"><div class="v">' + seen + '</div><div class="k">de ' + tot + ' clases</div></div>' +
    '<div class="statbox"><div class="v">' + totalExamsDone() + '</div><div class="k">Exámenes realizados</div></div>' +
    '<div class="statbox"><div class="v">' + (DATA['flashcards-index'] || []).length + '</div><div class="k">Mazos de flashcards</div></div>' +
    '<div class="statbox"><div class="v">' + Object.keys(PROG.fav).length + '</div><div class="k">Favoritas</div></div></div>';

  // catálogo de cursos (con foto)
  var cursos = DATA.cursos || [];
  if (cursos.length) {
    h += '<div class="section-title">Cursos</div><div class="grid">';
    cursos.forEach(function (c, i) {
      var cov = c.cover || '';
      h += '<div class="card click" data-nav="estudio">' +
        (cov ? '<img class="course-cover" loading="lazy" decoding="async" src="' + esc(cov) + '" alt="' + esc(c.nombre) + '">'
             : '<div class="course-cover" style="display:grid;place-items:center;background:linear-gradient(140deg,var(--acc-soft),var(--lav));color:var(--acc-ink);font-family:var(--serif);font-size:30px;margin-bottom:13px">' + esc((c.nombre || '?').charAt(0)) + '</div>') +
        '<div class="meta"><span class="badge">' + esc(c.kicker || '') + '</span>' + (c.badge ? '<span class="badge ok">' + esc(c.badge) + '</span>' : '') + '</div>' +
        '<h3>' + esc(c.nombre) + '</h3><p>' + esc((c.resumen || '').slice(0, 130)) + '</p>' +
        '<div class="meta" style="margin-top:8px"><span class="badge soft">' + esc(c.duracion || '') + '</span><span class="badge soft">' + esc(c.modalidad || '') + '</span></div></div>';
    });
    h += '</div>';
  }

  // catálogo de especialidades con videos (del Excel) con foto
  var vdata = DATA.videos || {};
  var specs = vdata.especialidades || [];
  if (specs.length) {
    h += '<div class="section-title">Videos por especialidad</div><div class="grid">';
    specs.forEach(function (s, si) {
      var seen = s.videos.filter(function (x) { return PROG.videos[x.id]; }).length;
      h += '<div class="card click" data-nav="sec|' + si + '"><img class="course-cover" loading="lazy" decoding="async" src="' + esc(coverFor(s.nombre, s.id)) + '" alt="' + esc(s.nombre) + ' — portada del manual">' +
        '<h3>' + esc(s.nombre) + '</h3><div class="meta"><span class="badge">' + s.videos.length + ' videos</span>' +
        (seen ? '<span class="badge ok">' + seen + ' vistos</span>' : '') + '</div></div>';
    });
    h += '</div>';
  }

  // continuar
  var cont = null;
  (DATA.curso || []).forEach(function (m, mi) { m.specialties.forEach(function (s, si) {
    s.classes.forEach(function (c, i) { if (!cont && !PROG.seen[ck(m.key, s.name, i)]) cont = { mi: mi, si: si, i: i, c: c, spec: s.name }; });
  }); });
  if (cont) {
    var rutaCont = (typeof rutaTemaDe === 'function') ? rutaTemaDe(cont.c.lesson_number, cont.spec) : 'estudio';
    h += '<div class="section-title">Continuar donde quedaste</div>' +
      '<div class="card click" data-nav="' + esc(rutaCont) + '"><div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap"><img class="cover-thumb" style="width:130px;max-width:100%;flex:0 1 130px" loading="lazy" decoding="async" src="' + esc(coverFor(cont.spec)) + '" alt="' + esc(cont.spec) + ' — portada del manual"><div style="flex:1 1 200px;min-width:0"><h3>' + esc(cont.c.t) + '</h3><div class="meta"><span class="badge soft">' + esc(cont.spec) + '</span>' + (cont.c.code ? '<span class="badge">' + esc(cont.c.code) + '</span>' : '') + '<span class="badge soft">seguir en Estudio</span></div><p>' + esc((cont.c.sum || cont.c.art || '').replace(/\s+/g, ' ').slice(0, 150)) + '…</p></div></div></div>';
  }

  // explorar secciones
  h += '<div class="section-title">Explorar</div><div class="quick">' +
    '<div class="card click" data-nav="estudio"><h3>' + ico('graduation-cap', 18) + ' Estudio</h3><p>Cursos, videos y libro unificados por especialidad.</p></div>' +
    '<div class="card click" data-nav="estudio"><h3>' + ico('book-open', 18) + ' Libro y apuntes</h3><p>547 PDFs y artículos dentro de cada tema.</p></div>' +
    '<div class="card click" data-nav="pruebas"><h3>' + ico('file-stack', 18) + ' Pruebas y repasos</h3><p>Ensayos, solucionarios y repasos del curso.</p></div>' +
    '<div class="card click" data-nav="examenes"><h3>' + ico('file-pen-line', 18) + ' Exámenes</h3><p>350 pruebas cronometradas con corrección.</p></div>' +
    
    '<div class="card click" data-nav="reconstrucciones"><h3>' + ico('history', 18) + ' Reconstrucciones</h3><p>19 exámenes reales 2013–2026, con imágenes originales.</p></div>' +
    '<div class="card click" data-nav="flashcards"><h3>' + ico('layers', 18) + ' Flashcards</h3><p>' + fcTotal.toLocaleString('es-CL') + ' tarjetas de repaso.</p></div>' +
    '<div class="card click" data-nav="medlingo"><h3>' + ico('graduation-cap', 18) + ' MedLingo</h3><p>Micro-lecciones interactivas por especialidad.</p></div>' +
    '<div class="card click" data-nav="perfil"><h3>' + ico('target', 18) + ' Perfil V3</h3><p>1.556 códigos oficiales del temario.</p></div>' +
    '</div>';
  $('#content').innerHTML = '<div class="wrap">' + h + '</div>';
  renderFoot(); refreshIcons();
}