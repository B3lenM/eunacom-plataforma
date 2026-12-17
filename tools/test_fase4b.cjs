// Test E2E · Fase 4b: actividad por usuaria (resumenes/{uid}) visible en el panel
require('./_e2e.cjs')({
  port: 8935, email: 'qa.f4b@eunacom.cl',
  checks: async function (page, sleep, B) {
    await B('resumenSet / resumenesList / resumenSubir disponibles', async function () {
      const v = await page.evaluate(async function () {
        await AuthBackend.resumenSet('u-qa-1', { respondidas: 42, ok: 30, pct: 71, ultima: Date.now(), email: 'alumna.qa@eunacom.cl' });
        var l = await AuthBackend.resumenesList();
        var r = l.filter(function (x) { return x.uid === 'u-qa-1'; })[0] || {};
        return { n: l.length, r: r, sub: typeof window.resumenSubir, auto: l.length > 1 };
      });
      if (v.n < 1) throw new Error('resumenes: ' + v.n);
      if (v.r.respondidas !== 42 || v.r.ok !== 30 || v.r.pct !== 71) throw new Error('datos: ' + JSON.stringify(v.r));
      if (v.sub !== 'function') throw new Error('resumenSubir no existe');
    });

    await B('panel ▸ pestaña Actividad muestra la fila con avance y «hace …»', async function () {
      await page.evaluate(function () { window.abrirPanelAccesos(); });
      await sleep(1200);
      await page.click('#apTabUso');
      await sleep(1200);
      const v = await page.evaluate(function () {
        var b = document.getElementById('apBody');
        return { txt: (b || {}).innerText || '', on: (document.getElementById('apTabUso') || {}).className || '' };
      });
      if (!/alumna\.qa@eunacom\.cl/.test(v.txt)) throw new Error('sin email: ' + v.txt.slice(0, 80));
      if (!/42 respondida\(s\)/.test(v.txt)) throw new Error('sin respondidas: ' + v.txt.slice(0, 120));
      if (!/71%/.test(v.txt) || !/30 correcta\(s\)/.test(v.txt)) throw new Error('sin pct/ok: ' + v.txt.slice(0, 120));
      if (!/hace \d+ (min|h)/.test(v.txt)) throw new Error('sin «hace …»: ' + v.txt.slice(0, 120));
      if (!/ on/.test(v.on)) throw new Error('pestaña no marcada: ' + v.on);
      await page.evaluate(function () { document.getElementById('apCerrar').click(); });
    });
  }
});
