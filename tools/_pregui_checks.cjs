// Comprobaciones de tools/test_pregunta_ui.cjs
module.exports = async function (page, sleep, B) {
  await B('teclas 1–5 responden (2 → alternativa B)', async function () {
    const v0 = await page.evaluate(function () { return !!document.querySelector('.q-card'); });
    if (!v0) throw new Error('no se abrió el runner');
    await page.keyboard.press('2');
    await sleep(500);
    const r = await page.evaluate(function () {
      var r = cuestProg().run, vals = Object.keys(r.resp).map(function (k) { return r.resp[k].letra; });
      return vals[0] || '';
    });
    if (r !== 'b') throw new Error('respuesta guardada: ' + r);
  });

  await B('botón «Reportar error» guarda la cola de reportes', async function () {
    await page.evaluate(function () { window.prompt = function () { return 'Errata de prueba: revisar opción B'; }; });
    await page.click('#qReport');
    await sleep(400);
    const v = await page.evaluate(function () {
      var c = cuestProg();
      return { n: (c.reportes || []).length, txt: (c.reportes || [])[0] && c.reportes[0].texto,
        btn: (document.getElementById('qReport') || {}).textContent || '' };
    });
    if (v.n !== 1) throw new Error('reportes: ' + v.n);
    if (!/Errata de prueba/.test(v.txt)) throw new Error('texto: ' + v.txt);
    if (!/Reportada/.test(v.btn)) throw new Error('botón: ' + v.btn);
  });

  await B('zoom de imagen: abre el visor, amplía y cierra con Esc', async function () {
    await page.evaluate(function () {
      var st = document.getElementById('qStem');
      var img = document.createElement('img');
      img.setAttribute('data-zoom', ''); img.src = 'assets/img/logo-mark.svg'; img.alt = 'Imagen de prueba';
      st.appendChild(img);
    });
    await sleep(300);
    await page.click('#qStem img');
    await sleep(500);
    let v = await page.evaluate(function () { return { ov: !!document.getElementById('zoomOverlay'), pct: ((document.querySelector('[data-zoom-pct]') || {}).textContent || '') }; });
    if (!v.ov) throw new Error('no se abrió el visor de zoom');
    await page.click('[data-zoom-in]');
    await sleep(250);
    v = await page.evaluate(function () { return { pct: (document.querySelector('[data-zoom-pct]') || {}).textContent || '', tf: (document.querySelector('.zoom-img') || {}).style.transform || '' }; });
    if (v.pct !== '125%' || !/scale\(1\.25\)/.test(v.tf)) throw new Error('zoom: ' + JSON.stringify(v));
    await page.keyboard.press('Escape');
    await sleep(300);
    const cerrado = await page.evaluate(function () { return !document.getElementById('zoomOverlay'); });
    if (!cerrado) throw new Error('Esc no cerró el visor');
  });

  await B('modo oscuro: botón de la barra, tokens oscuros y persistencia', async function () {
    await page.click('#themeToggle');
    await sleep(300);
    const v = await page.evaluate(function () {
      var cs = getComputedStyle(document.documentElement);
      var ui = JSON.parse(localStorage.getItem('eunacom_ui') || '{}');
      return { theme: document.documentElement.getAttribute('data-theme'), bg: cs.getPropertyValue('--bg').trim(), ui: ui.theme };
    });
    if (v.theme !== 'dark') throw new Error('data-theme: ' + v.theme);
    if (v.bg.toLowerCase() !== '#191118') throw new Error('--bg: ' + v.bg);
    if (v.ui !== 'dark') throw new Error('no persistió: ' + v.ui);
    await page.click('#themeToggle');
    await sleep(200);
  });

  await B('tamaño de letra: ciclo 100% → 115% y aplica al enunciado', async function () {
    await page.click('#fontToggle');
    await sleep(300);
    const v = await page.evaluate(function () {
      var cs = getComputedStyle(document.querySelector('.q-stem'));
      return { fs: cs.fontSize, ui: (JSON.parse(localStorage.getItem('eunacom_ui') || '{}')).fontSize };
    });
    if (v.fs !== '18.4px') throw new Error('font-size enunciado: ' + v.fs);
    if (v.ui !== 1) throw new Error('pref fontSize: ' + v.ui);
  });
};
