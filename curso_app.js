'use strict';
function $(s, c) { return (c || document).querySelector(s); }
function $$(s, c) { return Array.from((c || document).querySelectorAll(s)); }
function norm(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function readJSON(id) { try { return JSON.parse(document.getElementById(id).textContent); } catch (e) { console.error(e); return null; } }
function inline(t) { return esc(t).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*([^*]+)\*/g, '$1<em>$2</em>'); }
function parseRow(line) { var s = line.trim(); if (s[0] === '|') s = s.slice(1); if (s[s.length - 1] === '|') s = s.slice(0, -1); return s.split('|').map(function (x) { return x.trim(); }); }
function md(src) {
  if (!src) return '';
  var lines = String(src).replace(/\r\n?/g, '\n').split('\n');
  var out = [], i = 0;
  while (i < lines.length) {
    var t = lines[i].trim();
    var cal = t.match(/^:::(\w+)\s*$/);
    if (cal) {
      var kind = cal[1].toLowerCase(), buf = []; i++;
      while (i < lines.length && !/^:::\s*$/.test(lines[i].trim())) { buf.push(lines[i]); i++; }
      i++;
      out.push('<div class="callout' + (kind === 'warning' || kind === 'warn' ? ' warn' : '') + '">' + buf.map(inline).join('<br>') + '</div>');
      continue;
    }
    var h = t.match(/^(#{1,4})\s+(.*)$/);
    if (h) { out.push('<h' + (h[1].length + 1) + '>' + inline(h[2]) + '</h' + (h[1].length + 1) + '>'); i++; continue; }
    if (/^---+$/.test(t)) { out.push('<hr style="border:0;border-top:1px solid var(--line);margin:14px 0">'); i++; continue; }
    if (t.indexOf('|') >= 0 && lines[i + 1] && /^\|?[\s:\-|]+\|?$/.test(lines[i + 1].trim())) {
      var header = parseRow(t); i += 2; var rows = [];
      while (i < lines.length && lines[i].trim().indexOf('|') >= 0) { rows.push(parseRow(lines[i].trim())); i++; }
      out.push('<table><thead><tr>' + header.map(function (c) { return '<th>' + inline(c) + '</th>'; }).join('') + '</tr></thead><tbody>' + rows.map(function (r) { return '<tr>' + r.map(function (c) { return '<td>' + inline(c) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>');
      continue;
    }
    if (!t) { i++; continue; }
    if (/^[-*]\s+/.test(t)) { out.push('<ul>'); while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) { out.push('<li>' + inline(lines[i].trim().replace(/^[-*]\s+/, '')) + '</li>'); i++; } out.push('</ul>'); continue; }
    if (/^\d+[.)]\s+/.test(t)) { out.push('<ol>'); while (i < lines.length && /^\d+[.)]\s+/.test(lines[i].trim())) { out.push('<li>' + inline(lines[i].trim().replace(/^\d+[.)]\s+/, '')) + '</li>'); i++; } out.push('</ol>'); continue; }
    out.push('<p>' + inline(t) + '</p>'); i++;
  }
  return out.join('');
}
var CURSO = readJSON('data-curso') || [];
var EXAM = readJSON('data-examenes') || [];
var PERFIL = readJSON('data-perfil') || [];
var TEMARIO = readJSON('data-temario') || [];
var state = { view: 'inicio', mod: 0, spec: 0, cls: -1, m: 0, s: 0, e: -1, area: 0, aspec: 0, doc: 0, q: '' };
var PROG = {};
try { PROG = JSON.parse(localStorage.getItem('eunacom_curso_v2') || '{}'); } catch (e) { PROG = {}; }
if (!PROG.seen) PROG.seen = {};
if (!PROG.fav) PROG.fav = {};
if (!PROG.quiz) PROG.quiz = {};
if (!PROG.exams) PROG.exams = {};
function save() { try { localStorage.setItem('eunacom_curso_v2', JSON.stringify(PROG)); } catch (e) {} }
function ck(m, s, i) { return m + '|' + s + '|' + i; }
function countClasses(mods) { var n = 0; mods.forEach(function (m) { m.specialties.forEach(function (s) { n += s.classes.length; }); }); return n; }
function classTotals() { return countClasses(CURSO); }
function seenCount() { return Object.keys(PROG.seen).length; }
function answeredQuizCount() { return Object.keys(PROG.quiz).length; }
function buildShell() {
  $('#app').innerHTML =
    '<div class="app">' +
    '<aside class="side" id="side">' +
    '<div class="brand"><div class="logo">E</div><div><b>Curso EUNACOM</b><small>Compilado completo · sin pagos</small></div></div>' +
    '<nav class="nav" id="nav"></nav>' +
    '<div class="side-foot" id="foot"></div>' +
    '</aside>' +
    '<div class="overlay" id="overlay"></div>' +
    '<section class="main">' +
    '<div class="topbar">' +
    '<div class="viewtabs">' +
    '<button data-nav="home">🏠 Inicio</button>' +
    '<button data-nav="curso">📚 Curso</button>' +
    '<button data-nav="examenes">📝 Exámenes</button>' +
    '<button data-nav="perfil">🎯 Perfil V3</button>' +
    '<button data-nav="temario">📑 Temario</button>' +
    '</div>' +
    '<button class="iconbtn mobile-only" id="burger">☰</button>' +
    '<div class="crumb" id="crumb"></div>' +
    '<div class="search"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.35-4.35"/></svg><input id="search" type="search" placeholder="Buscar en todo el curso…"></div>' +
    '<button class="iconbtn" id="home" title="Inicio">🏠</button>' +
    '</div>' +
    '<div class="wrap" id="content"></div>' +
    '</section></div>';
}function navItem(ico, label, count, key, on) {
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
}function renderInicio() {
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
}function renderCursoList() {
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
}function renderClase() {
  var m = CURSO[state.mod], s = m.specialties[state.spec], c = s.classes[state.cls];
  var key = ck(m.key, s.name, state.cls);
  PROG.seen[key] = Date.now(); save();
  setCrumb(m.name + ' › ' + s.name + ' › ' + c.t);
  var fav = PROG.fav[key];
  var h = '<div class="row" style="margin-bottom:14px"><button class="btn soft" data-nav="c|' + state.mod + '|' + state.spec + '">&larr; Volver a ' + esc(s.name) + '</button>' +
    '<button class="btn ghost" id="favbtn">' + (fav ? '★ Quitar de favoritas' : '☆ Guardar') + '</button>' +
    '<button class="btn soft" data-nav="c|' + state.mod + '|' + state.spec + '|' + nextCls(1) + '" style="margin-left:auto">Siguiente &rarr;</button></div>';
  h += '<div class="article"><div class="h2" style="font-size:24px">' + esc(c.t) + '</div>';
  h += '<div class="meta" style="display:flex;gap:8px;flex-wrap:wrap;margin:6px 0 14px">';
  if (c.code) h += '<span class="badge">' + esc(c.code) + '</span>';
  if (c.sit) h += '<span class="badge soft">' + esc(c.sit) + '</span>';
  h += '<span class="badge soft">' + esc(m.name) + ' · ' + esc(s.name) + '</span></div>';
  if (c.sum) h += '<div class="card" style="margin:10px 0;background:var(--bg2)"><div style="font-weight:700;color:var(--acc);margin-bottom:4px">Resumen</div><div style="white-space:pre-wrap;color:#cbd5e1">' + esc(c.sum) + '</div></div>';
  h += (c.art ? md(c.art) : '<p class="empty">Sin artículo disponible.</p>');
  if (c.pts.length) h += '<div class="section-title">Puntos clave</div><ul class="kp">' + c.pts.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') + '</ul>';
  h += '</div>';
  if (c.quiz.length) {
    h += '<div class="quiz"><div class="h2" style="font-size:18px">🧪 Quiz de la clase (' + c.quiz.length + ')</div>';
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
  if (c.tr) h += '<div class="section-title">Transcripción de la clase</div><details style="margin-bottom:12px"><summary style="cursor:pointer;color:var(--acc);font-weight:600">Ver transcripción</summary><div class="card" style="margin-top:8px"><div class="article">' + esc(c.tr).replace(/\n/g, '<br>') + '</div></div></details>';
  $('#content').innerHTML = '<div class="wrap">' + h + '</div>';
  renderFoot();
  var fb = $('#favbtn');
  if (fb) fb.onclick = function () {
    if (PROG.fav[key]) delete PROG.fav[key]; else PROG.fav[key] = Date.now();
    save(); renderClase(); renderNav();
  };
}function clearExamTimer() { if (window._et) { clearInterval(window._et); window._et = null; } }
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
}function renderExam() {
  var ex = state.exam, m = EXAM[state.m], s = m.specialties[state.s], exam = s.exams[state.e], qq = exam.q[ex.idx];
  setCrumb('Examen · ' + exam.n);
  var answered = Object.keys(ex.answers).length;
  var dots = exam.q.map(function (_, i) {
    return '<span class="' + (i === ex.idx ? 'on' : (ex.answers[i] ? 'done' : '')) + '" data-goto="' + i + '">' + (i + 1) + '</span>';
  }).join('');
  var h = '<div class="exam-toolbar"><span style="font-weight:700">' + esc(exam.n) + '</span>' +
    '<span class="badge soft">' + (ex.idx + 1) + ' / ' + ex.total + '</span>' +
    '<span class="timer" id="timer">' + fmtTime(ex.remaining) + '</span>' +
    '<button class="btn" id="finish">Finalizar</button></div>';
  h += '<div class="card" style="margin-bottom:12px"><div style="color:var(--faint);font-size:12px;margin-bottom:6px">Pregunta ' + (ex.idx + 1) + ' de ' + ex.total + '</div>' +
    '<div style="font-weight:600;white-space:pre-wrap;margin-bottom:12px">' + esc(qq.q) + '</div>';
  qq.opts.forEach(function (o) {
    var sel = ex.answers[ex.idx] === o.id;
    h += '<button class="opt" style="background:' + (sel ? 'var(--acc)' : 'var(--bg2)') + ';color:' + (sel ? '#06121f' : 'var(--txt)') + '" data-opta="' + esc(o.id) + '">' + esc(o.id) + ') ' + esc(o.t) + '</button>';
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
  var m = EXAM[state.m], s = m.specialties[state.s], exam = s.exams[state.e], ex = state.exam || {};
  var correct = 0, total = exam.q.length;
  exam.q.forEach(function (q, i) { if (ex.answers[i] === q.a) correct++; });
  PROG.exams[exam.id] = { correct: correct, total: total, answers: ex.answers || {}, ts: Date.now() };
  save();
  var pct = total ? Math.round(correct / total * 100) : 0;
  var color = pct >= 80 ? 'var(--ok)' : (pct >= 55 ? 'var(--warn)' : 'var(--bad)');
  var h = '<div class="score"><div class="big" style="color:' + color + '">' + pct + '%</div>' +
    '<p class="sub">' + correct + ' de ' + total + ' respuestas correctas' + (auto ? ' · tiempo agotado' : '') + '</p>' +
    '<div class="row" style="justify-content:center"><button class="btn" data-nav="x|' + state.m + '|' + state.s + '">Volver a exámenes</button>' +
    '<button class="btn soft" id="repeat">Repetir</button></div></div>';
  $('#content').innerHTML = '<div class="wrap" style="max-width:760px">' + h + '<div class="section-title">Revisión de respuestas</div>' +
    exam.q.map(function (q, i) {
      var got = ex.answers[i], ok = got === q.a;
      return '<div class="card qq"><div class="stem">' + (i + 1) + '. ' + esc(q.q) + '</div>' +
        '<div style="font-size:13px;margin:6px 0">' + (ok ? '<span class="badge ok">✓ Correcta</span>' : (got == null ? '<span class="badge soft">Sin responder</span>' : '<span class="badge" style="background:rgba(251,113,133,.15);color:var(--bad);border-color:rgba(251,113,133,.3)">✗ ' + esc(got) + '</span>')) +
        ' <span class="badge">Correcta: ' + esc(q.a) + '</span></div>' +
        '<div class="expl' + (ok ? '' : ' bad') + '">' + md(q.e) + (q.we ? '<div style="margin-top:6px">' + md(q.we) + '</div>' : '') + '</div></div>';
    }).join('') + '</div>';
  $('#repeat').onclick = function () { runExam(state.e); };
  renderFoot();
}function renderPerfil() {
  var a = PERFIL[state.area] || PERFIL[0], sp = a.specialties[state.aspec] || a.specialties[0];
  setCrumb('Perfil V3 · ' + a.name + ' › ' + sp.name);
  var q = norm(state.q);
  var secs = Object.keys(sp.sections).sort();
  var h = '<div class="h2">🎯 ' + esc(sp.name) + '</div><div class="sub">' + esc(a.name) + ' · ' + Object.keys(sp.counts).map(function (k) { return esc(k) + ': ' + sp.counts[k]; }).join(' · ') + '</div>';
  secs.forEach(function (sec) {
    var codes = sp.sections[sec].filter(function (c) { return !q || norm(c.name + ' ' + c.code).indexOf(q) >= 0; });
    if (!codes.length) return;
    h += '<div class="card"><h3 style="text-transform:capitalize">' + esc(sec) + ' <span class="badge soft">' + codes.length + '</span></h3>' +
      '<div style="overflow-x:auto"><table class="t"><thead><tr><th style="width:110px">Código</th><th>Tema</th><th>Dx</th><th>Tx</th></tr></thead><tbody>' +
      codes.map(function (c) { return '<tr><td class="code">' + esc(c.code) + '</td><td>' + esc(c.name) + '</td><td>' + esc(c.dx || '—') + '</td><td>' + esc(c.tx || '—') + '</td></tr>'; }).join('') +
      '</tbody></table></div></div>';
  });
  $('#content').innerHTML = '<div class="wrap">' + h + '</div>';
}
function renderTemario() {
  var d = TEMARIO[state.doc] || TEMARIO[0];
  setCrumb('Temario oficial · ' + d.t);
  $('#content').innerHTML = '<div class="wrap"><div class="h2">📑 ' + esc(d.t) + '</div><div class="article card" style="padding:22px">' + md(d.c) + '</div></div>';
}function renderFav() {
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
}function navigate(k) {
  var p = k.split('|');
  clearExamTimer();
  if (p[0] === 'home') { state.view = 'inicio'; state.q = ''; $('#search').value = ''; render(); return; }
  if (p[0] === 'curso') { state.view = 'curso'; render(); return; }
  if (p[0] === 'examenes') { state.view = 'examenes'; state.e = -1; render(); return; }
  if (p[0] === 'perfil') { state.view = 'perfil'; render(); return; }
  if (p[0] === 'temario') { state.view = 'temario'; render(); return; }
  if (p[0] === 'fav') { state.view = 'fav'; render(); return; }
  if (p[0] === 'c') {
    state.view = 'curso'; state.mod = +p[1]; state.spec = +p[2];
    state.cls = (p[3] != null) ? +p[3] : -1;
    render(); return;
  }
  if (p[0] === 'x') {
    state.view = 'examenes'; state.m = +p[1]; state.s = +p[2];
    if (p[3] != null) runExam(+p[3]); else { state.e = -1; render(); }
    return;
  }
  if (p[0] === 'e') { state.view = 'examenes'; state.m = +p[1]; state.s = +p[2]; state.e = -1; render(); return; }
  if (p[0] === 'p') { state.view = 'perfil'; state.area = +p[1]; state.aspec = +p[2]; render(); return; }
  if (p[0] === 't') { state.view = 'temario'; state.doc = +p[1]; render(); return; }
  render();
}
function render() {
  renderNav();
  var map = { inicio: 'home', curso: 'curso', examenes: 'examenes', perfil: 'perfil', temario: 'temario', fav: 'home' };
  var active = map[state.view] || 'home';
  $$('.viewtabs button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-nav') === active); });
  if (state.view === 'inicio' && state.q) return renderSearch(state.q);
  if (state.view === 'inicio') return renderInicio();
  if (state.view === 'fav') return renderFav();
  if (state.view === 'curso') return state.cls >= 0 ? renderClase() : renderCursoList();
  if (state.view === 'examenes') return state.e >= 0 ? renderExam() : renderExamenes();
  if (state.view === 'perfil') return renderPerfil();
  if (state.view === 'temario') return renderTemario();
}
function initApp() {
  if (window._appInitialized) return;
  window._appInitialized = true;
  buildShell();
  document.addEventListener('click', function (e) {
    var nav = e.target.closest('[data-nav]');
    if (nav) { navigate(nav.getAttribute('data-nav')); window.scrollTo(0, 0); return; }
    var qz = e.target.closest('[data-quiz]');
    if (qz) { PROG.quiz[qz.getAttribute('data-quiz')] = qz.getAttribute('data-a'); save(); renderClase(); return; }
  });
  $('#burger').onclick = function () { $('#side').classList.add('open'); $('#overlay').classList.add('show'); };
  $('#overlay').onclick = function () { $('#side').classList.remove('open'); $('#overlay').classList.remove('show'); };
  $('#home').onclick = function () { navigate('home'); };
  var t = null;
  $('#search').addEventListener('input', function (e) {
    state.q = e.target.value;
    clearTimeout(t);
    t = setTimeout(function () {
      if (state.view === 'curso') state.cls = -1;
      if (state.view === 'examenes') state.e = -1;
      render();
    }, 200);
  });
  render();
}
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}