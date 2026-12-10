// Test E2E del logo rosado + Visor Universal de Aportes (los 6 formatos)
const path = require('path');
const http = require('http');
const fs = require('fs');
const puppeteer = require('puppeteer-core');
const CHROME = '/Users/belenmurillo/.cache/puppeteer/chrome/mac_arm-152.0.7977.42/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const ROOT = __dirname;
const OUT = '/tmp/shots_visor';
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
srv.listen(8898, async function () {
  const browser = await puppeteer.launch({ headless: 'new', executablePath: CHROME, args: ['--no-first-run'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 950 });
  page.on('pageerror', function (e) { errors.push('PAGEERROR ' + e.message.slice(0, 160)); });
  page.on('console', function (m) { if (m.type() === 'error' && !/telegram-widget|ERR_BLOCKED|net::ERR/.test(m.text())) errors.push('console ' + m.text().slice(0, 160)); });
  page.on('response', function (r) { if (r.status() >= 400 && r.url().indexOf('localhost') >= 0) bad404.push(r.status() + ' ' + r.url().replace('http://localhost:8898', '')); });
  const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  const shot = async function (n, full) { await page.screenshot({ path: OUT + '/' + n + '.png', fullPage: !!full }); console.log('  shot ' + n); };
  const B = async function (n, fn) { try { await fn(); console.log('OK ' + n); } catch (e) { console.log('FAIL ' + n + ' :: ' + (e.message || e)); errors.push('TEST ' + n + ': ' + (e.message || e)); } };

  await page.goto('http://localhost:8898/eunacom_web/index.html', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(2200);

  // aportes de prueba (el canal quedó vacío tras la purga estricta: sin famed, sin inglés, solo Files)
  await B('preparar aportes de prueba + verificar purga', async function () {
    const info = await page.evaluate(async function () {
      await loadTelegram();
      const base = { postId: 'Eunacom2026/3001', msgId: 3001, url: 'https://t.me/Eunacom2026/3001',
        tipo: 'documento', destino: 'capitulo', seccionId: 'cardio', seccionNombre: 'Cardiología',
        capituloId: 'cardiologia-c1', capituloNombre: 'Arritmias y Paro Cardiorrespiratorio', posibleCuestionario: false };
      TGDATA.recursos.push(Object.assign({}, base, { id: 'T-pdf', titulo: 'Resumen de arritmias y anticoagulación',
        nombreArchivo: 'Resumen arritmias y anticoagulacion en urgencias.pdf', peso: '8.72 MB',
        texto: 'Apunte del canal con el manejo inicial de las arritmias y la anticoagulación en urgencias.' }));
      TGDATA.recursos.push(Object.assign({}, base, { id: 'T-ppt', titulo: 'Clase de insuficiencia cardiaca',
        nombreArchivo: 'Clase insuficiencia cardiaca descompensada.pptx', peso: '4.10 MB', texto: '' }));
      TGDATA.recursos.push(Object.assign({}, base, { id: 'T-vid', titulo: 'Video de fibrilación auricular',
        nombreArchivo: 'Fibrilacion auricular manejo.mp4', peso: '97.86 MB', tipo: 'video', url: 'https://t.me/Eunacom2026/3003' }));
      return { canal: TGDATA.recursos.length, purga: TGDATA.resumen && TGDATA.resumen.purga };
    });
    console.log('   aportes (canal purgado + 3 de prueba):', info.canal, '· purga:', JSON.stringify(info.purga || {}));
  });

  await B('logo rosado SVG en la cabecera y favicon', async function () {
    const info = await page.evaluate(function () {
      var img = document.querySelector('.brand img.brand-mark');
      return {
        hay: !!img,
        src: img ? img.getAttribute('src') : '',
        ancho: img ? img.getBoundingClientRect().width : 0,
        alto: img ? img.getBoundingClientRect().height : 0,
        completo: img ? img.complete && img.naturalWidth > 0 : false,
        favicon: (document.querySelector('link[rel="icon"]') || {}).href || '',
        boot: !!document.querySelector('.boot-logo img'),
      };
    });
    if (!info.hay) throw new Error('sin logo en la cabecera');
    if (!/logo-mark\.svg/.test(info.src)) throw new Error('src=' + info.src);
    if (!info.completo || info.ancho < 30) throw new Error('imagen no cargada (' + info.ancho + 'px)');
    if (!/favicon\.svg/.test(info.favicon)) throw new Error('favicon=' + info.favicon);
    console.log('   logo', Math.round(info.ancho) + 'x' + Math.round(info.alto), '· favicon SVG ·', info.boot ? 'boot con isotipo' : 'boot sin isotipo');
  });
  await shot('0-logo', false);

  await B('estudio: sección con chips de formato', async function () {
    await page.evaluate(function () { navigate('sec|6'); });   // Cardiología
    await sleep(2000);
    const chips = await page.$$eval('[data-secfiltro]', function (bs) { return bs.map(function (b) { return (b.innerText || '').trim(); }); });
    if (chips.length < 6) throw new Error('chips=' + chips.length + ' [' + chips.join(' | ') + ']');
    const ap = await page.$$eval('.tg-row', function (r) { return r.length; });
    if (!ap) throw new Error('sin filas de aportes en la sección');
    console.log('   chips:', chips.join(' | '), '· filas de aportes:', ap);
  });
  await shot('1-seccion-chips', true);

  await B('abrir un aporte PDF del canal (tarjeta compacta, sin widget vacío)', async function () {
    await page.evaluate(function () { navigate('visor|T-pdf'); });
    await sleep(2200);
    const v = await page.evaluate(function () {
      const card = document.querySelector('.visor-doc-card');
      const txt = card ? card.innerText : '';
      const nombre = ((document.querySelector('.vd-archivo') || {}).innerText || '').trim();
      return {
        hero: !!document.querySelector('.visor-hero'),
        migas: (document.querySelector('.visor-migas') || {}).innerText || '',
        tarjeta: !!card,
        extensionOk: /\.(pdf|pptx?|docx?|xlsx?|epub|mp4|mp3)$/i.test(nombre),
        nombre: nombre,
        sinWidget: !document.querySelector('[data-tgwidget]'),
        sinPantallaCompleta: !/pantalla completa/i.test(document.body.innerText),
        sinContenedorPunteado: !document.querySelector('.tg-embed'),
        acciones: {
          ver: /plataforma/i.test(txt),
          estudiado: /Marcar como estudiado|Quitar de estudiados/i.test(txt),
          nota: /nota personal/i.test(txt),
          sinTelegram: !/Abrir \/ Descargar en Telegram|Abrir en Telegram/i.test(txt),
        },
        nota: !!document.querySelector('#visorNota'),
        tituloHero: ((document.querySelector('.visor-titulo') || {}).innerText || '').trim(),
        lista: document.querySelectorAll('.visor-lista-item').length,
        ficha: !!document.querySelector('.visor-ficha'),
      };
    });
    if (!v.hero) throw new Error('sin encabezado del visor');
    if (!v.tarjeta) throw new Error('sin tarjeta compacta de documento');
    if (!v.extensionOk) throw new Error('nombre sin extensión completa: ' + v.nombre);
    if (!v.sinWidget) throw new Error('todavía aparece el contenedor del widget');
    if (!v.sinPantallaCompleta) throw new Error('todavía aparece «Pantalla completa»');
    if (!v.sinContenedorPunteado) throw new Error('sigue el contenedor punteado (.tg-embed)');
    if (!v.acciones.ver || !v.acciones.estudiado || !v.acciones.nota) throw new Error('faltan acciones: ' + JSON.stringify(v.acciones));
    if (!v.acciones.sinTelegram) throw new Error('sigue habiendo un botón que sale a Telegram');
    if (!v.nota) throw new Error('sin caja de nota');
    console.log('   archivo:', v.nombre.slice(0, 60));
    console.log('   migas:', v.migas.replace(/\s+/g, ' ').slice(0, 80));
    console.log('   acciones → dentro de la plataforma:', v.acciones.ver, '· estudiado:', v.acciones.estudiado, '· nota:', v.acciones.nota,
      '· sin salida a Telegram:', v.acciones.sinTelegram, '· widget presente:', !v.sinWidget);
    global.__primerTitulo = v.tituloHero || v.nombre;
  });
  await B('navegación anterior / siguiente y marcar visto', async function () {
    await page.$$eval('.visor-top [data-tg]', function (bs) {
      var sig = bs.filter(function (b) { return /Siguiente/.test(b.innerText || ''); })[0];
      if (!sig) throw new Error('sin botón siguiente');
      sig.click();
    });
    await sleep(1600);
    const t2 = await page.evaluate(function () { return (document.querySelector('.visor-titulo') || {}).innerText || ''; });
    if (!t2 || t2 === global.__primerTitulo) throw new Error('no cambió el aporte (' + t2 + ')');
    await page.click('[data-tgvisto]');
    await sleep(1200);
    const visto = await page.evaluate(function () { return /visto/i.test((document.querySelector('.visor-hero') || {}).innerText || ''); });
    if (!visto) throw new Error('no se marcó como visto');
    console.log('   navegó a:', t2.slice(0, 44));
  });

  await B('favorito y nota personal persistentes', async function () {
    await page.click('[data-tgfav]');
    await sleep(600);
    await page.type('#visorNota', 'Repasar este aporte antes del ensayo.');
    await page.click('#visorGuardarNota');
    await sleep(600);
    const st = await page.evaluate(function () {
      var p = JSON.parse(localStorage.getItem('eunacom_web_v1') || '{}');
      return { fav: Object.keys(p.tgFav || {}).length, notas: Object.keys(p.tgNota || {}).length };
    });
    if (!st.fav) throw new Error('favorito no guardado');
    if (!st.notas) throw new Error('nota no guardada');
    console.log('   favoritos:', st.fav, '· notas:', st.notas);
  });
  await shot('3-visor-acciones', true);

  await B('renderizador de VIDEO del canal', async function () {
    await page.evaluate(function () { navigate('visor|T-vid'); });
    await sleep(2200);
    const v = await page.evaluate(function () {
      return { media: !!document.querySelector('.visor-media'), titulo: (document.querySelector('.visor-titulo') || {}).innerText || '' };
    });
    if (!v.media) throw new Error('sin bloque multimedia para el video');
    console.log('   video:', v.titulo.slice(0, 40));
  });
  await shot('4-visor-video', true);

  await B('renderizadores de YouTube, Drive, imagen, texto y audio', async function () {
    await page.evaluate(function () {
      var base = { postId: 'Eunacom2026/2200', msgId: 2200, url: 'https://t.me/Eunacom2026/2200', peso: '1.2 MB', tipo: 'documento', destino: 'general', capituloId: 'complementario', seccionId: null, posibleCuestionario: false, confianza: 0.5 };
      window.TGDATA.recursos.push(Object.assign({}, base, { id: 'T-yt', titulo: 'Clase de Cardiología', texto: 'Mira la clase: https://youtu.be/dQw4w9WgXcQ' }));
      window.TGDATA.recursos.push(Object.assign({}, base, { id: 'T-drive', titulo: 'Diapositivas en Drive', texto: 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz12345/view' }));
      window.TGDATA.recursos.push(Object.assign({}, base, { id: 'T-img', titulo: 'Esquema de insuficiencia cardiaca', nombreArchivo: 'esquema-ic.png' }));
      window.TGDATA.recursos.push(Object.assign({}, base, { id: 'T-txt', titulo: 'Perla clínica de nefrología', texto: 'La hiponatremia hipoosmolar con volumen extracelular bajo se maneja con suero fisiológico.\n\n- Medir sodio urinario\n- Corregir no más de 10 mEq/L al día\n- Vigilar síntomas neurológicos' }));
      window.TGDATA.recursos.push(Object.assign({}, base, { id: 'T-aud', titulo: 'Nota de voz: auscultación cardiaca', nombreArchivo: 'auscultacion.mp3' }));
    });
    const casos = [
      ['T-yt', '.visor-video', 'youtube'],
      ['T-drive', '.visor-iframe', 'drive'],
      ['T-img', '.visor-galeria', 'imagen'],
      ['T-txt', '.visor-lectura', 'texto'],
      ['T-aud', '.visor-audio', 'audio'],
    ];
    const res = [];
    for (let i = 0; i < casos.length; i++) {
      await page.evaluate(function (id) { navigate('visor|' + id); }, casos[i][0]);
      await sleep(1400);
      const info = await page.evaluate(function (sel) { return !!document.querySelector(sel); }, casos[i][1]);
      res.push(casos[i][2] + ':' + (info ? 'OK' : 'FALTA'));
      if (i === 2) await shot('5-visor-imagen', true);
      if (i === 3) await shot('6-visor-texto', true);
    }
    console.log('   ' + res.join(' · '));
    if (res.some(function (x) { return /FALTA/.test(x); })) throw new Error(res.join(' '));
  });

  await B('filtro por formato en la sección', async function () {
    await page.evaluate(function () { navigate('sec|6'); });
    await sleep(1700);
    await page.$$eval('[data-secfiltro]', function (bs) {
      var b = bs.filter(function (x) { return /PDFs/.test(x.innerText || ''); })[0];
      if (b) b.click();
    });
    await sleep(1100);
    const r = await page.evaluate(function () {
      var todos = [].slice.call(document.querySelectorAll('#content .card, #content .tg-row'));
      return { total: todos.length, visibles: todos.filter(function (e) { return e.offsetParent !== null; }).length };
    });
    if (r.visibles < 1) throw new Error('el filtro ocultó todo');
    console.log('   visibles tras filtrar PDFs:', r.visibles, 'de', r.total);
  });

  await B('responsive móvil sin desbordes', async function () {
    await page.setViewport({ width: 390, height: 844 });
    await page.evaluate(function () { navigate('visor|T-txt'); });
    await sleep(1500);
    const o = await page.evaluate(function () {
      return { ancho: document.documentElement.scrollWidth, ventana: window.innerWidth, marca: !!document.querySelector('.brand-mobile, .brand-mark') };
    });
    if (o.ancho > o.ventana + 4) throw new Error('desborde: ' + o.ancho + ' > ' + o.ventana);
    if (!o.marca) throw new Error('sin logo en móvil');
    await shot('7-movil-visor', true);
    await page.setViewport({ width: 1440, height: 950 });
  });

  console.log('ERRORES: ' + errors.length);
  errors.slice(0, 8).forEach(function (e) { console.log('   ! ' + e); });
  console.log('404s: ' + bad404.length);
  bad404.slice(0, 8).forEach(function (e) { console.log('   ! ' + e); });
  await browser.close();
  srv.close();
});
