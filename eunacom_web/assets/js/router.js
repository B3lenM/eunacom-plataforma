// ── carga por vista (datos por demanda con caché) ──
function ensureData(view) {
  if (view === 'curso') return loadData('curso');
  if (view === 'examenes') return loadData('examenes');
  if (view === 'perfil') return loadData('perfil');
  if (view === 'temario') return loadData('temario');
  if (view === 'flashcards') return loadFlashIndex();
  if (view === 'reconstrucciones') return loadReconIndex();
  if (view === 'videos') return loadVideos();
  if (view === 'pruebas') return loadVideos();
  if (view === 'estudio' || view === 'sec' || view === 'tema') return Promise.all([loadSecciones(), loadData('drive_material')]);
  if (view === 'cuest' || view === 'run' || view === 'res' || view === 'prog') return Promise.all([loadCuest(), loadData('examen_config')]);
  if (view === 'simulacro') return Promise.all([loadData('examen_config'), loadPracticaIndex()]);
  if (view === 'amedida') return Promise.all([loadData('examen_config'), loadPracticaIndex()]);
  if (view === 'tgver' || view === 'visor') return loadTelegram();
  if (view === 'libros') return loadLibros();
  if (view === 'medlingo') return loadMedLingo();
  if (view === 'blog') return loadData('blog');
  if (view === 'faq') return loadData('faqs');
  if (view === 'convalidacion') return loadData('convalidacion');
  if (view === 'escuelas') return loadData('escuelas-medicina');
  if (view === 'practicar') {
    var t = state.practTab || 'banco';
    if (t === 'banco') return loadCuest();
    if (t === 'ensayos') return loadVideos();
    if (t === 'recon') return loadReconIndex();
    if (t === 'examenes') return loadData('examenes');
    return Promise.resolve();
  }
  if (view === 'repaso') {
    var r = state.repTab || 'flash';
    if (r === 'flash') return loadFlashIndex();
    if (r === 'medlingo') return loadMedLingo();
    if (r === 'fav') return loadSecciones();
    return Promise.resolve();
  }
  if (view === 'biblioteca') {
    var b = state.bibTab || 'perfil';
    if (b === 'perfil') return loadData('perfil');
    if (b === 'temario') return loadData('temario');
    if (b === 'drive') return loadData('drive_material');
    if (b === 'blog') return loadData('blog');
    if (b === 'faq') return loadData('faqs');
    if (b === 'convalidacion') return loadData('convalidacion');
    if (b === 'escuelas') return loadData('escuelas-medicina');
    return Promise.resolve();
  }
  if (view === 'reto') return loadPracticaIndex().then(function () { return loadCuest(); });
  return Promise.resolve();
}
function loading(msg) { $('#content').innerHTML = '<div class="wrap"><div class="empty">' + esc(msg || 'Cargando…') + '</div></div>'; }

// ── router ──
function navigate(k) {
  var p = k.split('|');
  clearExamTimer();
  // alias heredados → contenedores de las 6 secciones
  var ALIAS = {
    cuest: 'practicar|banco', pruebas: 'practicar|ensayos', reconstrucciones: 'practicar|recon', examenes: 'practicar|examenes',
    flashcards: 'repaso|flash', medlingo: 'repaso|medlingo', fav: 'repaso|fav',
    perfil: 'biblioteca|perfil', temario: 'biblioteca|temario', recursos: 'biblioteca|perfil',
    blog: 'biblioteca|blog', faq: 'biblioteca|faq', convalidacion: 'biblioteca|convalidacion', escuelas: 'biblioteca|escuelas'
  };
  if (ALIAS[p[0]]) {
    var al = ALIAS[p[0]].split('|');
    if (p[0] === 'pruebas' && p[1]) state.pruebasTab = p[1];
    navigate(al[0] + '|' + al[1]);
    return;
  }
  // contenedores nuevos
  if (p[0] === 'practicar') { state.view = 'practicar'; state.practTab = p[1] || 'banco'; if (state.practTab !== 'examenes') state.e = -1; loading(); ensureData('practicar').then(render); return; }
  if (p[0] === 'repaso') { state.view = 'repaso'; state.repTab = p[1] || 'flash'; loading(); ensureData('repaso').then(render); return; }
  if (p[0] === 'biblioteca') { state.view = 'biblioteca'; state.bibTab = p[1] || 'perfil'; state.driveFolder = p[2] || ''; loading(); ensureData('biblioteca').then(render); return; }
  if (p[0] === 'reto') { state.view = 'reto'; loading(); ensureData('reto').then(render); return; }
  if (p[0] === 'simulacro') { state.view = 'simulacro'; loading(); ensureData('simulacro').then(render); return; }
  if (p[0] === 'amedida') { state.view = 'amedida'; loading(); ensureData('amedida').then(render); return; }
  if (p[0] === 'prog') { state.view = 'prog'; if (p[1]) state.progTab = p[1]; loading(); ensureData('prog').then(render); return; }
  var view = null;
  if (p[0] === 'home') view = 'inicio';
  else if (p[0] === 'curso') view = 'curso';
  else if (p[0] === 'examenes') view = 'examenes';
  else if (p[0] === 'reconstrucciones') view = 'reconstrucciones';
  else if (p[0] === 'flashcards') view = 'flashcards';
  else if (p[0] === 'videos') view = 'videos';
  else if (p[0] === 'pruebas') view = 'pruebas';
  else if (p[0] === 'libros') view = 'libros';
  else if (p[0] === 'estudio') view = 'estudio';
  else if (p[0] === 'cuest' || p[0] === 'run' || p[0] === 'res' || p[0] === 'prog') view = p[0];
  else if (p[0] === 'visor') { state.view = 'visor'; state.visorId = p[1]; loading(); loadTelegram().then(render); return; }
  else if (p[0] === 'medlingo') view = 'medlingo';
  else if (p[0] === 'perfil') view = 'perfil';
  else if (p[0] === 'temario') view = 'temario';
  else if (p[0] === 'recursos') view = 'recursos';
  else if (p[0] === 'fav') view = 'fav';
  else if (p[0] === 'blog') view = 'blog';
  else if (p[0] === 'faq') view = 'faq';
  else if (p[0] === 'convalidacion') view = 'convalidacion';
  else if (p[0] === 'escuelas') view = 'escuelas';

  if (view) {
    state.view = view;
    if (view !== 'curso') state.cls = -1;
    if (view !== 'examenes') state.e = -1;
    loading();
    ensureData(view).then(function () { render(); });
    return;
  }

  if (p[0] === 'c' || p[0] === 'v' || p[0] === 'l' || p[0] === 'pdf') { loading(); ensureData('estudio').then(function () { navigate('estudio'); }); return; }
  if (p[0] === 'c') {
    state.view = 'curso'; state.mod = +p[1]; state.spec = +p[2];
    state.cls = (p[3] != null) ? +p[3] : -1;
    loading(); Promise.all([ensureData('curso'), ensureData('libros')]).then(render); return;
  }
  if (p[0] === 'x') {
    state.view = 'examenes'; state.m = +p[1]; state.s = +p[2];
    loading(); ensureData('examenes').then(function () {
      if (p[3] != null) runExam(+p[3]); else { state.e = -1; render(); }
    });
    return;
  }
  if (p[0] === 'e') { state.view = 'examenes'; state.m = +p[1]; state.s = +p[2]; state.e = -1; loading(); ensureData('examenes').then(render); return; }
  if (p[0] === 'r') { loading(); ensureData('reconstrucciones').then(function () { openRecon(+p[1]); }); return; }
  if (p[0] === 'recpage') { state.recPage = +p[1]; renderRecon(); return; }
  if (p[0] === 'fc') { loading(); ensureData('flashcards').then(function () { openDeck(+p[1]); }); return; }
  if (p[0] === 'v') { loading(); Promise.all([ensureData('videos'), ensureData('libros')]).then(function () { openVideoSpec(+p[1]); }); return; }
  if (p[0] === 'l') { loading(); ensureData('libros').then(function () { openLibroCap(+p[1], +p[2]); }); return; }
  if (p[0] === 'pdf') { loading(); ensureData('libros').then(function () { openPdf(+p[1], +p[2], +p[3]); }); return; }
  if (p[0] === 'pdfdir') { loading(); ensureData('estudio').then(function () { openPdfDirect(p[1], p[2], p.slice(3).join('|') || ''); }); return; }
  if (p[0] === 'sec') { state.view = 'sec'; loading(); ensureData('estudio').then(function () { openSeccion(+p[1], p.length > 2 ? +p[2] : undefined); }); return; }
  if (p[0] === 'tema') { state.view = 'tema'; loading(); ensureData('estudio').then(function () { openTema(+p[1], +p[2], +p[3], p[4]); }); return; }
  if (p[0] === 'tgver') { state.view = 'visor'; state.visorId = p[1]; loading(); loadTelegram().then(render); return; }
  if (p[0] === 'cuestcfg') { state.view = 'cuest'; loading('Cargando banco de preguntas…'); loadCuest().then(function () { cuestSetup(p[1], p[2], p[3]); }); return; }
  if (p[0] === 'run') { state.view = 'run'; loading(); loadCuest().then(renderCuestRun); return; }
  if (p[0] === 'res') { state.view = 'res'; state.cuestHistId = p[1] || null; loading(); loadCuest().then(renderCuestResultado); return; }
  if (p[0] === 'prog') { state.view = 'prog'; loading(); loadCuest().then(function () { renderProgreso(p[1]); }); return; }
  if (p[0] === 'pruebas') { state.view = 'pruebas'; state.pruebasTab = p[1] || 'ensayos'; loading(); ensureData('pruebas').then(render); return; }
  if (p[0] === 'ml') { state.mlMod = +p[1]; loading(); ensureData('medlingo').then(function () { openMlMod(state.mlMod); }); return; }
  if (p[0] === 'mlnode') { openMlNode(p[1]); return; }
  if (p[0] === 'p') { state.view = 'perfil'; state.area = +p[1]; state.aspec = +p[2]; loading(); ensureData('perfil').then(render); return; }
  if (p[0] === 't') { state.view = 'temario'; state.doc = +p[1]; loading(); ensureData('temario').then(render); return; }
  render();
}

function render() {
  renderNav(); setTabs(); refreshIcons();
  var v = state.view;
  if (v === 'practicar') return renderContainerPracticar(state.practTab || 'banco');
  if (v === 'repaso') return renderContainerRepaso(state.repTab || 'flash');
  if (v === 'biblioteca') return renderContainerBiblioteca(state.bibTab || 'perfil');
  if (v === 'reto') return renderRetoDiario();
  if (v === 'simulacro') return renderSimulacro();
  if (v === 'amedida') return renderAmedida();
  if (v === 'inicio') return state.q ? renderSearch(state.q) : renderInicio();
  if (v === 'fav') return renderFav();
  if (v === 'curso') return state.cls >= 0 ? renderClase() : renderCursoList();
  if (v === 'examenes') return state.e >= 0 ? renderExam() : renderExamenes();
  if (v === 'reconstrucciones') return renderReconList();
  if (v === 'flashcards') return renderFlashList();
  if (v === 'cuest') return renderCuestCatalogo();
  if (v === 'visor') return renderVisorAporte();
  if (v === 'run') return renderCuestRun();
  if (v === 'res') return renderCuestResultado();
  if (v === 'prog') return renderProgreso(state.progTab);
  if (v === 'estudio') return renderEstudio();
  if (v === 'sec') return openSeccion(state.sec);
  if (v === 'tema') return openTema(state.tema.si, state.tema.ci, state.tema.ti, state.temaView);
  if (v === 'videos') return renderVideos();
  if (v === 'libros') return renderLibros();
  if (v === 'pruebas') return renderPruebasHub(state.pruebasTab);
  if (v === 'medlingo') return renderMedLingo();
  if (v === 'perfil') return renderPerfil();
  if (v === 'temario') return renderTemario();
  if (v === 'recursos') return renderRecursos();
  if (v === 'blog') return renderBlog();
  if (v === 'faq') return renderFaq();
  if (v === 'convalidacion') return renderConvalidacion();
  if (v === 'escuelas') return renderEscuelas();
}

// ══════════════════════════════════════════════════════════════
// Contenedores de las 6 secciones (sub-pestañas + vista interna)
// ══════════════════════════════════════════════════════════════
function subnavHtml(items, active) {
  return '<div class="subnav" role="tablist">' + items.map(function (t) {
    return '<button class="chip' + (active === t[0] ? ' on' : '') + '" data-nav="' + esc(t[2]) + '" role="tab" aria-selected="' + (active === t[0]) + '">' +
      ico(t[3], 13) + ' ' + esc(t[1]) + '</button>';
  }).join('') + '</div>';
}
function pintarSubnav(html) {
  var w = document.querySelector('#content .wrap');
  if (w) w.insertAdjacentHTML('afterbegin', html);
}
var PRAC_TABS = [
  ['reto', 'Reto diario', 'reto', 'flame'],
  ['banco', 'Banco de preguntas', 'practicar|banco', 'clipboard-list'],
  ['ensayos', 'Ensayos y pruebas', 'practicar|ensayos', 'file-stack'],
  ['recon', 'Reconstrucciones', 'practicar|recon', 'history'],
  ['examenes', 'Exámenes del curso', 'practicar|examenes', 'file-pen-line']
];
var REP_TABS = [
  ['srs', 'Repaso de hoy', 'repaso|srs', 'repeat'],
  ['flash', 'Flashcards', 'repaso|flash', 'layers'],
  ['medlingo', 'MedLingo', 'repaso|medlingo', 'sparkles'],
  ['fav', 'Favoritas', 'repaso|fav', 'star']
];
var BIB_TABS = [
  ['perfil', 'Perfil V3', 'biblioteca|perfil', 'target'],
  ['temario', 'Temario oficial', 'biblioteca|temario', 'file-text'],
  ['drive', 'Material de curso', 'biblioteca|drive', 'folder-open'],
  ['blog', 'Blog', 'biblioteca|blog', 'newspaper'],
  ['faq', 'Preguntas frecuentes', 'biblioteca|faq', 'help-circle'],
  ['convalidacion', 'Convalidación', 'biblioteca|convalidacion', 'school'],
  ['escuelas', 'Escuelas', 'biblioteca|escuelas', 'building']
];
function renderContainerPracticar(tab) {
  tab = tab || 'banco';
  state.practTab = tab;
  try {
    if (tab === 'banco') renderCuestCatalogo();
    else if (tab === 'ensayos') renderPruebasHub(state.pruebasTab || 'ensayos');
    else if (tab === 'recon') renderReconList();
    else if (tab === 'examenes') { if (state.e >= 0) renderExam(); else renderExamenes(); }
    else if (tab === 'reto') { renderRetoDiario(); return; }
  } catch (e) { console.error('renderContainerPracticar', tab, e); $('#content').innerHTML = '<div class="wrap"><div class="empty">No se pudo cargar esta vista.</div></div>'; }
  pintarSubnav(subnavHtml(PRAC_TABS, tab));
  refreshIcons();
}
function renderContainerRepaso(tab) {
  tab = tab || 'flash';
  state.repTab = tab;
  try {
    if (tab === 'srs') renderSrs();
    else if (tab === 'flash') renderFlashList();
    else if (tab === 'medlingo') renderMedLingo();
    else if (tab === 'fav') renderFav();
  } catch (e) { console.error('renderContainerRepaso', tab, e); $('#content').innerHTML = '<div class="wrap"><div class="empty">No se pudo cargar esta vista.</div></div>'; }
  pintarSubnav(subnavHtml(REP_TABS, tab));
  refreshIcons();
}
function renderContainerBiblioteca(tab) {
  tab = tab || 'perfil';
  state.bibTab = tab;
  try {
    if (tab === 'perfil') renderPerfil();
    else if (tab === 'temario') renderTemario();
    else if (tab === 'drive') { if (state.driveFolder) renderDriveCarpeta(state.driveFolder); else renderDriveMaterial(); }
    else if (tab === 'blog') renderBlog();
    else if (tab === 'faq') renderFaq();
    else if (tab === 'convalidacion') renderConvalidacion();
    else if (tab === 'escuelas') renderEscuelas();
  } catch (e) { console.error('renderContainerBiblioteca', tab, e); $('#content').innerHTML = '<div class="wrap"><div class="empty">No se pudo cargar esta vista.</div></div>'; }
  pintarSubnav(subnavHtml(BIB_TABS, tab));
  refreshIcons();
}