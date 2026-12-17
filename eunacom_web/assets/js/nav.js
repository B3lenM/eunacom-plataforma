// ══════════════════════════════════════════════════════════════
// nav.js · Shell de la aplicación (sidebar + topbar + bottom-nav móvil)
// 6 secciones: Inicio · Estudio · Practicar · Mi progreso · Repaso · Biblioteca
// ══════════════════════════════════════════════════════════════
function botBtn(sec, label, icon, nav) {
  return '<button class="bot-item" data-bot="' + sec + '" data-nav="' + esc(nav) + '" type="button">' +
    ico(icon, 19) + '<span>' + esc(label) + '</span></button>';
}
function buildShell() {
  $('#app').innerHTML =
    '<div class="app" id="appShell">' +
    '<aside class="side" id="side">' +
    '<div class="brand">' +
    '<img class="brand-mark" src="assets/img/logo-mark.svg" alt="EUNACOM">' +
    '<div class="brand-txt"><b>EUNACOM</b><small>Plataforma de estudio</small></div>' +
    '<button class="side-toggle" id="sideToggle" type="button" title="Contraer menú" aria-label="Contraer menú">' + ico('panel-left-close', 15) + '</button>' +
    '</div>' +
    '<nav class="nav" id="nav" aria-label="Navegación principal"></nav>' +
    '<div class="side-foot" id="foot"></div>' +
    '</aside>' +
    '<div class="overlay" id="overlay"></div>' +
    '<section class="main">' +
    '<div class="topbar">' +
    '<button class="iconbtn mobile-only" id="burger" type="button" aria-label="Abrir menú">' + ico('menu', 18) + '</button>' +
    '<div class="brand-mobile mobile-only"><img class="brand-mark mini" src="assets/img/logo-mark.svg" alt=""><b>EUNACOM</b></div>' +
    '<div class="crumb" id="crumb"></div>' +
    '<div class="search"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.35-4.35"/></svg>' +
    '<input id="search" type="search" placeholder="Buscar en todo…" aria-label="Buscar en todo"></div>' +
    '<button class="iconbtn" id="themeToggle" type="button" title="Modo oscuro" aria-label="Cambiar modo oscuro">' + ico('moon', 16) + '</button>' +
    '<button class="iconbtn" id="fontToggle" type="button" title="Tamaño de letra" aria-label="Tamaño de letra">' + ico('a-large-small', 16) + '</button>' +
    '<button class="streak" id="streakChip" data-nav="reto" type="button" title="Reto diario de hoy" aria-label="Reto diario">' + ico('flame', 15) + '<b>0</b></button>' +
    '</div>' +
    '<div class="wrap" id="content"></div>' +
    '</section>' +
    '<nav class="botnav" id="botnav" aria-label="Navegación móvil">' +
    botBtn('home', 'Inicio', 'home', 'home') +
    botBtn('estudio', 'Estudio', 'book-open', 'estudio') +
    botBtn('practicar', 'Practicar', 'target', 'practicar|banco') +
    botBtn('prog', 'Progreso', 'chart-line', 'prog|resumen') +
    '<button class="bot-item" id="botMenu" type="button" aria-label="Más secciones">' + ico('menu', 19) + '<span>Más</span></button>' +
    '</nav>' +
    '</div>';
  initSide();
}
function initSide() {
  var sh = $('#appShell'); if (!sh) return;
  var prefs = {};
  try { prefs = JSON.parse(localStorage.getItem('eunacom_ui') || '{}') || {}; } catch (e) { prefs = {}; }
  if (prefs.rail) sh.classList.add('rail');
  var t = $('#sideToggle');
  if (t) t.onclick = function () {
    sh.classList.toggle('rail');
    var cur = {};
    try { cur = JSON.parse(localStorage.getItem('eunacom_ui') || '{}') || {}; } catch (e) { cur = {}; }
    cur.rail = sh.classList.contains('rail');
    try { localStorage.setItem('eunacom_ui', JSON.stringify(cur)); } catch (e) { }
    var icoEl = t.querySelector('svg, i');
    if (icoEl) { t.innerHTML = ico(cur.rail ? 'panel-left-open' : 'panel-left-close', 15); refreshIcons(); }
  };
  document.addEventListener('click', function (e) {
    if (e.target && e.target.closest && e.target.closest('#botMenu')) {
      var s = $('#side'), o = $('#overlay');
      if (s) s.classList.add('open');
      if (o) o.classList.add('show');
    }
  });
}
function navItem(icoName, label, count, key, on) {
  return '<button class="item' + (on ? ' on' : '') + '" data-nav="' + esc(key) + '" type="button">' + ico(icoName, 15) +
    '<span>' + esc(label) + '</span>' + (count != null ? '<span class="count">' + esc(String(count)) + '</span>' : '') + '</button>';
}
function setCrumb(t) { var el = $('#crumb'); if (el) el.textContent = t; }
function renderFoot() {
  var secs = DATA.secciones || [];
  var completos = 0, temas = 0, vistos = 0, pdfs = 0;
  (secs || []).forEach(function (s) {
    var st = secStats(s);
    completos += st.completos; temas += st.temas; vistos += st.videosVistos; pdfs += st.leidos;
  });
  if (!temas) { temas = countClasses(DATA.curso || []); completos = seenCount(); }
  var pct = temas ? Math.round(completos / temas * 100) : 0;
  var el = $('#foot'); if (!el) return;
  el.innerHTML = '<div class="foot-top"><span>Temas completos</span><b>' + pct + '%</b></div>' +
    '<div class="progress" style="height:6px"><i style="width:' + pct + '%"></i></div>' +
    '<div class="foot-det">' + completos + '/' + temas + ' temas · ' + vistos + ' videos · ' + pdfs + ' PDFs</div>';
}
function seccionDe(v) {
  return ({
    inicio: 'home', estudio: 'estudio', sec: 'estudio', tema: 'estudio',
    practicar: 'practicar', reto: 'practicar', simulacro: 'practicar', run: 'practicar', res: 'practicar', cuest: 'practicar',
    examenes: 'practicar', pruebas: 'practicar', reconstrucciones: 'practicar', videos: 'practicar', libros: 'practicar',
    prog: 'prog', repaso: 'repaso', flashcards: 'repaso', medlingo: 'repaso', fav: 'repaso',
    biblioteca: 'biblioteca', perfil: 'biblioteca', temario: 'biblioteca', recursos: 'biblioteca',
    blog: 'biblioteca', faq: 'biblioteca', convalidacion: 'biblioteca', escuelas: 'biblioteca'
  })[v] || 'home';
}
function setTabs() {
  var sec = seccionDe(state.view);
  $$('.botnav .bot-item').forEach(function (b) {
    if (b.id === 'botMenu') return;
    b.classList.toggle('on', b.getAttribute('data-bot') === sec);
  });
  var chip = $('#streakChip b');
  if (chip && typeof rachaDias === 'function') chip.textContent = rachaDias();
  var chipEl = $('#streakChip');
  if (chipEl) {
    var pend = (typeof rtoTotalHoy === 'function') ? Math.max(0, rtoTotalHoy() - (typeof rtoHechosHoy === 'function' ? rtoHechosHoy() : 0)) : 0;
    chipEl.classList.toggle('pend', pend > 0);
    chipEl.title = pend > 0 ? ('Reto diario: ' + pend + ' preguntas pendientes') : 'Reto diario completado';
  }
}
