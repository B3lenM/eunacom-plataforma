// Test E2E · Fase 4a: casos clínicos seriados (viñeta compartida por varias preguntas)
require('./_e2e.cjs')({
  port: 8934, email: 'qa.f4a@eunacom.cl',
  checks: async function (page, sleep, B) {
    const VIN = 'Mujer de 34 años, dolor abdominal de 12 h, fiebre 38.5 °C, leucocitos 15.000/mm³.';
    await B('importador/loadCuest conservan caso y serie en las preguntas importadas', async function () {
      const v = await page.evaluate(async function (VIN) {
        DATA.banco_importado = { v: 2, preguntas: [
          { id: 'imp-caso-1', enunciado: '¿Cuál es el diagnóstico más probable?', alternativas: [{ letra: 'a', texto: 'Apendicitis aguda' }, { letra: 'b', texto: 'B' }], correcta: 'a', explicacion: 'x', estadoRevision: 'aprobada', area: 'cir', dificultad: 2, referencia: { fuente: 'Doc', anio: 2024 }, caso: { id: 'caso-1', titulo: 'Abdomen agudo', vineta: VIN }, serie: 1 },
          { id: 'imp-caso-2', enunciado: '¿Cuál es el siguiente paso?', alternativas: [{ letra: 'a', texto: 'A' }, { letra: 'b', texto: 'B' }], correcta: 'a', explicacion: 'x', estadoRevision: 'aprobada', area: 'cir', dificultad: 2, referencia: { fuente: 'Doc', anio: 2024 }, caso: { id: 'caso-1', titulo: 'Abdomen agudo', vineta: VIN }, serie: 2 }
        ] };
        DATA.cuestionarios = null; DATA.cuestQidx = null; DATA.cuestBloques = null;
        await loadCuest();
        var c = cuestLista().filter(function (x) { return x.id === 'banco-importado'; })[0];
        return { n: c ? c.preguntas.length : 0, caso: c && c.preguntas[0].caso && c.preguntas[0].caso.id, serie: c && c.preguntas[1].serie };
      }, VIN);
      if (v.n !== 2) throw new Error('preguntas en catálogo: ' + v.n);
      if (v.caso !== 'caso-1' || v.serie !== 2) throw new Error('caso/serie: ' + JSON.stringify(v));
    });

    await B('runner (estudio/simulacro): viñeta colapsable sobre el enunciado', async function () {
      await page.evaluate(function () {
        cuestIniciar({ cid: 'banco-importado', modo: 'estudio', alcance: 'todas', n: 1, aleat: false, aleatAlts: false, tiempo: 0, origenFiltro: 'todas' });
      });
      await sleep(1600);
      const v = await page.evaluate(function () {
        var d = document.querySelector('.q-card details.pi-caso');
        return { hay: !!d, open: d ? d.hasAttribute('open') : false, txt: d ? d.innerText : '', sum: d ? d.querySelector('summary').innerText : '' };
      });
      if (!v.hay) throw new Error('no hay viñeta .pi-caso en la pregunta');
      if (!v.open) throw new Error('el details no está abierto por defecto');
      if (!/Caso clínico/.test(v.sum) || !/Abdomen agudo/.test(v.sum)) throw new Error('summary: ' + v.sum);
      if (!/leucocitos 15\.000/.test(v.txt)) throw new Error('viñeta: ' + v.txt.slice(0, 80));
      await page.click('.q-card details.pi-caso summary');
      await sleep(250);
      const cerrado = await page.evaluate(function () { return !document.querySelector('.q-card details.pi-caso').hasAttribute('open'); });
      if (!cerrado) throw new Error('el summary no colapsa la viñeta');
    });

    await B('práctica inline: la viñeta aparece también en piPregunta', async function () {
      const v = await page.evaluate(function () {
        var q = { id: 'x', enunciado: 'Enunciado de prueba largo', alternativas: [{ letra: 'a', texto: 'A' }], origen: 'práctica',
          caso: { id: 'caso-1', titulo: 'Abdomen agudo', vineta: 'Mujer de 34 años con dolor abdominal y fiebre.' } };
        var h = piPregunta(q, 0, 'estudio');
        return { hay: /<details class="pi-caso"/.test(h), txt: /dolor abdominal y fiebre/.test(h) };
      });
      if (!v.hay || !v.txt) throw new Error('piPregunta sin viñeta: ' + JSON.stringify(v));
    });
  }
});
