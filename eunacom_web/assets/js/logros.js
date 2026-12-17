// ══════════════════════════════════════════════════════════════
// logros.js · Gamificación sana: hitos calculados con datos reales (sin inflar nada)
// ══════════════════════════════════════════════════════════════
function logrosLista() {
  var c = (typeof cuestProg === 'function') ? cuestProg() : { resp: {}, hist: [] };
  var respN = Object.keys(c.resp || {}).filter(function (k) { return c.resp[k] && c.resp[k].letra; }).length;
  var racha = (typeof rachaDias === 'function') ? rachaDias() : 0;
  var hist = c.hist || [];
  var sim = hist.filter(function (h) { return h.cid === '@simulacro'; });
  var simOk = sim.filter(function (h) { return h.aprobado; });
  var retoOk = Object.keys(PROG.reto || {}).some(function (k) { return PROG.reto[k] && PROG.reto[k].done; });
  var temas = Object.keys(PROG.tema || {}).filter(function (k) { return PROG.tema[k] && PROG.tema[k].leido; }).length;
  var flash = (PROG.flashNuevas || []).length;
  return [
    { id: 'p1', n: 'Primer paso', d: 'Responde tu primera pregunta', ico: 'footprints', ok: respN >= 1 },
    { id: 'p50', n: '50 preguntas', d: 'Responde 50 preguntas', ico: 'target', ok: respN >= 50, prog: Math.min(respN, 50) + '/50' },
    { id: 'p200', n: '200 preguntas', d: 'Responde 200 preguntas', ico: 'target', ok: respN >= 200, prog: Math.min(respN, 200) + '/200' },
    { id: 'r3', n: 'Racha de 3', d: 'Estudia 3 días seguidos', ico: 'flame', ok: racha >= 3, prog: Math.min(racha, 3) + '/3' },
    { id: 'r7', n: 'Racha de 7', d: 'Estudia 7 días seguidos', ico: 'flame', ok: racha >= 7, prog: Math.min(racha, 7) + '/7' },
    { id: 'reto', n: 'Reto completado', d: 'Completa un reto diario (10 preguntas)', ico: 'check-check', ok: retoOk },
    { id: 't1', n: 'Primer tema', d: 'Marca un tema como completo en Estudio', ico: 'book-open', ok: temas >= 1, prog: Math.min(temas, 1) + '/1' },
    { id: 'sim1', n: 'Simulacro rendido', d: 'Termina un simulacro oficial de 180', ico: 'timer', ok: sim.length >= 1 },
    { id: 'sim60', n: 'Simulacro ≥60%', d: 'Aprueba un simulacro (60% o más)', ico: 'award', ok: simOk.length >= 1 },
    { id: 'fl5', n: '5 flashcards', d: 'Crea 5 flashcards propias', ico: 'layers', ok: flash >= 5, prog: Math.min(flash, 5) + '/5' }
  ];
}
function logrosHtml() {
  var L = logrosLista(), ok = L.filter(function (x) { return x.ok; }).length;
  var h = '<div class="cuest-hero" style="margin-bottom:14px"><div class="kpi"><b>' + ok + ' / ' + L.length + '</b><span>logros desbloqueados</span></div>' +
    '<div class="sub" style="margin:0">Hitos sencillos y verificables con tu progreso real. Sin rankings públicos: tu avance es tuyo.</div></div>';
  h += '<div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(230px,1fr))">';
  L.forEach(function (x) {
    h += '<div class="card" style="' + (x.ok ? 'border-color:var(--acc)' : 'opacity:.62') + '">' +
      '<div class="row" style="gap:8px;align-items:center"><span class="dm-ico">' + ico(x.ico, 16) + '</span><b>' + esc(x.n) + '</b>' +
      (x.ok ? '<span class="badge ok" style="margin-left:auto">' + ico('check', 11) + ' logrado</span>' : (x.prog ? '<span class="badge soft" style="margin-left:auto">' + esc(x.prog) + '</span>' : '')) +
      '</div><p class="sub" style="margin:6px 0 0">' + esc(x.d) + '</p></div>';
  });
  return h + '</div>';
}
function logrosMiniHtml() {
  var L = logrosLista(), ok = L.filter(function (x) { return x.ok; }).length;
  return '<div class="card click" style="margin:0 0 14px" data-nav="prog|logros">' +
    '<div class="row" style="gap:8px;align-items:center"><b>' + ico('trophy', 16) + ' Logros</b>' +
    '<span class="badge ' + (ok ? 'ok' : 'soft') + '" style="margin-left:auto">' + ok + ' / ' + L.length + '</span></div>' +
    '<p class="sub" style="margin:6px 0 0">' + (ok ? '¡Buen avance! Sigue sumando hitos.' : 'Completa hitos al estudiar: primeros aciertos, rachas, simulacros.') + '</p></div>';
}
