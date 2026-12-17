// ══════════════════════════════════════════════════════════════
// practica_inline.js · PRÁCTICA GLOBAL con corrección directa inline
// Se usa en TODOS los temas, capítulos y especialidades: la pregunta se
// responde y se corrige ahí mismo (sin abrir otra pantalla y sin listas previas).
// Estado persistido en localStorage reutilizando el motor (resp / tach / flags).
// ══════════════════════════════════════════════════════════════
var PI = {};                                    // { temaId: { filtro, modo } }

function piEstado(temaId) {
  if (!PI[temaId]) PI[temaId] = { filtro: 'todas', modo: 'estudio' };
  return PI[temaId];
}
function piProg() { return cuestProg(); }        // respuestas, tachados, banderas y errores
function piPack(temaId) { return (typeof practicaLista === 'function') ? practicaLista(temaId) : null; }

function piFiltrar(temaId) {
  var pack = piPack(temaId) || { preguntas: [] };
  var todas = pack.preguntas || [];
  var f = piEstado(temaId).filtro;
  var err = piProg().err || {};
  return todas.filter(function (q) {
    if (f === 'todas') return true;
    if (f === 'errores') return (err[q.id] || {}).veces > 0;
    return q.tipoOrigen === f;
  });
}
function piCuenta(lista) {
  var p = piProg(), ok = 0, hechas = 0;
  lista.forEach(function (q) {
    var r = p.resp[q.id];
    if (r && r.letra) {
      hechas++;
      if (r.ok === true) ok++;
    }
  });
  return { hechas: hechas, ok: ok };
}

// ── una pregunta: enunciado completo + alternativas clicables + corrección inline ──
function piPregunta(q, i, modo) {
  var p = piProg();
  var resp = p.resp[q.id] || null;
  var tach = p.tach[q.id] || [];
  var flag = !!p.flags[q.id];
  var clave = piClaveDe(q);                      // clave oficial o la definida por el usuario
  var h = '<div class="card pi-q' + (flag ? ' pi-flag' : '') + '" data-pi-q="' + esc(q.id) + '">' +
    '<div class="pi-head"><span class="badge soft pi-num">' + (i + 1) + '</span>' +
    '<span class="badge tg">' + esc(q.origen || 'práctica') + '</span>' +
    (clave ? '<span class="badge ok">con clave</span>' : '<span class="badge warn">define la clave</span>') +
    (resp && resp.ok === false ? '<span class="badge warn">en tu banco de errores</span>' : '') +
    '<span class="pi-tools">' +
    '<button class="btn mini ghost" data-pi-tach="' + esc(q.id) + '" title="Tachar distractores">' + ico('scissors', 12) + '</button>' +
    '<button class="btn mini ghost' + (flag ? ' pi-on' : '') + '" data-pi-flag="' + esc(q.id) + '" title="Marcar para repaso">' + ico('flag', 12) + '</button>' +
    '</span></div>' +
    casoHtml(q) +
    '<div class="pi-stem">' + esc(String(q.enunciado || '')) + '</div>' +
    '<div class="pi-alts" data-pi-alts="' + esc(q.id) + '">';
  (q.alternativas || []).forEach(function (a) {
    var clases = 'pi-alt';
    if (tach.indexOf(a.letra) >= 0) clases += ' pi-tachado';
    if (resp && resp.letra && modo === 'estudio' && clave) {
      if (a.letra === clave) clases += ' pi-ok';
      else if (a.letra === resp.letra) clases += ' pi-mal';
      else clases += ' pi-off';
    }
    if (resp && resp.letra === a.letra) clases += ' pi-elegida';
    h += '<button class="' + clases + '" data-pi-opt="' + esc(a.letra) + '" data-pi-qid="' + esc(q.id) + '">' +
      '<b>' + esc(String(a.letra).toUpperCase()) + ')</b> <span>' + esc(a.texto) + '</span></button>';
  });
  h += '</div>';
  // corrección inline: clave + explicación (o autoevaluación si no hay clave)
  var mostrar = (modo === 'estudio' && resp && resp.letra);
  if (!q.correcta && resp && resp.letra && resp.ok === null) mostrar = true;
  h += '<div class="pi-exp" data-pi-exp="' + esc(q.id) + '"' + (mostrar ? '' : ' hidden') + '>' + piExplicacion(q, resp) + '</div>';
  return h + '</div>';
}
function piExplicacion(q, resp) {
  var clave = piClaveDe(q);
  if (!clave) {
    if (resp && resp.letra) {
      return '<div class="pi-exp-box pi-exp-warn"><b>Tu clave:</b> ' + esc(String(resp.letra).toUpperCase()) +
        ' <button class="btn mini soft" data-pi-clavemode="' + esc(q.id) + '">cambiar</button>' +
        '<div class="sub" style="margin-top:6px">Quedó guardada en tu progreso para practicar este tema.</div></div>';
    }
    return '<div class="pi-exp-box pi-exp-warn">Elige la alternativa que consideres correcta para guardarla como clave de esta pregunta.</div>';
  }
  if (!resp || !resp.letra) return '';
  var buena = String(clave).toUpperCase();
  var bien = resp.letra === clave;
  var h = '<div class="pi-exp-box ' + (bien ? 'pi-exp-ok' : 'pi-exp-bad') + '">' +
    '<b>' + (bien ? '✓ Correcta' : '✗ Incorrecta · la correcta es ' + buena) + '</b>';
  if (q.explicacion) h += '<div class="pi-exp-txt">' + (typeof fmtExp === 'function' ? fmtExp(q.explicacion) : esc(q.explicacion)) + '</div>';
  return h + '</div>';
}
// ── panel completo de práctica de un tema (preguntas interactivas, sin lista previa) ──
function practicaInline(temaId) {
  piAplicarClaves();
  var pack = piPack(temaId);
  if (!pack) return '<div class="empty">' + ico('loader', 16) + ' Cargando preguntas del tema…</div>';
  var est = piEstado(temaId);
  var todas = pack.preguntas || [];
  if (!todas.length) {
    return '<div class="card pract-empty"><div>' + ico('search-x', 22) + '</div>' +
      '<b>Este tema aún no tiene preguntas atingentes</b>' +
      '<p class="sub" style="margin:6px 0 0">Estamos depurando el banco: solo se muestran preguntas que corresponden ' +
      'realmente a este tema (ni de otra especialidad ni de otro tema). Mientras tanto, puedes repasar el video, ' +
      'el libro y los apuntes de este tema.</p></div>';
  }
  var qs = piFiltrar(temaId);
  var c = piCuenta(qs);
  var etiqueta = { todas: 'Todas', reconstruccion: 'Reconstrucciones', prueba_especialidad: 'Pruebas por especialidad', errores: 'Mis errores' }[est.filtro] || '';
  var chips = ['todas', 'reconstruccion', 'prueba_especialidad', 'errores'].map(function (k) {
    var n = piContarFiltro(todas, k);
    var lbl = { todas: 'Todas', reconstruccion: 'Reconstrucciones', prueba_especialidad: 'Pruebas por especialidad', errores: 'Mis errores' }[k];
    return '<button class="chip' + (est.filtro === k ? ' on' : '') + '" data-pi-filtro="' + k + '"' +
      ' aria-pressed="' + (est.filtro === k ? 'true' : 'false') + '">' + lbl + ' (' + n + ')</button>';
  }).join('');
  var h = '<div class="row pi-barra" style="gap:8px;flex-wrap:wrap;margin-bottom:8px">' +
    '<b style="font-size:15px">' + qs.length + ' pregunta' + (qs.length === 1 ? '' : 's') + ' de este tema</b>' +
    (est.filtro !== 'todas' ? '<span class="badge soft">' + esc(etiqueta) + '</span>' : '') +
    '<span class="badge ok">' + c.ok + ' correctas</span>' +
    '<span class="badge soft">' + c.hechas + '/' + qs.length + ' respondidas</span></div>' +
    '<div class="row" style="gap:6px;flex-wrap:wrap;margin-bottom:10px">' + chips + '</div>' +
    '<div class="row pi-modos" style="gap:6px;flex-wrap:wrap;margin-bottom:12px">' +
    '<span class="sub" style="margin:0">Modo:</span>' +
    '<button class="chip' + (est.modo === 'estudio' ? ' on' : '') + '" data-pi-modo="estudio">Corrección inmediata</button>' +
    '<button class="chip' + (est.modo === 'examen' ? ' on' : '') + '" data-pi-modo="examen">Modo examen</button>' +
    (est.modo === 'examen' ? '<button class="btn mini soft" data-pi-corregir="1">' + ico('check-check', 12) + ' Mostrar correcciones</button>' : '') +
    '<button class="btn mini" style="margin-left:auto" data-pi-todo="' + esc(temaId) + '">' + ico('play', 13) + ' Practicar todo el tema</button>' +
    '<button class="btn mini ghost" data-pi-limpiar="' + esc(temaId) + '">' + ico('eraser', 12) + ' Reiniciar respuestas</button>' +
    '</div>';
  if (!qs.length) {
    return h + '<div class="card pract-empty"><div>' + ico('inbox', 20) + '</div>' +
      '<b>No hay preguntas en «' + esc(etiqueta) + '»</b><p class="sub" style="margin:6px 0 0">' +
      (est.filtro === 'errores' ? 'Aún no has fallado preguntas de este tema: aparecerán aquí automáticamente.'
        : 'Prueba con otro filtro.') + '</p>' +
      '<button class="btn mini soft" style="margin-top:10px" data-pi-filtro="todas">' + ico('layout-grid', 13) + ' Ver todas (' + todas.length + ')</button></div>';
  }
  h += '<div class="pi-lista">' + qs.map(function (q, i) { return piPregunta(q, i, est.modo); }).join('') + '</div>';
  return h;
}
function piContarFiltro(todas, k) {
  if (k === 'todas') return todas.length;
  var err = piProg().err || {};
  return todas.filter(function (q) {
    if (k === 'errores') return (err[q.id] || {}).veces > 0;
    return q.tipoOrigen === k;
  }).length;
}



// ── interacción 100% por delegación (no se pierde al re-renderizar, sin bucles) ──
function piBuscar(qid) {
  var packs = DATA.practica || {}, fuera = null;
  Object.keys(packs).forEach(function (k) {
    (packs[k].preguntas || []).forEach(function (q) { if (q.id === qid && !fuera) fuera = q; });
  });
  return fuera;
}
function piEnExamen() {
  var on = document.querySelector('[data-pi-modo].on');
  return !!(on && /examen/i.test(on.innerText || ''));
}
function piResponder(q, letra) {
  var p = piProg();
  var ya = p.resp[q.id];
  var correcta = piClaveDe(q);
  if (!piEnExamen() && ya && ya.letra && correcta) return;      // ya corregida
  var ok = correcta ? (letra === correcta) : null;
  p.resp[q.id] = { letra: letra, ok: ok, t: Date.now(), esp: q.especialidad, tema: q.temaId };
  if (ok === true) { if (p.err[q.id]) p.err[q.id] = { veces: 0, limpia: Date.now(), esp: q.especialidad }; }
  if (ok === false) {
    var e = p.err[q.id] || { veces: 0 };
    e.veces = (e.veces || 0) + 1; e.ultima = Date.now(); e.esp = q.especialidad; e.tema = q.temaId;
    p.err[q.id] = e;
  }
  save();
  if (typeof srsRegistrar === 'function') srsRegistrar(q, ok, null);
  piPintarCorreccion(q, letra);
}
// se actualiza SOLO esa pregunta (sin re-render del panel → no se pierde el scroll ni se congela)
function piPintarCorreccion(q, letra) {
  var cont = document.querySelector('[data-pi-q="' + q.id + '"]');
  if (!cont) return;
  var examen = piEnExamen(), clave = piClaveDe(q);
  Array.prototype.forEach.call(cont.querySelectorAll('.pi-alt'), function (b) {
    b.classList.remove('pi-ok', 'pi-mal', 'pi-off', 'pi-elegida');
    var l = b.getAttribute('data-pi-opt');
    if (l === letra) b.classList.add('pi-elegida');
    if (!examen && clave) {
      if (l === clave) b.classList.add('pi-ok');
      else if (l === letra) b.classList.add('pi-mal');
    }
  });
  var exp = cont.querySelector('[data-pi-exp]');
  if (exp && !examen) { exp.innerHTML = piExplicacion(q, piProg().resp[q.id]); exp.hidden = false; }
  var err = piProg().err[q.id];
  var head = cont.querySelector('.pi-head');
  if (head && err && err.veces > 0 && !head.querySelector('.pi-errtag')) {
    var s = document.createElement('span'); s.className = 'badge warn pi-errtag'; s.textContent = 'en tu banco de errores';
    head.insertBefore(s, head.querySelector('.pi-tools'));
  }
  piRefrescarCabecera(q.temaId);
}
function piRefrescarCabecera(temaId) {
  var qs, c;
  if (String(temaId).indexOf('esp:') === 0) {        // panel por especialidad
    var sec = String(temaId).slice(4);
    var d = piPreguntasDeSeccion(sec, 40);
    c = piCuenta(d.qs);
    var el = document.querySelector('[data-pi-sec] .pi-contador');
    if (el) el.textContent = c.ok + ' correctas';
    var el2 = document.querySelector('[data-pi-sec] .pi-barra .badge.soft');
    if (el2) el2.textContent = c.hechas + '/' + d.qs.length + ' respondidas';
    return;
  }
  if (!piPack(temaId)) return;
  qs = piFiltrar(temaId);
  c = piCuenta(qs);
  var b = document.querySelector('.pi-barra');
  if (b) b.innerHTML = '<b style="font-size:15px">' + qs.length + ' pregunta' + (qs.length === 1 ? '' : 's') + ' de este tema</b>' +
    '<span class="badge ok">' + c.ok + ' correctas</span>' +
    '<span class="badge soft">' + c.hechas + '/' + qs.length + ' respondidas</span>';
  if (typeof refreshIcons === 'function') refreshIcons();
}
function piTemaActivo() {
  var w = document.querySelector('[data-pi-root]');
  if (w && w.getAttribute('data-pi-tema')) return w.getAttribute('data-pi-tema');
  try { return DATA.secciones[state.tema.si].capitulos[state.tema.ci].temas[state.tema.ti].id; } catch (e) { return ''; }
}
function piRepintar(temaId, forzarMostrar) {
  var cont = document.querySelector('[data-pi-root]');
  if (!cont) return;
  var sec = cont.getAttribute('data-pi-sec');
  if (sec) {                                       // vista por especialidad
    cont.innerHTML = piPanelEspecialidadHtml(sec);
    if (forzarMostrar) piMostrarExplicaciones(cont);
    if (typeof refreshIcons === 'function') refreshIcons();
    return;
  }
  cont.innerHTML = practicaInline(temaId);
  if (forzarMostrar) piMostrarExplicaciones(cont);
  if (typeof refreshIcons === 'function') refreshIcons();
}
function piMostrarExplicaciones(cont) {
  Array.prototype.forEach.call(cont.querySelectorAll('[data-pi-exp]'), function (x) {
    var q = piBuscar(x.getAttribute('data-pi-exp'));
    if (!q) return;
    var clave = piClaveDe(q);
    var resp = piProg().resp[q.id];
    x.innerHTML = piExplicacion(q, resp);
    x.hidden = false;
    // al revelar las correcciones también se colorean las alternativas de lo ya respondido
    if (clave && resp && resp.letra) {
      var nodo = cont.querySelector('[data-pi-q="' + q.id + '"]');
      Array.prototype.forEach.call(nodo ? nodo.querySelectorAll('.pi-alt') : [], function (b) {
        b.classList.remove('pi-ok', 'pi-mal', 'pi-off');
        var l = b.getAttribute('data-pi-opt');
        if (l === clave) b.classList.add('pi-ok');
        else if (l === resp.letra) b.classList.add('pi-mal');
      });
    }
  });
}


document.addEventListener('click', function (e) {
  var t = e.target.closest ? e.target.closest('[data-pi-opt],[data-pi-tach],[data-pi-flag],[data-pi-filtro],[data-pi-modo],[data-pi-todo],[data-pi-corregir],[data-pi-limpiar],[data-pi-clavemode]') : null;
  if (!t) return;
  var d = t.dataset || {};
  if (d.piOpt) {                                   // clic en una alternativa
    var q = piBuscar(d.piQid);
    if (!q) return;
    var cont = document.querySelector('[data-pi-q="' + d.piQid + '"]');
    if (cont && cont.classList.contains('pi-tachmode')) {   // modo tachar distractor
      var p = piProg(), usadas = (p.tach[d.piQid] || []).slice();
      var i = usadas.indexOf(d.piOpt);
      if (i >= 0) usadas.splice(i, 1); else usadas.push(d.piOpt);
      p.tach[d.piQid] = usadas; save();
      t.classList.toggle('pi-tachado');
      return;
    }
    if (!piClaveDe(q)) {                           // autoevaluación: se guarda la clave elegida
      var pr = piProg();
      pr.resp[q.id] = pr.resp[q.id] || { t: Date.now() };
      pr.resp[q.id].letra = d.piOpt; pr.resp[q.id].ok = null;
      pr.claves[q.id] = d.piOpt; q.correcta = d.piOpt;
      save();
      piPintarCorreccion(q, d.piOpt);
      return;
    }
    piResponder(q, d.piOpt);
    return;
  }
  if (d.piClavemode) {                             // redefinir la clave de una pregunta sin clave
    var c4 = piProg(), q4 = piBuscar(d.piClavemode);
    delete c4.claves[d.piClavemode];
    delete c4.resp[d.piClavemode];
    if (q4) q4.correcta = null;
    save(); piPintarCorreccion(q4, '');
    piRepintar(piTemaActivo());
    return;
  }
  if (d.piTach) {                                  // activa/desactiva el tachado en esa pregunta
    var c2 = document.querySelector('[data-pi-q="' + d.piTach + '"]');
    if (c2) c2.classList.toggle('pi-tachmode');
    return;
  }
  if (d.piFlag) {                                  // bandera de repaso
    var pp = piProg();
    if (pp.flags[d.piFlag]) delete pp.flags[d.piFlag]; else { pp.flags[d.piFlag] = Date.now(); if (typeof srsAnadirMarca === 'function') srsAnadirMarca(piBuscar(d.piFlag)); }
    save();
    var c3 = document.querySelector('[data-pi-q="' + d.piFlag + '"]');
    if (c3) c3.classList.toggle('pi-flag');
    t.classList.toggle('pi-on');
    return;
  }
  if (d.piFiltro) { piEstado(piTemaActivo()).filtro = d.piFiltro; piRepintar(piTemaActivo()); return; }
  if (d.piModo) { piEstado(piTemaActivo()).modo = d.piModo; PI._corregido = false; piRepintar(piTemaActivo()); return; }
  if (d.piCorregir) { PI._corregido = true; piRepintar(piTemaActivo(), true); return; }
  if (d.piLimpiar) {
    if (!confirm('¿Borrar tus respuestas y tachados de este tema?')) return;
    var pr2 = piProg(), pack = piPack(d.piLimpiar) || { preguntas: [] };
    (pack.preguntas || []).forEach(function (q) { delete pr2.resp[q.id]; delete pr2.tach[q.id]; });

    save();
    piRepintar(d.piLimpiar);
    return;
  }
  if (d.piTodo) {                                  // simulacro completo en el motor
    var tid = d.piTodo;
    if (typeof practicaDe === 'function') practicaDe(tid).then(function () {
      navigate('cuestcfg|@tema-' + tid + '|estudio|' + piEstado(tid).filtro);
    });
  }
});
// clave efectiva: la oficial del pack o la definida por el usuario (autoevaluación)
function piClaveDe(q) {
  var c = piProg();
  return q.correcta || (c.claves && c.claves[q.id]) || null;
}
// al pintar se reaplican al pack las claves definidas por el usuario
function piAplicarClaves() {
  var c = piProg(), packs = DATA.practica || {};
  Object.keys(packs).forEach(function (k) {
    (packs[k].preguntas || []).forEach(function (q) {
      if (!q.correcta && c.claves && c.claves[q.id]) q.correcta = c.claves[q.id];
    });
  });
}
// ── práctica inline por ESPECIALIDAD (vista «practicar por especialidad») ──
// Reutiliza el mismo componente de pregunta: se responde y corrige aquí mismo.
function piTemasDeSeccion(secId) {
  // se resuelve desde el temario (siempre cargado) + el índice de práctica: no depende
  // de que el índice repita la especialidad de cada tema
  var real = String((typeof cuestSecAlias === 'function') ? cuestSecAlias(String(secId).toLowerCase()) : secId).toLowerCase();
  var out = [];
  (((DATA && DATA.secciones) || [])).forEach(function (s) {
    if (String(s.id).toLowerCase() !== real) return;
    (s.capitulos || []).forEach(function (c) {
      (c.temas || []).forEach(function (t) {
        var it = (typeof practItem === 'function') ? practItem(t.id) : null;
        if (it && (it.nPreguntas || 0) > 0) out.push(t.id);
      });
    });
  });
  if (out.length) return out;
  // respaldo: índice de práctica por especialidad
  var idx = (window.PRACTICA_INDEX && PRACTICA_INDEX.temas) || [];
  return idx.filter(function (t) { return String(t.seccion || '').toLowerCase() === real && (t.nPreguntas || 0) > 0; })
    .map(function (t) { return t.id; });
}
function piPreguntasDeSeccion(secId, limite) {
// ── auto-montaje del panel inline en la vista de práctica POR ESPECIALIDAD ──
// Es independiente del render interno de cuestionarios: si la vista activa es un
// «@sec-» (práctica por especialidad) y el panel no está montado, se monta él solo.
(function piAutoPanelEspecialidad() {
  var intentos = 0;
  var t = setInterval(function () {
    intentos++;
    try {
      var cfg = (typeof state !== 'undefined' && state) ? state.cuestCfg : null;
      var cid = cfg && cfg.cid ? String(cfg.cid) : '';
      var m = cid.match(/^@(sec|esp)[-_]?(.+)$/i);
      if (m && !document.querySelector('[data-pi-sec]')) {
        var secId = m[2];
        var go = document.getElementById('cfgGo');
        var ancla = (go && (go.closest('.wrap') || go.parentElement)) || document.getElementById('content');
        var extra = ancla ? piPanelEspecialidadInline(secId) : '';
        if (extra) ancla.insertAdjacentHTML('beforeend', extra);
        var r = document.querySelector('[data-pi-sec]');
        if (r) {
          piCargarEspecialidad(secId).then(function () {
            var r2 = document.querySelector('[data-pi-sec]');
            if (r2) { r2.innerHTML = piPanelEspecialidadHtml(secId); if (typeof refreshIcons === 'function') refreshIcons(); }
          });
        }
      }
    } catch (e) { }
    if (intentos >= 1200) clearInterval(t);   // ~12 min: cubre sesiones largas de estudio
  }, 600);
})();

  var qs = [], faltan = 0;
  piTemasDeSeccion(secId).forEach(function (id) {
    var pk = DATA.practica && DATA.practica[id];
    if (!pk) { faltan++; return; }
    (pk.preguntas || []).forEach(function (q) { if (qs.length < limite) qs.push(q); });
  });
  return { qs: qs, faltan: faltan };
}
function piCargarEspecialidad(secId) {
  if (typeof practicaDe !== 'function') return Promise.resolve();
  var pend = piTemasDeSeccion(secId).filter(function (id) { return !(DATA.practica && DATA.practica[id]); }).slice(0, 10);
  if (!pend.length) return Promise.resolve();
  return Promise.all(pend.map(function (id) { return practicaDe(id); }));
}
function piPanelEspecialidadInline(secId) {
  var ids = piTemasDeSeccion(secId);
  if (!ids.length) return '';
  return '<div data-pi-root data-pi-tema="esp:' + esc(secId) + '" data-pi-sec="' + esc(secId) + '">' +
    piPanelEspecialidadHtml(secId) + '</div>';
}
function piPanelEspecialidadHtml(secId) {
  var est = piEstado('esp:' + secId);
  var d = piPreguntasDeSeccion(secId, 40);
  var c = piCuenta(d.qs);
  var modoExamen = est.modo === 'examen';
  var h = '<div class="card" style="margin-top:16px"><div class="row pi-barra" style="gap:8px;flex-wrap:wrap">' +
    '<b style="font-size:15.5px">' + ico('clipboard-list', 15) + ' Preguntas de esta especialidad, aquí mismo</b>' +
    '<span class="badge ok pi-contador">' + c.ok + ' correctas</span>' +
    '<span class="badge soft">' + c.hechas + '/' + d.qs.length + ' respondidas</span></div>' +
    '<div class="row pi-modos" style="gap:6px;flex-wrap:wrap;margin:10px 0 12px">' +
    '<span class="sub" style="margin:0">Modo:</span>' +
    '<button class="chip' + (!modoExamen ? ' on' : '') + '" data-pi-modo="estudio">Corrección inmediata</button>' +
    '<button class="chip' + (modoExamen ? ' on' : '') + '" data-pi-modo="examen">Modo examen</button>' +
    (modoExamen ? '<button class="btn mini soft" data-pi-corregir="1">' + ico('check-check', 12) + ' Mostrar correcciones</button>' : '') +
    '<button class="btn mini soft" style="margin-left:auto" data-nav="cuestcfg|@sec-' + esc(secId) + '">' + ico('play', 12) + ' Practicar como bloque</button>' +
    '</div>' +
    '<div class="pi-lista">' + d.qs.map(function (q, i) { return piPregunta(q, i, est.modo); }).join('') + '</div>' +
    (d.faltan ? '<p class="sub" style="margin:10px 0 0">…y ' + d.faltan + ' temas más de esta especialidad (sus preguntas se suman al practicar el bloque completo).</p>' : '') +
    '</div>';
  return h;
}


