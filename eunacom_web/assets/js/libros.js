// Libros: PDFs de libro_eunacom_v3 (rutas relativas exactas, encodeURI)
function loadLibros() {
  if (DATA.libros) return Promise.resolve(DATA.libros);
  return loadData('libros').then(function (d) {
    if (d) {
      // orden estable: módulos → capítulos → PDFs por número de tema
      (d.modulos || []).sort(function (a, b) { return String(a.modulo).localeCompare(String(b.modulo)); });
      (d.modulos || []).forEach(function (m) {
        (m.capitulos || []).sort(function (a, b) { return String(a.dir).localeCompare(String(b.dir)); });
        (m.capitulos || []).forEach(function (c) { (c.pdfs || []).sort(function (a, b) { return (a.tema || 0) - (b.tema || 0); }); });
      });
      DATA.libros = d;
    }
    return d;
  });
}
if (window.pdfjsLib) window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
// Raíces candidatas, EN ORDEN. La primera es la que se publica:
// los PDFs viven DENTRO de la carpeta publicada (eunacom_web/assets/libro/…), así funcionan
// tanto en Netlify como en local y en cualquier hosting estático. Las demás quedan como
// respaldo para entornos antiguos donde el libro estaba fuera de eunacom_web/.
var LIBRO_ROOTS = [
  'assets/libro/libro_eunacom_v3/',
  '../eunacom-app-v2/book/libro_eunacom_v3/',
  'eunacom-app-v2/book/libro_eunacom_v3/',
  '../libro_eunacom_v3/',
  'libro_eunacom_v3/',
  '../../book/libro_eunacom_v3/',
  '/libro_eunacom_v3/'
];
var LIBRO_CACHE_KEY = 'eunacom_libro_root_v2';   // v2: invalida una raíz vieja cacheada (p. ej. la ruta local)
var _libroRoot = null;
function detectLibroRoot() {
  if (_libroRoot) return Promise.resolve(_libroRoot);
  var probe = 'Modulo_1_Medicina_Interna/Capitulo_01_Cardiologia/';
  var first = null;
  return DATA.curso ? Promise.resolve(DATA.curso) : loadData('curso');
}
// resuelve la URL de un PDF probando raíces candidatas (http y file://)
function libroUrl(capDir, file) {
  var rel = encodeURI(capDir + '/' + file);
  if (window._libroRootResolved) return window._libroRootResolved + rel;
  return null;
}
// detecta la raíz correcta probando fetch de PDFs conocidos (varias muestras → robusto a renombres)
function resolveLibroRoot() {
  if (window._libroRootResolved) return Promise.resolve(window._libroRootResolved);
  try {
    var guardada = localStorage.getItem(LIBRO_CACHE_KEY);
    if (guardada && LIBRO_ROOTS.indexOf(guardada) >= 0) { window._libroRootResolved = guardada; return Promise.resolve(guardada); }
  } catch (e) { }
  var muestras = [
    'Modulo_1_Medicina_Interna/Capitulo_01_Cardiologia/Tema_1.1_Manejo_de_Urgencias_en_Arritmias.pdf',
    'Modulo_1_Medicina_Interna/Capitulo_02_Diabetes/Tema_2.1_Tipos_de_Diabetes.pdf'
  ];
  var probe = function (root) {
    // basta con que UNA muestra responda 200: la raíz sirve
    return Promise.all(muestras.map(function (m) {
      return fetch(root + m, { method: 'HEAD' }).then(function (r) { return r.ok; }).catch(function () { return false; });
    })).then(function (res) { return res.some(function (x) { return x; }) ? root : null; });
  };
  var intentar = function (i) {
    if (i >= LIBRO_ROOTS.length) {
      // ninguna raíz respondió: se devuelve la de publicación para poder ofrecer «abrir en nueva pestaña»
      window._libroRootResolved = LIBRO_ROOTS[0];
      window._libroRootFallo = true;
      return Promise.resolve(LIBRO_ROOTS[0]);
    }
    return probe(LIBRO_ROOTS[i]).then(function (ok) {
      if (ok) {
        window._libroRootResolved = ok;
        window._libroRootFallo = false;
        try { localStorage.setItem(LIBRO_CACHE_KEY, ok); } catch (e) { }
        return ok;
      }
      return intentar(i + 1);
    });
  };
  return intentar(0);
}
function specBadges(specName) {
  var f = findCapBySpec(specName);
  if (!f) return '';
  var out = '<span class="badge soft">' + ico('book', 12) + ' Libro PDF · ' + f.cap.n + '</span>';
  return out;
}
function specPdfFor(specName, lesson) {
  var f = findCapBySpec(specName);
  if (!f) return null;
  var p = f.cap.pdfs.filter(function (x) { return x.tema === lesson; })[0];
  if (!p) return null;
  return { mi: f.mi, ci: f.ci, idx: f.cap.pdfs.indexOf(p), titulo: p.titulo };
}
function findCapBySpec(specName) {
  var mods = (DATA.libros || {}).modulos || [];
  var key = norm(specName);
  for (var mi = 0; mi < mods.length; mi++) {
    var caps = mods[mi].capitulos;
    for (var ci = 0; ci < caps.length; ci++) {
      if (caps[ci].keys.indexOf(key) >= 0) return { cap: caps[ci], ci: ci, mi: mi };
      for (var k = 0; k < caps[ci].keys.length; k++) {
        if (key.indexOf(caps[ci].keys[k]) >= 0 || caps[ci].keys[k].indexOf(key) >= 0) return { cap: caps[ci], ci: ci, mi: mi };
      }
    }
  }
  return null;
}
function renderLibros() {
  setCrumb('Libros · Biblioteca');
  var mods = (DATA.libros || {}).modulos || [];
  var h = '<div class="h2">' + ico('book', 20) + ' Biblioteca · Libros EUNACOM v3</div><div class="sub">' + ((DATA.libros || {}).total || 0) + ' PDFs originales en ' + mods.reduce(function (n, m) { return n + m.capitulos.length; }, 0) + ' capítulos · lecturas guardadas automáticamente</div>';
  mods.forEach(function (m) {
    h += '<div class="section-title">' + esc(m.name) + '</div><div class="grid">';
    m.capitulos.forEach(function (c, ci) {
      var mi = mods.indexOf(m);
      var read = c.pdfs.filter(function (p) { return PROG.pdfRead[m.modulo + '/' + c.dir + '/' + p.file]; }).length;
      h += '<div class="card click" data-nav="l|' + mi + '|' + mods[mi].capitulos.indexOf(c) + '">' +
        '<img class="course-cover" loading="lazy" decoding="async" src="' + esc(c.cover) + '" alt="' + esc(c.capitulo) + ' — portada del manual">' +
        '<h3>' + esc(c.capitulo) + '</h3><div class="meta">' +
        '<span class="badge">' + c.n + ' PDFs</span>' + (read ? '<span class="badge ok">' + read + ' leídos</span>' : '') + '</div></div>';
    });
    h += '</div>';
  });
  $('#content').innerHTML = '<div class="wrap">' + h + '</div>';
  refreshIcons();
}
function openLibroCap(mi, ci) {
  var mods = DATA.libros.modulos, m = mods[mi], c = m.capitulos[ci];
  setCrumb('Libros · ' + c.capitulo);
  state.libroCap = { mi: mi, ci: ci };
  var q = norm(state.q || '');
  var list = c.pdfs.filter(function (p) { return !q || norm(p.titulo + ' ' + (p.code || '')).indexOf(q) >= 0; });
  var h = '<div class="row" style="margin-bottom:12px"><button class="btn soft" data-nav="libros">&larr; Biblioteca</button>' +
    '<span class="badge" style="margin-left:auto">' + c.n + ' PDFs</span></div>';
  h += '<div class="h2">' + esc(c.capitulo) + '</div><div class="sub">' + esc(m.name) + ' · libro_eunacom_v3</div>';
  h += '<div style="display:grid;gap:8px">';
  list.forEach(function (p) {
    var key = m.modulo + '/' + c.dir + '/' + p.file;
    var page = PROG.pdf ? PROG.pdf[key] : null;
    var read = PROG.pdfRead ? PROG.pdfRead[key] : false;
    h += '<div class="card click" data-nav="pdf|' + mi + '|' + ci + '|' + c.pdfs.indexOf(p) + '" style="padding:12px 15px;display:flex;gap:12px;align-items:center">' +
      ico('file-text', 22) +
      '<div style="flex:1"><b style="font-size:14px">' + esc(p.titulo) + '</b>' +
      '<div class="meta" style="margin:3px 0 0">' + (p.code ? '<span class="badge">' + esc(p.code) + '</span>' : '') +
      '<span class="badge soft">Tema ' + c.capitulo.match(/\d+/) + '.' + p.tema + '</span>' +
      (page ? '<span class="badge warn">página ' + page + '</span>' : '') + (read ? '<span class="badge ok">✓ leído</span>' : '') + '</div></div>' +
      ico('chevron-right', 16) + '</div>';
  });
  h += '</div>';
  $('#content').innerHTML = '<div class="wrap" style="max-width:860px">' + h + '</div>';
  refreshIcons();
}