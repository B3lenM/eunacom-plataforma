#!/usr/bin/env node
// mejorar_temario.cjs · ordena y alinea temas ↔ PDFs ↔ videos ↔ resúmenes
//   Uso: node tools/mejorar_temario.cjs            → dry-run (informe, no escribe)
//        node tools/mejorar_temario.cjs --apply    → aplica (con backup en backups/temario/<ts>/)
//
// 1) ORDEN + TÍTULOS (determinista)
//    · secciones.json: secciones ordenadas según clases-v3-index.json (módulo → especialidad),
//      capítulos por `orden`, temas por `lesson`; se guarda `orden` y `modulo` en cada sección.
//    · libros.json: módulos/capítulos por nombre, pdfs por `tema`; `pdf.titulo` = título del tema
//      (corrige los títulos con mojibake tipo «Neumot rax»); pdf.titulo y tema.pdf.titulo alineados.
// 2) VIDEOS (heurístico, conservador)
//    · se conserva el video asignado si su título se parece al tema; se quita si no;
//      a los temas sin video se les asigna el mejor video libre de su especialidad;
//      lo que no casa vuelve a general.videos (no se pierde nada).
// 3) RESÚMENES (clase.art)
//    · la H1 del resumen pasa a ser el título del tema (se añade si falta);
//    · se encabeza con «Video de este tema» y «PDF» cuando existen.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const D = path.join(ROOT, 'eunacom_web', 'assets', 'data');
const F = { sec: path.join(D, 'secciones.json'), lib: path.join(D, 'libros.json'), idx: path.join(D, 'clases-v3-index.json') };
const APPLY = process.argv.includes('--apply');

function norm(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ').trim();
}
const STOP = new Set(['de', 'del', 'la', 'el', 'en', 'y', 'a', 'los', 'las', 'con', 'por', 'para', 'un', 'una', 'al', 'se', 'su', 'sus', 'que', 'o', 'e', 'sobre', 'lo', 'como', 'mas', 'capitulo', 'tema', 'del', 'las']);
const GENERIC = new Set(['tratamiento', 'manejo', 'generalidades', 'introduccion', 'definicion', 'diagnostico', 'clinica', 'casos', 'caso', 'general', 'bases', 'repaso', 'resumen', 'actualizacion', 'nuevo', 'nuevas', 'parte', 'guia', 'aguda', 'agudo', 'cronica', 'cronico', 'simple', 'basica', 'basico', 'primera', 'segunda', 'final', 'diferencias', 'entre', 'farmacos', 'tipos', 'clasificacion', 'criterios', 'general', 'integral', 'avanzado', 'avanzada']);
function toks(s) { return norm(s).split(' ').filter(function (w) { return w.length > 2 && !STOP.has(w); }); }
function sameT(x, y) {
  if (x === y) return true;
  if (x.length < 5 || y.length < 5) return false;
  const n = Math.min(6, x.length, y.length);
  return x.slice(0, n) === y.slice(0, n);
}
function sim(a, b) {
  const A = toks(a), B = toks(b);
  if (!A.length || !B.length) return { s: 0, fuerte: false };
  const used = new Array(B.length).fill(false); let hit = 0, fuerte = false;
  A.forEach(function (x) {
    for (let j = 0; j < B.length; j++) {
      if (!used[j] && sameT(x, B[j])) { used[j] = true; hit++; if (!GENERIC.has(x) && !GENERIC.has(B[j]) && x.length >= 3) fuerte = true; break; }
    }
  });
  const jac = hit / (A.length + B.length - hit);
  return { s: jac, fuerte: fuerte };
}

// ── orden canónico (clases-v3-index) ──
const CANON = {
  cardio: 'cardiologia', gastro: 'gastroenterologia', respiratorio: 'neumologia', nefro: 'nefrologia',
  diabetes: 'diabetes', endocrino: 'endocrinologia', hemato: 'hematologia', infecto: 'infectologia',
  reuma: 'reumatologia', neuro: 'neurologia', 'geriatría': 'neurologia', cxyanestesia: 'cirugia',
  trauma: 'traumatologia', uro: 'urologia', otorrino: 'otorrino', oftalmo: 'oftalmologia',
  dermato: 'dermatologia', 'psiquiatría': 'psiquiatria', 'pediatría': 'pediatria',
  obstetricia: 'obstetricia', ginecologia: 'ginecologia', 'saludpública': 'saludpublica'
};
const SUB = { neurologia: ['neuro', 'geriatría'] };

const secJ = JSON.parse(fs.readFileSync(F.sec, 'utf8'));
const libJ = JSON.parse(fs.readFileSync(F.lib, 'utf8'));
const idxJ = JSON.parse(fs.readFileSync(F.idx, 'utf8'));
const secciones = secJ.secciones;

const rep = { secciones: 0, capsOrdenados: 0, temasOrdenados: 0, pdfsOrdenados: 0, titulosPdf: 0,
  videosQuitados: 0, videosPuestos: 0, videosMantenidos: 0, temasConVideoAntes: 0, temasConVideoDespues: 0,
  resH1Puesta: 0, resH1Cambiada: 0, resContexto: 0, cambios: [], sinVideo: [] };

// ── 1 · orden canónico de secciones ──
const pos = {};
idxJ.modules.forEach(function (m, mi) {
  m.specialties.forEach(function (sp, si) {
    pos[sp.key] = { mi: mi, si: si, mod: m.name, esp: sp.name };
  });
});
function rank(s) {
  const key = CANON[s.id];
  const p = key && pos[key];
  if (!p) return [99, 99, 99, norm(s.nombre)];
  let sub = 0;
  if (SUB[key]) { const i = SUB[key].indexOf(s.id); sub = i < 0 ? 0 : i; }
  return [p.mi, p.si, sub, norm(s.nombre)];
}
secciones.sort(function (a, b) {
  const ra = rank(a), rb = rank(b);
  for (let i = 0; i < 3; i++) if (ra[i] !== rb[i]) return ra[i] - rb[i];
  return String(ra[3]).localeCompare(String(rb[3]), 'es');
});
secciones.forEach(function (s, i) {
  const key = CANON[s.id], p = key && pos[key];
  s.orden = i + 1;
  s.modulo = p ? p.mod : 'Otros';
  s.especialidad = p ? p.esp : s.nombre;
  rep.secciones += (i + 1);
  const caps = s.capitulos.slice().sort(function (a, b) { return (a.orden || 0) - (b.orden || 0); });
  caps.forEach(function (c, ci) {
    if (c.orden !== ci) rep.capsOrdenados++;
    c.orden = ci;
    const antes = c.temas.map(function (t) { return t.lesson; }).join(',');
    c.temas.sort(function (a, b) { return (a.lesson || 0) - (b.lesson || 0); });
    if (antes !== c.temas.map(function (t) { return t.lesson; }).join(',')) rep.temasOrdenados++;
  });
});

// ── 2 · libros: orden + títulos de PDF desde el tema ──
const tituloPorPdf = {};
secciones.forEach(function (s) {
  s.capitulos.forEach(function (c) {
    c.temas.forEach(function (t) {
      if (!t.pdf) return;
      t.pdf.titulo = t.titulo;                                    // pdf.titulo = título del tema
      tituloPorPdf[t.pdf.capDir + '/' + t.pdf.file] = t.titulo;
    });
  });
});
libJ.modulos.sort(function (a, b) { return String(a.modulo).localeCompare(String(b.modulo)); });
libJ.modulos.forEach(function (m) {
  m.capitulos.sort(function (a, b) { return String(a.dir).localeCompare(String(b.dir)); });
  m.capitulos.forEach(function (c) {
    const antes = c.pdfs.map(function (p) { return p.tema; }).join(',');
    c.pdfs.sort(function (a, b) { return (a.tema || 0) - (b.tema || 0); });
    if (antes !== c.pdfs.map(function (p) { return p.tema; }).join(',')) rep.pdfsOrdenados++;
    c.pdfs.forEach(function (p) {
      const k = c.dir + '/' + p.file;
      if (tituloPorPdf[k] && p.titulo !== tituloPorPdf[k]) { p.titulo = tituloPorPdf[k]; rep.titulosPdf++; }
    });
    c.n = c.pdfs.length;
  });
});

// ── 3 · videos: re-mapeo conservador (misma especialidad, por similitud de título) ──
const vj = JSON.parse(fs.readFileSync(path.join(D, 'videos.json'), 'utf8'));
const vBySec = {};
vj.especialidades.forEach(function (e) { vBySec[e.id] = (e.videos || []).slice(); });
function slim(v) { return { id: v.id, titulo: v.titulo, url: v.url, youtubeId: v.youtubeId, comentario: v.comentario == null ? null : v.comentario }; }
secciones.forEach(function (s) {
  s.capitulos.forEach(function (c) { c.temas.forEach(function (t) { if ((t.videos || []).length) rep.temasConVideoAntes++; }); });
});
secciones.forEach(function (s) {
  const pool = vBySec[s.id] || [];
  const temas = [];
  s.capitulos.forEach(function (c) { c.temas.forEach(function (t) { temas.push(t); }); });
  const libre = new Map(pool.map(function (v) { return [v.id, v]; }));
  temas.forEach(function (t) {
    const keep = [];
    (t.videos || []).forEach(function (v) {
      const full = libre.get(v.id) || v;
      const r = sim(t.titulo, full.titulo || v.titulo || '');
      const keepIt = (r.s >= 0.45) || (r.s >= 0.3 && r.fuerte);
      if (keepIt && keep.length < 2) { keep.push({ v: slim(full), s: r.s }); libre.delete(v.id); rep.videosMantenidos++; }
      else { rep.videosQuitados++; rep.cambios.push({ sec: s.id, tema: t.titulo, accion: 'QUITADO', video: v.titulo || v.id, score: Math.round(r.s * 100) / 100 }); }
    });
    t.videos = keep.map(function (k) { return k.v; });
    t._sc = keep.length ? Math.max.apply(null, keep.map(function (k) { return k.s; })) : 0;
  });
  temas.forEach(function (t) {
    let best = null, bs = 0;
    libre.forEach(function (v) {
      const r = sim(t.titulo, v.titulo || '');
      if (r.fuerte && r.s >= 0.5 && r.s > bs) { bs = r.s; best = v; }
    });
    if (!best) return;
    if (!(t.videos || []).length) {
      t.videos = [slim(best)];
      libre.delete(best.id);
      rep.videosPuestos++;
      rep.cambios.push({ sec: s.id, tema: t.titulo, accion: 'PUESTO', video: best.titulo, score: Math.round(bs * 100) / 100 });
    } else if (bs >= (t._sc || 0) + 0.15) {
      (t.videos || []).forEach(function (o) {
        const full = pool.filter(function (x) { return x.id === o.id; })[0];
        if (full) { libre.set(full.id, full); rep.videosQuitados++; }
        rep.cambios.push({ sec: s.id, tema: t.titulo, accion: 'REEMPLAZADO', video: o.titulo || o.id, score: Math.round(bs * 100) / 100 });
      });
      t.videos = [slim(best)];
      libre.delete(best.id);
      rep.videosPuestos++;
      rep.cambios.push({ sec: s.id, tema: t.titulo, accion: 'PUESTO', video: best.titulo, score: Math.round(bs * 100) / 100 });
    }
    delete t._sc;
  });
  temas.forEach(function (t) { delete t._sc; });
  s.general = s.general || {};
  s.general.videos = Array.from(libre.values()).map(slim);
  temas.forEach(function (t) { if ((t.videos || []).length) rep.temasConVideoDespues++; else rep.sinVideo.push(s.id + ' · ' + t.titulo); });
});

// ── 4 · resúmenes: H1 = título del tema + línea de contexto (video · PDF) ──
secciones.forEach(function (s) {
  s.capitulos.forEach(function (c) {
    c.temas.forEach(function (t) {
      const cl = t.clase || (t.clase = {});
      let art = String(cl.art || '').replace(/^\s+/, '');
      const m = art.match(/^#\s+(.+)$/m);
      if (m) {
        if (norm(m[1]) !== norm(t.titulo)) rep.resH1Cambiada++;
        art = art.replace(/^#\s+.+\n?/m, '').replace(/^\s+/, '');   // se quita la H1 de donde esté
      } else rep.resH1Puesta++;
      // línea de contexto (solo si no existe ya)
      let linea = '';
      if (art.indexOf('**Video de este tema:**') < 0 && art.indexOf('**PDF:**') < 0) {
        const v = (t.videos || [])[0];
        const partes = [];
        if (v && v.titulo) partes.push('**Video de este tema:** ' + v.titulo + '.');
        if (t.pdf && t.pdf.file) {
          const et = String(t.pdf.file).replace(/^Tema_/, '').replace(/\.pdf$/i, '').replace(/_/g, ' ')
            .replace(/^([0-9.]+)\s+/, 'Tema $1 — ');
          partes.push('**PDF:** ' + et + '.');
        }
        if (partes.length) { linea = partes.join(' '); rep.resContexto++; }
      }
      cl.art = '# ' + t.titulo + (linea ? '\n\n' + linea : '') + '\n\n' + art;
    });
  });
});

// ── 5 · informe / escritura ──
console.log('\n== INFORME mejorar_temario ' + (APPLY ? '(APLICANDO)' : '(dry-run)') + ' ==');
console.log('orden:', secciones.map(function (s) { return s.id; }).join(' → '));
console.log('capítulos reordenados:', rep.capsOrdenados, '| capítulos con temas reordenados:', rep.temasOrdenados);
console.log('libros: capítulos con PDFs reordenados:', rep.pdfsOrdenados, '| títulos de PDF corregidos:', rep.titulosPdf);
console.log('videos: mantenidos', rep.videosMantenidos, '| quitados', rep.videosQuitados, '| puestos', rep.videosPuestos,
  '| temas con video', rep.temasConVideoAntes, '→', rep.temasConVideoDespues, '| temas sin video:', rep.sinVideo.length);
console.log('resúmenes: H1 añadida', rep.resH1Puesta, '| H1 corregida', rep.resH1Cambiada, '| con línea video/PDF', rep.resContexto);
console.log('\ncambios de video (muestra de', rep.cambios.length + '):');
rep.cambios.slice(0, 20).forEach(function (c) {
  console.log('  ·', c.sec, '|', c.tema, '|', c.accion, '|', c.video, c.score ? '(' + c.score + ')' : '');
});

if (APPLY) {
  const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const bdir = path.join(ROOT, 'backups', 'temario', ts);
  fs.mkdirSync(bdir, { recursive: true });
  fs.copyFileSync(F.sec, path.join(bdir, 'secciones.json'));
  fs.copyFileSync(F.lib, path.join(bdir, 'libros.json'));
  fs.writeFileSync(F.sec, JSON.stringify(secJ, null, 1) + '\n');
  fs.writeFileSync(F.lib, JSON.stringify(libJ));
  const out = ['# Re-mapeo de videos (tools/mejorar_temario.cjs)', '', 'Generado: ' + ts, '',
    '| Métrica | Antes | Después |', '|---|---|---|',
    '| Temas con video | ' + rep.temasConVideoAntes + ' | ' + rep.temasConVideoDespues + ' |',
    '| Temas sin video | ' + (544 - rep.temasConVideoAntes) + ' | ' + rep.sinVideo.length + ' |',
    '| Videos quitados | — | ' + rep.videosQuitados + ' |',
    '| Videos puestos | — | ' + rep.videosPuestos + ' |', '',
    '## Cambios (todos)', '', '| Sección | Tema | Acción | Video | Score |', '|---|---|---|---|---|'];
  rep.cambios.forEach(function (c) {
    out.push('| ' + c.sec + ' | ' + String(c.tema).replace(/\|/g, '/') + ' | ' + c.accion + ' | ' + String(c.video).replace(/\|/g, '/') + ' | ' + (c.score || '') + ' |');
  });
  out.push('', '## Temas sin video (' + rep.sinVideo.length + ')', '');
  rep.sinVideo.forEach(function (x) { out.push('- ' + x); });
  fs.writeFileSync(path.join(ROOT, 'docs', 'TEMARIO_VIDEOS.md'), out.join('\n') + '\n');
  console.log('\n✔ escrito: secciones.json, libros.json · backup en backups/temario/' + ts + ' · docs/TEMARIO_VIDEOS.md');
} else {
  console.log('\n(dry-run) añade --apply para escribir');
}




