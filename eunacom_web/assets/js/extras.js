// ── favoritas ──
function renderFav() {
  setCrumb('Favoritas');
  var items = [];
  (DATA.secciones || []).forEach(function (sec, si) { sec.capitulos.forEach(function (cap, ci) {
    cap.temas.forEach(function (t, ti) {
      var st = PROG.tema[temaKey(sec, cap, t)];
      if (st && st.fav) items.push({ si: si, ci: ci, ti: ti, t: t, ruta: sec.nombre + ' › ' + cap.nombre });
    });
  }); });
  var h = '<div class="h2">Favoritas</div><div class="sub">' + items.length + ' temas guardados</div>';
  if (!items.length) { $('#content').innerHTML = '<div class="wrap">' + h + '<div class="empty">Aún no guardas temas.</div></div>'; return; }
  h += '<div class="grid">' + items.map(function (o) {
    return '<div class="card click" data-nav="tema|' + o.si + '|' + o.ci + '|' + o.ti + '"><h3>' + esc(o.t.titulo) + '</h3><div class="meta"><span class="badge soft">' + esc(o.ruta) + '</span>' + (o.t.code ? '<span class="badge">' + esc(o.t.code) + '</span>' : '') + '</div></div>';
  }).join('') + '</div>';
  $('#content').innerHTML = '<div class="wrap">' + h + '</div>';
}

// ── búsqueda global ──
function renderSearch(q) {
  setCrumb('Búsqueda: «' + q + '»');
  var nq = norm(q), hits = [], qhits = [], vhits = [], ehits = [];
  (DATA.secciones || []).forEach(function (sec, si) { sec.capitulos.forEach(function (cap, ci) {
    cap.temas.forEach(function (t, ti) {
      if (norm(t.titulo + ' ' + (t.code || '') + ' ' + ((t.clase && t.clase.sum) || '') + ' ' + ((t.clase && t.clase.art) || '')).indexOf(nq) >= 0) hits.push({ si: si, ci: ci, ti: ti, t: t, ruta: sec.nombre + ' › ' + cap.nombre });
    });
  }); });
  (DATA.examenes || []).forEach(function (m) { m.specialties.forEach(function (s) { s.exams.forEach(function (e) {
    e.q.forEach(function (qq) { if (norm(qq.q + ' ' + (qq.e || '')).indexOf(nq) >= 0) qhits.push({ q: qq, spec: s.name }); });
  }); }); });
  // videos y ensayos del Excel
  ((DATA.videos || {}).especialidades || []).forEach(function (sp) {
    sp.videos.forEach(function (vd) {
      if (norm(vd.titulo + ' ' + (vd.comentario || '')).indexOf(nq) >= 0) vhits.push({ v: vd, spec: sp.name });
    });
  });
  ((DATA.videos || {}).ensayos || []).forEach(function (en) {
    if (norm(en.titulo || '').indexOf(nq) >= 0) ehits.push(en);
  });
  var h = '<div class="h2">Resultados para «' + esc(q) + '»</div><div class="sub">' + hits.length + ' temas · ' + qhits.length + ' preguntas · ' + vhits.length + ' videos · ' + ehits.length + ' ensayos</div>';
  if (hits.length) h += '<div class="section-title">Clases</div><div class="grid">' + hits.slice(0, 60).map(function (o) {
    return '<div class="card click" data-nav="tema|' + o.si + '|' + o.ci + '|' + o.ti + '"><h3>' + esc(o.t.titulo) + '</h3><div class="meta"><span class="badge soft">' + esc(o.ruta) + '</span>' + (o.t.code ? '<span class="badge">' + esc(o.t.code) + '</span>' : '') + '</div></div>';
  }).join('') + '</div>';
  if (vhits.length) h += '<div class="section-title">Videos</div><div class="grid">' + vhits.slice(0, 30).map(function (o) {
    return '<div class="card click" data-vplay=\"' + esc(o.v.id) + '\"><img class="cover-thumb" loading="lazy" src="https://img.youtube.com/vi/' + (o.v.youtubeId || 'dqgrqGZlf8M') + '/hqdefault.jpg" alt="' + esc(o.v.titulo) + '"><h3 style="font-size:14px">' + esc(o.v.titulo) + '</h3><div class="meta"><span class="badge soft">' + esc(o.spec) + '</span></div></div>';
  }).join('') + '</div>';
  if (ehits.length) h += '<div class="section-title">Ensayos</div>' + ehits.slice(0, 15).map(function (en) {
    return '<div class="card" style="padding:12px 15px"><h3 style="font-size:14px">' + esc(en.titulo) + '</h3><div class="meta"><span class="badge soft">' + ico('check-circle', 12) + ' en la plataforma</span></div></div>';
  }).join('');
  if (qhits.length) h += '<div class="section-title">Preguntas</div>' + qhits.slice(0, 30).map(function (o) {
    return '<div class="card"><div style="font-weight:600">' + esc(o.q.q) + '</div><div class="meta" style="margin-top:8px"><span class="badge soft">' + esc(o.spec) + '</span><span class="badge">' + esc(o.q.a) + '</span></div></div>';
  }).join('');
  if (!hits.length && !qhits.length) h += '<div class="empty">Sin resultados.</div>';
  $('#content').innerHTML = '<div class="wrap">' + h + '</div>';
}

// ── init ──
function cerrarMenu() {
  var s = $('#side'), o = $('#overlay');
  if (s) s.classList.remove('open');
  if (o) o.classList.remove('show');
}
function initApp() {
  if (window._appInitialized) return;
  if (window.__APP_LOCKED) return;            // la puerta de acceso manda: sin sesión validada no se arranca
  window._appInitialized = true;
  buildShell();
  document.addEventListener('click', function (e) {
    var nav = e.target.closest('[data-nav]');
    if (nav) { cerrarMenu(); navigate(nav.getAttribute('data-nav')); window.scrollTo(0, 0); return; }
    var qz = e.target.closest('[data-quiz]');
    if (qz) {
      PROG.quiz[qz.getAttribute('data-quiz')] = qz.getAttribute('data-a'); save();
      if (state.view === 'tema' && state.tema) openTema(state.tema.si, state.tema.ci, state.tema.ti, state.temaView);
      else renderClase();
      return;
    }
    var rq = e.target.closest('[data-recq]');
    if (rq) { PROG.rec[rq.getAttribute('data-recq')] = rq.getAttribute('data-a'); save(); renderRecon(); return; }
    var vp = e.target.closest('[data-vplay]');
    if (vp) {
      var vid = vp.getAttribute('data-vplay');
      var found = null;
      ((DATA.videos || {}).especialidades || []).forEach(function (sp) {
        sp.videos.forEach(function (x) { if (x.id === vid && !found) found = x; });
      });
      if (found) playVideo(found);
      return;
    }
    var mq = e.target.closest('[data-mlq]');
    if (mq) { PROG.quiz[mq.getAttribute('data-mlq')] = mq.getAttribute('data-a'); save(); openMlNode(state.mlNode); return; }
    var rp = e.target.closest('[data-recpage]');
    if (rp) { state.recPage = +rp.getAttribute('data-recpage'); renderRecon(); return; }
  });
  var tb = document.querySelector('.topbar');
  var medirTop = function () { if (tb) document.documentElement.style.setProperty('--topbar-h', tb.offsetHeight + 'px'); };
  medirTop(); window.addEventListener('resize', medirTop);
  if (window.ResizeObserver && tb) new ResizeObserver(medirTop).observe(tb);
  $('#burger').onclick = function () { $('#side').classList.add('open'); $('#overlay').classList.add('show'); };
  $('#overlay').onclick = function () { $('#side').classList.remove('open'); $('#overlay').classList.remove('show'); };
  var t = null;
  $('#search').addEventListener('input', function (e) {
    state.q = e.target.value;
    renderHintBox(state.q.trim());
    clearTimeout(t);
    t = setTimeout(function () {
      if (state.q && state.view !== 'inicio') state.view = 'inicio';
      if (state.view === 'curso') state.cls = -1;
      if (state.view === 'examenes') state.e = -1;
      if (state.q) Promise.all([loadData('curso'), loadData('examenes'), loadVideos(), loadSecciones(), loadCuest()]).then(function () { buildSearchIndex(); render(); });
      else render();
    }, 250);
  });
  initSearch();
  // Arranque liviano: sin curso.json (6,8 MB) ni secciones.json (7,5 MB). Se cargan después, en tiempo muerto.
  Promise.all([loadData('cursos'), loadFlashIndex(), loadReconIndex(), loadVideos(), loadLibros(), loadTelegram(), loadData('examen_config')]).then(function () {
    buildSearchIndex(); render();
    setTimeout(function () {
      loadSecciones().then(function () {
        if (!DATA.secciones) return;
        try { buildSearchIndex(); } catch (e) { }
        try { renderFoot(); } catch (e) { }
        try { if (state.view === 'inicio' && !state.q) render(); } catch (e) { }
      });
    }, 900);
  });
}
// ── búsqueda difusa instantánea (Fuse.js) por sección, capítulo y tema ──
var FUSE = null, SEARCH_DOCS = [], FUSE_SIG = '';
function buildSearchIndex() {
  if (typeof Fuse === 'undefined') return;
  var nTemas = 0;
  (DATA.secciones || []).forEach(function (s2) { s2.capitulos.forEach(function (c2) { nTemas += c2.temas.length; }); });
  var cuestTotal = ((DATA.cuestionarios || {}).cuestionarios || []).length;
  var tgTotal = (typeof tgTodos === 'function') ? tgTodos().length : 0;
  var sig = [(DATA.secciones || []).length, nTemas, ((DATA.videos || {}).especialidades || []).length, cuestTotal, tgTotal].join('|');
  if (FUSE && FUSE_SIG === sig) return;
  FUSE_SIG = sig; FUSE = null; SEARCH_DOCS = [];
  var docs = [];
  (DATA.secciones || []).forEach(function (sec, si) {
    docs.push({ tipo: 'Sección', t: sec.nombre, ruta: 'sec|' + si, rutaTxt: sec.nombre });
    sec.capitulos.forEach(function (cap, ci) {
      docs.push({ tipo: 'Capítulo', t: cap.nombre, ruta: 'sec|' + si + '|' + ci, rutaTxt: sec.nombre + ' › ' + cap.nombre });
      cap.temas.forEach(function (t, ti) {
        docs.push({
          tipo: 'Tema', t: t.titulo, code: t.code || '', ruta: 'tema|' + si + '|' + ci + '|' + ti,
          rutaTxt: sec.nombre + ' › ' + cap.nombre,
          extra: [t.clase ? t.clase.sum : '', t.pdf ? t.pdf.titulo : ''].join(' ')
        });
      });
    });
  });
  ((DATA.videos || {}).especialidades || []).forEach(function (sp) {
    sp.videos.forEach(function (v) { docs.push({ tipo: 'Video', t: v.titulo, ruta: 'estudio', rutaTxt: 'Video · ' + sp.nombre }); });
  });
  (cuestLista() || []).forEach(function (x) {
    docs.push({ tipo: 'Cuestionario', t: x.nombre, ruta: 'cuestcfg|' + x.id, rutaTxt: x.grupoNombre + ' · ' + x.seccionNombre, code: String(x.nPreguntas) + ' preguntas' });
  });
  (tgTodos() || []).forEach(function (r) {
    docs.push({ tipo: 'Aporte Telegram', t: r.titulo || r.nombreArchivo || ('Mensaje ' + r.msgId), ruta: 'tgver|' + r.id,
      rutaTxt: (r.seccionNombre ? r.seccionNombre + ' > ' + (r.capituloNombre || '') : 'Material complementario'), code: (r.tipo || '') });
  });
  SEARCH_DOCS = docs;
  FUSE = new Fuse(docs, { keys: [{ name: 't', weight: .7 }, { name: 'code', weight: .2 }, { name: 'extra', weight: .1 }], threshold: .38, ignoreLocation: true, minMatchCharLength: 2 });
}
function searchHits(q, n) {
  buildSearchIndex();
  if (FUSE) return FUSE.search(q, { limit: n || 40 }).map(function (r) { return r.item; });
  var nq = norm(q);
  return SEARCH_DOCS.filter(function (d) { return norm(d.t).indexOf(nq) >= 0; }).slice(0, n || 40);
}
function renderHintBox(q) {
  var box = $('#searchhint'), inp = $('#search');
  if (!box || !inp) return;
  if (!q || q.length < 2) { box.style.display = 'none'; box.innerHTML = ''; return; }
  buildSearchIndex();
  var hits = (FUSE ? searchHits(q, 8) : []);
  if (!hits.length) { box.style.display = 'none'; box.innerHTML = ''; return; }
  box.innerHTML = hits.map(function (h, i) {
    return '<button type="button" data-hint="' + esc(h.ruta) + '"' + (i === 0 ? ' class="hl"' : '') + '>' + esc(h.t) +
      '<span class="hint-ruta">' + esc(h.tipo) + ' · ' + esc(h.rutaTxt) + (h.code ? ' · ' + esc(h.code) : '') + '</span></button>';
  }).join('');
  box.style.display = 'block';
}
function closeHintBox() { var b = $('#searchhint'); if (b) { b.style.display = 'none'; } }
function initSearch() {
  var inp = $('#search'), box = document.createElement('div');
  box.className = 'searchhint'; box.id = 'searchhint'; box.style.display = 'none';
  if (inp && inp.parentNode) inp.parentNode.appendChild(box);
  if (box) box.addEventListener('click', function (e) {
    var b = e.target.closest('[data-hint]');
    if (b) { closeHintBox(); navigate(b.getAttribute('data-hint')); window.scrollTo(0, 0); }
  });
  if (inp) {
    inp.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') return closeHintBox();
      if (e.key === 'Enter') { var f = box.querySelector('[data-hint]'); if (f) { e.preventDefault(); closeHintBox(); navigate(f.getAttribute('data-hint')); } }
    });
    inp.addEventListener('input', function () { renderHintBox(inp.value.trim()); });
    inp.addEventListener('blur', function () { setTimeout(closeHintBox, 180); });
    inp.addEventListener('focus', function () { if (inp.value.trim().length > 1) renderHintBox(inp.value.trim()); });
  }
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', arrancarApp);
else arrancarApp();

// Arranque GATEADO por la puerta de acceso: sin sesión validada no se inicializa nada
// (no se piden cursos, cuestionarios ni aportes). Si la puerta nunca valida, el contenido no se abre.
function arrancarApp() {
  if (window.__authReady && typeof window.__authReady.then === 'function') {
    window.__authReady.then(function () { if (!window.__APP_LOCKED) initApp(); });
  } else {
    var app = document.getElementById('app');
    if (app) app.hidden = true;
    document.body.classList.add('app-locked');
  }
}
