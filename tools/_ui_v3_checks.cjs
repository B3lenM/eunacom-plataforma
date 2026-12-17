// Comprobaciones de tools/test_ui_v3.cjs
module.exports = async function (page, sleep, B, OUT, codigo) {
  await B('shell nuevo: 6 secciones, sidebar y sin la barra vieja de 11 pestañas', async function () {
    const v = await page.evaluate(function () {
      return {
        tabsViejas: document.querySelectorAll('.viewtabs').length,
        navItems: Array.from(document.querySelectorAll('#nav .item')).map(function (b) { return (b.innerText || '').trim(); }),
        botnav: !!document.querySelector('.botnav'),
        streak: !!document.querySelector('#streakChip'),
        homeHero: !!document.querySelector('.home-hero'),
        quick: document.querySelectorAll('.quick-4 .card').length,
        retoCard: !!document.querySelector('.home-reto'),
      };
    });
    if (v.tabsViejas) throw new Error('sigue existiendo .viewtabs');
    ['Inicio', 'Estudio', 'Practicar', 'Mi progreso', 'Repaso', 'Biblioteca'].forEach(function (s) {
      if (!v.navItems.some(function (t) { return t.indexOf(s) >= 0; })) throw new Error('falta sección ' + s);
    });
    if (!v.botnav) throw new Error('falta bottom-nav');
    if (!v.homeHero) throw new Error('falta el hero de inicio');
    if (v.quick !== 4) throw new Error('accesos rápidos: ' + v.quick);
    if (!v.retoCard) throw new Error('falta la tarjeta del reto en Inicio');
    console.log('   secciones:', v.navItems.slice(0, 6).join(' · '));
  });
  await page.screenshot({ path: OUT + '/1-inicio.png' });

  await B('Practicar: 5 sub-pestañas y catálogo de cuestionarios', async function () {
    await page.evaluate(function () { navigate('practicar|banco'); });
    await sleep(2400);
    const v = await page.evaluate(function () {
      return { chips: document.querySelectorAll('.subnav .chip').length, cards: document.querySelectorAll('#content .cuest-card, #content .card').length };
    });
    if (v.chips !== 5) throw new Error('chips: ' + v.chips);
    if (!v.cards) throw new Error('sin catálogo');
  });
  await page.screenshot({ path: OUT + '/2-practicar.png' });

  await B('Reto diario: 10 preguntas de 10 especialidades distintas', async function () {
    await page.evaluate(function () { navigate('reto'); });
    await sleep(7000);
    const v = await page.evaluate(function () {
      var esp = {};
      document.querySelectorAll('.rto-q .badge.tg').forEach(function (b) { esp[(b.innerText || '').trim()] = 1; });
      return {
        hero: !!document.querySelector('.reto-hero'),
        qs: document.querySelectorAll('.rto-q').length,
        alts: document.querySelectorAll('.rto-q .opt-main').length,
        esp: Object.keys(esp),
        subnav: document.querySelectorAll('.subnav .chip').length,
      };
    });
    if (!v.hero) throw new Error('no se pintó el hero del reto');
    if (v.qs !== 10) throw new Error('preguntas del reto: ' + v.qs);
    if (v.esp.length !== 10) throw new Error('especialidades distintas: ' + v.esp.length + ' → ' + v.esp.join(', '));
    if (v.alts < 20) throw new Error('alternativas: ' + v.alts);
    console.log('   especialidades:', v.esp.join(', '));
  });
  await page.screenshot({ path: OUT + '/3-reto.png' });

  await B('Reto: responder da corrección inline y guarda en localStorage', async function () {
    await page.click('.rto-q .opt-main');
    await sleep(800);
    const v = await page.evaluate(function () {
      var q = document.querySelector('.rto-q');
      var prog = JSON.parse(localStorage.getItem('eunacom_web_v1') || '{}');
      var resp = (prog.cuest && prog.cuest.resp) || {};
      return {
        corregida: !!q.querySelector('.q-exp'),
        marcadas: q.querySelectorAll('.opt-main.good, .opt-main.bad, .opt-main.sel').length,
        guardadas: Object.keys(resp).length,
        contador: ((document.querySelector('[data-rto-progreso]') || {}).textContent || '').trim(),
      };
    });
    if (!v.corregida) throw new Error('no apareció la corrección inline');
    if (!v.marcadas) throw new Error('no se marcaron alternativas');
    if (!v.guardadas) throw new Error('no quedó guardado en localStorage');
    console.log('   contador:', v.contador, '· respuestas guardadas:', v.guardadas);
  });

  await B('Inicio: dashboard con hero, KPIs, reto y accesos (sin catálogos duplicados)', async function () {
    await page.evaluate(function () { navigate('home'); });
    await sleep(1200);
    const v = await page.evaluate(function () {
      return { hero: !!document.querySelector('.home-hero'), kpis: document.querySelectorAll('.kpi-card').length,
        reto: !!document.querySelector('.home-reto'), accesos: document.querySelectorAll('.quick-4 .card').length,
        gridViejo: document.querySelectorAll('#content .grid .course-cover').length };
    });
    if (!v.hero) throw new Error('sin hero');
    if (v.kpis !== 3) throw new Error('kpis: ' + v.kpis);
    if (!v.reto) throw new Error('sin tarjeta de reto');
    if (v.accesos !== 4) throw new Error('accesos: ' + v.accesos);
    if (v.gridViejo) throw new Error('quedan catálogos duplicados en Inicio (' + v.gridViejo + ')');
  });

  await B('Repaso: 4 sub-pestañas (Repaso de hoy · Flashcards · MedLingo · Favoritas) y catálogo de flashcards', async function () {
    await page.evaluate(function () { navigate('repaso|flash'); });
    await sleep(2400);
    const v = await page.evaluate(function () { return { chips: document.querySelectorAll('.subnav .chip').length, cards: document.querySelectorAll('#content .card').length }; });
    if (v.chips !== 4) throw new Error('chips: ' + v.chips);
    if (!v.cards) throw new Error('sin mazos');
  });

  await B('Biblioteca: 7 sub-pestañas y Perfil V3', async function () {
    await page.evaluate(function () { navigate('biblioteca|perfil'); });
    await sleep(2400);
    const v = await page.evaluate(function () { return { chips: document.querySelectorAll('.subnav .chip').length, tables: document.querySelectorAll('#content table, #content .card').length }; });
    if (v.chips !== 7) throw new Error('chips: ' + v.chips);
    if (!v.tables) throw new Error('sin contenido de perfil');
  });

  await B('Material de curso (Drive): catálogo de carpetas, archivos y visor /preview', async function () {
    await page.evaluate(function () { navigate('biblioteca|drive'); });
    await sleep(2400);
    const v = await page.evaluate(function () {
      return { cards: document.querySelectorAll('.dm-card').length,
        titulo: (document.querySelector('.h2') || {}).innerText || '',
        carpetas: (DATA.drive_material || {}).carpetas || [] };
    });
    if (v.cards !== 22) throw new Error('tarjetas de carpetas: ' + v.cards);
    if (!/Material de curso/.test(v.titulo)) throw new Error('título: ' + v.titulo);
    const c0 = v.carpetas.filter(function (c) { return c.nombre.indexOf('CARDIOLOG') >= 0; })[0];
    await page.evaluate(function (id) { navigate('biblioteca|drive|' + id); }, c0.id);
    await sleep(1600);
    const v2 = await page.evaluate(function () {
      return { rows: document.querySelectorAll('.dm-row').length,
        preview: document.querySelectorAll('[data-dm-prev]').length,
        enlaces: document.querySelectorAll('.dm-row a[target="_blank"]').length };
    });
    if (!v2.rows) throw new Error('sin filas en la carpeta');
    if (!v2.preview) throw new Error('sin botones Ver aquí (PDF)');
    if (!v2.enlaces) throw new Error('sin enlaces a Drive');
    await page.click('[data-dm-prev]');
    await sleep(900);
    const v3 = await page.evaluate(function () {
      var f = document.querySelector('#dmOverlay iframe.dm-frame');
      return { overlay: !!document.querySelector('#dmOverlay'), src: f ? f.getAttribute('src') : '' };
    });
    if (!v3.overlay || !/drive\.google\.com\/file\/d\/.+\/preview/.test(v3.src || '')) throw new Error('visor Drive: ' + JSON.stringify(v3));
    await page.evaluate(function () { dmCerrar(); });
    await sleep(300);
    console.log('   carpetas:', v.cards, '· archivos en carpeta:', v2.rows, '· visor:', v3.src.slice(0, 56));
  });

  await B('Telegram: botón Descargar con nombre completo y extensión (.pdf)', async function () {
    const v = await page.evaluate(function () {
      var r = { id: 'x1', titulo: '5. NEFROLOGIA CUESTIONARIOS Lia', nombreArchivo: '5. NEFROLOGIA CUESTIONARIOS Lia.pdf', rutaLocal: 'assets/aportes/838__5._NEFROLOGIA_CUESTIONARIOS_Lia.pdf', peso: '8.72 MB', msgId: 838 };
      var nom = tgNombreDescarga(r);
      var fila = tgFila(r);
      var m = fila.match(/<a[^>]*download="([^"]+)"/);
      var sinExt = tgNombreDescarga({ nombreArchivo: 'Resumen cardio', rutaLocal: 'assets/aportes/x.pdf' });
      return { nom: nom, down: m ? m[1] : '', sinExt: sinExt, acciones: tgAcciones ? 1 : 0 };
    });
    if (!/\.pdf$/.test(v.nom)) throw new Error('nombre sin extensión: ' + v.nom);
    if (!/\.pdf$/.test(v.down)) throw new Error('download sin extensión: ' + v.down);
    if (!/\.pdf$/.test(v.sinExt)) throw new Error('no añade la extensión: ' + v.sinExt);
    console.log('   nombre:', v.nom, '· download:', v.down);
  });

  await B('PPT de Drive bajo el vídeo del tema + material extra en Biblioteca', async function () {
    const r = await page.evaluate(function () {
      var s = DATA.secciones || [];
      for (var si = 0; si < s.length; si++) for (var ci = 0; ci < s[si].capitulos.length; ci++) {
        var ts = s[si].capitulos[ci].temas || [];
        for (var ti = 0; ti < ts.length; ti++) if (ts[ti].id === 't-hematologia-1') { openTema(si, ci, ti, 'video'); return true; }
      }
      return false;
    });
    if (!r) throw new Error('no se encontró el tema de prueba (t-hematologia-1)');
    await sleep(2000);
    const v1 = await page.evaluate(function () {
      var q = document.querySelectorAll('#temaVideo .dm-ppt');
      return { n: q.length, dentro: document.querySelectorAll('#temaVideo .dm-ppts').length,
        nombres: Array.prototype.map.call(q, function (x) { return (x.innerText || '').split('\n').filter(Boolean)[1] || ''; }) };
    });
    if (v1.dentro !== 1) throw new Error('sin bloque .dm-ppts bajo el video (' + v1.dentro + ')');
    if (v1.n < 2) throw new Error('PPT bajo hemato_2: ' + v1.n);
    await page.evaluate(function () {
      var s = DATA.secciones || [];
      for (var si = 0; si < s.length; si++) for (var ci = 0; ci < s[si].capitulos.length; ci++) {
        var ts = s[si].capitulos[ci].temas || [];
        for (var ti = 0; ti < ts.length; ti++) if (ts[ti].id === 't-infectologia-1') openTema(si, ci, ti, 'video');
      }
    });
    await sleep(1500);
    const v2 = await page.evaluate(function () { return document.querySelectorAll('#temaVideo .dm-ppt').length; });
    if (v2 < 1) throw new Error('PPT del tema sin video (Sepsis) no aparece: ' + v2);
    await page.evaluate(function () { navigate('biblioteca|drive'); });
    await sleep(2000);
    const v3 = await page.evaluate(function () {
      var t = (document.body.innerText || '');
      return { extra: document.querySelectorAll('.dm-rows .dm-row').length, titulo: /material extra/i.test(t) };
    });
    if (!v3.titulo || v3.extra < 2) throw new Error('material extra: ' + JSON.stringify(v3));
    console.log('   hemato_2:', v1.n, 'PPT · sepsis:', v2, '· extra:', v3.extra);
  });

  await B('Móvil 390px: bottom-nav visible y sin desborde horizontal', async function () {
    await page.setViewport({ width: 390, height: 844, isMobile: true });
    // la emulación móvil de Chrome recarga la página: se vuelve a entrar con el mismo código
    await page.reload({ waitUntil: 'networkidle2', timeout: 60000 });
    await sleep(3200);
    const gate = await page.evaluate(function () { var g = document.getElementById('authGate'); return !!(g && !g.hidden); });
    if (gate) {
      await page.evaluate(function () { var t = document.getElementById('agTabLogin'); if (t) t.click(); });
      await sleep(500);
      await page.evaluate(function (a) {
        document.getElementById('agEmail').value = a[0];
        document.getElementById('agPass').value = a[1];
        document.getElementById('agForm').dispatchEvent(new Event('submit', { cancelable: true }));
      }, ['qa.ui3@eunacom.cl', codigo]);
      await sleep(5000);
    }
    await page.evaluate(function () { if (typeof navigate === 'function') navigate('home'); });
    await sleep(1500);
    await page.screenshot({ path: OUT + '/4-movil-inicio.png' });
    const v = await page.evaluate(function () {
      var bn = document.querySelector('.botnav');
      return { disp: getComputedStyle(bn).display, items: bn.querySelectorAll('.bot-item').length,
        scroll: document.documentElement.scrollWidth, inner: window.innerWidth,
        sideHidden: getComputedStyle(document.querySelector('#side')).transform };
    });
    if (v.disp !== 'flex') throw new Error('botnav display: ' + v.disp);
    if (v.items !== 5) throw new Error('bot items: ' + v.items);
    if (v.scroll > v.inner + 2) throw new Error('desborde horizontal: ' + v.scroll + ' > ' + v.inner);
    await page.setViewport({ width: 1440, height: 980 });
  });
};
