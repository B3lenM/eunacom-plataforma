// Comprobaciones de tools/test_amedida.cjs
module.exports = async function (page, sleep, B, esperar) {
  await B('pantalla: 7 áreas, cantidad, dificultad y modo', async function () {
    await page.evaluate(function () { navigate('amedida'); });
    await sleep(1600);
    const v = await page.evaluate(function () {
      return { areas: document.querySelectorAll('[data-am-area]').length, n: !!document.getElementById('amN'),
        dif: document.querySelectorAll('[data-am-dif]').length, modo: document.querySelectorAll('[data-am-modo]').length,
        go: !!document.getElementById('amGo'), titulo: (document.querySelector('.h2') || {}).innerText || '' };
    });
    if (v.areas !== 7) throw new Error('chips de área: ' + v.areas);
    if (!v.n || !v.go) throw new Error('faltan controles');
    if (v.dif !== 4) throw new Error('chips de dificultad: ' + v.dif);
    if (v.modo !== 2) throw new Error('chips de modo: ' + v.modo);
    if (!/Test a medida/.test(v.titulo)) throw new Error('título: ' + v.titulo);
  });

  await B('armar: solo Medicina Interna, 10 preguntas, todas del área y con clave', async function () {
    // desmarcar todas las áreas menos 'mi'
    await page.evaluate(function () {
      var ids = (simCfg().areas || []).map(function (a) { return a.id; }).filter(function (x) { return x !== 'mi'; });
      ids.forEach(function (id) {
        var b = document.querySelector('[data-am-area="' + id + '"]');
        if (b && b.classList.contains('on')) b.click();
      });
      var n10 = document.querySelector('[data-am-n="10"]'); if (n10) n10.click();
    });
    await sleep(500);
    const sel = await page.evaluate(function () { return amEstado().areas.slice(); });
    if (sel.length !== 1 || sel[0] !== 'mi') throw new Error('áreas seleccionadas: ' + JSON.stringify(sel));
    await page.click('#amGo');
    const ok = await esperar(function () { var r = (typeof cuestProg === 'function') && cuestProg().run; return !!(r && r.cid === '@amedida' && document.querySelector('.q-card')); }, 60000);
    if (!ok) throw new Error('no arrancó el test a medida');
    await sleep(600);
    const v = await page.evaluate(function () {
      var r = cuestProg().run, idx = cuestIdxMap(), areas = {}, sinClave = 0;
      r.orden.forEach(function (qid) { var it = idx[qid]; if (!it) return; var a = simAreaDe(it.q.especialidad || ''); areas[a ? a.id : '?'] = (areas[a ? a.id : '?'] || 0) + 1; if (!it.q.correcta) sinClave++; });
      return { n: r.orden.length, areas: areas, modo: r.modo, sinClave: sinClave, nombre: r.nombre };
    });
    if (v.n !== 10) throw new Error('preguntas: ' + v.n);
    if (!v.areas.mi || Object.keys(v.areas).length !== 1) throw new Error('áreas de las preguntas: ' + JSON.stringify(v.areas));
    if (v.sinClave) throw new Error('preguntas sin clave: ' + v.sinClave);
    if (v.modo !== 'estudio') throw new Error('modo: ' + v.modo);
    console.log('   10 preguntas · área', Object.keys(v.areas)[0]);
  });

  await B('responder + entregar: resultados con el nombre «Test a medida»', async function () {
    await page.keyboard.press('1');
    await sleep(500);
    const resp = await page.evaluate(function () { var r = cuestProg().run; return r.resp[r.orden[0]] && r.resp[r.orden[0]].letra; });
    if (!resp) throw new Error('no registró la respuesta con la tecla 1');
    await page.click('#cuestFin');
    await sleep(2200);
    const v = await page.evaluate(function () {
      var h = cuestProg().hist[0] || {};
      return { cid: h.cid, nombre: h.nombre, total: h.total, score: !!document.querySelector('.score-hero') };
    });
    if (v.cid !== '@amedida') throw new Error('hist.cid: ' + v.cid);
    if (!/Test a medida/.test(v.nombre || '')) throw new Error('nombre: ' + v.nombre);
    if (!v.score) throw new Error('sin pantalla de resultados');
  });

  await B('filtro de dificultad: sin preguntas v2 de esa dificultad → aviso claro', async function () {
    await page.evaluate(function () { navigate('amedida'); });
    await sleep(1500);
    await page.evaluate(function () { var b = document.querySelector('[data-am-dif="2"]'); if (b) b.click(); });
    await sleep(400);
    await page.click('#amGo');
    const ok = await esperar(function () { return /No hay preguntas con esos filtros/.test(document.body.innerText || ''); }, 30000);
    if (!ok) throw new Error('no mostró el aviso de sin preguntas');
  });
};
