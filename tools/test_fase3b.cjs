// Test E2E · Fase 3b: CRUD del banco importado en el panel (override de estadoRevision) + resumen de actividad
require('./_e2e.cjs')({
  port: 8933, email: 'qa.f3b@eunacom.cl',
  checks: async function (page, sleep, B) {
    await B('panel admin: resumen de actividad (solicitudes · usuarios · reportes)', async function () {
      await page.evaluate(function () { window.abrirPanelAccesos(); });
      await sleep(1200);
      const v = await page.evaluate(function () { return ((document.getElementById('apSum') || {}).textContent || ''); });
      if (!/solicitud/.test(v) || !/usuario\(s\) activo/.test(v) || !/reporte\(s\)/.test(v)) throw new Error('resumen: ' + v);
      console.log('   resumen:', v.slice(0, 90));
    });

    await B('pestaña Banco: aprobar una pregunta importada guarda el estado (override)', async function () {
      await page.evaluate(function () {
        DATA.banco_importado = { v: 2, preguntas: [
          { id: 'imp-e2e-1', enunciado: 'Pregunta importada de prueba E2E (no clínica)', alternativas: [{ letra: 'a', texto: 'A' }, { letra: 'b', texto: 'B' }], correcta: 'a', explicacion: 'x', estadoRevision: 'borrador', area: 'mi', dificultad: 2, referencia: { fuente: 'Doc prueba', anio: 2024 } }
        ] };
      });
      await page.click('#apTabBan');
      await sleep(1200);
      const v0 = await page.evaluate(function () {
        var t = (document.getElementById('apBody') || {}).innerText || '';
        return { txt: t, ok: !!document.querySelector('[data-ap-bok="imp-e2e-1"]'), no: !!document.querySelector('[data-ap-bno="imp-e2e-1"]') };
      });
      if (!/Pregunta importada de prueba E2E/.test(v0.txt)) throw new Error('no aparece la pregunta importada');
      if (!/borrador/.test(v0.txt)) throw new Error('sin badge borrador');
      if (!v0.ok || !v0.no) throw new Error('faltan botones Aprobar/Rechazar');
      await page.click('[data-ap-bok="imp-e2e-1"]');
      await sleep(1500);
      const v1 = await page.evaluate(async function () {
        var e = await AuthBackend.bancoEstados();
        return { estado: e['imp-e2e-1'] && e['imp-e2e-1'].estado, txt: ((document.getElementById('apBody') || {}).innerText || '') };
      });
      if (v1.estado !== 'aprobada') throw new Error('override guardado: ' + JSON.stringify(v1.estado));
      if (!/1 aprobada\(s\)/.test(v1.txt)) throw new Error('el contador no se actualizó: ' + v1.txt.slice(0, 80));
    });

    await B('loadCuest respeta el override: la pregunta aprobada entra al catálogo', async function () {
      const v = await page.evaluate(async function () {
        DATA.cuestionarios = null; DATA.cuestQidx = null; DATA.cuestBloques = null;
        await loadCuest();
        var c = cuestLista().filter(function (x) { return x.id === 'banco-importado'; })[0];
        return { hay: !!c, n: c ? c.preguntas.length : 0, id: c && c.preguntas[0] && c.preguntas[0].id };
      });
      if (!v.hay || v.n !== 1) throw new Error('catálogo importado: ' + JSON.stringify(v));
      if (v.id !== 'imp-e2e-1') throw new Error('id: ' + v.id);
      await page.evaluate(function () { document.getElementById('apCerrar').click(); });
    });
  }
});
