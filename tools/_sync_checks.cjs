// Comprobaciones de tools/test_sync.cjs
module.exports = async function (page, sleep, B) {
  await B('al abrir sesión se sube el progreso local (migración inicial)', async function () {
    await sleep(600);
    const v = await page.evaluate(async function () {
      var est = window.__auth.estado();
      var doc = await window.AuthBackend.progresoGet(est.uid);
      return { uid: est.uid, estado: (window.SyncEstado ? window.SyncEstado().estado : ''), doc: !!(doc && typeof doc.data === 'string') };
    });
    if (!v.uid) throw new Error('sin uid');
    if (!v.doc) throw new Error('no hay documento remoto');
    console.log('   estado:', v.estado);
  });

  await B('subir un cambio y bajarlo en «otro dispositivo» (local vacío)', async function () {
    const r = await page.evaluate(async function () {
      PROG.marcaSync = 'A'; save();
      await window.progresoSyncAhora();
      var est = window.__auth.estado();
      var doc1 = await window.AuthBackend.progresoGet(est.uid);
      PROG = {}; try { localStorage.removeItem('eunacom_web_v1'); } catch (e) { }
      if (window.progresoSyncApagar) window.progresoSyncApagar();
      await window.progresoSyncInit();
      return { estado: window.SyncEstado().estado, marca: PROG.marcaSync, tieneSync: !!(PROG._sync && PROG._sync.ts), docA: /marcaSync/.test(doc1.data || '') };
    });
    if (!r.docA) throw new Error('el documento remoto no tiene el cambio');
    if (r.marca !== 'A') throw new Error('no bajó la marca (marca=' + r.marca + ', estado=' + r.estado + ')');
    if (!r.tieneSync) throw new Error('no quedó _sync tras bajar');
  });

  await B('conflicto: gana la versión más reciente (local más nuevo → sube)', async function () {
    const r = await page.evaluate(async function () {
      PROG.marcaSync = 'B'; PROG._sync = { ts: Date.now() + 600000, deviceId: 'd2' }; save();
      var est = window.__auth.estado();
      await window.AuthBackend.progresoSet(est.uid, { v: 1, updatedAt: 1, deviceId: 'x', data: JSON.stringify({ marcaSync: 'R' }) });
      await window.progresoSyncInit();
      var doc = await window.AuthBackend.progresoGet(est.uid);
      return { marcaLocal: PROG.marcaSync, remoto: JSON.parse(doc.data).marcaSync };
    });
    if (r.marcaLocal !== 'B') throw new Error('local cambió: ' + r.marcaLocal);
    if (r.remoto !== 'B') throw new Error('el remoto no se actualizó: ' + r.remoto);
  });

  await B('tarjeta «Sincronización (Firestore)» en Mi progreso ▸ Respaldo', async function () {
    await page.evaluate(function () { navigate('prog|datos'); });
    await sleep(1500);
    const v = await page.evaluate(function () {
      var t = document.body.innerText || '';
      return { hay: /Sincronización \(Firestore\)/.test(t), btn: !!document.getElementById('syncNow') };
    });
    if (!v.hay) throw new Error('no aparece la tarjeta');
    if (!v.btn) throw new Error('sin botón Sincronizar ahora');
  });
};
