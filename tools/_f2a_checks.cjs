// Comprobaciones de tools/test_fase2a.cjs
module.exports = async function (page, sleep, B) {
  await page.evaluate(function () { return loadCuest(); });
  await page.evaluate(function () {
    var idx = cuestIdxMap();
    var ks = Object.keys(idx).filter(function (k) { var q = idx[k].q; return q && q.enunciado && q.correcta && (q.alternativas || []).length >= 2; }).slice(0, 4);
    window._qs = ks.map(function (k) { return idx[k].q; });
    var c = cuestProg();
    c.resp = {}; _qs.forEach(function (q) { c.resp[q.id] = { letra: q.alternativas[0].letra, ok: true }; });
    c.err = {}; c.notas = {};
    c.err[_qs[0].id] = { veces: 2, esp: _qs[0].especialidad }; c.notas[_qs[0].id] = 'Nota de prueba del error';
    c.err[_qs[1].id] = { veces: 1, esp: _qs[1].especialidad };
    c.hist = [{ id: 'hsim', cid: '@simulacro', nombre: 'Simulacro oficial EUNACOM', total: 180, ok: 120, pct: 67, aprobado: true, fecha: new Date().toISOString(), modo: 'simulacro', seg: 3600 }];
    save();
  });

  await B('Logros: pestaña con hitos y desbloqueados correctos', async function () {
    await page.evaluate(function () { navigate('prog|logros'); });
    await sleep(1600);
    const v = await page.evaluate(function () {
      var L = logrosLista(), ok = L.filter(function (x) { return x.ok; });
      var txt = document.body.innerText || '';
      return { total: L.length, okN: ok.length, okIds: ok.map(function (x) { return x.id; }), txt: /logros desbloqueados/.test(txt) && /Simulacro rendido/.test(txt), logrado: (txt.match(/logrado/g) || []).length };
    });
    if (v.total < 8) throw new Error('hitos: ' + v.total);
    ['p1', 'sim1', 'sim60'].forEach(function (id) { if (v.okIds.indexOf(id) < 0) throw new Error('debe estar desbloqueado: ' + id); });
    if (!v.txt) throw new Error('textos de logros ausentes');
    if (v.logrado < 3) throw new Error('insignias «logrado»: ' + v.logrado);
    console.log('   logros', v.okN + '/' + v.total);
  });

  await B('Inicio: tarjeta de Logros con contador X / Y', async function () {
    await page.evaluate(function () { navigate('home'); });
    await sleep(1200);
    const v = await page.evaluate(function () { var t = document.body.innerText || ''; return { logros: /Logros/.test(t) && /\d+ \/ \d+/.test(t) }; });
    if (!v.logros) throw new Error('no aparece la tarjeta de Logros en Inicio');
  });

  await B('Libro de errores: filtro en vivo y exportación PDF (HTML imprimible)', async function () {
    await page.evaluate(function () { navigate('prog|banco'); });
    await sleep(1500);
    const v0 = await page.evaluate(function () {
      return { q: !!document.getElementById('libroQ'), pdf: !!document.getElementById('libroPdf'), lista: libroErroresLista('').length, html: libroErroresHtml() };
    });
    if (!v0.q || !v0.pdf) throw new Error('faltan filtro o botón PDF');
    if (v0.lista !== 2) throw new Error('errores listados: ' + v0.lista);
    if (!/<h1>Libro de errores/.test(v0.html)) throw new Error('PDF sin título');
    if (!/Explicaci/.test(v0.html)) throw new Error('PDF sin explicación');
    if (!/Nota de prueba del error/.test(v0.html)) throw new Error('PDF sin nota personal');
    const palabra = await page.evaluate(function () {
      var a = norm(window._qs[0].enunciado), b = norm(window._qs[1] ? window._qs[1].enunciado : '');
      var w = a.split(/\s+/).filter(function (x) { return x.length >= 5 && b.indexOf(x) < 0; })[0];
      return w || String(window._qs[0].enunciado).slice(0, 24);
    });
    await page.click('#libroQ');
    await page.type('#libroQ', palabra);
    await sleep(900);
    const v1 = await page.evaluate(function (palabra) {
      var idx = cuestIdxMap();
      var ids = Object.keys(cuestProg().err);
      var dbg = ids.map(function (k) { var it = idx[k]; return it ? { k: k, en: norm(it.q.enunciado).slice(0, 40), idx: norm(it.q.enunciado).indexOf(norm(palabra)), tn: typeof norm } : { k: k, sinIdx: true }; });
      return { n: libroErroresLista(state.libroQ).length, total: libroErroresLista('').length, f: state.libroQ, directo: libroErroresLista(palabra).length, dbg: dbg };
    }, palabra);
    console.log('   debug filtro:', JSON.stringify(v1).slice(0, 420));
    if (v1.n < 1) throw new Error('el filtro no devolvió resultados');
    if (v1.total > 1 && v1.n >= v1.total) throw new Error('el filtro no acotó (' + v1.n + '/' + v1.total + ')');
    console.log('   filtro «' + palabra + '»:', v1.n + '/' + v1.total);
  });
};
