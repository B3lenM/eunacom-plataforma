// Hub global: Ensayos, Documentos útiles, Repasos, Reconstrucciones-repasos, Pruebas de Pediatría
function renderPruebasHub(tab) {
  setCrumb('Pruebas y repasos');
  tab = tab || 'ensayos';
  state.pruebasTab = tab;
  var v = DATA.videos || {};
  var tabs = [['ensayos', 'Ensayos', (v.ensayos || []).length], ['documentos', 'Documentos', (v.documentos || []).length],
    ['repasos', 'Repasos', (v.repasos || []).length], ['recon', 'Reconstrucciones', (v.recon_repasos || []).length],
    ['pediatria', 'Pruebas Pediatría', (v.pediatria_pruebas || []).length], ['notas', 'Novedades', (v.notas || []).length]];
  var q = norm(state.pruebasQ || '');
  var h = '<div class="h2">' + ico('file-stack', 20) + ' Pruebas adicionales y repasos</div>';
  h += '<div class="row" style="gap:6px;margin-bottom:16px;flex-wrap:wrap">';
  tabs.forEach(function (t) {
    h += '<button class="badge' + (tab === t[0] ? '' : ' soft') + '" data-ptab="' + t[0] + '" style="padding:7px 14px;font-size:13px;cursor:pointer">' + esc(t[1]) + ' · ' + t[2] + '</button>';
  });
  h += '</div>';

  function linkCard(item, kind) {
    if (q && norm(item.titulo || '').indexOf(q) < 0) return '';
    var url = item.url;
    var sol = item.solucionario || {};
    var badges = '';
    if (item.tipo === 'Google Forms' || sol.tipo === 'Google Forms') badges += '<span class="badge">' + ico('clipboard-list', 12) + ' Cuestionario nativo</span>';
    else if (kind !== 'doc' && url) badges += '<span class="badge soft">Drive / PDF</span>';
    if (sol.tipo === 'Incluye solucionario' || item.sol_incluye) badges += '<span class="badge ok">Incluye solucionario</span>';
    if (sol.url) badges += '<span class="badge ok">' + ico('file-check', 12) + ' con solucionario</span>';
    var done = PROG.hecho[url || item.titulo];
    if (done) badges += '<span class="badge ok">✓ Hecho</span>';
    return '<div class="card" style="padding:13px 15px"><h3 style="font-size:14.5px">' + esc(item.titulo) + '</h3>' +
      '<div class="meta" style="margin:8px 0 2px">' + badges +
      '<button class="badge soft" data-hecho="' + esc(url || item.titulo) + '" style="cursor:pointer">' + (done ? '✓ Hecho' : 'Marcar hecho') + '</button>' +
      (url ? '<span class="badge soft">' + ico('check-circle', 12) + ' material en la plataforma</span>' : '<span class="badge soft">Sin enlace</span>') +
      '</div></div>';
  }

  if (tab === 'ensayos') {
    h += '<div class="sub">Ensayos y pruebas finales del curso (con solucionario cuando existe)</div>';
    (v.ensayos || []).forEach(function (e) { h += linkCard(e, 'ensayo'); });
  } else if (tab === 'documentos') {
    h += '<div class="sub">Documentos útiles compartidos por el curso</div>';
    (v.documentos || []).forEach(function (d) { h += linkCard(d, 'doc'); });
  } else if (tab === 'repasos') {
    h += '<div class="sub">Materiales de repaso por especialidad (Google Drive)</div>';
    (v.repasos || []).forEach(function (r) { h += linkCard(r, 'repaso'); });
  } else if (tab === 'recon') {
    h += '<div class="sub">Reconstrucciones EUNACOM con solucionario (del Excel de repasos)</div>';
    (v.recon_repasos || []).forEach(function (r) { h += linkCard(r, 'recon'); });
  } else if (tab === 'pediatria') {
    h += '<div class="sub">Pruebas por subespecialidad pediátrica (del Excel, hoja Pediatría)</div>';
    (v.pediatria_pruebas || []).forEach(function (p) { h += linkCard(p, 'ped'); });
  } else if (tab === 'notas') {
    h += '<div class="sub">Novedades y avisos del curso</div>';
    (v.notas || []).forEach(function (n) { h += '<div class="card" style="margin-bottom:8px;padding:12px 15px">' + ico('megaphone', 15) + ' ' + esc(n) + '</div>'; });
  }
  $('#content').innerHTML = '<div class="wrap" style="max-width:860px">' + h + '</div>';
  refreshIcons();
  $$('[data-ptab]').forEach(function (b) { b.onclick = function () { state.pruebasQ = ''; renderPruebasHub(b.getAttribute('data-ptab')); }; });
  $$('[data-hecho]').forEach(function (b) { b.onclick = function () {
    var k = b.getAttribute('data-hecho');
    if (PROG.hecho[k]) delete PROG.hecho[k]; else PROG.hecho[k] = Date.now();
    save(); renderPruebasHub(tab);
  }; });
}