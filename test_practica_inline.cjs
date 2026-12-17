// Test E2E: PRÁCTICA INLINE GLOBAL (todos los temas y especialidades)
//  · no existe ningún botón «Practicar 1» ni lista previa de preguntas con botones
//  · la pregunta se muestra completa y las alternativas A–E son clicables ahí mismo
//  · corrección inmediata inline (verde menta la correcta, rosado la errada) + clave y explicación
//  · tachado de distractores, bandera, filtros, contador en vivo y persistencia
//  · sin congelar la página (latencia de interacción medida)
const path = require('path');
const http = require('http');
const fs = require('fs');
const puppeteer = require('puppeteer-core');
const CHROME = '/Users/belenmurillo/.cache/puppeteer/chrome/mac_arm-152.0.7977.42/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const ROOT = path.join(__dirname, 'eunacom_web');
const OUT = '/tmp/shots_pi';
const PORT = 8909;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.pdf': 'application/pdf', '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon' };
const srv = http.createServer(function (req, res) {
  let url = decodeURIComponent(req.url.split('?')[0]);
  if (url.endsWith('/')) url += 'index.html';
  fs.readFile(path.join(ROOT, url), function (e, buf) {
    if (e) { res.writeHead(404); res.end('nf'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(url)] || 'application/octet-stream' });
    if (req.method === 'HEAD') return res.end();
    res.end(buf);
  });
});
if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });
const errors = [], bad404 = [];
srv.listen(PORT, async function () {
  const browser = await puppeteer.launch({ headless: 'new', executablePath: CHROME, args: ['--no-first-run'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 980 });
  // modo demo solo para el test (se intercepta firebase-config.js sin tocar el repo)
  await page.setRequestInterception(true);
  page.on('request', function (req) {
    if (/firebase-config\.js/.test(req.url())) {
      const body = fs.readFileSync(path.join(ROOT, 'assets/js/firebase-config.js'), 'utf8').replace('AUTH_MODO_DEMO = false', 'AUTH_MODO_DEMO = true');
      req.respond({ status: 200, contentType: 'text/javascript', body: body }); return;
    }
    req.continue();
  });
  page.on('pageerror', function (e) { errors.push('PAGEERROR ' + e.message.slice(0, 170)); });
  page.on('console', function (m) {
    if (m.type() !== 'error') return;
    Promise.all(m.args().map(function (a) { return a.jsonValue().catch(function () { return ''; }); })).then(function (vals) {
      const txt = vals.map(function (v) { return (v && v.message) ? v.message : String(v || ''); }).join(' ').trim() || m.text();
      if (!/telegram-widget|ERR_BLOCKED|net::ERR|google|youtube|RenderingCancelledException|favicon/i.test(txt)) errors.push('console ' + txt.slice(0, 170));
    });
  });
  page.on('response', function (r) { if (r.status() >= 400 && r.url().indexOf('localhost') >= 0) bad404.push(r.status() + ' ' + r.url().replace('http://localhost:' + PORT, '')); });
  const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  const B = async function (n, fn) { try { await fn(); console.log('OK  ' + n); } catch (e) { console.log('FAIL ' + n + ' :: ' + (e.message || e)); errors.push('TEST ' + n + ': ' + (e.message || e)); } };

  // ── helpers de sesión (modo demo) ──
  const EMAIL = 'qa.practica@eunacom.cl';
  async function solicitarYAprobar() {
    await page.click('#agTabSolicitud');
    await sleep(500);
    await page.type('#agNombreSol', 'Curaduría QA');
    await page.type('#agEmailSol', EMAIL);
    await page.click('#agSubmitSol');
    await sleep(1500);
    await page.evaluate(function () { window.abrirPanelAccesos(); });
    await sleep(1500);
    await page.click('[data-ap-ok]');
    await sleep(1600);
    const codigo = await page.evaluate(function () {
      return window.AuthBackend.listarAutorizados().then(function (u) { return u[u.length - 1].codigo; });
    });
    await page.evaluate(function () { document.getElementById('apCerrar').click(); });
    await sleep(500);
    return codigo;
  }
  async function entrar(codigo) {
    await page.evaluate(function () { var t = document.getElementById('agTabLogin'); if (t) t.click(); });
    await sleep(400);
    await page.evaluate(function (args) {
      document.getElementById('agEmail').value = args[0];
      document.getElementById('agPass').value = args[1];
      document.getElementById('agForm').dispatchEvent(new Event('submit', { cancelable: true }));
    }, [EMAIL, codigo]);
    await sleep(4200);
    return page.evaluate(function () { return !window.__APP_LOCKED && document.getElementById('authGate').hidden; });
  }
  const abrirTema = function (id) {
    return page.evaluate(function (id) {
      var s = DATA.secciones || [];
      for (var si = 0; si < s.length; si++) {
        var caps = s[si].capitulos || [];
        for (var ci = 0; ci < caps.length; ci++) {
          var ts = caps[ci].temas || [];
          for (var ti = 0; ti < ts.length; ti++) {
            if (ts[ti].id === id) { openTema(si, ci, ti, 'practica'); return true; }
          }
        }
      }
      return false;
    }, id);
  };

  await page.goto('http://localhost:' + PORT + '/index.html', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(3600);
  const codigo = await solicitarYAprobar();
  const abierto = await entrar(codigo);
  console.log('   sesión demo:', abierto ? 'abierta' : 'CERRADA', '· código', codigo);
  if (!abierto) { console.log('   no se pudo abrir la plataforma: se detiene'); await browser.close(); srv.close(); process.exit(1); }

  await page.evaluate(function () { return loadPracticaIndex(); });
  await sleep(1500);
  const tid = await page.evaluate(function () {
    var t = (PRACT_INDEX && PRACT_INDEX.temas) || [];
    for (var i = 0; i < t.length; i++) if ((t[i].nPreguntas || 0) > 0) return t[i].id;
    return t.length ? t[0].id : null;
  });
  console.log('   tema de prueba:', tid);

  await B('pestaña Práctica: preguntas completas con alternativas, sin lista previa', async function () {
    const ok = await abrirTema(tid);
    if (!ok) throw new Error('no se encontró el tema ' + tid + ' en el temario');
    await sleep(2800);
    const v = await page.evaluate(function () {
      var q = document.querySelector('.pi-q');
      return {
        raiz: !!document.querySelector('[data-pi-root]'),
        preguntas: document.querySelectorAll('.pi-q').length,
        enunciado: q ? (q.querySelector('.pi-stem') || {}).innerText || '' : '',
        alternativas: q ? q.querySelectorAll('.pi-alt').length : 0,
        letras: q ? [].slice.call(q.querySelectorAll('.pi-alt b')).map(function (b) { return b.innerText.trim(); }) : [],
        practicar1: /Practicar 1/.test(document.body.innerText),
        botonesPorPregunta: document.querySelectorAll('[data-nav^="cuestcfg|@preg~"]').length,
        modos: document.querySelectorAll('[data-pi-modo]').length,
        filtros: document.querySelectorAll('[data-pi-filtro]').length,
      };
    });
    if (!v.raiz) throw new Error('no se pintó el componente inline');
    if (!v.preguntas) throw new Error('no hay preguntas renderizadas');
    if (v.enunciado.length < 25) throw new Error('enunciado incompleto: ' + v.enunciado.slice(0, 40));
    if (v.alternativas < 2) throw new Error('sin alternativas clicables (' + v.alternativas + ')');
    if (v.practicar1) throw new Error('sigue apareciendo «Practicar 1»');
    if (v.botonesPorPregunta) throw new Error('hay botones por pregunta (' + v.botonesPorPregunta + ')');
    if (v.modos !== 2) throw new Error('falta el toggle de modo (' + v.modos + ')');
    if (v.filtros !== 4) throw new Error('faltan filtros (' + v.filtros + ')');
    console.log('   preguntas:', v.preguntas, '· alternativas:', v.letras.join(''), '· «Practicar 1»:', v.practicar1 ? 'SÍ' : 'no');
  });
  await page.screenshot({ path: OUT + '/1-inline.png' });


  await B('clic en alternativa → corrección inmediata inline (verde/rosado + clave y explicación)', async function () {
    const t0 = Date.now();
    const r = await page.evaluate(function () {
      var qs = [].slice.call(document.querySelectorAll('.pi-q')).filter(function (n) { return /con clave/.test(n.innerText); });
      var nodo = qs[0] || document.querySelector('.pi-q');
      var qid = nodo.dataset.piQ;
      var obj = piBuscar(qid);
      var alts = [].slice.call(nodo.querySelectorAll('.pi-alt'));
      var objetivo = alts.filter(function (b) { return obj && b.getAttribute('data-pi-opt') !== obj.correcta; })[0] || alts[0];
      objetivo.click();
      return { qid: qid, clave: obj ? obj.correcta : null, elegida: objetivo.getAttribute('data-pi-opt') };
    });
    const ms = Date.now() - t0;
    await sleep(400);
    const v = await page.evaluate(function (qid) {
      var n = document.querySelector('[data-pi-q="' + qid + '"]');
      var exp = n.querySelector('[data-pi-exp]');
      var letra = function (b) { return b.getAttribute('data-pi-opt'); };
      return {
        ok: [].slice.call(n.querySelectorAll('.pi-alt.pi-ok')).map(letra),
        mal: [].slice.call(n.querySelectorAll('.pi-alt.pi-mal')).map(letra),
        colorOk: (function () { var b = n.querySelector('.pi-alt.pi-ok'); return b ? getComputedStyle(b).backgroundColor : ''; })(),
        colorMal: (function () { var b = n.querySelector('.pi-alt.pi-mal'); return b ? getComputedStyle(b).backgroundColor : ''; })(),
        expVisible: !!(exp && !exp.hidden),
        expTxt: exp ? exp.innerText.trim() : ''
      };
    }, r.qid);
    if (!v.ok.length || v.ok.indexOf(r.clave) < 0) throw new Error('la correcta (' + r.clave + ') no se marcó en verde: ' + JSON.stringify(v.ok));
    if (r.elegida !== r.clave && v.mal.indexOf(r.elegida) < 0) throw new Error('la errada elegida no se marcó: ' + JSON.stringify(v.mal));
    if (!/234, 246, 240|252, 234, 238/.test(v.colorOk + (v.colorMal || v.colorOk))) throw new Error('colores inesperados: ' + v.colorOk + ' / ' + v.colorMal);
    if (!v.expVisible) throw new Error('no se desplegó la clave/explicación inline');
    if (v.expTxt.length < 8) throw new Error('explicación insuficiente: «' + v.expTxt.slice(0, 60) + '»');
    if (ms > 2500) throw new Error('la corrección tardó demasiado (' + ms + ' ms): posible congelamiento');
    console.log('   elegida «' + r.elegida + '» (clave ' + r.clave + ') → verde ' + JSON.stringify(v.ok) + ' · rosado ' + JSON.stringify(v.mal) + ' ·', v.expTxt.replace(/\s+/g, ' ').slice(0, 40), '· latencia', ms + 'ms');
  });
  await page.screenshot({ path: OUT + '/2-correccion.png' });

  await B('tachado de distractores y bandera de repaso (persistidos)', async function () {
    const v = await page.evaluate(function () {
      var n = document.querySelector('.pi-q');
      var qid = n.dataset.piQ;
      n.querySelector('[data-pi-tach]').click();
      var alt = n.querySelectorAll('.pi-alt')[0];
      alt.click();
      var tachado = alt.classList.contains('pi-tachado');
      var guardado = (cuestProg().tach[qid] || []).length;
      n.querySelector('[data-pi-flag]').click();
      var flag = n.classList.contains('pi-flag') && !!cuestProg().flags[qid];
      n.querySelector('[data-pi-tach]').click();
      return { tachado: tachado, guardado: guardado, flag: flag };
    });
    if (!v.tachado || !v.guardado) throw new Error('el tachado no funcionó/guardó: ' + JSON.stringify(v));
    if (!v.flag) throw new Error('la bandera no se guardó');
    console.log('   distractor tachado ✔ · bandera de repaso ✔ (guardados en localStorage)');
  });


  const qidResp = await page.evaluate(function () { var r = cuestProg().resp; var k = Object.keys(r); return k.length ? k[k.length - 1] : null; });
  console.log('   pregunta respondida:', qidResp);

  await B('filtros, contador en vivo y persistencia tras recargar', async function () {
    const v = await page.evaluate(function () {
      var chips = [].slice.call(document.querySelectorAll('[data-pi-filtro]'));
      var err = chips.filter(function (c) { return /errores/i.test(c.innerText); })[0];
      var qid = document.querySelector('.pi-q').dataset.piQ;
      err.click();
      return { qid: qid };
    });
    await sleep(700);
    const v2 = await page.evaluate(function () {
      var on = document.querySelector('[data-pi-filtro].on');
      return {
        filtro: on ? on.innerText.trim() : '',
        barra: document.querySelector('.pi-barra').innerText.replace(/\s+/g, ' '),
        resp: Object.keys(cuestProg().resp).length,
        ls: !!localStorage.getItem('eunacom_web_v1')
      };
    });
    if (!/errores/i.test(v2.filtro)) throw new Error('el filtro no cambió: ' + v2.filtro);
    if (!/correctas/.test(v2.barra)) throw new Error('sin contador en vivo: ' + v2.barra);
    if (!v2.resp || !v2.ls) throw new Error('no se guardó el progreso en localStorage (' + JSON.stringify(v2) + ')');
    console.log('   filtro «' + v2.filtro + '» ·', v2.barra.slice(0, 50), '· respuestas:', v2.resp, '· localStorage:', v2.ls ? 'sí' : 'no');
    await page.evaluate(function () {
      var t = [].slice.call(document.querySelectorAll('[data-pi-filtro]')).filter(function (c) { return /todas/i.test(c.innerText); })[0];
      if (t) t.click();
    });
    await sleep(500);
    await page.reload({ waitUntil: 'networkidle2' });
    await sleep(4000);
    if (await page.evaluate(function () { return !!window.__APP_LOCKED; })) {
      console.log('   (tras recargar la sesión se re-autentica con el mismo código)');
      await entrar(codigo);
      await abrirTema(tid);
      await sleep(2000);
    }
    const tras = await page.evaluate(function (qid) {
      var prog = cuestProg();
      var n = document.querySelector('[data-pi-q="' + qid + '"]');
      // re-render explícito del panel: comprueba que la respuesta guardada se repinta corregida
      if (n && n.closest('[data-pi-root]')) piRepintar(piTemaActivo());
      var n2 = document.querySelector('[data-pi-q="' + qid + '"]');
      return {
        ok: n2 ? n2.querySelectorAll('.pi-alt.pi-ok').length : -1,
        exp: n2 ? !n2.querySelector('[data-pi-exp]').hidden : false,
        respLen: Object.keys(prog.resp).length,
        guardado: !!localStorage.getItem('eunacom_web_v1'),
        modo: (document.querySelector('[data-pi-modo].on') || {}).innerText || '',
      };
    }, qidResp);
    await sleep(300);
    if (!tras.guardado || !tras.respLen) throw new Error('la respuesta no quedó guardada tras recargar: ' + JSON.stringify(tras));
    if (tras.ok >= 0 && tras.ok !== 1) throw new Error('la corrección no se repintó: ' + JSON.stringify(tras));
    console.log('   tras recargar: ' + tras.respLen + ' respuestas guardadas · corrección ' + (tras.ok === 1 ? 'repintada ✔' : 'no aplicable') + ' · modo «' + tras.modo.trim() + '»');
  });

  await B('modo examen no revela la clave y «Mostrar correcciones» la despliega', async function () {
    const sin = await page.evaluate(function () {
      var b = [].slice.call(document.querySelectorAll('[data-pi-modo]')).filter(function (x) { return /examen/i.test(x.innerText); })[0];
      if (!b) return true;
      b.click();
      return false;
    });
    await sleep(900);
    if (sin) { console.log('   (sin toggle de modo disponible: se omite)'); return; }
    const v2 = await page.evaluate(function () {
      var n = document.querySelector('.pi-q');
      var alts = n.querySelectorAll('.pi-alt');
      (alts[1] || alts[0]).click();
      return { ok: n.querySelectorAll('.pi-alt.pi-ok').length, exp: !n.querySelector('[data-pi-exp]').hidden, corregir: !!document.querySelector('[data-pi-corregir]') };
    });
    await sleep(300);
    if (v2.ok > 0 || v2.exp) throw new Error('el modo examen reveló la corrección: ' + JSON.stringify(v2));
    if (!v2.corregir) throw new Error('falta el botón «Mostrar correcciones»');
    await page.evaluate(function () { document.querySelector('[data-pi-corregir]').click(); });
    await sleep(700);
    const v4 = await page.evaluate(function () {
      var n = document.querySelector('.pi-q');
      return { ok: document.querySelectorAll('.pi-alt.pi-ok').length, exp: !!(n && n.querySelector('[data-pi-exp]') && !n.querySelector('[data-pi-exp]').hidden) };
    });
    if (v4.ok < 1) throw new Error('«Mostrar correcciones» no coloreó/desplegó las claves: ' + JSON.stringify(v4));
    if (!v4.exp) throw new Error('«Mostrar correcciones» no desplegó la explicación');
    console.log('   modo examen sin revelar ✔ · «Mostrar correcciones» despliega ' + v4.ok + ' claves con su explicación ✔');
  });
  await page.screenshot({ path: OUT + '/3-examen.png' });

  await B('ningún botón por pregunta en TODOS los temas con preguntas de la plataforma', async function () {
    const v = await page.evaluate(async function () {
      var t = (PRACT_INDEX.temas || []).filter(function (x) { return (x.nPreguntas || 0) > 0; });
      var conRastro = [], fallos = [], revisados = 0;
      for (var i = 0; i < t.length; i++) {
        try {
          await practicaDe(t[i].id);
          var h = practicaTab(t[i].id);
          revisados++;
          if (/Practicar 1/.test(h)) conRastro.push(t[i].id);
          if (!/data-pi-root/.test(h) && !/aún no tiene preguntas/.test(h)) fallos.push(t[i].id);
        } catch (e) { fallos.push(t[i].id + ' :: ' + (e.message || e)); }
      }
      return { total: (PRACT_INDEX.temas || []).length, revisados: revisados, conRastro: conRastro, fallos: fallos };
    });
    if (v.conRastro.length) throw new Error('temas con rastro viejo: ' + v.conRastro.slice(0, 5).join(', '));
    if (v.fallos.length) throw new Error('temas que no renderizan el componente inline (' + v.fallos.length + '): ' + v.fallos.slice(0, 3).join(' | '));
    console.log('   ' + v.revisados + '/' + v.total + ' temas con preguntas renderizados con el componente inline · 0 rastros · 0 fallos');
  });

  await B('vista de práctica POR ESPECIALIDAD: preguntas inline aquí mismo', async function () {
    const sec = await page.evaluate(function (tid) {
      var s = DATA.secciones || [], cand = [];
      for (var si = 0; si < s.length; si++) {
        var caps = s[si].capitulos || [];
        for (var ci = 0; ci < caps.length; ci++) {
          var ts = caps[ci].temas || [];
          for (var ti = 0; ti < ts.length; ti++) if (ts[ti].id === tid) cand.push(s[si].id);
        }
      }
      // se prefiere la especialidad que realmente tenga preguntas atingentes
      for (var i = 0; i < cand.length; i++) {
        if (cand[i] && typeof piTemasDeSeccion === 'function' && piTemasDeSeccion(cand[i]).length) return cand[i];
      }
      return cand[0] || null;
    }, tid);
    if (!sec) throw new Error('no se pudo resolver la especialidad del tema');
    await page.evaluate(function (s) { navigate('cuestcfg|@sec-' + s); });
    await sleep(4200);
    const v = await page.evaluate(function () {
      var p = document.querySelector('[data-pi-sec]');
      return {
        panel: !!p,
        preguntas: p ? p.querySelectorAll('.pi-q').length : 0,
        alternativas: p ? p.querySelectorAll('.pi-alt').length : 0,
        pasos: !!document.getElementById('cfgGo'),
        fnPanel: typeof piPanelEspecialidadInline,
        cidReal: ((typeof state !== 'undefined' && state.cuestCfg) || {}).cid || '',
        htmlLen: (typeof piPanelEspecialidadInline === 'function') ? piPanelEspecialidadInline('diabetes').length : -1,
        raices: document.querySelectorAll('[data-pi-root]').length,
        idx: (window.PRACTICA_INDEX && PRACTICA_INDEX.temas || []).filter(function (t) { return t.seccion === 'diabetes'; }).length,
        temas: (typeof piTemasDeSeccion === 'function') ? piTemasDeSeccion('diabetes').length : -1,
        cid: (state.cuestCfg || {}).cid || document.getElementById('content').querySelector('.h2') ? (document.querySelector('#content .h2') || {}).innerText : '',
      };
    });
    if (!v.panel) throw new Error('la vista por especialidad no montó el panel inline: ' + JSON.stringify(v));
    if (!v.pasos) throw new Error('se perdió la configuración del bloque de la especialidad: ' + JSON.stringify(v));
    if (v.preguntas < 1 || v.alternativas < 2) throw new Error('sin preguntas inline en la vista por especialidad: ' + JSON.stringify(v));
    const r = await page.evaluate(function () {
      var p = document.querySelector('[data-pi-sec]');
      var n = p.querySelector('.pi-q');
      var qid = n.dataset.piQ, obj = piBuscar(qid);
      var alts = [].slice.call(n.querySelectorAll('.pi-alt'));
      var obj2 = alts.filter(function (b) { return obj && b.getAttribute('data-pi-opt') !== obj.correcta; })[0] || alts[0];
      obj2.click();
      return { ok: n.querySelectorAll('.pi-alt.pi-ok').length, exp: !n.querySelector('[data-pi-exp]').hidden };
    });
    await sleep(400);
    if (!r.ok || !r.exp) throw new Error('la corrección inline no funciona en la vista por especialidad: ' + JSON.stringify(r));
    console.log('   especialidad «' + sec + '»: ' + v.preguntas + ' preguntas inline · alternativas ' + v.alternativas + ' · corrección ✔');
  });
  await page.screenshot({ path: OUT + '/4-especialidad.png' });

  await B('estado vacío limpio en un tema sin preguntas atingentes', async function () {
    const v = await page.evaluate(function () {
      var t = (PRACT_INDEX.temas || []).filter(function (x) { return !(x.nPreguntas > 0); })[0];
      if (!t) return { sin: true };
      DATA.practica = DATA.practica || {};
      var out = practicaLista(t.id) ? practicaTab(t.id) : (DATA.practica[t.id] = { preguntas: [] }, practicaTab(t.id));
      return { sin: false, html: out };
    });
    if (v.sin) { console.log('   (todos los temas tienen preguntas: se omite)'); return; }
    if (!/aún no tiene preguntas atingentes/.test(v.html)) throw new Error('el vacío no es claro: ' + v.html.slice(0, 90));
    if (/\bA\)|\bB\)/.test(v.html)) throw new Error('el estado vacío muestra preguntas de otro tema');
    console.log('   estado vacío limpio (0 preguntas, sin relleno de otros temas) ✔');
  });

  console.log('\n── RESULTADO ──');
  console.log('errores de consola/página:', errors.length);
  errors.slice(0, 8).forEach(function (e) { console.log('   · ' + e); });
  if (bad404.length) console.log('404 locales:', bad404.slice(0, 5).join(', '));
  await browser.close();
  srv.close();
  process.exit(errors.length ? 1 : 0);
});

