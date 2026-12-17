// Flashcards (cloze Anki) por especialidad
function loadFlashIndex() {
  if (DATA['flashcards-index']) return Promise.resolve(DATA['flashcards-index']);
  return dfetch('assets/data/flashcards/index.json').then(function (r) { return r.json(); }).then(function (d) { DATA['flashcards-index'] = d; return d; });
}
function loadDeck(id) {
  var key = 'deck_' + id;
  if (DATA[key]) return Promise.resolve(DATA[key]);
  return dfetch('assets/data/flashcards/' + id + '.json').then(function (r) {
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  }).then(function (d) { DATA[key] = d; return d; }).catch(function (e) { console.error(e); DATA[key] = null; return null; });
}
function renderFlashList() {
  setCrumb('Flashcards');
  var list = DATA['flashcards-index'] || [];
  var h = '<div class="h2">Flashcards</div><div class="sub">' + list.reduce(function (n, f) { return n + (f.count || 0); }, 0).toLocaleString('es-CL') + ' tarjetas de repaso por especialidad</div>';
  h += '<div class="grid">';
  list.forEach(function (f, fi) {
    h += '<div class="card click" data-nav="fc|' + fi + '"><img class="course-cover" loading="lazy" decoding="async" src="' + coverFor(f.name) + '" alt="' + esc(f.name) + ' — portada del manual" onerror="this.style.visibility=\'hidden\'">' +
      '<h3>' + esc(f.name) + '</h3><div class="meta"><span class="badge">' + (f.count || 0) + ' tarjetas</span><span class="badge soft">Módulo ' + (f.module || '') + '</span></div></div>';
  });
  h += '</div>';
  $('#content').innerHTML = '<div class="wrap">' + h + '</div>';
}
function openDeck(fi) {
  state.fc = fi;
  var f = DATA['flashcards-index'][fi];
  setCrumb('Cargando ' + f.name + '…');
  $('#content').innerHTML = '<div class="wrap"><div class="empty">Cargando mazo…</div></div>';
  loadDeck(f.id).then(function (d) {
    if (!d) { $('#content').innerHTML = '<div class="wrap"><div class="empty">No se pudo cargar el mazo.</div></div>'; return; }
    DATA.deck_current = d;
    state.fcIdx = 0; state.fcFlip = false;
    renderFlashcard();
  });
}
function clozeFront(text) {
  // oculta la respuesta cloze en el frente
  return esc(text).replace(/\{\{c\d+::([^}]+)\}\}/g, '<span class="badge" style="background:var(--acc-soft)">[ … ]</span>');
}
function clozeBack(text) {
  // muestra la respuesta resaltada en el dorso
  return esc(text).replace(/\{\{c\d+::([^}]+)\}\}/g, '<strong style="color:var(--acc)">$1</strong>');
}
function renderFlashcard() {
  var f = DATA['flashcards-index'][state.fc], deck = DATA.deck_current || [];
  var i = state.fcIdx, card = deck[i];
  if (!card) { $('#content').innerHTML = '<div class="wrap"><div class="empty">Mazo vacío.</div></div>'; return; }
  setCrumb(f.name + ' · tarjeta ' + (i + 1) + ' / ' + deck.length);
  var known = PROG.fc[f.id + '|' + card.id];
  var h = '<div class="row" style="margin-bottom:14px"><button class="btn soft" data-nav="flashcards">&larr; Mazos</button>' +
    '<span class="badge soft" style="margin-left:auto">' + (i + 1) + ' / ' + deck.length + '</span></div>';
  h += '<div class="flashcard' + (state.fcFlip ? ' flipped' : '') + '" id="fcard" style="max-width:640px;margin:0 auto">' +
    '<div class="flashcard-inner">' +
    '<div class="face front"><div>' + clozeFront(card.text) + '<div class="meta" style="margin-top:14px;justify-content:center;color:var(--faint);font-size:12px">Toca para voltear</div></div></div>' +
    '<div class="face back"><div>' + clozeBack(card.text) + '</div></div>' +
    '</div></div>';
  h += '<div class="row" style="justify-content:center;margin-top:18px">' +
    '<button class="btn soft" id="fcPrev"' + (i === 0 ? ' disabled style="opacity:.4"' : '') + '>&larr; Anterior</button>' +
    '<button class="btn ghost" id="fcFlipBtn">Voltear</button>' +
    '<button class="btn soft" id="fcKnow">' + (known ? '✓ Sabida' : 'Marcar sabida') + '</button>' +
    '<button class="btn" id="fcNext">' + (i === deck.length - 1 ? 'Fin' : 'Siguiente &rarr;') + '</button></div>';
  if (card.source) h += '<div class="sub" style="text-align:center;margin-top:14px">' + esc(card.source) + '</div>';
  $('#content').innerHTML = '<div class="wrap">' + h + '</div>';
  $('#fcard').onclick = function () { state.fcFlip = !state.fcFlip; renderFlashcard(); };
  $('#fcFlipBtn').onclick = function (e) { e.stopPropagation(); state.fcFlip = !state.fcFlip; renderFlashcard(); };
  $('#fcPrev').onclick = function () { if (state.fcIdx > 0) { state.fcIdx--; state.fcFlip = false; renderFlashcard(); } };
  $('#fcNext').onclick = function () { if (state.fcIdx < deck.length - 1) { state.fcIdx++; state.fcFlip = false; renderFlashcard(); } else { state.fcIdx = 0; state.fcFlip = false; renderFlashcard(); } };
  $('#fcKnow').onclick = function () {
    var key = f.id + '|' + card.id;
    if (PROG.fc[key]) delete PROG.fc[key]; else PROG.fc[key] = Date.now();
    save(); renderFlashcard();
  };
}