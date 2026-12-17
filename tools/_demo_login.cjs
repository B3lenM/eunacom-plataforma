// Helper de los tests E2E: solicitud + aprobación en panel + login demo (modo demo interceptado por el test)
module.exports = async function (page, sleep, email) {
  await page.click('#agTabSolicitud'); await sleep(400);
  await page.type('#agNombreSol', 'QA Test'); await page.type('#agEmailSol', email);
  await page.click('#agSubmitSol'); await sleep(1400);
  await page.evaluate(function () { window.abrirPanelAccesos(); }); await sleep(1400);
  await page.click('[data-ap-ok]'); await sleep(1500);
  var codigo = await page.evaluate(function () { return window.AuthBackend.listarAutorizados().then(function (u) { return u[u.length - 1].codigo; }); });
  await page.evaluate(function () { document.getElementById('apCerrar').click(); }); await sleep(400);
  await page.evaluate(function (a) {
    document.getElementById('agEmail').value = a[0]; document.getElementById('agPass').value = a[1];
    var t = document.getElementById('agTabLogin'); if (t) t.click();
    document.getElementById('agForm').dispatchEvent(new Event('submit', { cancelable: true }));
  }, [email, codigo]);
  await sleep(2500);
  return codigo;
};
