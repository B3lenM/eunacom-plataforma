'use strict';
// ── helpers ──
function $(s, c) { return (c || document).querySelector(s); }
function $$(s, c) { return Array.from((c || document).querySelectorAll(s)); }
function norm(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function ico(name, size) { return '<i data-lucide="' + name + '"' + (size ? ' style="width:' + size + 'px;height:' + size + 'px"' : '') + '></i>'; }
function refreshIcons() { if (window.lucide) window.lucide.createIcons(); }

// ── markdown ──
function inline(t) { return esc(t).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*([^*]+)\*/g, '$1<em>$2</em>'); }
function parseRow(line) { var s = line.trim(); if (s[0] === '|') s = s.slice(1); if (s[s.length - 1] === '|') s = s.slice(0, -1); return s.split('|').map(function (x) { return x.trim(); }); }
function md(src) {
  if (!src) return '';
  var lines = String(src).replace(/\r\n?/g, '\n').split('\n');
  var out = [], i = 0;
  while (i < lines.length) {
    var t = lines[i].trim();
    var cal = t.match(/^:::(\w+)\s*$/);
    if (cal) {
      var kind = cal[1].toLowerCase(), buf = []; i++;
      while (i < lines.length && !/^:::\s*$/.test(lines[i].trim())) { buf.push(lines[i]); i++; }
      i++;
      out.push('<div class="callout' + (kind === 'warning' || kind === 'warn' ? ' warn' : '') + '">' + buf.map(inline).join('<br>') + '</div>');
      continue;
    }
    var h = t.match(/^(#{1,4})\s+(.*)$/);
    if (h) { out.push('<h' + (h[1].length + 1) + '>' + inline(h[2]) + '</h' + (h[1].length + 1) + '>'); i++; continue; }
    if (/^---+$/.test(t)) { out.push('<hr style="border:0;border-top:1px solid var(--line);margin:14px 0">'); i++; continue; }
    if (t.indexOf('|') >= 0 && lines[i + 1] && /^\|?[\s:\-|]+\|?$/.test(lines[i + 1].trim())) {
      var header = parseRow(t); i += 2; var rows = [];
      while (i < lines.length && lines[i].trim().indexOf('|') >= 0) { rows.push(parseRow(lines[i].trim())); i++; }
      out.push('<table><thead><tr>' + header.map(function (c) { return '<th>' + inline(c) + '</th>'; }).join('') + '</tr></thead><tbody>' + rows.map(function (r) { return '<tr>' + r.map(function (c) { return '<td>' + inline(c) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>');
      continue;
    }
    if (!t) { i++; continue; }
    if (/^[-*]\s+/.test(t)) { out.push('<ul>'); while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) { out.push('<li>' + inline(lines[i].trim().replace(/^[-*]\s+/, '')) + '</li>'); i++; } out.push('</ul>'); continue; }
    if (/^\d+[.)]\s+/.test(t)) { out.push('<ol>'); while (i < lines.length && /^\d+[.)]\s+/.test(lines[i].trim())) { out.push('<li>' + inline(lines[i].trim().replace(/^\d+[.)]\s+/, '')) + '</li>'); i++; } out.push('</ol>'); continue; }
    out.push('<p>' + inline(t) + '</p>'); i++;
  }
  return out.join('');
}

// ── fetch de datos: en producción (Firebase) auth-guard define window.dataFetch
//    que firma la petición a la Netlify Function con el ID token (contenido protegido).
function dfetch(url, opts) {
  var f = (typeof window !== 'undefined') ? window.dataFetch : null;
  return f ? f(url, opts) : fetch(url, opts);
}
// ── datos (carga por demanda con caché) ──
var DATA = {};
function loadData(name) {
  if (DATA[name]) return Promise.resolve(DATA[name]);
  return dfetch('assets/data/' + name + '.json').then(function (r) {
    if (!r.ok) throw new Error('HTTP ' + r.status + ' · ' + name);
    return r.json();
  }).then(function (d) { DATA[name] = d; return d; }).catch(function (e) { console.error('loadData', name, e); DATA[name] = null; return null; });
}

// ── estado + progreso ──
var state = { view: 'inicio', mod: 0, spec: 0, cls: -1, m: 0, s: 0, e: -1, area: 0, aspec: 0, doc: 0, q: '', fc: 0, fcIdx: 0, rec: -1, mlMod: 0, mlNode: -1, vspec: 0, pruebasTab: 'ensayos', pruebasQ: '', practTab: 'banco', repTab: 'flash', bibTab: 'perfil', driveFolder: '' };
var PROG = {};
try { PROG = JSON.parse(localStorage.getItem('eunacom_web_v1') || '{}'); } catch (e) { PROG = {}; }
['seen', 'fav', 'quiz', 'exams', 'fc', 'rec', 'videos', 'hecho', 'pdf', 'pdfRead', 'tema'].forEach(function (k) { if (!PROG[k]) PROG[k] = {}; });
function save() { try { localStorage.setItem('eunacom_web_v1', JSON.stringify(PROG)); } catch (e) {} if (typeof window !== 'undefined' && typeof window.progresoSyncProgramar === 'function') { try { window.progresoSyncProgramar(); } catch (e) { } } }
function ck(m, s, i) { return m + '|' + s + '|' + i; }
function countClasses(mods) { var n = 0; (mods || []).forEach(function (m) { m.specialties.forEach(function (s) { n += s.classes.length; }); }); return n; }
// total de temas/clases del curso: usa el hub (secciones) y, si aún no cargó, el curso clásico
function totalClases() {
  var n = 0;
  (DATA.secciones || []).forEach(function (s) { (s.capitulos || []).forEach(function (c) { n += (c.temas || []).length; }); });
  if (!n) n = countClasses(DATA.curso || []);
  return n;
}
function seenCount() { return Object.keys(PROG.seen).length; }
function totalExamsDone() { return Object.keys(PROG.exams).length + Object.keys(PROG.rec).length; }

// mapa especialidad → portada
// Portadas auditadas una por una (contenido real de cada manual del temario 2026).
// NO reordenar sin abrir la imagen: cada cov_NN corresponde a un manual concreto.
var SPEC_COVERS = {
  cardiologia: 'cov_01', diabetes: 'cov_02', endocrinologia: 'cov_03', gastroenterologia: 'cov_04',
  hematologia: 'cov_05', infectologia: 'cov_06', nefrologia: 'cov_07', neurologia: 'cov_08', geriatria: 'cov_08',
  respiratorio: 'cov_09', neumologia: 'cov_09', reumatologia: 'cov_10', cirugia: 'cov_11', cxyanestesia: 'cov_11',
  traumatologia: 'cov_12', urologia: 'cov_13', otorrinolaringologia: 'cov_14', otorrino: 'cov_14',
  oftalmologia: 'cov_15', dermatologia: 'cov_16', psiquiatria: 'cov_17', pediatria: 'cov_18',
  obstetricia: 'cov_19', ginecologia: 'cov_20', saludpublica: 'cov_21'
};
function coverFor(specName, idSec) {
  var key = norm(specName).replace(/[^a-z]/g, '');
  var idKey = norm(idSec || '').replace(/[^a-z]/g, '');
  var file = SPEC_COVERS[key] || (idKey && SPEC_COVERS[idKey]);
  if (!file) { var k = Object.keys(SPEC_COVERS).find(function (x) { return key.indexOf(x) >= 0 || x.indexOf(key) >= 0; }); file = k ? SPEC_COVERS[k] : null; }
  if (!file) return '';
  return 'assets/img/tienda/' + file + '.jpg';
}
// portada de tema/mazo: devuelve '' cuando no hay certeza (se muestra un degradado en su lugar)
function coverSeguro(specName, idSec) { return coverFor(specName, idSec); }
// miniatura de YouTube con degradado pastel de respaldo (sin conexión o id ausente)
function ytThumb(v, size) {
  var id = (v && (v.youtubeId || '')) || '';
  var cl = size === 'sm' ? ' yt-thumb' : ' yt-thumb';
  var img = id ? '<img loading="lazy" decoding="async" src="https://img.youtube.com/vi/' + esc(id) + '/hqdefault.jpg" alt="" onerror="this.style.display=\'none\'">' : '';
  return '<div class="' + cl.trim() + '">' + img + '<div class="yt-play">' + ico('play', 20) + '</div></div>';
}
function favCount() { var n = 0; Object.keys(PROG.tema || {}).forEach(function (k) { if (PROG.tema[k] && PROG.tema[k].fav) n++; }); return n; }
// ruta al tema (tab Apuntes = "resumen") a partir de su id (t-…), o '' si no está cargado
function rutaTemaPorId(tid) {
  if (!tid) return '';
  var s = DATA.secciones || [];
  for (var si = 0; si < s.length; si++) {
    var caps = s[si].capitulos || [];
    for (var ci = 0; ci < caps.length; ci++) {
      var ts = caps[ci].temas || [];
      for (var ti = 0; ti < ts.length; ti++) if (ts[ti].id === tid) return 'tema|' + si + '|' + ci + '|' + ti + '|apuntes';
    }
  }
  return '';
}
// ruta (#tema|si|ci|ti) del tema del hub que contiene la clase con ese lesson de la especialidad
function rutaTemaDe(lesson, specName) {
  var secs = DATA.secciones || [];
  var sn = norm(specName);
  for (var si = 0; si < secs.length; si++) {
    var s = secs[si];
    if (sn && norm(s.nombre).indexOf(sn.split(' ')[0]) < 0) continue;
    for (var ci = 0; ci < s.capitulos.length; ci++) {
      var temas = s.capitulos[ci].temas;
      for (var ti = 0; ti < temas.length; ti++) if (temas[ti].lesson === lesson) return 'tema|' + si + '|' + ci + '|' + ti;
    }
  }
  return 'estudio';
}