// ══════════════════════════════════════════════════════════════
// asistente.js · Asistente IA OPCIONAL (la clave vive solo en la Netlify Function)
//   · si no está configurado (AI_API_KEY) → mensaje claro, sin errores
//   · toda respuesta lleva el aviso: no reemplaza el juicio clínico
// ══════════════════════════════════════════════════════════════
function iaPreguntar(qid) {
  var it = (typeof cuestIdxMap === 'function' && cuestIdxMap()[qid]) ? cuestIdxMap()[qid].q : null;
  var box = document.getElementById('iaBox'); if (!box) return;
  box.hidden = false;
  box.innerHTML = '<div class="card" style="margin-top:8px">' + ico('loader', 14) + ' Consultando al asistente…</div>';
  if (typeof refreshIcons === 'function') refreshIcons();
  var alts = (it.alternativas || []).map(function (a) { return a.letra + ') ' + a.texto; }).join('; ');
  var cuerpo = { pregunta: it ? ('Explica brevemente y da una mnemotecnia para recordar esta pregunta de examen: ' + String(it.enunciado || '').slice(0, 600) + ' | Alternativas: ' + alts.slice(0, 600) + ' | Correcta: ' + (it.correcta || '?')).slice(0, 1800) : '' };
  fetch('/.netlify/functions/asistente', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) })
    .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, s: r.status, j: j }; }, function () { return { ok: false, s: r.status, j: {} }; }); })
    .then(function (res) {
      if (res.ok && res.j && res.j.texto) {
        box.innerHTML = '<div class="card" style="margin-top:8px;border-color:var(--acc)">' +
          '<div class="row" style="gap:8px;align-items:center"><b>' + ico('sparkles', 14) + ' Asistente IA</b>' +
          '<span class="badge soft" style="margin-left:auto">' + esc(res.j.modelo || 'IA') + '</span></div>' +
          '<div class="article" style="margin-top:8px;white-space:pre-wrap">' + esc(res.j.texto) + '</div>' +
          '<div class="sub" style="margin:8px 0 0">' + esc(res.j.aviso || 'Respuesta generada por IA; no reemplaza el juicio clínico.') + '</div></div>';
      } else if (res.s === 501) {
        box.innerHTML = '<div class="card" style="margin-top:8px"><b>Asistente IA no configurado</b>' +
          '<p class="sub" style="margin:6px 0 0">Es opcional: añade la variable <code>AI_API_KEY</code> en Netlify para activarlo.</p></div>';
      } else {
        box.innerHTML = '<div class="card" style="margin-top:8px"><b>El asistente no está disponible ahora</b>' +
          '<p class="sub" style="margin:6px 0 0">Puede requerir conexión o la función serverless desplegada.</p></div>';
      }
      if (typeof refreshIcons === 'function') refreshIcons();
    }).catch(function () {
      box.innerHTML = '<div class="card" style="margin-top:8px"><b>Sin conexión con el asistente</b></div>';
    });
}
document.addEventListener('click', function (e) {
  var b = e.target && e.target.closest ? e.target.closest('[data-ia]') : null;
  if (b) { e.preventDefault(); iaPreguntar(b.getAttribute('data-ia')); }
});
