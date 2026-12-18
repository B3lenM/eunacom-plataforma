// Hub unificado de Estudio: Sección -> Capítulo -> Tema
function loadSecciones() {
  if (DATA.secciones && DATA.secciones.length) return Promise.resolve(DATA.secciones);
  return loadData('secciones').then(function (d) {
    var arr = d && d.secciones ? d.secciones : d;
    // orden estable aunque el JSON llegue desordenado: orden canónico del temario (orden) y lesson
    if (Array.isArray(arr)) {
      arr.sort(function (a, b) { return (a.orden || 999) - (b.orden || 999); });
      arr.forEach(function (s) {
        (s.capitulos || []).sort(function (a, b) { return (a.orden || 0) - (b.orden || 0); });
        (s.capitulos || []).forEach(function (c) {
          (c.temas || []).sort(function (a, b) { return (a.lesson || 0) - (b.lesson || 0); });
        });
      });
    }
    DATA.secciones = arr; return arr;
  });
}
function temaKey(sec, cap, tema) { return sec.id + '|' + cap.id + '|' + tema.lesson + '|' + tema.id; }
function temaStats(cap) {
  var v = 0, pdf = 0, t = cap.temas.length;
  cap.temas.forEach(function (x) { if ((x.videos || []).length) v += x.videos.length; if (x.pdf) pdf++; });
  return { temas: t, videos: v, pdfs: pdf };
}
function secStats(sec) {
  var out = { temas: 0, videos: 0, pdfs: 0, videosVistos: 0, leidos: 0, completos: 0 };
  sec.capitulos.forEach(function (c) {
    var st = temaStats(c);
    out.temas += st.temas; out.videos += st.videos; out.pdfs += st.pdfs;
    c.temas.forEach(function (t) {
      var k = temaKey(sec, c, t), p = PROG.tema[k] || {};
      if (p.video) out.videosVistos += (t.videos || []).length ? 1 : 0;
      if (p.leido) out.leidos++;
      if (p.leido && (p.video || !(t.videos || []).length) && (p.pdfPage || !t.pdf)) out.completos++;
    });
  });
  (sec.general.videos || []).forEach(function (v) { if (PROG.videos[v.id]) out.videosVistos++; });
  return out;
}
function renderEstudio() {
  setCrumb('Estudio');
  var secs = DATA.secciones || [];
  var h = '<div class="h2">' + ico('book-open', 20) + ' Estudio</div><div class="sub">Cursos · videos · libro (PDF) y apuntes, unificados por especialidad</div>';
  h += '<div class="grid">';
  secs.forEach(function (s, si) {
    var st = secStats(s);
    var pct = st.temas ? Math.round(st.completos / st.temas * 100) : 0;
    var tgs = (typeof tgPorSeccion === 'function') ? tgPorSeccion(s.id).length : 0;
    h += '<div class="card click" data-nav="sec|' + si + '">' +
      '<img class="course-cover" loading="lazy" decoding="async" src="' + esc(s.cover) + '" alt="' + esc(s.nombre) + ' — portada del manual">' +
      '<h3>' + esc(s.nombre) + '</h3>' +
      '<div class="meta"><span class="badge">' + s.capitulos.length + ' capítulos</span><span class="badge soft">' + st.videos + ' videos</span><span class="badge soft">' + st.pdfs + ' PDFs</span>' + (tgs ? '<span class="badge tg">' + ico('send', 11) + ' ' + tgs + ' aportes</span>' : '') + '</div>' +
      '<div style="margin-top:8px"><div style="height:6px;background:var(--panel2);border-radius:5px;overflow:hidden"><div style="height:100%;width:' + pct + '%;background:var(--acc);border-radius:5px"></div></div>' +
      '<div class="meta" style="margin-top:5px"><span class="badge ok">' + st.completos + '/' + st.temas + ' temas completos</span></div></div></div>';
  });
  h += '</div>';
  // ── bloque discreto: aportes del canal sin especialidad clara ──
  var tgGen = (typeof tgGenerales === 'function') ? tgGenerales() : [];
  if (tgGen.length) {
    h += '<div class="card" style="margin-top:18px"><details><summary><b style="font-size:15px">' + ico('send', 15) +
      ' Material complementario del canal (Telegram)</b> <span class="badge tg">' + tgGen.length + ' aportes</span></summary>' +
      '<p class="sub" style="margin:8px 0">Aportes sin especialidad clara del canal @' + esc(typeof tgCanal === 'function' ? tgCanal() : 'Eunacom2026') +
      '. Se abren con el visor oficial sin descargar nada.</p>' +
      '<div style="display:grid;gap:7px">' + tgGen.map(function (r) { return tgFila(r); }).join('') + '</div></details></div>';
  }
  $('#content').innerHTML = '<div class="wrap">' + h + '</div>';
  refreshIcons();
}