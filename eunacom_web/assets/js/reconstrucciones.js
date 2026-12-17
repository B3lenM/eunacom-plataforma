// Reconstrucciones EUNACOM reales 2013–2026 (con imágenes de preguntas)
function loadReconIndex() {
  if (DATA.reconstrucciones_list) return Promise.resolve(DATA.reconstrucciones_list);
  return Promise.all([
    dfetch('assets/data/reconstrucciones/index.json').then(function (r) { return r.json(); }),
    loadData('recon-img'),
  ]).then(function (res) {
    var d = res[0];
    DATA.recon_img = res[1] || {};
    DATA.reconstrucciones_index = d;
    DATA.reconstrucciones_list = (d.exams || []).map(function (e) {
      return { id: e.id, title: e.name, file: e.file, month: e.month, year: e.year, qc: e.total_questions };
    });
    return DATA.reconstrucciones_list;
  });
}
function recImage(rec, q) {
  // convención: assets/img/reconstrucciones/<month>-<year>_p<questionId>.jpg (solo si existe en el manifiesto)
  var slug = String(rec.month || '').toLowerCase() + '-' + rec.year;
  var ids = (DATA.recon_img || {})[slug];
  if (!ids || ids.indexOf(q.id) < 0) return null;
  return 'assets/img/reconstrucciones/' + slug + '_p' + q.id + '.jpg';
}
function loadRecon(file) {
  var key = 'recon_' + file;
  if (DATA[key]) return Promise.resolve(DATA[key]);
  return dfetch('assets/data/reconstrucciones/' + file).then(function (r) {
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  }).then(function (d) { DATA[key] = d; return d; }).catch(function (e) { console.error(e); DATA[key] = null; return null; });
}
function renderReconList() {
  setCrumb('Reconstrucciones EUNACOM');
  var list = DATA.reconstrucciones_list || [];
  var h = '<div class="h2">Reconstrucciones EUNACOM</div><div class="sub">' + list.length + ' exámenes reales · 2013–2026 · con imágenes originales</div>';
  h += '<div class="grid">';
  list.forEach(function (r, ri) {
    var done = Object.keys(PROG.rec).filter(function (k) { return k.indexOf(r.id + '|') === 0; }).length;
    h += '<div class="card click" data-nav="r|' + ri + '"><img class="course-cover" loading="lazy" decoding="async" src="assets/img/tienda/q_recons.jpg" alt="' + esc(r.title) + ' — reconstrucción de examen" onerror="this.style.visibility=\'hidden\'">' +
      '<h3>' + esc(r.title) + '</h3><div class="meta"><span class="badge soft">' + esc(r.month + ' ' + r.year) + '</span><span class="badge">' + r.qc + ' preguntas</span>' +
      (done ? '<span class="badge ok">' + done + ' respondidas</span>' : '') + '</div></div>';
  });
  h += '</div>';
  $('#content').innerHTML = '<div class="wrap">' + h + '</div>';
}
function openRecon(ri) {
  state.rec = ri;
  var rec = DATA.reconstrucciones_list[ri];
  setCrumb('Cargando ' + rec.title + '…');
  $('#content').innerHTML = '<div class="wrap"><div class="empty">Cargando examen…</div></div>';
  loadRecon(rec.file).then(function (d) {
    if (!d) { $('#content').innerHTML = '<div class="wrap"><div class="empty">No se pudo cargar el examen.</div></div>'; return; }
    DATA.recon_current = d;
    state.recPage = 0;
    renderRecon();
  });
}
var REC_PAGE = 20;
function renderRecon() {
  var rec = DATA.reconstrucciones_list[state.rec], d = DATA.recon_current;
  var qs = d.questions || [];
  setCrumb(rec.title + ' · ' + qs.length + ' preguntas');
  var page = state.recPage || 0, start = page * REC_PAGE, end = Math.min(start + REC_PAGE, qs.length);
  var h = '<div class="row" style="margin-bottom:14px"><button class="btn soft" data-nav="reconstrucciones">&larr; Todas las reconstrucciones</button>' +
    '<span class="badge soft" style="margin-left:auto">Página ' + (page + 1) + ' / ' + Math.ceil(qs.length / REC_PAGE) + '</span></div>';
  for (var i = start; i < end; i++) {
    var q = qs[i], key = rec.id + '|' + q.id, got = PROG.rec[key];
    h += '<div class="card qq"><div class="stem">' + (i + 1) + '. ' + esc(q.question) + '</div>';
    var img = recImage(rec, q);
    if (img) h += '<img src="' + img + '" alt="Imagen de la pregunta ' + q.id + '" style="max-width:100%;border-radius:10px;margin:8px 0;border:1px solid var(--line)">';
    q.options.forEach(function (opt, oi) {
      var letter = String.fromCharCode(97 + oi); // a,b,c,d,e
      var correctLetter = String(q.correctAnswer || '').trim().toLowerCase();
      var cls = '';
      if (got) { if (letter === correctLetter) cls = ' good'; else if (letter === got) cls = ' bad'; }
      h += '<button class="opt' + cls + '" data-recq="' + esc(key) + '" data-a="' + letter + '"' + (got ? ' disabled' : '') + '>' + String.fromCharCode(65 + oi) + ') ' + esc(opt) + '</button>';
    });
    if (got) {
      var correctLetter = String(q.correctAnswer || '').trim().toLowerCase();
      h += '<div class="expl' + (got === correctLetter ? '' : ' bad') + '"><strong>' + (got === correctLetter ? '✓ Correcta' : '✗ Incorrecta · la correcta es ' + esc(correctLetter.toUpperCase())) + '</strong><div style="margin-top:4px">' + esc(q.explanation || '') + '</div></div>';
    }
    h += '</div>';
  }
  // paginación
  h += '<div class="row" style="margin-top:14px">';
  if (page > 0) h += '<button class="btn soft" data-recpage="' + (page - 1) + '">&larr; Anterior</button>';
  if (end < qs.length) h += '<button class="btn" data-recpage="' + (page + 1) + '">Siguiente página &rarr;</button>';
  h += '</div>';
  $('#content').innerHTML = '<div class="wrap" style="max-width:820px">' + h + '</div>';
  renderFoot();
}