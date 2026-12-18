// Test E2E · temario ordenado y coherente: secciones (orden canónico) · temas (lesson) ·
// PDFs (ordenados por tema, título = título del tema) · resúmenes (H1 + línea video/PDF) ·
// videos (siempre de la misma especialidad)
require('./_e2e.cjs')({
  port: 8938, email: 'qa.temario@eunacom.cl',
  checks: async function (page, sleep, B) {
    await B('secciones en orden canónico y temas/capítulos ordenados', async function () {
      const v = await page.evaluate(async function () {
        var sec = await loadSecciones();
        var asc = sec.every(function (x, i) { return i === 0 || sec[i - 1].orden < x.orden; });
        var caps = 0, temas = 0, desord = 0, pdfBad = 0, artOk = 0, conVideo = 0;
        sec.forEach(function (s) {
          s.capitulos.forEach(function (c, ci) {
            caps++;
            if (c.orden !== ci) desord++;
            c.temas.forEach(function (t, ti) {
              temas++;
              if (ti > 0 && c.temas[ti - 1].lesson > t.lesson) desord++;
              if (!t.pdf || t.pdf.titulo !== t.titulo) pdfBad++;
              var art = (t.clase && t.clase.art) || '';
              if (/^# /.test(art) && art.indexOf('**PDF:**') >= 0) artOk++;
              if ((t.videos || []).length) conVideo++;
            });
          });
        });
        return { n: sec.length, first: sec[0].id, last: sec[sec.length - 1].id, asc: asc, caps: caps,
          temas: temas, desord: desord, pdfBad: pdfBad, artOk: artOk, conVideo: conVideo };
      });
      if (v.n !== 23) throw new Error('secciones: ' + v.n);
      if (v.first !== 'cardio' || v.last !== 'fundamentos') throw new Error('orden: ' + v.first + '…' + v.last);
      if (!v.asc) throw new Error('orden de secciones no ascendente');
      if (v.desord) throw new Error('capítulos/temas desordenados: ' + v.desord);
      if (v.temas !== 544) throw new Error('temas: ' + v.temas);
      if (v.pdfBad) throw new Error('pdf.titulo != tema.titulo en ' + v.pdfBad);
      if (v.artOk < v.temas) throw new Error('resúmenes sin H1/línea PDF: ' + (v.temas - v.artOk));
      if (v.conVideo < 430) throw new Error('temas con video: ' + v.conVideo);
      console.log('   ', JSON.stringify(v));
    });

    await B('libros: PDFs ordenados por tema y títulos coherentes con el temario', async function () {
      const v = await page.evaluate(async function () {
        var L = await loadLibros();
        var sec = await loadSecciones();
        var map = {};
        sec.forEach(function (s) { s.capitulos.forEach(function (c) { c.temas.forEach(function (t) { if (t.pdf) map[t.pdf.capDir + '/' + t.pdf.file] = t.titulo; }); }); });
        var desord = 0, mismatch = 0, total = 0;
        (L.modulos || []).forEach(function (m) {
          m.capitulos.forEach(function (c) {
            var nums = c.pdfs.map(function (p) { return p.tema; });
            if (nums.join(',') !== nums.slice().sort(function (a, b) { return a - b; }).join(',')) desord++;
            c.pdfs.forEach(function (p) {
              total++;
              var k = c.dir + '/' + p.file;
              if (map[k] && map[k] !== p.titulo) mismatch++;
            });
          });
        });
        return { desord: desord, mismatch: mismatch, total: total };
      });
      if (v.desord) throw new Error('capítulos con PDFs desordenados: ' + v.desord);
      if (v.mismatch) throw new Error('títulos de PDF incoherentes: ' + v.mismatch);
      if (v.total !== 547) throw new Error('PDFs: ' + v.total);
    });

    await B('ningún tema tiene un video de otra especialidad', async function () {
      const v = await page.evaluate(async function () {
        var V = await loadData('videos');
        var sec = await loadSecciones();
        var ok = {};
        (V.especialidades || []).forEach(function (e) { ok[e.id] = {}; (e.videos || []).forEach(function (x) { ok[e.id][x.id] = 1; }); });
        var bad = 0, tot = 0;
        sec.forEach(function (s) { s.capitulos.forEach(function (c) { c.temas.forEach(function (t) { (t.videos || []).forEach(function (x) { tot++; if (!(ok[s.id] && ok[s.id][x.id])) bad++; }); }); }); });
        return { bad: bad, tot: tot };
      });
      if (v.bad) throw new Error('videos de otra especialidad: ' + v.bad + '/' + v.tot);
    });

    await B('UI Estudio: la primera tarjeta es Cardiología (orden canónico)', async function () {
      await page.evaluate(function () { navigate('estudio'); });
      await sleep(1800);
      const v = await page.evaluate(function () {
        var h = document.querySelector('#content .grid h3');
        var c = document.querySelector('[data-nav^="sec|"]');
        return { first: h ? h.innerText : '', nav: c ? c.getAttribute('data-nav') : '' };
      });
      if (!/Cardiolog/i.test(v.first)) throw new Error('primera sección: ' + v.first);
      if (v.nav !== 'sec|0') throw new Error('data-nav: ' + v.nav);
    });
  }
});
