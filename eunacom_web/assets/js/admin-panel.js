// admin-panel.js · Panel de aprobación de accesos (solo administradora)
(function (root) {
  'use strict';
  var P = root.AuthPolicy, BK = root.AuthBackend, doc = root.document, codigos = {};
  var MAPA = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return MAPA[c]; }); }
  function ico(n, s) { return '<i data-lucide="' + n + '"' + (s ? ' style="width:' + s + 'px;height:' + s + 'px"' : '') + '></i>'; }
  function iconos() { if (root.lucide) { try { root.lucide.createIcons(); } catch (e) { } } }
  function fecha(t) {
    if (!t) return '—';
    var d = (typeof t === 'number') ? new Date(t) : new Date(t.seconds ? t.seconds * 1000 : t);
    return isNaN(d.getTime()) ? '—' : d.toLocaleString('es-CL', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  }
  function panel() {
    var el = doc.getElementById('panelAccesos');
    if (el) return el;
    el = doc.createElement('div');
    el.id = 'panelAccesos';
    el.className = 'ap-overlay';
    el.hidden = true;
    el.innerHTML = '<div class="ap-card" role="dialog" aria-modal="true" aria-label="Administrar accesos">' +
      '<div class="ap-head"><div><div class="ag-eyebrow">Administración</div><h2 class="ap-title">Accesos por invitación</h2></div>' +
      '<button class="ap-x" id="apCerrar" aria-label="Cerrar">' + ico('x', 18) + '</button></div>' +
      '<div class="ap-tabs"><button class="ag-tab on" id="apTabPend">Pendientes</button>' +
      '<button class="ag-tab" id="apTabAct">Usuarios activos</button>' +
      '<button class="ag-tab" id="apTabRep">Reportes</button></div>' +
      '<div class="ap-body" id="apBody"></div><div class="ag-msg ok" id="apMsg" hidden></div></div>';
    doc.body.appendChild(el);
    el.querySelector('#apCerrar').onclick = function () { el.hidden = true; };
    el.querySelector('#apTabPend').onclick = function () { pinta('pend'); };
    el.querySelector('#apTabAct').onclick = function () { pinta('act'); };
    el.querySelector('#apTabRep').onclick = function () { pinta('rep'); };
    el.onclick = function (e) { if (e.target === el) el.hidden = true; };
    return el;
  }
  function aviso(txt, tipo) {
    var m = panel().querySelector('#apMsg');
    m.className = 'ag-msg ' + (tipo || 'ok');
    m.innerHTML = (tipo === 'error' ? '⚠ ' : '✓ ') + esc(txt);
    m.hidden = false;
    setTimeout(function () { m.hidden = true; }, 6000);
  }
  function vacio(ic, tit, txt) {
    return '<div class="card pract-empty">' + ico(ic, 20) + '<b>' + esc(tit) + '</b><p class="sub" style="margin:4px 0 0">' + esc(txt) + '</p></div>';
  }
  function filaPendiente(s) {
    var cod = codigos[s.id] || (codigos[s.id] = P.generarCodigo());
    return '<div class="ap-row"><div class="ap-main"><b>' + esc(s.nombre) + '</b><div class="ap-meta">' +
      '<span class="badge soft">' + esc(s.email) + '</span><span class="badge soft">' + fecha(s.fecha) + '</span></div></div>' +
      '<div class="ap-codigo"><input class="ap-input" data-ap-cod="' + esc(s.id) + '" value="' + esc(cod) + '" aria-label="Código a asignar">' +
      '<button class="btn mini soft" data-ap-gen="' + esc(s.id) + '" title="Generar otro">' + ico('refresh-cw', 12) + '</button></div>' +
      '<div class="ap-acciones"><button class="btn mini" data-ap-ok="' + esc(s.id) + '">' + ico('check', 12) + ' Aprobar y asignar código</button>' +
      '<button class="btn mini ghost" data-ap-no="' + esc(s.id) + '">' + ico('x', 12) + ' Rechazar</button></div></div>';
  }
  function filaActivo(u) {
    var acc = u.bloqueado
      ? '<button class="btn mini" data-ap-unblock="' + esc(u.clave || '') + '">' + ico('lock-open', 12) + ' Desbloquear</button>'
      : '<button class="btn mini soft" data-ap-block="' + esc(u.clave || '') + '">' + ico('lock', 12) + ' Revocar / bloquear</button>';
    return '<div class="ap-row"><div class="ap-main"><b>' + esc(u.nombre || u.email) + '</b><div class="ap-meta">' +
      '<span class="badge soft">' + esc(u.email) + '</span>' +
      '<span class="badge">' + ico('key-round', 11) + ' ' + esc(u.codigo || '—') + '</span>' +
      (u.bloqueado ? '<span class="badge warn">bloqueado</span>' : '<span class="badge ok">activo</span>') +
      '</div></div><div class="ap-acciones">' +
      '<button class="btn mini soft" data-ap-copia="' + esc(u.codigo || '') + '">' + ico('copy', 12) + ' Copiar</button>' +
      '<button class="btn mini ghost" data-ap-mail-user="' + esc(u.clave || '') + '">' + ico('mail', 12) + ' Enviar</button>' +
      acc + '</div></div>';
  }


  function filaReporte(r) {
    return '<div class="ap-row"><div class="ap-main"><b>' + esc(String(r.enunciado || r.qid || 'Pregunta').slice(0, 90)) + '</b>' +
      '<div class="ap-meta"><span class="badge peach">' + esc(String(r.texto || '').slice(0, 160)) + '</span></div>' +
      '<div class="ap-meta"><span class="pill">' + esc(fecha(r.fecha)) + '</span><span class="pill lav">' + esc(String(r.qid || '').slice(0, 40)) + '</span></div></div>' +
      '<div class="ap-acciones"><button class="btn mini" data-ap-res="' + esc(r.id) + '">' + ico('check', 12) + ' Marcar resuelto</button></div></div>';
  }
  async function pinta(cual) {
    var el = panel();
    el.hidden = false;
    iconos();
    doc.getElementById('apTabPend').className = 'ag-tab' + (cual === 'pend' ? ' on' : '');
    doc.getElementById('apTabAct').className = 'ag-tab' + (cual === 'act' ? ' on' : '');
    doc.getElementById('apTabRep').className = 'ag-tab' + (cual === 'rep' ? ' on' : '');
    var body = el.querySelector('#apBody');
    body.innerHTML = '<div class="empty">' + ico('loader', 16) + ' Cargando…</div>';
    try {
      if (cual === 'rep') {
        var reps = await BK.listarReportes();
        var pendR = reps.filter(function (r) { return r.estado !== 'resuelto'; });
        body.innerHTML = (pendR.length ? '<div class="ap-lista">' + pendR.map(filaReporte).join('') + '</div>' :
          vacio('check-check', 'Sin reportes pendientes', 'Cuando una alumna reporte un error en una pregunta, aparecerá aquí.')) +
          '<div class="sub" style="margin-top:10px">' + pendR.length + ' pendiente(s) · ' + (reps.length - pendR.length) + ' resuelto(s)</div>';
      } else if (cual === 'act') {
        var us = await BK.listarAutorizados();
        body.innerHTML = us.length ? '<div class="ap-lista">' + us.map(filaActivo).join('') + '</div>' :
          vacio('users-round', 'Aún no hay usuarias aprobadas', 'Cuando apruebes una solicitud aparecerá aquí con su código.');
      } else {
        var sols = (await BK.listarSolicitudes()).filter(function (s) { return s.estado === 'pendiente'; });
        body.innerHTML = sols.length ? '<div class="ap-lista">' + sols.map(filaPendiente).join('') + '</div>' :
          vacio('inbox', 'No hay solicitudes pendientes', 'Cuando alguien pida acceso lo verás aquí.');
      }
      iconos();
    } catch (e) {
      body.innerHTML = vacio('alert-triangle', 'No se pudo cargar', P.mensajeError(e));
    }
  }

  async function accion(d) {
    if (d.apRes) {
      await BK.cerrarReporte(d.apRes, 'resuelto');
      aviso('Reporte marcado como resuelto');
      pinta('rep');
      return;
    }
    if (d.apGen) {
      codigos[d.apGen] = P.generarCodigo();
      var inp = doc.querySelector('[data-ap-cod="' + d.apGen + '"]');
      if (inp) inp.value = codigos[d.apGen];
      return;
    }
    if (d.apCopia) {
      try { root.navigator.clipboard.writeText(d.apCopia); aviso('Código copiado: ' + d.apCopia); }
      catch (e) { root.prompt('Copia el código:', d.apCopia); }
      return;
    }
    if (d.apOk) {
      var inp2 = doc.querySelector('[data-ap-cod="' + d.apOk + '"]');
      var codigo = ((inp2 && inp2.value) || codigos[d.apOk] || '').trim().toUpperCase();
      var sols = await BK.listarSolicitudes();
      var sol = sols.filter(function (s) { return s.id === d.apOk; })[0];
      if (!sol) { aviso('Solicitud no encontrada', 'error'); return; }
      var r = await BK.aprobar(sol, codigo);
      if (!r.ok) { aviso(r.error || 'No se pudo aprobar', 'error'); return; }
      aviso('Aprobada ' + sol.email + ' · código ' + r.codigo);
      panel().querySelector('#apBody').insertAdjacentHTML('afterbegin',
        '<div class="ap-code-out"><b>' + esc(r.codigo) + '</b>' +
        '<button class="btn mini soft" data-ap-copia="' + esc(r.codigo) + '">' + ico('copy', 12) + ' Copiar código</button>' +
        '<button class="btn mini" data-ap-mail="' + esc(sol.email) + '|' + esc(sol.nombre || '') + '|' + esc(r.codigo) + '">' +
        ico('mail', 12) + ' Enviar por correo</button></div>');
      iconos();
      pinta('pend');
      return;
    }
    if (d.apNo) {
      var s2 = (await BK.listarSolicitudes()).filter(function (s) { return s.id === d.apNo; })[0];
      if (s2) { await BK.rechazar(s2); aviso('Solicitud de ' + s2.email + ' rechazada'); }
      pinta('pend');
      return;
    }
    if (d.apBlock || d.apUnblock) {
      var clave = d.apBlock || d.apUnblock, bloquear = !!d.apBlock;
      if (bloquear && !root.confirm('¿Revocar y bloquear este acceso? La usuaria saldrá de la plataforma al instante.')) return;
      await BK.cambiarBloqueo(clave, bloquear);
      aviso(bloquear ? 'Acceso bloqueado' : 'Acceso desbloqueado');
      pinta('act');
      return;
    }
    if (d.apMail) {
      var partes = String(d.apMail).split('|');
      await BK.enviarCodigoAlumno({ email: partes[0], nombre: partes[1] }, partes[2]);
      aviso('Código enviado a ' + partes[0]);
      return;
    }
    if (d.apMailUser) {
      var lista = await BK.listarAutorizados();
      var u = lista.filter(function (x) { return x.clave === d.apMailUser; })[0];
      if (u) { await BK.enviarCodigoAlumno(u, u.codigo); aviso('Código enviado a ' + u.email); }
    }
  }

  doc.addEventListener('click', function (e) {
    var sel = '[data-ap-ok],[data-ap-no],[data-ap-gen],[data-ap-copia],[data-ap-block],[data-ap-unblock],[data-ap-mail-user],[data-ap-mail],[data-ap-res]';
    var t = e.target.closest ? e.target.closest(sel) : null;
    if (!t) return;
    accion(t.dataset || {}).catch(function (err) { aviso(P.mensajeError(err), 'error'); });
  });

  root.abrirPanelAccesos = function () { pinta('pend'); };
  root.__panelRefrescar = function () { var el = doc.getElementById('panelAccesos'); if (el && !el.hidden) pinta('pend'); };
})(window);

