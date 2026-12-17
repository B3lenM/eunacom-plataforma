// Comprobaciones de tools/test_analitica.cjs
module.exports = async function (page, sleep, B) {
  await page.evaluate(function () {
    var c = cuestProg();
    c.resp = {
      qa: { letra: 'a', ok: true, esp: 'cardio', tema: 'Tema A', conf: 'seguro', ms: 2000, t: Date.now() },
      qb: { letra: 'b', ok: true, esp: 'cardio', tema: 'Tema B', conf: 'seguro', ms: 4000, t: Date.now() },
      qc: { letra: 'c', ok: true, esp: 'pediatria', tema: 'Tema B', conf: 'dudo', ms: 6000, t: Date.now() },
      qd: { letra: 'd', ok: false, esp: 'cardio', tema: 'Tema A', conf: 'seguro', ms: 8000, t: Date.now() }
    };
    c.hist = []; save();
  });

  await B('pestaña Analítica: estimador 75% ± margen, tiempo medio 5.0 s y cobertura', async function () {
    await page.evaluate(function () { navigate('prog|analitica'); });
    await sleep(1800);
    const v = await page.evaluate(function () {
      var est = progEstimador(), ex = progAggExt(), cob = progCobertura();
      var txt = document.body.innerText || '';
      return { pct: est && est.pct, margen: est && est.margen, n: est && est.n, msProm: ex.msProm,
        cobN: cob.respondidas, cobTotal: cob.total, chip: !!document.querySelector('[data-ptab="analitica"]'),
        texto: /estimación orientativa/.test(txt) && /Estimador de puntaje/.test(txt) && /orientativo/.test(txt) };
    });
    if (v.pct !== 75) throw new Error('estimador pct: ' + v.pct);
    if (!(v.margen > 0)) throw new Error('margen: ' + v.margen);
    if (v.msProm !== 5000) throw new Error('tiempo medio: ' + v.msProm);
    if (v.cobN !== 4 || !(v.cobTotal > 0)) throw new Error('cobertura: ' + v.cobN + '/' + v.cobTotal);
    if (!v.chip) throw new Error('sin chip de pestaña');
    if (!v.texto) throw new Error('faltan rótulos de orientativo');
    console.log('   estimador', v.pct + '% ±' + v.margen, '· tiempo', v.msProm, 'ms · cobertura', v.cobN + '/' + v.cobTotal);
  });

  await B('calibración de confianza: acertó seguro 2, acertó dudando 1, falló seguro 1', async function () {
    const v = await page.evaluate(function () {
      var cf = progAggExt().conf;
      var txt = document.body.innerText || '';
      return { cf: cf, enDom: /Acertó seguro/.test(txt) && /Falló seguro/.test(txt) };
    });
    const c = v.cf;
    if (c.seguroOk !== 2 || c.dudoOk !== 1 || c.seguroMal !== 1 || c.dudoMal !== 0) throw new Error('conf: ' + JSON.stringify(c));
    if (!v.enDom) throw new Error('no se muestran las filas de calibración');
  });

  await B('mapa de calor: Tema A (50%) antes que Tema B (100%)', async function () {
    const v = await page.evaluate(function () {
      var ex = progAggExt();
      return ex.subareas.map(function (a) { return a.nombre + ':' + a.pct; });
    });
    if (v[0] !== 'Tema A:50' || v[1] !== 'Tema B:100') throw new Error('orden: ' + v.join(' | '));
  });
};
