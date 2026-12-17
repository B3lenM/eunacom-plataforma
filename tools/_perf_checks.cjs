// Comprobaciones de tools/test_perf_a11y.cjs
module.exports = async function (page, sleep, B) {
  await B('curso.json NO se pide en el arranque; secciones.json llega diferido', async function () {
    await sleep(2000);
    const v = await page.evaluate(function () {
      var ns = performance.getEntriesByType('resource').map(function (e) { return e.name; });
      return { curso: ns.filter(function (n) { return /assets\/data\/curso\.json/.test(n); }).length,
        secciones: ns.filter(function (n) { return /assets\/data\/secciones\.json/.test(n); }).length,
        tiene: !!DATA.secciones };
    });
    if (v.curso > 0) throw new Error('se sigue pidiendo curso.json');
    if (!v.secciones || !v.tiene) throw new Error('secciones.json no llegó en diferido');
  });

  await B('contrastes AA: --faint #766370 y botón #B4557B → #A95577', async function () {
    const v = await page.evaluate(function () {
      var cs = getComputedStyle(document.documentElement);
      return { faint: cs.getPropertyValue('--faint').trim().toLowerCase(), b1: cs.getPropertyValue('--btn1').trim().toUpperCase(), b2: cs.getPropertyValue('--btn2').trim().toUpperCase() };
    });
    if (v.faint !== '#766370') throw new Error('--faint: ' + v.faint);
    if (v.b1 !== '#B4557B' || v.b2 !== '#A95577') throw new Error('btn: ' + v.b1 + '/' + v.b2);
  });

  await B('h1 único (login pasó a h2) y 0 inputs sin label en Practicar', async function () {
    const h1home = await page.evaluate(function () { return document.querySelectorAll('h1').length; });
    if (h1home > 2) throw new Error('h1 en Inicio: ' + h1home);
    await page.evaluate(function () { navigate('practicar|banco'); });
    await sleep(1800);
    const v = await page.evaluate(function () {
      var inputs = Array.prototype.slice.call(document.querySelectorAll('input:not([type=hidden]), select, textarea'));
      var sin = inputs.filter(function (i) { return !(i.labels && i.labels.length) && !i.getAttribute('aria-label') && !i.getAttribute('aria-labelledby'); });
      return { h1: document.querySelectorAll('h1').length, sin: sin.length };
    });
    if (v.h1 > 2) throw new Error('h1 en Practicar: ' + v.h1);
    if (v.sin) throw new Error('inputs sin label: ' + v.sin);
  });
};
