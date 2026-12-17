// ══════════════════════════════════════════════════════════════
// nav_views.js · Árbol lateral según la sección activa
// ══════════════════════════════════════════════════════════════
function navLbl(t) { return '<div class="lbl">' + esc(t) + '</div>'; }
function renderNav() {
  var n = $('#nav'); if (!n) return;
  var v = state.view, html = '';
  var g = seccionDe(v);
  var enSub = (v === 'sec' || v === 'tema');

  // ── 6 secciones principales ──
  html += navLbl('Principal');
  html += navItem('home', 'Inicio', null, 'home', v === 'inicio');
  html += navItem('book-open', 'Estudio', null, 'estudio', g === 'estudio' && !enSub);
  html += navItem('target', 'Practicar', null, 'practicar|banco', g === 'practicar');
  html += navItem('chart-line', 'Mi progreso', null, 'prog|resumen', v === 'prog');
  html += navItem('layers', 'Repaso', null, 'repaso|flash', g === 'repaso');
  html += navItem('library', 'Biblioteca', null, 'biblioteca|perfil', g === 'biblioteca');

  // ── Inicio: atajos ──
  if (v === 'inicio') {
    html += navLbl('Hoy');
    html += navItem('flame', 'Reto diario', (typeof rtoHechosHoy === 'function' ? rtoHechosHoy() + '/' + rtoTotalHoy() : null), 'reto');
    html += navItem('star', 'Favoritas', favCount(), 'fav');
    n.innerHTML = html; refreshIcons(); return;
  }

  // ── Practicar ──
  if (g === 'practicar') {
    var pt = state.practTab || (v === 'pruebas' ? 'ensayos' : v === 'reconstrucciones' ? 'recon' : 'banco');
    if (v === 'run' || v === 'res' || v === 'reto') pt = v;
    html += navLbl('Practicar');
    html += navItem('flame', 'Reto diario', (typeof rtoHechosHoy === 'function' ? rtoHechosHoy() + '/' + rtoTotalHoy() : null), 'reto', v === 'reto');
    html += navItem('timer', 'Simulacro oficial (180)', null, 'simulacro', v === 'simulacro');
    html += navItem('sliders-horizontal', 'Test a medida', null, 'amedida', v === 'amedida');
    html += navItem('clipboard-list', 'Banco de preguntas', null, 'practicar|banco', pt === 'banco' || v === 'cuest');
    html += navItem('file-stack', 'Ensayos y pruebas', null, 'practicar|ensayos', pt === 'ensayos' || v === 'pruebas');
    html += navItem('history', 'Reconstrucciones', null, 'practicar|recon', pt === 'recon' || v === 'reconstrucciones');
    html += navItem('file-pen-line', 'Exámenes del curso', null, 'practicar|examenes', pt === 'examenes' || v === 'examenes');
    if (v === 'cuest' || v === 'run' || v === 'res') {
      var cp = cuestProg();
      var errN = Object.keys(cp.err).filter(function (k) { return (cp.err[k] || {}).veces > 0; }).length;
      if (errN) html += navItem('target', 'Banco de errores', errN, 'cuestcfg|@errores');
      if (Object.keys(cp.flags).length) html += navItem('flag', 'Preguntas marcadas', Object.keys(cp.flags).length, 'cuestcfg|@marcadas');
      if (cp.run) html += navItem('play-circle', 'Sesión en curso', cp.run.orden.length - Object.keys(cp.run.resp).length, 'run', v === 'run');
      var recientes = (cp.hist || []).slice(0, 6);
      if (recientes.length) {
        html += navLbl('Recientes');
        recientes.forEach(function (hx) { html += navItem('history', hx.nombre + ' · ' + hx.pct + '%', null, 'res|' + hx.id, state.cuestHistId === hx.id); });
      }
    }
    n.innerHTML = html; refreshIcons(); return;
  }

  // ── Mi progreso ──
  if (v === 'prog') {
    var pc = cuestProg();
    var errN2 = Object.keys(pc.err).filter(function (k) { return (pc.err[k] || {}).veces > 0; }).length;
    html += navLbl('Mi progreso');
    html += navItem('gauge', 'Resumen', null, 'prog|resumen', state.progTab === 'resumen' || !state.progTab);
    html += navItem('list-checks', 'Historial', null, 'prog|historial', state.progTab === 'historial');
    html += navItem('activity', 'Áreas de mejora', null, 'prog|areas', state.progTab === 'areas');
    html += navItem('pie-chart', 'Analítica', null, 'prog|analitica', state.progTab === 'analitica');
    html += navItem('calendar', 'Plan', null, 'prog|plan', state.progTab === 'plan');
    html += navItem('award', 'Logros', null, 'prog|logros', state.progTab === 'logros');
    html += navItem('target', 'Banco de errores', errN2, 'prog|banco', state.progTab === 'banco');
    html += navItem('database', 'Respaldo', null, 'prog|datos', state.progTab === 'datos');
    n.innerHTML = html; refreshIcons(); return;
  }

  // ── Estudio (catálogo de secciones) ──
  if (v === 'estudio') {
    html += navLbl('Secciones');
    (DATA.secciones || []).forEach(function (s, si) {
      var st = secStats(s);
      html += navItem('book-open', s.nombre, st.completos + '/' + st.temas, 'sec|' + si, state.sec === si);
    });
    n.innerHTML = html; refreshIcons(); return;
  }

  // ── Sección / Tema ──
  if (enSub) {
    if (v === 'tema') html += navItem('star', 'Favoritas', favCount(), 'fav');
    var secN = (DATA.secciones || [])[state.sec] || { capitulos: [] };
    secN.capitulos.forEach(function (c, ci) {
      var st2 = temaStats(c);
      html += navItem('folder', c.nombre, st2.temas, 'sec|' + state.sec + '|' + ci, state.ci === ci);
      if (state.ci === ci) c.temas.forEach(function (t, ti) {
        var key = temaKey(secN, c, t), p = PROG.tema[key] || {};
        html += navItem(p.leido ? 'check-circle' : 'dot', t.titulo, null, 'tema|' + state.sec + '|' + ci + '|' + ti, state.ti === ti);
      });
    });
    n.innerHTML = html; refreshIcons(); return;
  }

  // ── Repaso ──
  if (g === 'repaso') {
    var rt = state.repTab || (v === 'flashcards' ? 'flash' : v === 'medlingo' ? 'medlingo' : v === 'fav' ? 'fav' : 'flash');
    html += navLbl('Repaso');
    html += navItem('repeat', 'Repaso de hoy', (typeof srsDue === 'function' ? srsDue().length : null), 'repaso|srs', rt === 'srs');
    html += navItem('layers', 'Flashcards', ((DATA['flashcards-index'] || []).length || null), 'repaso|flash', rt === 'flash');
    html += navItem('sparkles', 'MedLingo', null, 'repaso|medlingo', rt === 'medlingo');
    html += navItem('star', 'Favoritas', favCount(), 'repaso|fav', rt === 'fav');
    if (rt === 'flash') {
      (DATA['flashcards-index'] || []).forEach(function (f, fi) {
        html += navItem('layers', f.name, f.count, 'fc|' + fi, fi === state.fc);
      });
    } else if (rt === 'medlingo') {
      (DATA['medlingo-modules'] || []).forEach(function (m, mi) {
        html += navItem('graduation-cap', m.name, null, 'ml|' + mi, mi === state.mlMod);
      });
    }
    n.innerHTML = html; refreshIcons(); return;
  }

  // ── Biblioteca ──
  if (g === 'biblioteca') {
    var bt = state.bibTab || (v === 'temario' ? 'temario' : 'perfil');
    html += navLbl('Biblioteca');
    html += navItem('target', 'Perfil V3', null, 'biblioteca|perfil', bt === 'perfil');
    html += navItem('file-text', 'Temario oficial', null, 'biblioteca|temario', bt === 'temario');
    html += navItem('folder-open', 'Material de curso', null, 'biblioteca|drive', bt === 'drive');
    html += navItem('newspaper', 'Blog', null, 'biblioteca|blog', bt === 'blog');
    html += navItem('help-circle', 'Preguntas frecuentes', null, 'biblioteca|faq', bt === 'faq');
    html += navItem('school', 'Convalidación', null, 'biblioteca|convalidacion', bt === 'convalidacion');
    html += navItem('building', 'Escuelas de medicina', null, 'biblioteca|escuelas', bt === 'escuelas');
    if (bt === 'perfil') {
      (DATA.perfil || []).forEach(function (a, ai) {
        html += navLbl(a.name);
        a.specialties.forEach(function (s, si) {
          var cnt = 0; Object.keys(s.sections).forEach(function (k) { cnt += s.sections[k].length; });
          html += navItem('dot', s.name, cnt, 'p|' + ai + '|' + si, ai === state.area && si === state.aspec);
        });
      });
    } else if (bt === 'temario') {
      (DATA.temario || []).forEach(function (d, di) {
        html += navItem('file-text', d.t, null, 't|' + di, di === state.doc);
      });
    } else if (bt === 'drive') {
      ((DATA.drive_material || {}).carpetas || []).forEach(function (c) {
        html += navItem(c.bloque === 'info' ? 'clipboard-list' : 'folder', c.nombre, c.n, 'biblioteca|drive|' + c.id, state.driveFolder === c.id);
      });
    }
    n.innerHTML = html; refreshIcons(); return;
  }

  // ── Exámenes (vistas heredadas) ──
  if (v === 'examenes') {
    (DATA.examenes || []).forEach(function (m, mi) {
      html += navLbl(m.name);
      m.specialties.forEach(function (s, si) {
        var done = s.exams.filter(function (e) { return PROG.exams[e.id]; }).length;
        html += navItem('dot', s.name, done + '/' + s.exams.length, 'e|' + mi + '|' + si, mi === state.m && si === state.s);
      });
    });
  }
  n.innerHTML = html; refreshIcons();
}

