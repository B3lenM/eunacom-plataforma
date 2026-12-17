// Test E2E · Fase 2b: PWA (manifest, service worker, aviso offline) · «Ver resumen del tema» · botón IA
require('./_e2e.cjs')({
  port: 8930, email: 'qa.f2b@eunacom.cl',
  checks: async function (page, sleep, B) {
    await B('PWA: manifest enlazado (2 iconos) y sw.js disponible', async function () {
      const v = await page.evaluate(async function () {
        var link = document.querySelector('link[rel="manifest"]');
        var m = link ? await fetch(link.href).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }) : null;
        var sw = await fetch('sw.js').then(function (r) { return r.status; }).catch(function () { return 0; });
        return { link: !!link, nombre: m && m.short_name, iconos: m && (m.icons || []).length, display: m && m.display, sw: sw };
      });
      if (!v.link) throw new Error('sin <link rel="manifest">');
      if (v.nombre !== 'EUNACOM') throw new Error('short_name: ' + v.nombre);
      if (v.iconos !== 2) throw new Error('iconos: ' + v.iconos);
      if (v.display !== 'standalone') throw new Error('display: ' + v.display);
      if (v.sw !== 200) throw new Error('sw.js HTTP ' + v.sw);
    });

    await B('service worker registrado por la página', async function () {
      const v = await page.evaluate(async function () {
        if (!('serviceWorker' in navigator)) return { sup: false };
        for (var i = 0; i < 25; i++) {
          var r = await navigator.serviceWorker.getRegistration();
          if (r) return { sup: true, reg: true, scope: r.scope };
          await new Promise(function (x) { setTimeout(x, 300); });
        }
        return { sup: true, reg: false };
      });
      if (!v.sup) throw new Error('navegador sin serviceWorker (no aplica)');
      if (!v.reg) throw new Error('service worker no registrado');
    });

    await B('aviso sin conexión / reconexión', async function () {
      await page.evaluate(function () { window.dispatchEvent(new Event('offline')); });
      await sleep(400);
      const off = await page.evaluate(function () { var b = document.getElementById('pwaBar'); return { hay: !!b, txt: b ? b.textContent : '', hidden: b ? b.hidden : true }; });
      if (!off.hay || off.hidden) throw new Error('no apareció la barra offline');
      if (!/Sin conexión/.test(off.txt)) throw new Error('texto offline: ' + off.txt);
      await page.evaluate(function () { window.dispatchEvent(new Event('online')); });
      await sleep(400);
      const on = await page.evaluate(function () { var b = document.getElementById('pwaBar'); return { txt: b ? b.textContent : '', cls: b ? b.className : '' }; });
      if (!/Conexión restablecida/.test(on.txt)) throw new Error('texto online: ' + on.txt);
    });

    await B('«Ver resumen del tema» desde la explicación (pregunta de práctica)', async function () {
      await page.evaluate(function () { return loadSecciones(); });
      const rt = await page.evaluate(function () { return rutaTemaPorId('t-diabetes-3'); });
      if (rt.indexOf('tema|') !== 0) throw new Error('rutaTemaPorId: ' + rt);
      await page.evaluate(function () { navigate('cuestcfg|@tema-t-diabetes-3|estudio|todas'); });
      await sleep(2500);
      const go = await page.evaluate(function () { return !!document.getElementById('cfgGo'); });
      if (!go) throw new Error('no abrió la configuración del tema');
      await page.click('#cfgGo');
      await sleep(1500);
      await page.click('[data-opt]');
      await sleep(900);
      const v = await page.evaluate(function () {
        var b = Array.from(document.querySelectorAll('button[data-nav^="tema|"]')).filter(function (x) { return /Ver resumen/.test(x.innerText); })[0];
        return { resumen: b ? b.getAttribute('data-nav') : '', ia: !!document.querySelector('[data-ia]'), box: !!document.getElementById('iaBox') };
      });
      if (!v.resumen) throw new Error('sin botón «Ver resumen del tema»');
      if (!v.ia || !v.box) throw new Error('faltan botón IA o su contenedor');
      console.log('   resumen →', v.resumen);
    });

    await B('Plan: botón para activar recordatorios de repaso', async function () {
      await page.evaluate(function () { navigate('prog|plan'); });
      await sleep(1500);
      const v = await page.evaluate(function () { return !!document.getElementById('pwaNotif'); });
      if (!v) throw new Error('sin botón #pwaNotif en Plan');
    });
  }
});
