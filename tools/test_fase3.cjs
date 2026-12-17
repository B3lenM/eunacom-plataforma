// Test E2E · Fase 3: bandeja de reportes en el panel admin + privacidad y borrado de datos
require('./_e2e.cjs')({
  port: 8932, email: 'qa.f3@eunacom.cl',
  checks: async function (page, sleep, B) {
    await B('panel admin: pestaña «Reportes» con bandeja y marcar resuelto', async function () {
      await page.evaluate(function () { return AuthBackend.reporteAdd({ qid: 'q-e2e-1', texto: 'Errata de prueba E2E', enunciado: 'Pregunta de prueba E2E', cid: 'x' }); });
      await page.evaluate(function () { window.abrirPanelAccesos(); });
      await sleep(1200);
      const tab = await page.evaluate(function () { return !!document.getElementById('apTabRep'); });
      if (!tab) throw new Error('sin pestaña Reportes');
      await page.click('#apTabRep');
      await sleep(1200);
      const v0 = await page.evaluate(function () {
        var t = (document.getElementById('apBody') || {}).innerText || '';
        return { txt: t, btn: !!document.querySelector('[data-ap-res]') };
      });
      if (!/Errata de prueba E2E/.test(v0.txt)) throw new Error('no aparece el reporte en la bandeja');
      if (!v0.btn) throw new Error('sin botón Marcar resuelto');
      await page.click('[data-ap-res]');
      await sleep(1200);
      const v1 = await page.evaluate(async function () {
        var rs = await AuthBackend.listarReportes();
        return { estado: rs[0] && rs[0].estado, txt: ((document.getElementById('apBody') || {}).innerText || '') };
      });
      if (v1.estado !== 'resuelto') throw new Error('no quedó resuelto: ' + v1.estado);
      if (!/0 pendiente/.test(v1.txt)) throw new Error('la bandeja no se actualizó: ' + v1.txt.slice(0, 80));
      await page.evaluate(function () { document.getElementById('apCerrar').click(); });
    });

    await B('Privacidad: tarjeta en Respaldo y borrado de la copia remota (progresoDel)', async function () {
      await page.evaluate(function () { navigate('prog|datos'); });
      await sleep(1600);
      const v = await page.evaluate(function () {
        var t = document.body.innerText || '';
        return { tarjeta: /Privacidad y tus datos/.test(t), btn: !!document.getElementById('rstMios'), fn: typeof window.borrarMisDatos === 'function' };
      });
      if (!v.tarjeta) throw new Error('sin tarjeta de privacidad');
      if (!v.btn) throw new Error('sin botón Borrar mis datos');
      if (!v.fn) throw new Error('falta borrarMisDatos()');
      const r = await page.evaluate(async function () {
        PROG.marcaDel = 1; await window.progresoSyncAhora();
        var est = window.__auth.estado();
        var antes = await AuthBackend.progresoGet(est.uid);
        await AuthBackend.progresoDel(est.uid);
        var despues = await AuthBackend.progresoGet(est.uid);
        return { antes: !!antes, despues: !!despues };
      });
      if (!r.antes) throw new Error('no había copia remota antes de borrar');
      if (r.despues) throw new Error('la copia remota no se borró');
    });
  }
});
