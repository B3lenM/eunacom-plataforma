// ══════════════════════════════════════════════════════════════
// Práctica por tema/video: cada clase tiene sus ≥20 preguntas reales
// (reconstrucciones, ensayos, pruebas por especialidad, banco y Forms)
// ══════════════════════════════════════════════════════════════
var PRACT_INDEX = null;
function loadPracticaIndex() {
  if (PRACT_INDEX) return Promise.resolve(PRACT_INDEX);
  if (window.PRACTICA_INDEX) { PRACT_INDEX = window.PRACTICA_INDEX; return Promise.resolve(PRACT_INDEX); }
  return dfetch('assets/data/practica_index.json').then(function (r) { return r.ok ? r.json() : null; })
    .then(function (d) { PRACT_INDEX = d || { temas: [] }; return PRACT_INDEX; })
    .catch(function () { PRACT_INDEX = { temas: [] }; return PRACT_INDEX; });
}
function practItem(temaId) {
  var t = (PRACT_INDEX && PRACT_INDEX.temas) || [];
  for (var i = 0; i < t.length; i++) if (t[i].id === temaId) return t[i];
  return null;
}
// carga (y cachea) las preguntas de un tema
function practicaDe(temaId) {
  DATA.practica = DATA.practica || {};
  if (DATA.practica[temaId]) return Promise.resolve(DATA.practica[temaId]);
  var it = practItem(temaId);
  var url = (it && it.archivo) || ('assets/data/practica/' + temaId + '.json');
  return dfetch(url).then(function (r) { return r.ok ? r.json() : null; })
    .then(function (d) {
      if (d) {
        DATA.practica[temaId] = d;
        if (typeof cuestIndexar === 'function') cuestIndexar(d);   // el runner busca por id de pregunta
      }
      return d;
    })
    .catch(function () { return null; });
}
function practicaLista(temaId) { return (DATA.practica && DATA.practica[temaId]) || null; }

// bloque destacado para la vista del tema (video + libro + pruebas)
function practicaBloque(tema) {
  var it = practItem(tema && tema.id);
  if (!it) return '';
  var orig = it.porTipoOrigen || {};
  var chips = [['todas', 'Todas', 'layout-grid'], ['reconstruccion', 'Solo reconstrucciones', 'history'],
    ['prueba_especialidad', 'Pruebas por especialidad', 'clipboard-list'], ['errores', 'Mis errores en este tema', 'target']]
    .filter(function (c) { return c[0] === 'todas' || c[0] === 'errores' || (orig[c[0]] || 0) > 0; })
    .map(function (c) {
      return '<button class="chip" data-pract="' + tema.id + '|' + c[0] + '">' + ico(c[2], 12) + ' ' + c[1] +
        (c[0] !== 'todas' && c[0] !== 'errores' ? ' (' + orig[c[0]] + ')' : '') + '</button>';
    }).join('');
  return '<div class="card" style="margin-bottom:12px;border-color:var(--acc)" data-pract-bloque="' + esc(tema.id) + '">' +
    '<div class="row" style="gap:8px;flex-wrap:wrap"><b style="font-size:15.5px">' + ico('clipboard-list', 16) + ' Pruebas de este tema</b>' +
    '<span class="badge tg">' + it.nPreguntas + ' preguntas</span>' +
    (it.nPropias ? '<span class="badge ok">' + it.nPropias + ' propias del tema</span>' : '') +
    '<button class="btn" style="margin-left:auto" data-pract="' + tema.id + '|todas">' + ico('play', 14) + ' Practicar este tema (' + it.nPreguntas + ' preguntas)</button></div>' +
    '<div class="chips" style="margin-top:10px">' + chips + '</div>' +
    '<p class="sub" style="margin:8px 0 0">Preguntas reales de las reconstrucciones EUNACOM, pruebas por especialidad, ensayos y banco interactivo. ' +
    'Solo se muestran preguntas que corresponden realmente a este tema. Respondes y corriges ahí mismo, sin abrir otra pantalla.</p></div>';
}


// Práctica del tema: preguntas COMPLETAS e interactivas con corrección directa inline.
// Es el MISMO componente en todos los temas, capítulos y especialidades de la
// plataforma (no existe ninguna lista previa con botones por pregunta).
function practicaTab(temaId, filtro) {
  var est = piEstado(temaId);
  if (filtro) est.filtro = filtro;
  state.practTabFiltro = est.filtro;
  return '<div data-pi-root data-pi-tema="' + esc(temaId) + '">' + practicaInline(temaId) + '</div>';
}

// delegación: lanzar la práctica de un tema (con filtro de origen) y cambiar de filtro en el tab
document.addEventListener('click', function (e) {
  var rb = e.target.closest('[data-pract-retry]');
  if (rb) {
    e.preventDefault();
    var idr = rb.getAttribute('data-pract-retry');
    state.practIntentos = {};
    practicaDe(idr).then(function () {
      if (state.tema) openTema(state.tema.si, state.tema.ci, state.tema.ti, 'practica');
    });
    return;
  }
  var b = e.target.closest('[data-pract]');
  if (b) {
    e.preventDefault();
    var p = (b.getAttribute('data-pract') || '').split('|');
    var tid = p[0], filtro = p[1] || 'todas';
    state.practFiltro = filtro;
    practicaDe(tid).then(function () { navigate('cuestcfg|@tema-' + tid + '|estudio|' + filtro); });
    return;
  }
  var t = e.target.closest('[data-pract-tab]');
  if (t) {
    e.preventDefault();
    var q = (t.getAttribute('data-pract-tab') || '').split('|');
    state.practTabFiltro = q[1];
    practicaDe(q[0]).then(function () {
      if (state.tema) navigate('tema|' + state.tema.si + '|' + state.tema.ci + '|' + state.tema.ti + '|practica');
    });
  }
});
// accesibilidad de la tarjeta-pregunta (Enter/Espacio la abren como un botón)
document.addEventListener('keydown', function (e) {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  var c = e.target.closest && e.target.closest('.pract-card');
  if (!c) return;
  if (/input|textarea|select|button|^a$/i.test((e.target.tagName || ''))) return;
  e.preventDefault();
  navigate(c.getAttribute('data-nav'));
});
