// ══════════════════════════════════════════════════════════════
// Cuestionarios nativos de la plataforma (antes «Google Forms»)
// - TODO se practica DENTRO del motor interactivo: CERO redirecciones
// - No hay enlaces externos, ni «Abrir Form original», ni window.open
// ══════════════════════════════════════════════════════════════
var GFDATA = null;
function loadGforms() {
  if (GFDATA) return Promise.resolve(GFDATA);
  if (window.GFORMS_DATA) { GFDATA = window.GFORMS_DATA; return Promise.resolve(GFDATA); }
  return dfetch('assets/data/cuestionarios_gforms.json').then(function (r) { return r.ok ? r.json() : null; })
    .then(function (d) { GFDATA = d || { cuestionarios: [] }; return GFDATA; })
    .catch(function () { GFDATA = { cuestionarios: [] }; return GFDATA; });
}
function gformLista() { return (GFDATA && GFDATA.cuestionarios) || []; }
function gformPorId(id) {
  return gformLista().filter(function (c) { return c.id === id; })[0] || null;
}
// (compatibilidad) ya no existe ningún «url de formulario» que resolver fuera de la plataforma
function esGform() { return false; }
function gformDe() { return null; }
function gformMapa() { return {}; }
function gformInteractivo(id) { return gformPorId(id); }

// botón de práctica (siempre nativo)
function gformBoton(id, titulo, clase) {
  var g = gformPorId(id);
  if (!g) return '';
  var cls = clase || 'btn mini';
  return '<button class="' + cls + '" data-nav="cuestcfg|' + esc(g.id) + '">' + ico('play', 13) + ' ' +
    esc(titulo || ('Practicar (' + (g.preguntas || []).length + ' preguntas)')) + '</button>';
}

// fila de práctica lista para la vista de un tema/sección
function gformFila(id, titulo) {
  var g = gformPorId(id);
  if (!g) return '';
  var n = (g.preguntas || []).length;
  return '<div class="card" style="padding:10px 14px;display:flex;gap:12px;align-items:center;flex-wrap:wrap">' +
    '<div class="tg-ico">' + ico('clipboard-list', 18) + '</div>' +
    '<div style="flex:1;min-width:200px"><b style="font-size:13.5px">' + esc(titulo || g.nombre) + '</b>' +
    '<div class="meta" style="margin:3px 0 0"><span class="badge tg">' + ico('clipboard-list', 11) + ' cuestionario nativo</span>' +
    '<span class="badge soft">' + n + ' preguntas</span>' +
    (g.nConClave ? '<span class="badge ok">' + g.nConClave + ' con clave</span>' : '') + '</div></div>' +
    gformBoton(g.id, null, 'btn mini') + '</div>';
}

// delegación global: cualquier resto de enlace a un formulario YA NO sale de la plataforma
document.addEventListener('click', function (e) {
  var b = e.target.closest('[data-gform]');
  if (b) { e.preventDefault(); return; }
  var a = e.target.closest('a[href]');
  if (!a) return;
  var href = a.getAttribute('href') || '';
  if (/(docs\.google\.com\/forms|forms\.gle)/i.test(href)) e.preventDefault();   // cero redirecciones
}, true);

