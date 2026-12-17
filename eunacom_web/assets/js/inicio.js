// ══════════════════════════════════════════════════════════════
// inicio.js · Dashboard de Inicio (sin catálogos duplicados)
// ══════════════════════════════════════════════════════════════
function inicioDiaLargo() {
  var s = new Date().toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long' });
  return s.charAt(0).toUpperCase() + s.slice(1);
}
function renderInicio() {
  setCrumb('Inicio');
  var seen = seenCount(), tot = countClasses(DATA.curso || []);
  var pct = tot ? Math.round(seen / tot * 100) : 0;
  var c = (typeof cuestProg === 'function') ? cuestProg() : { resp: {}, hist: [] };
  var respN = Object.keys(c.resp || {}).filter(function (k) { return c.resp[k] && c.resp[k].letra; }).length;
  var okN = Object.keys(c.resp || {}).filter(function (k) { return c.resp[k] && c.resp[k].ok; }).length;
  var pctOk = respN ? Math.round(okN / respN * 100) : 0;
  var racha = (typeof rachaDias === 'function') ? rachaDias() : 0;
  var rHechos = (typeof rtoHechosHoy === 'function') ? rtoHechosHoy() : 0;
  var rTotal = (typeof rtoTotalHoy === 'function') ? rtoTotalHoy() : 10;
  var rPct = rTotal ? Math.round(rHechos / rTotal * 100) : 0;
  var rListo = rTotal > 0 && rHechos >= rTotal;

  var h = '<div class="wrap">' +
    '<section class="home-hero">' +
    '<div class="home-hero-txt">' +
    '<div class="home-date">' + ico('calendar-days', 14) + ' ' + esc(inicioDiaLargo()) + '</div>' +
    '<h1>Tu estudio, al día</h1>' +
    '<p>Libro, videos, práctica y progreso en un solo lugar. Hoy es un buen día para avanzar.</p>' +
    '<div class="row" style="gap:8px">' +
    '<button class="btn" data-nav="reto">' + ico('flame', 15) + ' Reto diario</button>' +
    '<button class="btn soft" data-nav="estudio">' + ico('book-open', 15) + ' Ir a Estudio</button>' +
    '</div></div>' +
    '<div class="home-kpis">' +
    '<div class="kpi-card"><div class="kpi-ico">' + ico('flame', 18) + '</div><b>' + racha + '</b><span>días de racha</span></div>' +
    '<div class="kpi-card"><div class="kpi-ico">' + ico('book-open', 18) + '</div><b>' + pct + '%</b><span>del temario</span></div>' +
    '<div class="kpi-card"><div class="kpi-ico">' + ico('target', 18) + '</div><b>' + pctOk + '%</b><span>acierto global</span></div>' +
    '</div>' +
    '</section>';

  h += '<div class="home-cols">';
  // Reto diario
  h += '<div class="card home-reto' + (rListo ? ' done' : '') + '">' +
    '<div class="row" style="gap:8px;align-items:center">' +
    '<span class="badge tg">' + ico('flame', 11) + ' Reto de hoy</span>' +
    '<span class="badge soft">10 especialidades</span>' +
    '<span class="badge ok" style="margin-left:auto">' + rHechos + ' / ' + rTotal + '</span></div>' +
    '<h3>' + (rListo ? '¡Reto de hoy completado!' : 'Te faltan ' + (rTotal - rHechos) + ' preguntas del reto') + '</h3>' +
    '<p>' + (rListo ? 'Vuelve mañana por un reto nuevo con otras especialidades.' : 'Diez preguntas de diez especialidades distintas. Se corrige al instante y queda en tu historial.') + '</p>' +
    '<div class="progress" style="height:7px;margin:10px 0 12px"><i style="width:' + rPct + '%"></i></div>' +
    '<button class="btn' + (rListo ? ' soft' : '') + '" data-nav="reto">' + ico(rListo ? 'check-check' : 'play', 14) + ' ' + (rListo ? 'Ver el reto de hoy' : 'Comenzar el reto') + '</button>' +
    '</div>';
  // Continuar donde quedaste
  var cont = null;
  (DATA.secciones || []).forEach(function (s, si) {
    if (cont) return;
    s.capitulos.forEach(function (cap, ci) {
      cap.temas.forEach(function (t, ti) {
        if (cont) return;
        var st = PROG.tema[temaKey(s, cap, t)] || {};
        if (!st.leido) cont = { si: si, ci: ci, ti: ti, t: t, sec: s.nombre, cap: cap.nombre };
      });
    });
  });
  if (cont) {
    h += '<div class="card click home-cont" data-nav="tema|' + cont.si + '|' + cont.ci + '|' + cont.ti + '">' +
      '<div class="home-cont-cover"><img loading="lazy" decoding="async" src="' + esc(coverFor(cont.sec)) + '" alt="' + esc(cont.sec) + '"></div>' +
      '<div style="min-width:0;flex:1">' +
      '<div class="badge soft" style="margin-bottom:6px">Continuar donde quedaste</div>' +
      '<h3>' + esc(cont.t.titulo) + '</h3>' +
      '<div class="meta"><span class="badge tg">' + esc(cont.sec) + '</span><span class="badge soft">' + esc(cont.cap) + '</span>' + (cont.t.code ? '<span class="badge soft">' + esc(cont.t.code) + '</span>' : '') + '</div>' +
      '<span class="home-cont-go">' + ico('arrow-right', 14) + '</span>' +
      '</div></div>';
  }
  h += '</div>';

  // Repaso de hoy (repetición espaciada)
  var srsN = (typeof srsDue === 'function') ? srsDue().length : 0;
  h += '<div class="card click home-reto' + (srsN ? '' : ' done') + '" style="margin:0 0 14px" data-nav="repaso|srs">' +
    '<div class="row" style="gap:8px;align-items:center"><span class="badge tg">' + ico('repeat', 11) + ' Repaso de hoy</span>' +
    '<span class="badge ' + (srsN ? 'ok' : 'soft') + '" style="margin-left:auto">' + srsN + ' pendiente' + (srsN === 1 ? '' : 's') + '</span></div>' +
    '<h3>' + (srsN ? 'Tienes ' + srsN + ' pregunta' + (srsN === 1 ? '' : 's') + ' para repasar hoy' : 'Sin repasos pendientes') + '</h3>' +
    '<p>Los fallos y las preguntas marcadas vuelven aquí según su intervalo (SM-2).</p></div>';

  // Accesos directos (sin duplicar catálogos)
  var secs = DATA.secciones || [];
  h += '<div class="section-title">Estudiar y practicar</div><div class="quick quick-4">' +
    '<div class="card click" data-nav="estudio"><h3>' + ico('book-open', 18) + ' Estudio</h3><p>' + secs.length + ' especialidades con libro, videos y tema por tema.</p></div>' +
    '<div class="card click" data-nav="practicar|banco"><h3>' + ico('target', 18) + ' Practicar</h3><p>Banco de preguntas, ensayos, reconstrucciones y exámenes.</p></div>' +
    '<div class="card click" data-nav="prog|resumen"><h3>' + ico('chart-line', 18) + ' Mi progreso</h3><p>Historial, áreas de mejora y banco de errores.</p></div>' +
    '<div class="card click" data-nav="repaso|flash"><h3>' + ico('layers', 18) + ' Repaso</h3><p>Flashcards, MedLingo y tus temas favoritos.</p></div>' +
    '</div>';

  $('#content').innerHTML = h + '</div>';
  renderFoot(); refreshIcons();
}
