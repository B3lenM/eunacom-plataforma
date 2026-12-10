function renderPerfil() {
  var a = DATA.perfil[state.area] || DATA.perfil[0], sp = a.specialties[state.aspec] || a.specialties[0];
  setCrumb('Perfil V3 · ' + a.name + ' › ' + sp.name);
  var q = norm(state.q);
  var secs = Object.keys(sp.sections).sort();
  var h = '<div class="h2">' + esc(sp.name) + '</div><div class="sub">' + esc(a.name) + ' · ' + Object.keys(sp.counts).map(function (k) { return esc(k) + ': ' + sp.counts[k]; }).join(' · ') + '</div>';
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
  var d = DATA.temario[state.doc] || DATA.temario[0];
  setCrumb('Temario oficial · ' + d.t);
  $('#content').innerHTML = '<div class="wrap"><div class="h2">' + esc(d.t) + '</div><div class="article card" style="padding:22px">' + md(d.c) + '</div></div>';
}