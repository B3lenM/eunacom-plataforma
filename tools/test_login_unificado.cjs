// Test E2E · login unificado: la administradora entra por el MISMO formulario que las alumnas
// (correo de administradora + contraseña de Firebase); un correo normal sigue usando el código.
require('./_e2e.cjs')({
  port: 8937, email: 'qa.login@eunacom.cl',
  extraConfig: "window.ADMIN_PASS_HASH='';",   // en demo, permite probar el login admin sin conocer la clave
  checks: async function (page, sleep, B) {
    await B('la puerta NO tiene bloque separado «Acceso administrador»', async function () {
      await page.evaluate(function () { window.__auth.cerrarSesion(false); });
      await sleep(1400);
      const v = await page.evaluate(function () {
        return {
          details: !!document.querySelector('.ag-admin'),
          form: !!document.getElementById('agFormAdmin'),
          mail: !!document.getElementById('agEmailAdmin'),
          pass: !!document.getElementById('agPassAdmin'),
          gate: !document.getElementById('authGate').hidden,
          login: !document.getElementById('agLogin').hidden,
        };
      });
      if (v.details || v.form || v.mail || v.pass) throw new Error('sigue el bloque admin: ' + JSON.stringify(v));
      if (!v.gate || !v.login) throw new Error('la puerta no muestra el login: ' + JSON.stringify(v));
    });

    await B('la administradora entra por el formulario común (correo + contraseña)', async function () {
      const adminEmail = await page.evaluate(function () { return window.ADMIN_EMAIL; });
      await page.evaluate(function (em) {
        document.getElementById('agEmail').value = em;
        document.getElementById('agPass').value = 'ClaveDePrueba123';
        document.getElementById('agForm').dispatchEvent(new Event('submit', { cancelable: true }));
      }, adminEmail);
      await sleep(2200);
      const v = await page.evaluate(function () {
        var e = window.__auth.estado();
        return { admin: !!e.admin, email: e.email, abierta: window.__APP_LOCKED !== true, boton: !!document.getElementById('authAdmin') };
      });
      if (!v.admin) throw new Error('no entró como administradora: ' + JSON.stringify(v));
      if (!v.abierta) throw new Error('la plataforma no se abrió');
      if (!v.boton) throw new Error('no apareció el botón «Administrar accesos»');
    });

    await B('un correo normal sigue por el flujo de código (no entra como admin)', async function () {
      await page.evaluate(function () { window.__auth.cerrarSesion(false); });
      await sleep(1400);
      await page.evaluate(function () {
        document.getElementById('agEmail').value = 'alumna.qa@eunacom.cl';
        document.getElementById('agPass').value = 'CODIGO-MALO';
        document.getElementById('agForm').dispatchEvent(new Event('submit', { cancelable: true }));
      });
      await sleep(1600);
      const v = await page.evaluate(function () {
        var e = document.getElementById('agError');
        return { txt: e && !e.hidden ? e.innerText : '', admin: !!window.__auth.estado().admin, bloqueado: window.__APP_LOCKED === true };
      });
      if (v.admin) throw new Error('se abrió como admin con un correo normal');
      if (!v.bloqueado) throw new Error('el contenido no siguió bloqueado');
      if (!/c[oó]digo|incorrect/i.test(v.txt)) throw new Error('mensaje esperado de código: «' + v.txt + '»');
    });
  }
});
