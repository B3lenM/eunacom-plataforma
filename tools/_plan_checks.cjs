// Comprobaciones de tools/test_plan.cjs
module.exports = async function (page, sleep, B) {
  await page.evaluate(function () {
    var c = cuestProg();
    c.resp = {
      p1: { letra: 'a', ok: false, esp: 'cardio' }, p2: { letra: 'a', ok: false, esp: 'cardio' }, p3: { letra: 'a', ok: false, esp: 'cardio' },
      p4: { letra: 'a', ok: true, esp: 'pediatria' }, p5: { letra: 'a', ok: true, esp: 'pediatria' }, p6: { letra: 'a', ok: true, esp: 'pediatria' },
      p7: { letra: 'a', ok: true, esp: 'saludpublica' }, p8: { letra: 'a', ok: true, esp: 'saludpublica' }, p9: { letra: 'a', ok: true, esp: 'saludpublica' }
    };
    c.meta.diaria = 20; PROG.planCfg = { horasSemana: 7 }; save();
    return loadData('examen_config');
  });

  await B('prioridades: el área con peso alto y 0% (Medicina Interna) queda primera', async function () {
    const v = await page.evaluate(function () {
      var p = planPrioridades();
      return { primero: p[0].id, pctMI: p.filter(function (x) { return x.id === 'mi'; })[0].pct, libre: p.filter(function (x) { return x.pct === null; }).length };
    });
    if (v.primero !== 'mi') throw new Error('primera prioridad: ' + v.primero);
    if (v.pctMI !== 0) throw new Error('pct MI: ' + v.pctMI);
    if (!(v.libre >= 1)) throw new Error('áreas sin datos: ' + v.libre);
  });

  await B('plan de hoy: bloques que suman la meta diaria (20) y 7 días en la semana', async function () {
    await page.evaluate(function () { navigate('prog|plan'); });
    await sleep(1600);
    const v = await page.evaluate(function () {
      var p = planSemana();
      var suma = p.bloques.reduce(function (n, b) { return n + b.piso; }, 0);
      var txt = document.body.innerText || '';
      return { meta: p.meta, suma: suma, n: p.bloques.length, inp: !!document.getElementById('planMeta'), horas: !!document.getElementById('planHoras'),
        planHoy: /Plan de hoy/.test(txt), semana: /Tu semana/.test(txt), filas: document.querySelectorAll('.area-row').length };
    });
    if (v.meta !== 20 || v.suma !== 20) throw new Error('meta/suma: ' + v.meta + '/' + v.suma);
    if (!v.n) throw new Error('sin bloques');
    if (!v.inp || !v.horas) throw new Error('faltan inputs de ajuste');
    if (!v.planHoy || !v.semana) throw new Error('faltan secciones del plan');
    console.log('   bloques:', v.n, '· filas:', v.filas);
  });

  await B('ajustes: cambiar meta a 30 y horas a 10 y recalcular', async function () {
    await page.evaluate(function () {
      document.getElementById('planMeta').value = 30;
      document.getElementById('planHoras').value = 10;
      document.getElementById('planGo').click();
    });
    await sleep(1200);
    const v = await page.evaluate(function () {
      var p = planSemana();
      return { meta: cuestProg().meta.diaria, suma: p.bloques.reduce(function (n, b) { return n + b.piso; }, 0), horas: PROG.planCfg.horasSemana };
    });
    if (v.meta !== 30) throw new Error('meta guardada: ' + v.meta);
    if (v.suma !== 30) throw new Error('suma bloques: ' + v.suma);
    if (v.horas !== 10) throw new Error('horas: ' + v.horas);
  });

  await B('Inicio: panel «¿Qué hago hoy?» con acciones', async function () {
    await page.evaluate(function () { navigate('home'); });
    await sleep(1200);
    const v = await page.evaluate(function () {
      var t = document.body.innerText || '';
      return { panel: !!document.querySelector('.home-hoy'), titulo: /¿Qué hago hoy\?/.test(t), items: document.querySelectorAll('.home-hoy .area-row').length, ir: document.querySelectorAll('.home-hoy [data-nav]').length };
    });
    if (!v.panel || !v.titulo) throw new Error('sin panel «¿Qué hago hoy?»');
    if (v.items < 2) throw new Error('ítems: ' + v.items);
    if (!v.ir) throw new Error('sin botones de acción');
  });
};
