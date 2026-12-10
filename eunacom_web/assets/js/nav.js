function buildShell() {
  $('#app').innerHTML =
    '<div class="app">' +
    '<aside class="side" id="side">' +
    '<div class="brand"><img class="brand-mark" src="assets/img/logo-mark.svg" alt="EUNACOM"><div class="brand-txt"><b>EUNACOM</b><small>Plataforma de estudio · gratuita</small></div></div>' +
    '<nav class="nav" id="nav"></nav>' +
    '<div class="side-foot" id="foot"></div>' +
    '</aside>' +
    '<div class="overlay" id="overlay"></div>' +
    '<section class="main">' +
    '<div class="topbar">' +
    '<div class="viewtabs">' +
    '<button data-nav="home">' + ico('home', 15) + 'Inicio</button>' +
    '<button data-nav="estudio">' + ico('graduation-cap', 15) + 'Estudio</button>' +
    '<button data-nav="cuest">' + ico('clipboard-list', 15) + 'Cuestionarios</button>' +
    '<button data-nav="prog">' + ico('chart-line', 15) + 'Mi progreso</button>' +
    '<button data-nav="examenes">' + ico('file-pen-line', 15) + 'Exámenes</button>' +
    '<button data-nav="pruebas">' + ico('file-stack', 15) + 'Pruebas</button>' +
    '<button data-nav="reconstrucciones">' + ico('history', 15) + 'Reconstrucciones</button>' +
    '<button data-nav="flashcards">' + ico('layers', 15) + 'Flashcards</button>' +
    '<button data-nav="medlingo">' + ico('sparkles', 15) + 'MedLingo</button>' +
    '<button data-nav="perfil">' + ico('target', 15) + 'Perfil V3</button>' +
    '<button data-nav="recursos">' + ico('library', 15) + 'Recursos</button>' +
    '</div>' +
    '<button class="iconbtn mobile-only" id="burger">☰</button>' +
    '<div class="brand-mobile mobile-only"><img class="brand-mark mini" src="assets/img/logo-mark.svg" alt="EUNACOM"><b>EUNACOM</b></div>' +
    '<div class="crumb" id="crumb"></div>' +
    '<div class="search"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.35-4.35"/></svg><input id="search" type="search" placeholder="Buscar en todo…"></div>' +
    '</div>' +
    '<div class="wrap" id="content"></div>' +
    '</section></div>';
}
function navItem(icoName, label, count, key, on) {
  return '<button class="item' + (on ? ' on' : '') + '" data-nav="' + esc(key) + '">' + ico(icoName, 15) + '<span>' + esc(label) + '</span>' + (count != null ? '<span class="count">' + count + '</span>' : '') + '</button>';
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
  $('#foot').innerHTML = '<div style="margin-bottom:6px">Temas completos: <b>' + pct + '%</b></div>' +
    '<div class="progress" style="height:6px"><i style="width:' + pct + '%"></i></div>' +
    '<div style="margin-top:8px;color:var(--faint)">' + completos + '/' + temas + ' temas · ' + vistos + ' videos · ' + pdfs + ' PDFs leídos</div>' +
    '<div style="margin-top:4px;color:var(--faint)">' + totalExamsDone() + ' exámenes · ' + (function(){try{var c=cuestProg();var n=Object.keys(c.resp).filter(function(k){return c.resp[k].letra;}).length;var ok=Object.keys(c.resp).filter(function(k){return c.resp[k].ok;}).length;var tg=(typeof tgStats==='function')?tgStats():{vistos:0,total:0};return (n? n+' preguntas ('+Math.round(ok/n*100)+'% acierto)':'sin cuestionarios') + ' · ' + tg.vistos + '/' + tg.total + ' aportes revisados';}catch(e){return '';}})() + '</div>';
}
function setTabs() {
  var map = { inicio: 'home', estudio: 'estudio', sec: 'estudio', tema: 'estudio', cuest: 'cuest', run: 'cuest', res: 'cuest', prog: 'prog', examenes: 'examenes', pruebas: 'pruebas', reconstrucciones: 'reconstrucciones', flashcards: 'flashcards', medlingo: 'medlingo', perfil: 'perfil', temario: 'recursos', recursos: 'recursos', fav: 'home' };
  var active = map[state.view] || 'home';
  $$('.viewtabs button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-nav') === active); });
}