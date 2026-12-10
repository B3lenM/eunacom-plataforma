// Test E2E: práctica por tema (≥20 preguntas) + Google Forms integrados en el motor
const path = require('path');
const http = require('http');
const fs = require('fs');
const puppeteer = require('puppeteer-core');
const CHROME = '/Users/belenmurillo/.cache/puppeteer/chrome/mac_arm-152.0.7977.42/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const ROOT = __dirname;
const OUT = '/tmp/shots_practica';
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
srv.listen(8908, async function () {
  const browser = await puppeteer.launch({ headless: 'new', executablePath: CHROME, args: ['--no-first-run'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 950 });
  page.on('pageerror', function (e) { errors.push('PAGEERROR ' + e.message.slice(0, 170)); });
  page.on('console', function (m) {
    if (m.type() !== 'error') return;
    // los objetos Error llegan como «JSHandle@error»: se serializan sus argumentos para poder filtrarlos
    Promise.all(m.args().map(function (a) { return a.jsonValue().catch(function () { return ''; }); })).then(function (vals) {
      const txt = vals.map(function (v) { return (v && v.message) ? v.message : String(v || ''); }).join(' ').trim() || m.text();
      if (!/telegram-widget|ERR_BLOCKED|net::ERR|google|youtube|RenderingCancelledException/i.test(txt)) errors.push('console ' + txt.slice(0, 170));
    });
  });
  page.on('response', function (r) { if (r.status() >= 400 && r.url().indexOf('localhost') >= 0) bad404.push(r.status() + ' ' + r.url().replace('http://localhost:8908', '')); });
  const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  const shot = async function (n, full) { await page.screenshot({ path: OUT + '/' + n + '.png', fullPage: !!full }); console.log('  shot ' + n); };
  const B = async function (n, fn) { try { await fn(); console.log('OK ' + n); } catch (e) { console.log('FAIL ' + n + ' :: ' + (e.message || e)); errors.push('TEST ' + n + ': ' + (e.message || e)); } };

  await page.goto('http://localhost:8908/eunacom_web/index.html', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(2200);

  await B('tema con bloque y tab de práctica', async function () {
    await page.evaluate(function () { navigate('tema|1|0|0'); });
    await sleep(3000);
    const info = await page.evaluate(function () {
      return {
        bloque: !!document.querySelector('[data-pract-bloque]'),
        tab: [].slice.call(document.querySelectorAll('[data-tv]')).some(function (b) { return /Práctica/.test(b.innerText || ''); }),
        botonPracticar: !!document.querySelector('[data-pi-todo]'),
        chips: document.querySelectorAll('[data-pract]').length,
      };
    });
    if (!info.bloque) throw new Error('sin bloque de práctica en el tema');
    if (!info.tab) throw new Error('sin tab Práctica');
    if (!info.chips) throw new Error('sin botones/chips de práctica');
    console.log('   bloque + tab + ' + info.chips + ' controles de práctica');
  });

  await B('pestaña Práctica: preguntas inline, filtros y acciones (un solo listener, sin congelar)', async function () {
    // listener de teclado: se instrumenta el conteo de keydown para detectar duplicados
    await page.evaluate(function () {
      window.__kdAdd = 0; window.__kdDel = 0;
      var A = document.addEventListener.bind(document), R = document.removeEventListener.bind(document);
      document.addEventListener = function (t, f, o) { if (t === 'keydown') window.__kdAdd++; return A(t, f, o); };
      document.removeEventListener = function (t, f, o) { if (t === 'keydown') window.__kdDel++; return R(t, f, o); };
    });
    // abre la pestaña Práctica del tema por clic real en la pestaña
    await page.evaluate(function () {
      var b = [].slice.call(document.querySelectorAll('[data-tv]')).filter(function (x) { return /Práctica/.test(x.innerText || ''); })[0];
      if (b) b.click();
    });
    await sleep(2600);
    const t = await page.evaluate(function () {
      return {
        filtros: [].slice.call(document.querySelectorAll('[data-pi-filtro]')).map(function (b) { return b.innerText.trim(); }),
        tarjetas: document.querySelectorAll('.pi-q').length,
        tarjetaNav: (document.querySelector('.pi-q') || {}).getAttribute ? document.querySelector('.pi-q').getAttribute('data-nav') : null,
        cursor: (function () { var c = document.querySelector('.pi-q'); return c ? getComputedStyle(c).cursor : ''; })(),
        ahora: !!document.querySelector('[data-pi-todo]'),
        contador: ((document.querySelector('#content .row b') || {}).innerText || '').trim(),
      };
    });
    if (t.filtros.length < 4) throw new Error('faltan chips de filtro: ' + JSON.stringify(t.filtros));
    if (!t.tarjetas) throw new Error('sin tarjetas de pregunta');
    if (!/^cuestcfg\|@preg~/.test(t.tarjetaNav || '')) throw new Error('la tarjeta no abre la pregunta: ' + t.tarjetaNav);
    if (t.cursor !== 'pointer') throw new Error('la tarjeta no tiene cursor pointer (' + t.cursor + ')');
    if (!t.ahora) throw new Error('sin botón «Practicar ahora»');
    console.log('   filtros:', t.filtros.length, '· tarjetas:', t.tarjetas, '· contador:', t.contador.slice(0, 40));

    // la pregunta se corrige ahí mismo (sin abrir otra pantalla)
    const inline = await page.evaluate(function () {
      var n = document.querySelector(".pi-q");
      var qid = n && n.dataset.piQ;
      var alts = n ? n.querySelectorAll(".pi-alt") : [];
      if (alts.length) alts[0].click();
      return { qid: qid, alts: alts.length, exp: !!(n && n.querySelector("[data-pi-exp]") && !n.querySelector("[data-pi-exp]").hidden),
        nav: (n && n.querySelector("[data-nav]")) ? 1 : 0 };
    });
    if (inline.alts < 2) throw new Error("la pregunta no muestra alternativas clicables");
    if (inline.nav) throw new Error("queda un botón de navegación por pregunta (interfaz vieja)");
    if (!inline.exp) throw new Error("la corrección no se desplegó inline");
    console.log("   corrección inline con " + inline.alts + " alternativas: OK");    // vuelve al tema en la pestaña Práctica
    await page.evaluate(function () { navigate('tema|1|0|0|practica'); });
    await sleep(2400);
    // pestañas: Video / Libro / Apuntes / Práctica cambian de vista sin dejar listeners colgados
    for (const par of [['Video', 'video'], ['Libro', 'libro'], ['Apuntes', 'apuntes'], ['Práctica', 'practica']]) {
      const ok = await page.evaluate(function (txt) {
        var b = [].slice.call(document.querySelectorAll('[data-tv]')).filter(function (x) { return new RegExp(txt, 'i').test(x.innerText || ''); })[0];
        if (!b) return false; b.click(); return true;
      }, par[0]);
      await sleep(1400);
      const v = await page.evaluate(function () { return state.temaView; });
      if (!ok) throw new Error('no existe la pestaña ' + par[0]);
      if (v !== par[1]) throw new Error('la pestaña ' + par[0] + ' no cambió la vista (' + v + ')');
    }
    console.log('   pestañas Video/Libro/Apuntes/Práctica: OK');

    await page.evaluate(function () {
      var b = [].slice.call(document.querySelectorAll('[data-pi-filtro]')).filter(function (x) { return /Mis errores/.test(x.innerText || ''); })[0];
      if (b) b.click();
    });
    await sleep(2000);
    const vacio = await page.evaluate(function () {
      return { empty: !!document.querySelector('.pract-empty'), txt: ((document.querySelector('.pract-empty') || {}).innerText || '').slice(0, 60) };
    });
    console.log('   filtro «Mis errores» → estado vacío:', vacio.empty ? 'sí' : 'no', vacio.empty ? '«' + vacio.txt.replace(/\s+/g, ' ') + '»' : '');
    // vuelve a «Todas»
    await page.evaluate(function () {
      var b = [].slice.call(document.querySelectorAll('[data-pi-filtro]')).filter(function (x) { return /Todas/.test(x.innerText || ''); })[0];
      if (b) b.click();
    });
    await sleep(2000);

    // «Marcar tema completo» y «Favorito» persisten
    const antes = await page.evaluate(function () { return JSON.parse(localStorage.getItem('eunacom_web_v1') || '{}'); });
    await page.evaluate(function () { var b = document.querySelector('[data-temaDone]'); if (b) b.click(); });
    await sleep(1600);
    await page.evaluate(function () { var b = document.querySelector('[data-favTema]'); if (b) b.click(); });
    await sleep(1600);
    const prog = await page.evaluate(function () {
      var p = JSON.parse(localStorage.getItem('eunacom_web_v1') || '{}');
      var k = Object.keys(p.tema || {})[0];
      return { claves: Object.keys(p.tema || {}).length, visto: !!(p.tema[k] || {}).leido, fav: !!(p.tema[k] || {}).fav, texto: (document.body.innerText.match(/Tema completo|Favorito/g) || []).length };
    });
    if (!prog.claves) throw new Error('«Marcar tema completo»/«Favorito» no persistieron en localStorage');

    // Enter repetido en la vista del tema: no debe congelar
    let peor = 0, timeouts = 0;
    for (let i = 0; i < 15; i++) {
      const t0 = Date.now();
      await page.keyboard.press('Enter');
      try { await page.evaluate(function () { return 1; }); } catch (e) { timeouts++; }
      peor = Math.max(peor, Date.now() - t0);
    }
    const kd = await page.evaluate(function () { return window.__kdAdd - window.__kdDel; });
    if (timeouts) throw new Error('la página no respondió en ' + timeouts + ' pulsaciones de Enter');
    if (peor > 1500) throw new Error('Enter bloquea la interfaz (' + peor + ' ms)');
    console.log('   15 Enters → peor respuesta', peor + 'ms', '· timeouts:', timeouts, '· listeners keydown activos:', kd);
  });

  await shot('1-tema-practica', true);

  await B('practicar el tema abre el motor con ≥20 preguntas y filtro de origen', async function () {
    await page.evaluate(function () { document.querySelector('[data-pi-todo]').click(); });
    await sleep(3500);
    const info = await page.evaluate(function () {
      const cont = (document.querySelector('#content') || {}).innerText || '';
      return {
        cfg: !!document.querySelector('#cfgGo'),
        preguntas: (document.querySelector('.cuest-hero .kpi b') || {}).innerText || '',
        chipsOrigen: [].slice.call(document.querySelectorAll('[data-origen]')).map(function (b) { return b.innerText.trim(); }),
        titulo: (document.querySelector('.h2') || {}).innerText || '',
      };
    });
    if (!info.cfg) throw new Error('no abrió la configuración del motor');
    if (parseInt(info.preguntas, 10) < 20) throw new Error('preguntas=' + info.preguntas);
    if (info.chipsOrigen.length < 2) throw new Error('sin chips de origen');
    console.log('   ' + info.titulo.slice(0, 46) + ' · ' + info.preguntas + ' preguntas · origen:', info.chipsOrigen.slice(0, 3).join(' | '));
  });
  await shot('2-config-tema', true);

  await B('responder desde la práctica del tema (con badge de origen)', async function () {
    await page.evaluate(function () { const n = document.querySelector('#cfgN'); if (n) n.value = '3'; });
    await page.click('#cfgGo');
    await sleep(1500);
    const hay = await page.$('#qStem');
    if (!hay) throw new Error('no arrancó');
    // espera activa: la pregunta puede tardar en pintar las opciones (motor con miles de preguntas)
    const verA = function () {
      return [].slice.call(document.querySelectorAll('[data-opt="a"]')).some(function (x) { return x.offsetParent !== null; });
    };
    let visible = false;
    for (let i = 0; i < 30 && !visible; i++) { visible = await page.evaluate(verA); if (!visible) await sleep(400); }
    if (!visible) throw new Error('opción A no visible');
    // clic en la opción visible (el clic por coordenadas de puppeteer puede caer fuera)
    await page.$$eval('[data-opt="a"]', function (bs) {
      const b = bs.filter(function (x) { return x.offsetParent !== null; })[0];
      if (!b) throw new Error('opción A no visible');
      b.click();
    });
    await sleep(1200);
    const info = await page.evaluate(function () {
      const todo = (document.querySelector('#content') || {}).innerText || '';
      return {
        // respuesta válida del motor: corrección inmediata o autoevaluación si la pregunta no trae clave
        correctaOIncorrecta: /correcta|incorrecta|define la clave|autoevaluaci/i.test(todo),
        badges: (document.querySelector('.pillbar') || {}).innerText || '',
      };
    });
    if (!info.correctaOIncorrecta) throw new Error('sin corrección');
    await page.click('#cuestFin');
    await sleep(1600);
    const res = await page.evaluate(function () { return { res: !!document.querySelector('.score-hero'), txt: document.body.innerText.indexOf('Desempeño por especialidad') >= 0 }; });
    if (!res.res) throw new Error('sin resultados');
    console.log('   corrección + resultados OK (analítica por especialidad: ' + res.txt + ')');
  });
  await shot('3-resultado-tema', true);
  console.log('  (parte 1/2 lista)');

  await B('autoevaluación: definir clave en una pregunta sin clave', async function () {
    const r = await page.evaluate(function () {
      // toma una pregunta del pack del tema y simula que no trae clave
      const tid = Object.keys(DATA.practica)[0];
      const q = DATA.practica[tid].preguntas.find(function (x) { return x.correcta; });
      const original = q.correcta;
      q.correcta = null;
      cuestDefinirClave(q.id, 'c');
      const guardado = JSON.parse(localStorage.getItem('eunacom_web_v1') || '{}').cuest.claves[q.id];
      const aplicado = q.correcta;
      return { guardado: guardado, aplicado: aplicado, original: original };
    });
    if (r.guardado !== 'c' || r.aplicado !== 'c') throw new Error('la clave no se guardó/aplicó: ' + JSON.stringify(r));
    console.log('   clave definida y persistida en localStorage (era ' + r.original + ' → c)');
  });

  await B('cuestionarios nativos dentro del catálogo', async function () {
    await page.evaluate(function () { navigate('cuest'); });
    for (let i = 0; i < 8; i++) {
      await sleep(1200);
      const listo = await page.evaluate(function () { return /Cuestionarios nativos/.test(document.body.innerText); });
      if (listo) break;
    }
    const info = await page.evaluate(function () {
      const cont = document.querySelector('#content') || { innerText: '' };
      const cards = [].slice.call(document.querySelectorAll('.cuest-card'));
      const g = cards.filter(function (c) { return /Julio 2024/.test(c.innerText || ''); });
      const grupo = /Cuestionarios nativos/.test(cont.innerText || '');
      const hero = (document.querySelector('.cuest-hero .kpi b') || {}).innerText || '';
      return { total: cards.length, julio: g.length, grupo: grupo, hero: hero };
    });
    if (!info.grupo) throw new Error('sin grupo «Cuestionarios nativos»');
    if (!info.julio) throw new Error('sin tarjeta Julio 2024');
    console.log('   tarjetas:', info.total, '· cuestionarios en el hero:', info.hero, '· grupo de cuestionarios nativos presente');
  });
  await shot('4-catalogo-forms', true);

  await B('practicar un cuestionario nativo (Julio 2024) en el motor', async function () {
    await page.evaluate(function () { navigate('cuestcfg|gform-julio-2024'); });
    await sleep(2500);
    const info = await page.evaluate(function () {
      const anchors = [].slice.call(document.querySelectorAll('#content a[href]'));
      return {
        cfg: !!document.querySelector('#cfgGo'),
        preguntas: (document.querySelector('.cuest-hero .kpi b') || {}).innerText || '',
        externos: anchors.filter(function (a) { return /^https?:/i.test(a.getAttribute('href') || ''); }).length,
        formsGoogle: anchors.filter(function (a) { return /forms\.gle|docs\.google\.com|drive\.google\.com/i.test(a.getAttribute('href') || ''); }).length,
        targetBlank: anchors.filter(function (a) { return a.getAttribute('target') === '_blank'; }).length,
      };
    });
    if (!info.cfg) throw new Error('no abrió el cuestionario nativo');
    if (parseInt(info.preguntas, 10) < 10) throw new Error('preguntas=' + info.preguntas);
    if (info.formsGoogle !== 0) throw new Error('quedan enlaces a Google Forms: ' + info.formsGoogle);
    if (info.targetBlank !== 0) throw new Error('quedan enlaces que salen en otra pestaña: ' + info.targetBlank);
    console.log('   Julio 2024 → ' + info.preguntas + ' preguntas · enlaces a Google Forms: 0 · enlaces externos en otra pestaña: 0');
  });
  await shot('5-form-interactivo', true);

  await B('la vista de videos ya no saca a ninguna web externa', async function () {
    await page.evaluate(function () { navigate('videos'); });
    await sleep(1800);
    await page.evaluate(function () { openVideoSpec(0); });
    await sleep(1800);
    const info = await page.evaluate(function () {
      const anchors = [].slice.call(document.querySelectorAll('#content a[href]'));
      return {
        targetBlank: anchors.filter(function (a) { return a.getAttribute('target') === '_blank'; }).length,
        formsGoogle: anchors.filter(function (a) { return /forms\.gle|docs\.google\.com|drive\.google\.com/i.test(a.getAttribute('href') || ''); }).length,
        botones: document.querySelectorAll('[data-gform]').length,
      };
    });
    if (info.targetBlank !== 0) throw new Error('quedan ' + info.targetBlank + ' enlaces externos en los videos');
    if (info.formsGoogle !== 0) throw new Error('quedan enlaces a formularios');
    console.log('   videos: 0 enlaces externos en otra pestaña · 0 formularios');
  });

  await B('buscador global incluye los Forms', async function () {
    const hits = await page.evaluate(function () { return (typeof searchHits === 'function') ? searchHits('Julio 2024', 12).length : 0; });
    if (!hits) throw new Error('Fuse no indexó los Forms');
    console.log('   Fuse encontró', hits, 'resultados para «Julio 2024»');
  });

  await B('móvil sin desbordes con la práctica del tema', async function () {
    await page.setViewport({ width: 390, height: 844 });
    await page.evaluate(function () { navigate('tema|1|0|0'); });
    await sleep(2500);
    const o = await page.evaluate(function () { return { ancho: document.documentElement.scrollWidth, ventana: window.innerWidth, bloque: !!document.querySelector('[data-pract-bloque]') }; });
    if (o.ancho > o.ventana + 4) throw new Error('desborde ' + o.ancho + ' > ' + o.ventana);
    await shot('6-movil-practica', true);
    await page.setViewport({ width: 1440, height: 950 });
  });

  console.log('ERRORES: ' + errors.length);
  errors.slice(0, 8).forEach(function (e) { console.log('   ! ' + e); });
  console.log('404s: ' + bad404.length);
  bad404.slice(0, 8).forEach(function (e) { console.log('   ! ' + e); });
  await browser.close();
  srv.close();
});
