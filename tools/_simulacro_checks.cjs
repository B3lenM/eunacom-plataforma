// Comprobaciones del simulacro (separadas para respetar el límite del editor)
module.exports = async function (page, sleep, B, esperar, loginDemo, codigo, errors, done) {
  await B('página del simulacro: 7 áreas con pesos oficiales y cuotas (180)', async function () {
    await page.evaluate(function () { navigate('simulacro'); });
    await sleep(1800);
    const v = await page.evaluate(function () {
      var cu = simCuotas(180);
      return { titulo: (document.querySelector('.h2') || {}).innerText || '',
        filas: document.querySelectorAll('.area-row').length, cuotas: cu,
        suma: Object.keys(cu).reduce(function (n, k) { return n + cu[k]; }, 0) };
    });
    if (!/Simulacro oficial/.test(v.titulo)) throw new Error('título: ' + v.titulo);
    if (v.filas !== 7) throw new Error('áreas: ' + v.filas);
    if (v.suma !== 180) throw new Error('suma de cuotas: ' + v.suma);
    if (v.cuotas.mi !== 67) throw new Error('cuota MI: ' + v.cuotas.mi);
    console.log('   cuotas:', JSON.stringify(v.cuotas));
  });

  await B('armar y comenzar: 180 preguntas, 2 bloques de 90, cronómetro 1h45, reparto por área', async function () {
    await page.click('[data-sim-iniciar]');
    const ok = await esperar(function () { var r = (typeof cuestProg === 'function') && cuestProg().run; return !!(r && r.cid === '@simulacro' && document.querySelector('.q-card')); }, 45000);
    if (!ok) throw new Error('no arrancó el simulacro a tiempo');
    await sleep(900);
    const v = await page.evaluate(function () {
      var r = cuestProg().run, cu = simCuotas(180), idx = cuestIdxMap(), real = {};
      r.orden.forEach(function (qid) { var it = idx[qid]; if (!it) return; var a = simAreaDe(it.q.especialidad) || { id: 'otro' }; real[a.id] = (real[a.id] || 0) + 1; });
      return { n: r.orden.length, bloques: r.bloques, porBloque: r.porBloque, limite: r.limite, modo: r.modo,
        real: real, cuotas: cu, bar: ((document.querySelector('.runbar') || {}).innerText || '').replace(/\s+/g, ' '),
        mapa: document.querySelectorAll('.qmap button').length };
    });
    if (v.n !== 180) throw new Error('preguntas: ' + v.n);
    if (v.bloques !== 2 || v.porBloque !== 90) throw new Error('bloques: ' + v.bloques + '/' + v.porBloque);
    if (v.limite !== 105 * 60) throw new Error('límite: ' + v.limite);
    if (v.modo !== 'simulacro') throw new Error('modo: ' + v.modo);
    if (!/Bloque 1\/2/.test(v.bar)) throw new Error('runbar: ' + v.bar);
    if (v.mapa !== 180) throw new Error('mapa: ' + v.mapa);
    Object.keys(v.cuotas).forEach(function (k) { if ((v.real[k] || 0) !== v.cuotas[k]) throw new Error('cuota ' + k + ': ' + (v.real[k] || 0) + ' vs ' + v.cuotas[k]); });
    console.log('   reparto real:', JSON.stringify(v.real));
  });

  await B('responder avanza y al terminar el bloque 1 aparece la pausa', async function () {
    await page.click('[data-opt]');
    await sleep(700);
    const i1 = await page.evaluate(function () { return cuestProg().run.idx; });
    if (i1 !== 1) throw new Error('tras responder debería avanzar a 1, va en ' + i1);
    await page.evaluate(function () { cuestProg().run.idx = 89; save(); renderCuestRun(); });
    await sleep(600);
    await page.click('#qNext');
    await sleep(1000);
    const v = await page.evaluate(function () {
      var r = cuestProg().run;
      var hr = document.querySelector('.reto-hero h1');
      var cont = document.getElementById('content');
      return { pausa: r.enPausa, idx: r.idx, bloque: r.bloque,
        hero: hr ? (hr.innerText || hr.textContent || '') : '',
        btn: !!document.querySelector('[data-sim-bloque]'),
        html: (cont && cont.innerHTML || '').replace(/\s+/g, ' ').slice(0, 220) };
    });
    if (!v.pausa) throw new Error('no entró en pausa');
    if (!/Bloque 1 de 2/.test(v.hero)) throw new Error('pantalla de pausa: [' + v.hero + '] · idx ' + v.idx + ' · btn ' + v.btn + ' · ' + v.html);
    if (!v.btn) throw new Error('sin botón de bloque 2');
  });

  await B('bloque 2: empieza en la pregunta 91 con cronómetro nuevo', async function () {
    await page.click('[data-sim-bloque]');
    await sleep(1000);
    const v = await page.evaluate(function () {
      var r = cuestProg().run;
      return { bloque: r.bloque, idx: r.idx, enPausa: !!r.enPausa, iniCerca: Date.now() - r.ini < 5000,
        bar: ((document.querySelector('.runbar') || {}).innerText || '').replace(/\s+/g, ' ') };
    });
    if (v.bloque !== 1 || v.idx !== 90) throw new Error('bloque/idx: ' + v.bloque + '/' + v.idx);
    if (v.enPausa) throw new Error('sigue en pausa');
    if (!v.iniCerca) throw new Error('el cronómetro no se reinició');
    if (!/Bloque 2\/2/.test(v.bar)) throw new Error('runbar: ' + v.bar);
  });

  await B('sobrevive a recargar la pestaña (rehidrata packs, bloque, pregunta y cronómetro)', async function () {
    await page.reload({ waitUntil: 'networkidle2', timeout: 60000 });
    await sleep(3400);
    const gate = await page.evaluate(function () { var g = document.getElementById('authGate'); return !!(g && !g.hidden); });
    if (gate) await loginDemo(codigo);
    await page.evaluate(function () { navigate('run'); });
    const ok = await esperar(function () { return !!document.querySelector('.q-card'); }, 40000);
    if (!ok) throw new Error('no se rehidrató el simulacro tras recargar');
    await sleep(600);
    const v = await page.evaluate(function () {
      var r = cuestProg().run;
      var left = r.limite - Math.floor((Date.now() - r.ini) / 1000);
      return { bloque: r.bloque, idx: r.idx, left: left, n: r.orden.length };
    });
    if (v.bloque !== 1 || v.idx !== 90) throw new Error('tras recargar bloque/idx: ' + v.bloque + '/' + v.idx);
    if (v.n !== 180) throw new Error('orden: ' + v.n);
    if (v.left > 105 * 60 || v.left < 104 * 60) throw new Error('el cronómetro no continúa donde iba: ' + v.left);
    console.log('   tras recargar: bloque', v.bloque, '· pregunta', v.idx + 1, '· quedan', v.left, 's');
  });

  await B('entregar: resultados con puntaje y rendimiento por área frente a los pesos', async function () {
    await page.click('#cuestFin');
    await sleep(2500);
    const v = await page.evaluate(function () {
      var h = cuestProg().hist[0] || {};
      var txt = document.body.innerText || '';
      var filas = Array.from(document.querySelectorAll('.area-row')).slice(0, 7).map(function (r) { return (r.innerText || '').replace(/\s+/g, ' ').trim(); });
      return { cid: h.cid, total: h.total, modo: h.modo, score: !!document.querySelector('.score-hero'),
        conArea: /Rendimiento por área oficial/.test(txt), conCorte: /corte de aprobación/.test(txt),
        filas: filas.length, filasTxt: filas.slice(0, 2), tabla: document.querySelectorAll('.hist-table tbody tr').length };
    });
    if (v.cid !== '@simulacro') throw new Error('hist cid: ' + v.cid);
    if (v.total !== 180) throw new Error('total: ' + v.total);
    if (!v.score) throw new Error('sin score-hero');
    if (!v.conArea) throw new Error('faltó el bloque por área');
    if (!v.conCorte) throw new Error('faltó la línea de corte');
    if (v.filas < 7) throw new Error('filas de área: ' + v.filas);
    if (v.tabla !== 180) throw new Error('revisión: ' + v.tabla + ' filas (esperado 180)');
    console.log('   resultado:', v.total, 'preguntas ·', v.filas, 'áreas ·', v.tabla, 'filas de revisión');
    console.log('   ejemplo:', v.filasTxt[0]);
  });

  done();
};

