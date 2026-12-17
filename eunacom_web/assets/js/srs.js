// ══════════════════════════════════════════════════════════════
// srs.js · Repetición espaciada (SM-2 simplificado)
//   · cada fallo o pregunta marcada entra a la cola de repaso
//   · «Repaso de hoy (N)» en Inicio y en Repaso ▸ Repaso de hoy
//   · flashcards propias (desde la explicación de una pregunta) · export Anki CSV
// Datos en PROG.srs = { qid: { id, enunciado, alternativas, correcta, explicacion,
//   esp, tema, ef, n, ivl, due, lapses, ultimo, added, motivo } }
// ══════════════════════════════════════════════════════════════
var SRS_DIA = 86400000;
function srsTodo() { PROG.srs = PROG.srs || {}; return PROG.srs; }
function srsFinDeHoy() { var d = new Date(); d.setHours(23, 59, 59, 999); return d.getTime(); }
function srsDue() {
  var t = srsTodo(), lim = srsFinDeHoy();
  return Object.keys(t).filter(function (k) { return t[k] && t[k].due <= lim; })
    .sort(function (a, b) { return (t[a].due || 0) - (t[b].due || 0); });
}
function srsFecha(ms) { try { return new Date(ms).toLocaleDateString('es-CL', { day: 'numeric', month: 'short' }); } catch (e) { return ''; } }
// crea la tarjeta con la foto mínima de la pregunta
function srsCrear(q, motivo) {
  var t = srsTodo();
  if (t[q.id]) return t[q.id];
  t[q.id] = {
    id: q.id, enunciado: String(q.enunciado || ''), alternativas: (q.alternativas || []).map(function (a) { return { letra: a.letra, texto: a.texto }; }),
    correcta: q.correcta || '', explicacion: String(q.explicacion || ''), esp: q.especialidad || q.esp || '', tema: q.tema || q.temaId || '',
    ef: 2.5, n: 0, ivl: 0, due: Date.now(), lapses: 0, ultimo: null, added: Date.now(), motivo: motivo || 'repaso'
  };
  save();
  return t[q.id];
}
// SM-2: registra una respuesta (ok true/false) sobre la pregunta q (objeto) o su id
function srsRegistrar(q, ok, conf) {
  if (!q || !q.id) return;
  if (ok === null || ok === undefined) return;
  var t = srsTodo(), c = t[q.id];
  if (!c) {
    if (ok !== false) return;                 // solo entran fallos o (más abajo) marcas
    c = srsCrear(q, 'fallo');
  }
  var ql = ok === true ? ((conf === 'seguro') ? 5 : 4) : ((conf === 'dudo') ? 2 : 1);
  if (ql >= 3) {
    c.n = (c.n || 0) + 1;
    if (c.n === 1) c.ivl = 1;
    else if (c.n === 2) c.ivl = 6;
    else c.ivl = Math.max(1, Math.round((c.ivl || 6) * (c.ef || 2.5)));
    c.due = Date.now() + c.ivl * SRS_DIA;
  } else {
    c.lapses = (c.lapses || 0) + 1; c.n = 0; c.ivl = 0;
    c.due = Date.now();                        // se repasa de nuevo hoy
  }
  c.ef = Math.max(1.3, (c.ef || 2.5) + (0.1 - (5 - ql) * (0.08 + (5 - ql) * 0.02)));
  c.ultimo = ok; c.last = Date.now();
  save();
}
function srsUltimaResp(qid) { var c = srsTodo()[qid]; return c ? c.ultimo : null; }
// marca rápida de repaso (bandera): entra a la cola de hoy si no estaba
function srsAnadirMarca(q) { if (q && q.id && !srsTodo()[q.id]) srsCrear(q, 'marcada'); }

// ── flashcards propias (nacen desde la explicación de una pregunta) ──
function srsFlashTodo() { PROG.flashNuevas = PROG.flashNuevas || []; return PROG.flashNuevas; }
function srsFlashAdd(front, back, qid) {
  var f = String(front || '').trim(), b = String(back || '').trim();
  if (!f || !b) return null;
  var it = { id: 'fl-' + Date.now().toString(36) + Math.floor(Math.random() * 1000), front: f, back: b, qid: qid || '', creada: Date.now() };
  srsFlashTodo().push(it); save(); return it;
}
function srsFlashDel(id) { PROG.flashNuevas = srsFlashTodo().filter(function (x) { return x.id !== id; }); save(); }

// ── export Anki (CSV: front,back,tags) ──
function csvCelda(s) { return '"' + String(s == null ? '' : s).replace(/"/g, '""').replace(/\r?\n/g, '<br>') + '"'; }
function srsCSV() {
  var rows = [['front', 'back', 'tags']];
  var t = srsTodo();
  Object.keys(t).forEach(function (id) {
    var c = t[id];
    var alts = (c.alternativas || []).map(function (a) { return a.letra.toUpperCase() + ') ' + a.texto; }).join('<br>');
    var back = alts + '<br><br><b>Correcta: ' + String(c.correcta || '').toUpperCase() + '</b>' + (c.explicacion ? '<br><br>' + c.explicacion : '');
    rows.push([c.enunciado, back, 'eunacom srs ' + (c.tema || c.esp || '')]);
  });
  srsFlashTodo().forEach(function (f) { rows.push([f.front, f.back, 'eunacom flashcards']); });
  return rows.map(function (r) { return r.map(csvCelda).join(','); }).join('\n');
}
function srsExportarCSV() {
  try {
    var blob = new Blob([srsCSV()], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'eunacom-repaso-anki.csv';
    document.body.appendChild(a); a.click(); setTimeout(function () { a.remove(); }, 500);
  } catch (e) { console.error('srsExportarCSV', e); }
}

// ── UI: tarjeta de repaso y panel «Repaso de hoy» ──
var SRS_RESP = {};
function srsTarjeta(c, i) {
  var r = SRS_RESP[c.id];
  var h = '<div class="card q-card srs-q" data-srs-q="' + esc(c.id) + '">' +
    '<div class="q-head"><span class="q-num">Repaso ' + (i + 1) + '</span>' +
    (c.tema ? '<span class="badge tg">' + esc(c.tema) + '</span>' : (c.esp ? '<span class="badge tg">' + esc(c.esp) + '</span>' : '')) +
    '<span class="badge soft">' + (c.motivo === 'fallo' ? 'fallo previo' : c.motivo === 'marcada' ? 'marcada' : 'repaso') + '</span>' +
    (c.lapses ? '<span class="badge warn">' + c.lapses + ' fallo' + (c.lapses > 1 ? 's' : '') + '</span>' : '') + '</div>' +
    '<div class="q-stem">' + esc(c.enunciado) + '</div><div class="rto-alts">';
  (c.alternativas || []).forEach(function (a) {
    var cls = 'opt-main';
    if (r && r.letra && c.correcta) { if (a.letra === c.correcta) cls += ' good'; else if (a.letra === r.letra) cls += ' bad'; }
    if (r && r.letra === a.letra) cls += ' sel';
    h += '<button class="' + cls + '" data-srs-opt="' + esc(c.id) + '|' + esc(a.letra) + '"><span class="let">' + esc(String(a.letra).toUpperCase()) + '</span><span class="txt">' + esc(a.texto) + '</span></button>';
  });
  h += '</div>';
  if (r && c.correcta) {
    var bien = r.letra === c.correcta;
    h += '<div class="q-exp' + (bien ? '' : ' bad') + '"><h4>' + (bien ? '✓ Correcta' : '✗ Incorrecta · la correcta es ' + String(c.correcta).toUpperCase()) + '</h4>' +
      (c.explicacion ? '<div>' + (typeof fmtExp === 'function' ? fmtExp(c.explicacion) : esc(c.explicacion)) + '</div>' : '') +
      '<div class="sub" style="margin-top:6px">Próximo repaso: ' + (c.due > Date.now() ? srsFecha(c.due) : 'hoy de nuevo') +
      (c.ivl ? ' (en ' + c.ivl + ' día' + (c.ivl > 1 ? 's' : '') + ')' : '') + '</div></div>';
  }
  return h + '</div>';
}
function renderSrs() {
  setCrumb('Repaso de hoy');
  var t = srsTodo(), due = srsDue(), fl = srsFlashTodo(), lim = srsFinDeHoy();
  var fut = Object.keys(t).filter(function (k) { return t[k] && t[k].due > lim; }).sort(function (a, b) { return t[a].due - t[b].due; });
  var h = '<div class="h2">' + ico('repeat', 20) + ' Repaso de hoy</div>' +
    '<div class="sub">Repetición espaciada (SM-2): los fallos y las preguntas marcadas vuelven cuando toca repasarlos.</div>';
  h += '<div class="row" style="gap:8px;margin-bottom:12px">' +
    '<span class="badge ok">' + due.length + ' para hoy</span><span class="badge soft">' + Object.keys(t).length + ' en cola</span>' +
    '<span class="badge soft">' + fl.length + ' flashcards propias</span>' +
    '<button class="btn mini" id="srsExport">' + ico('download', 13) + ' Exportar a Anki (CSV)</button></div>';
  if (!due.length) {
    h += '<div class="card pract-empty"><div>' + ico('check-check', 22) + '</div><b>Nada pendiente para hoy</b>' +
      '<p class="sub" style="margin:6px 0 0">Responde preguntas o marca algunas: los fallos y marcadas volverán aquí según su intervalo.</p></div>';
  } else {
    h += '<div class="rto-lista">' + due.map(function (id, i) { return srsTarjeta(t[id], i); }).join('') + '</div>';
  }
  if (fut.length) {
    h += '<div class="card" style="margin-top:16px"><h3>' + ico('calendar', 16) + ' Próximos repasos</h3>';
    fut.slice(0, 15).forEach(function (k) {
      var c = t[k];
      h += '<div class="area-row"><span class="nm" style="font-weight:500">' + esc(String(c.enunciado || '').slice(0, 90)) + '</span>' +
        '<span class="pill lav">' + srsFecha(c.due) + '</span><span class="pill">' + (c.ivl || 1) + ' d</span></div>';
    });
    h += '</div>';
  }
  h += '<div class="card" style="margin-top:16px"><h3>' + ico('layers', 16) + ' Mis flashcards</h3>';
  if (fl.length) {
    h += '<div class="dm-rows" style="margin:8px 0">' + fl.map(function (f) {
      return '<div class="dm-row"><div class="dm-n" style="font-weight:500"><b>' + esc(f.front) + '</b>' +
        '<div class="sub" style="margin:4px 0 0;font-weight:400">' + esc(f.back) + '</div></div>' +
        '<button class="btn mini ghost" data-srs-flash-del="' + esc(f.id) + '">Quitar</button></div>';
    }).join('') + '</div>';
  } else {
    h += '<p class="sub" style="margin:8px 0">Aún no has creado flashcards. Puedes añadirlas aquí o desde la explicación de cualquier pregunta (botón «Crear flashcard»).</p>';
  }
  h += '<div class="row" style="gap:8px;margin-top:8px"><input id="srsFFront" placeholder="Frente (concepto, pregunta…)" style="flex:1 1 180px;padding:9px 12px;border-radius:10px;border:1px solid var(--line);background:var(--panel);color:var(--txt)">' +
    '<input id="srsFBack" placeholder="Reverso (definición, respuesta…)" style="flex:1 1 180px;padding:9px 12px;border-radius:10px;border:1px solid var(--line);background:var(--panel);color:var(--txt)">' +
    '<button class="btn mini" id="srsFAdd">' + ico('plus', 13) + ' Añadir</button></div></div>';
  $('#content').innerHTML = '<div class="wrap">' + h + '</div>';
  refreshIcons();
}

// ── eventos del repaso (delegación) ──
document.addEventListener('click', function (e) {
  if (!e.target || !e.target.closest) return;
  var op = e.target.closest('[data-srs-opt]');
  if (op) {
    e.preventDefault();
    var p = op.getAttribute('data-srs-opt').split('|'), qid = p[0], letra = p[1];
    var c = srsTodo()[qid]; if (!c || SRS_RESP[qid]) return;
    var ok = (letra === c.correcta);
    SRS_RESP[qid] = { letra: letra, ok: ok };
    var cc = cuestProg();
    if (ok) { if (cc.err[qid]) cc.err[qid] = { veces: 0, limpia: Date.now(), esp: c.esp }; }
    else {
      var er = cc.err[qid] || { veces: 0 }; er.veces = (er.veces || 0) + 1; er.ultima = Date.now(); er.esp = c.esp; cc.err[qid] = er;
    }
    srsRegistrar(c, ok, null);
    save();
    var due = srsDue(), idx = due.indexOf(qid);
    var el = document.querySelector('[data-srs-q="' + qid + '"]');
    if (el) el.outerHTML = srsTarjeta(c, idx >= 0 ? idx : 0);
    refreshIcons();
    return;
  }
  if (e.target.closest('#srsExport')) { e.preventDefault(); srsExportarCSV(); return; }
  if (e.target.closest('#srsFAdd')) {
    e.preventDefault();
    var fr = document.getElementById('srsFFront'), bk = document.getElementById('srsFBack');
    if (fr && bk && srsFlashAdd(fr.value, bk.value)) renderSrs();
    return;
  }
  var del = e.target.closest('[data-srs-flash-del]');
  if (del) { e.preventDefault(); srsFlashDel(del.getAttribute('data-srs-flash-del')); renderSrs(); return; }
  var flb = e.target.closest('[data-flash-from]');
  if (flb) {
    e.preventDefault();
    var qid2 = flb.getAttribute('data-flash-from');
    var it = (typeof cuestIdxMap === 'function' && cuestIdxMap()[qid2]) ? cuestIdxMap()[qid2].q : null;
    if (!it) return;
    var frente = window.prompt('Frente de la flashcard', String(it.enunciado || '').slice(0, 120));
    if (frente === null || !String(frente).trim()) return;
    var reverso = window.prompt('Reverso (respuesta / explicación)', String(it.explicacion || '').slice(0, 400));
    if (reverso === null || !String(reverso).trim()) return;
    if (srsFlashAdd(frente, reverso, qid2)) { flb.innerHTML = ico('check', 13) + ' Flashcard creada'; }
    refreshIcons();
  }
});


