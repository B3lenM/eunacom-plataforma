// MedLingo: micro-lecciones interactivas por especialidad
function loadMedLingo() {
  return Promise.all([
    DATA['medlingo-modules'] ? Promise.resolve(DATA['medlingo-modules']) : loadData('medlingo-modules'),
    DATA['medlingo-questions'] ? Promise.resolve(DATA['medlingo-questions']) : loadData('medlingo-questions'),
  ]);
}
function renderMedLingo() {
  setCrumb('MedLingo');
  var mods = DATA['medlingo-modules'] || [];
  var h = '<div class="h2">MedLingo</div><div class="sub">Micro-lecciones interactivas: concepto → práctica, por especialidad</div>';
  h += '<div class="grid">';
  mods.forEach(function (m, mi) {
    h += '<div class="card click" data-nav="ml|' + mi + '" style="border-top:3px solid ' + (m.themeColor || 'var(--acc)') + '">' +
      '<div style="font-size:30px;margin-bottom:6px">' + (m.emoji || '📚') + '</div>' +
      '<h3>' + esc(m.name) + '</h3><p>' + esc(m.description || '') + '</p>' +
      '<div class="meta"><span class="badge soft">' + (m.units || []).length + ' unidades</span></div></div>';
  });
  h += '</div>';
  $('#content').innerHTML = '<div class="wrap">' + h + '</div>';
}
function openMlMod(mi) {
  state.mlMod = mi;
  var m = DATA['medlingo-modules'][mi];
  setCrumb('MedLingo · ' + m.name);
  var h = '<div class="row" style="margin-bottom:14px"><button class="btn soft" data-nav="medlingo">&larr; MedLingo</button></div>';
  h += '<div class="h2">' + (m.emoji || '') + ' ' + esc(m.name) + '</div><div class="sub">' + esc(m.description || '') + '</div>';
  (m.units || []).forEach(function (u) {
    h += '<div class="card" style="margin-bottom:14px;border-left:3px solid ' + (u.color || m.themeColor || 'var(--acc)') + '"><h3>' + esc(u.title) + '</h3><p class="sub">' + esc(u.description || '') + '</p><div class="grid">';
    (u.nodes || []).forEach(function (node) {
      var qs = (DATA['medlingo-questions'] || {})[node.id] || [];
      h += '<div class="card click" data-nav="mlnode|' + node.id + '" style="box-shadow:none"><h3 style="font-size:14.5px">' + esc(node.title) + '</h3>' +
        '<p style="font-size:12.5px">' + esc(node.subtitle || '') + '</p>' +
        '<div class="meta"><span class="badge">' + qs.length + ' actividades</span>' + (node.xpReward ? '<span class="badge soft">+' + node.xpReward + ' XP</span>' : '') + '</div></div>';
    });
    h += '</div></div>';
  });
  $('#content').innerHTML = '<div class="wrap">' + h + '</div>';
}
function openMlNode(nodeId) {
  state.mlNode = nodeId;
  var qs = (DATA['medlingo-questions'] || {})[nodeId] || [];
  setCrumb('MedLingo · actividad');
  var h = '<div class="row" style="margin-bottom:14px"><button class="btn soft" data-nav="ml|' + state.mlMod + '">&larr; Volver</button></div>';
  if (!qs.length) { $('#content').innerHTML = '<div class="wrap">' + h + '<div class="empty">Este nodo aún no tiene actividades.</div></div>'; return; }
  qs.forEach(function (q, qi) {
    if (q.type === 'concept_card') {
      h += '<div class="card" style="border-left:3px solid var(--acc);margin-bottom:14px"><span class="badge">Concepto</span>' +
        '<h3 style="margin-top:8px">' + esc(q.title || '') + '</h3><p class="sub">' + esc(q.subtitle || '') + '</p>' +
        (q.dialogue ? '<p style="font-style:italic;color:var(--muted)">“' + esc(q.dialogue) + '”</p>' : '') +
        (q.keyPoints ? '<ul class="kp">' + q.keyPoints.map(function (k) { return '<li>' + esc(k) + '</li>'; }).join('') + '</ul>' : '') +
        (q.mnemonic ? '<div class="callout">🧠 ' + esc(q.mnemonic) + '</div>' : '') + '</div>';
    } else if (q.type === 'flash_mcq') {
      var key = 'ml|' + q.id, got = PROG.quiz[key];
      h += '<div class="card qq"><div class="stem">' + esc(q.prompt) + '</div>';
      (q.choices || []).forEach(function (c) {
        var cls = '';
        if (got) { if (c.isCorrect) cls = ' good'; else if (c.id === got) cls = ' bad'; }
        h += '<button class="opt' + cls + '" data-mlq="' + esc(key) + '" data-a="' + esc(c.id) + '"' + (got ? ' disabled' : '') + '>' + esc(c.id) + ') ' + esc(c.text) + '</button>';
      });
      if (got) {
        var right = (q.choices || []).filter(function (c) { return c.isCorrect; })[0];
        h += '<div class="expl' + (right && got === right.id ? '' : ' bad') + '"><strong>' + (right && got === right.id ? '✓ Correcta' : '✗ Incorrecta') + '</strong><div style="margin-top:4px">' + esc(q.explanation || '') + '</div></div>';
      }
      h += '</div>';
    } else {
      // otros tipos (match_pairs, fill_blanks, speed_true_false, order_sequence): mostrar contenido básico
      h += '<div class="card" style="margin-bottom:12px"><span class="badge soft">' + esc(q.type) + '</span><h3 style="margin-top:6px">' + esc(q.prompt || q.title || '') + '</h3>' +
        (q.explanation ? '<p>' + esc(q.explanation) + '</p>' : '') + '</div>';
    }
  });
  $('#content').innerHTML = '<div class="wrap" style="max-width:820px">' + h + '</div>';
}