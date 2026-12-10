function navigate(k) {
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