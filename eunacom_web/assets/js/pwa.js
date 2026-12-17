// ══════════════════════════════════════════════════════════════
// pwa.js · Registro del Service Worker, aviso sin conexión y recordatorios de repaso
// ══════════════════════════════════════════════════════════════
(function () {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () { });
    });
  }
  function barra(txt, tipo) {
    var b = document.getElementById('pwaBar');
    if (!b) {
      b = document.createElement('div');
      b.id = 'pwaBar';
      document.body.appendChild(b);
    }
    b.className = 'pwa-bar ' + (tipo || '');
    b.textContent = txt;
    b.hidden = !txt;
    if (txt && tipo === 'on') { setTimeout(function () { b.hidden = true; }, 3500); }
  }
  window.addEventListener('offline', function () { barra('Sin conexión: sigues con el contenido ya descargado. Tus cambios se subirán al reconectar.', 'off'); });
  window.addEventListener('online', function () {
    barra('Conexión restablecida. Sincronizando tu progreso…', 'on');
    setTimeout(function () { try { if (typeof progresoSyncAhora === 'function') progresoSyncAhora(); } catch (e) { } }, 400);
  });

  // ── notificaciones de repaso (solo si la usuaria las activa) ──
  window.pwaNotificarRepaso = function () {
    try {
      if (!('Notification' in window) || Notification.permission !== 'granted') return false;
      var n = (typeof srsDue === 'function') ? srsDue().length : 0;
      if (!n) return false;
      var hoy = new Date().toISOString().slice(0, 10);
      if (localStorage.getItem('eunacom_notif_ok') === hoy) return false;
      localStorage.setItem('eunacom_notif_ok', hoy);
      new Notification('EUNACOM · Repaso de hoy', { body: 'Tienes ' + n + ' pregunta(s) para repasar hoy.', icon: 'assets/img/pwa-192.png' });
      return true;
    } catch (e) { return false; }
  };
  window.pwaPedirNotificaciones = function () {
    if (!('Notification' in window)) return Promise.resolve('no-soportado');
    return Notification.requestPermission().then(function (p) {
      if (p === 'granted') window.pwaNotificarRepaso();
      return p;
    });
  };
  document.addEventListener('click', function (e) {
    if (e.target && e.target.closest && e.target.closest('#pwaNotif')) {
      e.preventDefault();
      window.pwaPedirNotificaciones().then(function (p) {
        var b = document.getElementById('pwaNotif');
        if (b) { b.innerHTML = (p === 'granted' ? ico('bell-ring', 13) + ' Recordatorios activados' : ico('bell-off', 13) + ' Recordatorios bloqueados por el navegador'); b.disabled = true; }
        if (typeof refreshIcons === 'function') refreshIcons();
      });
    }
  });
})();
