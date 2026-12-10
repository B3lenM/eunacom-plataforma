'use strict';
function $(s, c) { return (c || document).querySelector(s); }
function $$(s, c) { return Array.from((c || document).querySelectorAll(s)); }
function norm(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function readJSON(id) { try { return JSON.parse(document.getElementById(id).textContent); } catch (e) { console.error(e); return null; } }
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
var CURSO = readJSON('data-curso') || [];
var EXAM = readJSON('data-examenes') || [];
var PERFIL = readJSON('data-perfil') || [];
var TEMARIO = readJSON('data-temario') || [];
var state = { view: 'inicio', mod: 0, spec: 0, cls: -1, m: 0, s: 0, e: -1, area: 0, aspec: 0, doc: 0, q: '' };
var PROG = {};
try { PROG = JSON.parse(localStorage.getItem('eunacom_curso_v2') || '{}'); } catch (e) { PROG = {}; }
if (!PROG.seen) PROG.seen = {};
if (!PROG.fav) PROG.fav = {};
if (!PROG.quiz) PROG.quiz = {};
if (!PROG.exams) PROG.exams = {};
function save() { try { localStorage.setItem('eunacom_curso_v2', JSON.stringify(PROG)); } catch (e) {} }
function ck(m, s, i) { return m + '|' + s + '|' + i; }
function countClasses(mods) { var n = 0; mods.forEach(function (m) { m.specialties.forEach(function (s) { n += s.classes.length; }); }); return n; }
function classTotals() { return countClasses(CURSO); }
function seenCount() { return Object.keys(PROG.seen).length; }
function answeredQuizCount() { return Object.keys(PROG.quiz).length; }
function buildShell() {
  $('#app').innerHTML =
    '<div class="app">' +
    '<aside class="side" id="side">' +
    '<div class="brand"><div class="logo">E</div><div><b>Curso EUNACOM</b><small>Compilado completo · sin pagos</small></div></div>' +
    '<nav class="nav" id="nav"></nav>' +
    '<div class="side-foot" id="foot"></div>' +
    '</aside>' +
    '<div class="overlay" id="overlay"></div>' +
    '<section class="main">' +
    '<div class="topbar">' +
    '<div class="viewtabs">' +
    '<button data-nav="home">🏠 Inicio</button>' +
    '<button data-nav="curso">📚 Curso</button>' +
    '<button data-nav="examenes">📝 Exámenes</button>' +
    '<button data-nav="perfil">🎯 Perfil V3</button>' +
    '<button data-nav="temario">📑 Temario</button>' +
    '</div>' +
    '<button class="iconbtn mobile-only" id="burger">☰</button>' +
    '<div class="crumb" id="crumb"></div>' +
    '<div class="search"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.35-4.35"/></svg><input id="search" type="search" placeholder="Buscar en todo el curso…"></div>' +
    '<button class="iconbtn" id="home" title="Inicio">🏠</button>' +
    '</div>' +
    '<div class="wrap" id="content"></div>' +
    '</section></div>';
}