// ══════════════════════════════════════════════════════════════
// prefs.js · Preferencias de lectura (modo oscuro, tamaño de letra)
// y visor de zoom para imágenes de preguntas (ECG, Rx, fondo de ojo…)
// Persistencia: localStorage 'eunacom_ui'
// ══════════════════════════════════════════════════════════════
var PREFS_FS = [['100%', 16, 14.6], ['115%', 18.4, 16.8], ['130%', 20.8, 19]];
function prefsLeer() {
  try { return JSON.parse(localStorage.getItem('eunacom_ui') || '{}') || {}; } catch (e) { return {}; }
}
function prefsGuardar(o) {
  try { localStorage.setItem('eunacom_ui', JSON.stringify(o)); } catch (e) { }
}
function prefsAplicar() {
  var p = prefsLeer();
  var dark = p.theme === 'dark';
  document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  var i = (p.fontSize === 1 || p.fontSize === 2) ? p.fontSize : 0;
  document.documentElement.style.setProperty('--q-fs', PREFS_FS[i][1] + 'px');
  document.documentElement.style.setProperty('--opt-fs', PREFS_FS[i][2] + 'px');
  var m = document.getElementById('themeToggle');
  if (m) m.title = dark ? 'Modo claro' : 'Modo oscuro';
  var f = document.getElementById('fontToggle');
  if (f) f.title = 'Tamaño de letra: ' + PREFS_FS[i][0];
  return { dark: dark, fontSize: i };
}
function prefsToggleTema() {
  var p = prefsLeer(); p.theme = (p.theme === 'dark') ? 'light' : 'dark'; prefsGuardar(p);
  prefsAplicar();
  if (typeof refreshIcons === 'function') refreshIcons();
}
function prefsCiclarLetra() {
  var p = prefsLeer(); var i = (p.fontSize === 1 || p.fontSize === 2) ? p.fontSize : 0;
  p.fontSize = (i + 1) % PREFS_FS.length; prefsGuardar(p);
  prefsAplicar();
  var f = document.getElementById('fontToggle');
  if (f) f.setAttribute('aria-label', 'Tamaño de letra ' + PREFS_FS[p.fontSize][0]);
  return PREFS_FS[p.fontSize];
}

// ── zoom de imágenes (lightbox) ──
function zoomCerrar() { var o = document.getElementById('zoomOverlay'); if (o) o.remove(); }
function zoomAbrir(src, alt) {
  zoomCerrar();
  var o = document.createElement('div');
  o.className = 'zoom-overlay'; o.id = 'zoomOverlay';
  o.innerHTML = '<div class="zoom-box" role="dialog" aria-modal="true" aria-label="Imagen ampliada">' +
    '<div class="zoom-bar"><b>' + esc(alt || 'Imagen') + '</b>' +
    '<button class="pbtn" data-zoom-out="1" aria-label="Reducir">' + ico('zoom-out', 15) + '</button>' +
    '<span class="zoom-pct" data-zoom-pct>100%</span>' +
    '<button class="pbtn" data-zoom-in="1" aria-label="Ampliar">' + ico('zoom-in', 15) + '</button>' +
    '<button class="pbtn" data-zoom-reset="1">' + ico('maximize', 15) + ' Ajustar</button>' +
    '<button class="iconbtn" data-zoom-close="1" aria-label="Cerrar">' + ico('x', 16) + '</button></div>' +
    '<div class="zoom-stage"><img class="zoom-img" src="' + esc(src) + '" alt="' + esc(alt || '') + '"></div></div>';
  document.body.appendChild(o);
  document.body.style.overflow = 'hidden';
  var z = 1, img = o.querySelector('.zoom-img'), pct = o.querySelector('[data-zoom-pct]');
  function setZ(v) { z = Math.max(0.5, Math.min(5, v)); img.style.transform = 'scale(' + z + ')'; pct.textContent = Math.round(z * 100) + '%'; }
  o.addEventListener('click', function (e) {
    if (e.target.closest('[data-zoom-in]')) { setZ(z + 0.25); return; }
    if (e.target.closest('[data-zoom-out]')) { setZ(z - 0.25); return; }
    if (e.target.closest('[data-zoom-reset]')) { setZ(1); return; }
    if (e.target.closest('[data-zoom-close]') || e.target === o || e.target.classList.contains('zoom-stage')) zoomCerrar();
  });
  refreshIcons();
}
document.addEventListener('click', function (e) {
  if (!e.target || !e.target.closest) return;
  var t = e.target.closest('#themeToggle'); if (t) { e.preventDefault(); prefsToggleTema(); return; }
  var f = e.target.closest('#fontToggle'); if (f) { e.preventDefault(); prefsCiclarLetra(); return; }
  var z = e.target.closest('img[data-zoom], .q-card img, .q-stem img, .q-img');
  if (z && !e.target.closest('#zoomOverlay') && !e.target.closest('.zoom-overlay')) { e.preventDefault(); zoomAbrir(z.getAttribute('src'), z.getAttribute('alt')); }
});
document.addEventListener('keydown', function (e) {
  if (e.key === 'Escape' && document.getElementById('zoomOverlay')) zoomCerrar();
});
// aplicar al cargar (antes del primer pintado para evitar parpadeo)
prefsAplicar();
