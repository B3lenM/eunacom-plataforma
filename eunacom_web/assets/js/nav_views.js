function renderNav() {
  var n = $('#nav'), html = '';
  if (state.view === 'cuest' || state.view === 'run' || state.view === 'res') {
    const lista = cuestLista();
    const c = cuestProg();
    html += navItem('clipboard-list', 'Todos los cuestionarios', lista.length, 'cuest', state.view === 'cuest');
    const errN = Object.keys(c.err).filter(function (k) { return (c.err[k] || {}).veces > 0; }).length;
    if (errN) html += navItem('target', 'Banco de errores', errN, 'cuestcfg|@errores');
    if (Object.keys(c.flags).length) html += navItem('flag', 'Preguntas marcadas', Object.keys(c.flags).length, 'cuestcfg|@marcadas');
    if (c.run) html += navItem('play-circle', 'Sesión en curso', c.run.orden.length - Object.keys(c.run.resp).length, 'run', state.view === 'run');
    html += '<div class="lbl" style="margin-top:16px">Por grupo</div>';
    const grupos = {};
    lista.forEach(function (x) { grupos[x.grupoNombre] = (grupos[x.grupoNombre] || 0) + 1; });
    Object.keys(grupos).forEach(function (g) { html += navItem('folder', g, grupos[g], 'cuest', false); });
    html += '<div class="lbl" style="margin-top:16px">Recientes</div>';
    (c.hist || []).slice(0, 6).forEach(function (hx) { html += navItem('history', hx.nombre + ' · ' + hx.pct + '%', null, 'res|' + hx.id, state.cuestHistId === hx.id); });
  } else if (state.view === 'prog') {
    html += navItem('gauge', 'Resumen', null, 'prog|resumen', state.progTab === 'resumen' || !state.progTab);
    html += navItem('list-checks', 'Historial', null, 'prog|historial', state.progTab === 'historial');
    html += navItem('activity', 'Áreas de mejora', null, 'prog|areas', state.progTab === 'areas');
    html += navItem('target', 'Banco de errores', Object.keys(cuestProg().err).filter(function (k) { return (cuestProg().err[k] || {}).veces > 0; }).length, 'prog|banco', state.progTab === 'banco');
    html += navItem('database', 'Respaldo', null, 'prog|datos', state.progTab === 'datos');
  } else if (state.view === 'estudio') {
    (DATA.secciones || []).forEach(function (s, si) {
      var st = secStats(s);
      html += navItem('book-open', s.nombre, st.completos + '/' + st.temas, 'sec|' + si, state.sec === si);
    });
  } else if (state.view === 'sec' || state.view === 'tema') {
    if (state.view === 'tema') html += navItem('star', 'Favoritas', favCount(), 'fav');
    var secN = (DATA.secciones || [])[state.sec] || { capitulos: [] };
    secN.capitulos.forEach(function (c, ci) {
      var st2 = temaStats(c);
      html += navItem('folder', c.nombre, st2.temas, 'sec|' + state.sec + '|' + ci, state.ci === ci);
      if (state.ci === ci) c.temas.forEach(function (t, ti) {
        var key = temaKey(secN, c, t), p = PROG.tema[key] || {};
        html += navItem(p.leido ? 'check-circle' : 'dot', t.titulo, null, 'tema|' + state.sec + '|' + ci + '|' + ti, state.ti === ti);
      });
    });
  } else if (state.view === 'inicio') {
    html += navItem('home', 'Inicio', null, 'home', true);
    html += navItem('book-open', 'Estudio', (DATA.secciones || []).length + ' secciones', 'estudio');
    html += navItem('file-pen-line', 'Exámenes', null, 'examenes');
    html += navItem('file-stack', 'Pruebas y repasos', null, 'pruebas');
    html += navItem('history', 'Reconstrucciones', null, 'reconstrucciones');
    html += navItem('layers', 'Flashcards', null, 'flashcards');
    html += navItem('sparkles', 'MedLingo', null, 'medlingo');
    html += navItem('target', 'Perfil V3', null, 'perfil');
    html += navItem('library', 'Recursos', null, 'recursos');
    html += '<div class="lbl" style="margin-top:18px">Atajos</div>';
    html += navItem('star', 'Favoritas', favCount(), 'fav');
  } else if (state.view === 'ZZZcurso') {
    (DATA.curso || []).forEach(function (m, mi) {
      html += '<div class="lbl">' + esc(m.name) + '</div>';
      m.specialties.forEach(function (s, si) {
        var done = s.classes.filter(function (c, i) { return PROG.seen[ck(m.key, s.name, i)]; }).length;
        html += navItem('dot', s.name, done + '/' + s.classes.length, 'c|' + mi + '|' + si, mi === state.mod && si === state.spec);
      });
    });
  } else if (state.view === 'examenes') {
    (DATA.examenes || []).forEach(function (m, mi) {
      html += '<div class="lbl">' + esc(m.name) + '</div>';
      m.specialties.forEach(function (s, si) {
        var done = s.exams.filter(function (e) { return PROG.exams[e.id]; }).length;
        html += navItem('dot', s.name, done + '/' + s.exams.length, 'e|' + mi + '|' + si, mi === state.m && si === state.s);
      });
    });
  } else if (state.view === 'ZZZlibros') {
    (DATA.libros || {}).modulos && (DATA.libros.modulos || []).forEach(function (m, mi) {
      html += '<div class="lbl">' + esc(m.name) + '</div>';
      m.capitulos.forEach(function (c, ci) {
        var read = c.pdfs.filter(function (p) { return PROG.pdfRead[m.modulo + '/' + c.dir + '/' + p.file]; }).length;
        html += navItem('book', c.capitulo, read + '/' + c.n, 'l|' + mi + '|' + ci, state.libroCap && state.libroCap.ci === ci);
      });
    });
  } else if (state.view === 'ZZZvideos') {
    ((DATA.videos || {}).especialidades || []).forEach(function (s, si) {
      var seen = s.videos.filter(function (v) { return PROG.videos[v.id]; }).length;
      html += navItem('play-circle', s.name, (seen ? seen + '/' : '') + s.videos.length, 'v|' + si, si === state.vspec);
    });
  } else if (state.view === 'pruebas') {
    var v = DATA.videos || {};
    [['ensayos', 'Ensayos', (v.ensayos || []).length], ['documentos', 'Documentos útiles', (v.documentos || []).length],
     ['repasos', 'Repasos', (v.repasos || []).length], ['recon', 'Reconstrucciones', (v.recon_repasos || []).length],
     ['pediatria', 'Pruebas Pediatría', (v.pediatria_pruebas || []).length], ['notas', 'Novedades', (v.notas || []).length]].forEach(function (t, ti) {
      html += navItem('file-stack', t[1], t[2], 'pruebas|' + t[0], state.pruebasTab === t[0]);
    });
  } else if (state.view === 'perfil') {
    (DATA.perfil || []).forEach(function (a, ai) {
      html += '<div class="lbl">' + esc(a.name) + '</div>';
      a.specialties.forEach(function (s, si) {
        var n = 0; Object.keys(s.sections).forEach(function (k) { n += s.sections[k].length; });
        html += navItem('dot', s.name, n, 'p|' + ai + '|' + si, ai === state.area && si === state.aspec);
      });
    });
  } else if (state.view === 'flashcards') {
    (DATA['flashcards-index'] || []).forEach(function (f, fi) {
      html += navItem('layers', f.name, f.count, 'fc|' + fi, fi === state.fc);
    });
  } else if (state.view === 'reconstrucciones') {
    (DATA.reconstrucciones_list || []).forEach(function (r, ri) {
      html += navItem('history', r.title, r.qc, 'r|' + ri, ri === state.rec);
    });
  } else if (state.view === 'medlingo') {
    (DATA['medlingo-modules'] || []).forEach(function (m, mi) {
      html += navItem('graduation-cap', m.name, null, 'ml|' + mi, mi === state.mlMod);
    });
  } else if (state.view === 'temario') {
    (DATA.temario || []).forEach(function (d, di) {
      html += navItem('file-text', d.t, null, 't|' + di, di === state.doc);
    });
  } else if (state.view === 'recursos') {
    html += navItem('newspaper', 'Blog', null, 'blog');
    html += navItem('help-circle', 'Preguntas frecuentes', null, 'faq');
    html += navItem('school', 'Convalidación', null, 'convalidacion');
    html += navItem('building', 'Escuelas de medicina', null, 'escuelas');
  }
  n.innerHTML = html;
  refreshIcons();
}