// Comprobaciones de tools/test_srs.cjs
module.exports = async function (page, sleep, B) {
  await page.evaluate(function () {
    PROG.srs = {}; PROG.flashNuevas = []; save();
    var q1 = { id: 'tsrs-1', enunciado: 'Pregunta de repaso A', alternativas: [{ letra: 'a', texto: 'A' }, { letra: 'b', texto: 'B' }], correcta: 'a', explicacion: 'Explicación A', especialidad: 'cardio', tema: 'Tema A' };
    var q2 = { id: 'tsrs-2', enunciado: 'Pregunta de repaso B', alternativas: [{ letra: 'a', texto: 'A' }, { letra: 'b', texto: 'B' }], correcta: 'b', explicacion: 'Explicación B', especialidad: 'cardio', tema: 'Tema B' };
    srsRegistrar(q1, false, null);   // fallo → entra a la cola de hoy
    srsRegistrar(q2, false, null);
  });

  await B('fallos entran a la cola de repaso de hoy', async function () {
    const v = await page.evaluate(function () {
      var t = srsTodo();
      return { n: srsDue().length, q1: !!t['tsrs-1'], dueHoy: t['tsrs-1'].due <= Date.now() + 2000, motivo: t['tsrs-1'].motivo, lapses: t['tsrs-1'].lapses };
    });
    if (v.n !== 2) throw new Error('en cola: ' + v.n);
    if (!v.q1 || !v.dueHoy) throw new Error('la tarjeta no está para hoy');
    if (v.motivo !== 'fallo' || v.lapses !== 1) throw new Error('motivo/lapses: ' + v.motivo + '/' + v.lapses);
  });

  await B('«Repaso de hoy» muestra las tarjetas y contestar correcto la reprograma (SM-2: ivl 1 día)', async function () {
    await page.evaluate(function () { navigate('repaso|srs'); });
    await sleep(1600);
    const v0 = await page.evaluate(function () { return { cards: document.querySelectorAll('.srs-q').length, exp: !!document.getElementById('srsExport'), txt: document.body.innerText || '' }; });
    if (v0.cards !== 2) throw new Error('tarjetas en pantalla: ' + v0.cards);
    if (!v0.exp) throw new Error('sin botón de export');
    if (!/Repaso de hoy/.test(v0.txt)) throw new Error('sin título');
    await page.click('[data-srs-opt="tsrs-1|a"]');
    await sleep(600);
    const v = await page.evaluate(function () {
      var c = srsTodo()['tsrs-1'];
      return { ultimo: c.ultimo, n: c.n, ivl: c.ivl, futura: c.due > Date.now() + 80000000, due: srsDue().length, exp: !!document.querySelector('[data-srs-q="tsrs-1"] .q-exp') };
    });
    if (v.ultimo !== true) throw new Error('ultimo: ' + v.ultimo);
    if (v.ivl !== 1 || v.n !== 1) throw new Error('intervalo: ' + v.ivl + ' n=' + v.n);
    if (!v.futura) throw new Error('no se reprogramó a futuro');
    if (v.due !== 1) throw new Error('pendientes: ' + v.due);
    if (!v.exp) throw new Error('no se ve la explicación');
    console.log('   tras acertar: ivl', v.ivl, 'día · pendientes', v.due);
  });

  await B('marcar una pregunta la añade a la cola de repaso', async function () {
    const v = await page.evaluate(function () {
      srsAnadirMarca({ id: 'tsrs-3', enunciado: 'Pregunta marcada C', alternativas: [{ letra: 'a', texto: 'A' }], correcta: 'a', explicacion: 'x', tema: 'Tema C' });
      return { enCola: !!srsTodo()['tsrs-3'], motivo: srsTodo()['tsrs-3'].motivo, n: srsDue().length };
    });
    if (!v.enCola || v.motivo !== 'marcada') throw new Error('marca: ' + JSON.stringify(v));
    if (v.n !== 2) throw new Error('cola: ' + v.n);
  });

  await B('flashcards propias + export Anki CSV', async function () {
    const v = await page.evaluate(function () {
      srsFlashAdd('Frente de prueba', 'Reverso de prueba', 'tsrs-1');
      var csv = srsCSV();
      return { n: srsFlashTodo().length, csv: csv, lineas: csv.split('\n').length };
    });
    if (v.n !== 1) throw new Error('flashcards: ' + v.n);
    if (!/^"?front"?,/.test(v.csv.split('\n')[0]) && !/front/.test(v.csv.split('\n')[0])) throw new Error('cabecera CSV: ' + v.csv.slice(0, 40));
    if (!/Pregunta de repaso A/.test(v.csv)) throw new Error('CSV sin la pregunta del SRS');
    if (!/Frente de prueba/.test(v.csv)) throw new Error('CSV sin la flashcard propia');
    console.log('   CSV:', v.lineas, 'líneas');
  });

  await B('Inicio muestra «Repaso de hoy» con pendientes', async function () {
    await page.evaluate(function () { navigate('home'); });
    await sleep(1200);
    const v = await page.evaluate(function () {
      var t = document.body.innerText || '';
      return { hay: /Repaso de hoy/.test(t), pend: /pendiente/.test(t), srsN: srsDue().length };
    });
    if (!v.hay) throw new Error('no aparece la tarjeta en Inicio');
    if (v.srsN < 1) throw new Error('srsDue vacío');
  });
};
