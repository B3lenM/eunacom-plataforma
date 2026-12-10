// Recursos: Blog, FAQ, Convalidación, Escuelas de medicina
function renderRecursos() {
  setCrumb('Recursos');
  var h = '<div class="h2">Recursos</div><div class="sub">Blog, preguntas frecuentes, convalidación y escuelas de medicina</div><div class="quick">' +
    '<div class="card click" data-nav="blog"><h3>' + ico('newspaper', 18) + ' Blog</h3><p>Guías y actualidad EUNACOM.</p></div>' +
    '<div class="card click" data-nav="faq"><h3>' + ico('help-circle', 18) + ' Preguntas frecuentes</h3><p>Resuelve tus dudas sobre el examen.</p></div>' +
    '<div class="card click" data-nav="convalidacion"><h3>' + ico('school', 18) + ' Convalidación</h3><p>Vías para revalidar tu título en Chile.</p></div>' +
    '<div class="card click" data-nav="escuelas"><h3>' + ico('building', 18) + ' Escuelas de medicina</h3><p>Universidades por país.</p></div>' +
    '<div class="card click" data-nav="temario"><h3>' + ico('file-text', 18) + ' Temario oficial</h3><p>Documentos oficiales del curso.</p></div>' +
    '</div>';
  $('#content').innerHTML = '<div class="wrap">' + h + '</div>';
  refreshIcons();
}
function renderBlog() {
  setCrumb('Blog');
  var arts = DATA.blog || [];
  var h = '<div class="h2">Blog</div><div class="sub">' + arts.length + ' artículos</div><div class="grid">';
  arts.forEach(function (a) {
    h += '<div class="card"><div class="meta"><span class="badge soft">' + esc(a.cat || '') + '</span></div><h3>' + esc(a.title) + '</h3><p>' + esc(a.excerpt || '') + '</p></div>';
  });
  h += '</div>';
  $('#content').innerHTML = '<div class="wrap">' + h + '</div>';
}
function renderFaq() {
  setCrumb('Preguntas frecuentes');
  var faqs = DATA.faqs || [];
  var h = '<div class="h2">Preguntas frecuentes</div>';
  faqs.forEach(function (f, i) {
    h += '<details class="card" style="margin-bottom:10px"><summary style="font-weight:600">' + esc(f.q || f.question || '') + '</summary><div class="article" style="margin-top:8px">' + esc(f.a || f.answer || '') + '</div></details>';
  });
  $('#content').innerHTML = '<div class="wrap" style="max-width:820px">' + h + '</div>';
}
function renderConvalidacion() {
  setCrumb('Convalidación');
  var d = DATA.convalidacion || { pathways: [], checklist: [] };
  var h = '<div class="h2">Convalidación del título en Chile</div>';
  (d.pathways || []).forEach(function (p) {
    h += '<div class="card" style="margin-bottom:12px"><div class="meta"><span class="badge">Vía ' + esc(p.number || '') + '</span></div><h3>' + esc(p.title) + '</h3><p class="sub">' + esc(p.subtitle || '') + '</p><p>' + esc(p.description || '') + '</p>' +
      (p.pros ? '<div class="callout" style="background:#e7f6ec;border-color:var(--ok)"><strong>A favor:</strong> ' + esc(p.pros) + '</div>' : '') + '</div>';
  });
  if ((d.checklist || []).length) {
    h += '<div class="section-title">Checklist de documentos</div><ul class="kp card">' + d.checklist.map(function (c) { return '<li>' + esc(typeof c === 'string' ? c : (c.text || c.item || JSON.stringify(c))) + '</li>'; }).join('') + '</ul>';
  }
  $('#content').innerHTML = '<div class="wrap" style="max-width:860px">' + h + '</div>';
}
function renderEscuelas() {
  setCrumb('Escuelas de medicina');
  var paises = DATA['escuelas-medicina'] || [];
  var h = '<div class="h2">Escuelas de medicina</div>';
  paises.forEach(function (p) {
    h += '<div class="card" style="margin-bottom:12px"><h3>' + esc(p.name) + ' <span class="badge soft">' + esc(p.dial || '') + '</span></h3><div class="grid">';
    (p.schools || []).forEach(function (s) {
      h += '<div class="card" style="box-shadow:none"><div style="display:flex;gap:10px;align-items:center"><strong>' + esc(s.sigla || '') + '</strong><span class="badge soft">' + esc(s.short || s.name || '') + '</span></div><p style="font-size:12.5px">' + esc(s.name || '') + '</p></div>';
    });
    h += '</div></div>';
  });
  $('#content').innerHTML = '<div class="wrap">' + h + '</div>';
}