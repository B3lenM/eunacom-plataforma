// ══════════════════════════════════════════════════════════════
// Material del canal de Telegram @Eunacom2026 (integrado, sin sección propia)
// Solo metadatos + widget oficial bajo demanda. Nunca se descargan archivos.
// ══════════════════════════════════════════════════════════════
var TGDATA = null;
function loadTelegram() {
  if (TGDATA) return Promise.resolve(TGDATA);
  if (window.TELEGRAM_DATA) { TGDATA = window.TELEGRAM_DATA; return Promise.resolve(TGDATA); }
  return dfetch('assets/data/telegram_eunacom2026.json').then(function (r) { return r.ok ? r.json() : null; })
    .then(function (d) { TGDATA = d || { recursos: [] }; return TGDATA; })
    .catch(function () { TGDATA = { recursos: [] }; return TGDATA; });
}
function tgTodos() { return (TGDATA && TGDATA.recursos) || []; }
function tgCanal() { return (TGDATA && TGDATA.canal) || 'Eunacom2026'; }
function tgInfo() { return (TGDATA && TGDATA.canalInfo) || {}; }
function tgVisto(id) { return !!(PROG.tg && PROG.tg[id]); }
function tgMarcar(id, v) {
  PROG.tg = PROG.tg || {};
  if (v) PROG.tg[id] = Date.now(); else delete PROG.tg[id];
  save();
}
function tgPorSeccion(secId, destino) {
  return tgTodos().filter(function (r) {
    if (r.seccionId !== secId) return false;
    if (destino && r.destino !== destino) return false;
    return true;
  });
}
function tgPorCapitulo(capId) { return tgTodos().filter(function (r) { return r.capituloId === capId; }); }
function tgPorTema(temaId) { return tgTodos().filter(function (r) { return r.temaId === temaId; }); }
function tgGenerales() { return tgTodos().filter(function (r) { return r.destino === 'general' || !r.seccionId; }); }
function tgPosiblesCuestionarios() { return tgTodos().filter(function (r) { return r.posibleCuestionario; }); }
function tgParaEnsayo() { return tgTodos().filter(function (r) { return r.destino === 'ensayo'; }); }
function tgParaRepaso() { return tgTodos().filter(function (r) { return r.destino === 'repaso'; }); }
function tgIcono(tipo) {
  if (tipo === 'documento') return 'file-text';
  if (tipo === 'foto') return 'image';
  if (tipo === 'video') return 'file-video';
  if (tipo === 'audio') return 'headphones';
  return 'send';
}
// ── Visor Universal: detección del formato REAL de cada aporte ──
// youtube | drive | imagen | audio | texto | video | pdf | web
function tgFormato(r) {
  if (!r) return 'web';
  var nom = String(r.nombreArchivo || r.titulo || '').toLowerCase();
  // 1) archivo traído a la plataforma: el formato manda (se ve aquí mismo)
  if (r.rutaLocal) {
    if (/\.(png|jpe?g|webp|gif|avif|bmp|heic)$/.test(nom)) return 'imagen';
    if (/\.(mp3|ogg|oga|m4a|wav|opus)$/.test(nom)) return 'audio';
    if (r.tipo === 'video' || /\.(mp4|mov|mkv|webm)$/.test(nom)) return 'video';
    if (/\.txt$/.test(nom) || r.textoLocal) return 'texto';
    return 'pdf';
  }
  // 2) sin copia local: se deduce por el contenido
  var blob = [r.titulo, r.nombreArchivo, r.texto, r.origen].join(' ').toLowerCase();
  var cont = ((r.texto || '') + ' ' + (r.titulo || '')).toLowerCase();
  if (/(youtu\.be|youtube\.com)/.test(blob)) return 'youtube';
  if (/(drive\.google\.com|docs\.google\.com)/.test(blob)) return 'drive';
  if (/\.(png|jpe?g|webp|gif|avif|bmp|heic)$/.test(nom) || r.tipo === 'foto') return 'imagen';
  if (/\.(mp3|ogg|oga|m4a|wav|opus)$/.test(nom) || r.tipo === 'audio') return 'audio';
  if (r.tipo === 'video' || /\.(mp4|mov|mkv|webm)$/.test(nom)) return 'video';
  var conArchivo = !!String(r.nombreArchivo || '').trim();
  if (r.tipo === 'documento' && !conArchivo && cont.trim().length > 180) return 'texto';
  if (r.tipo === 'documento' || /\.(pdf|docx?|pptx?|xlsx?|txt|zip)$/.test(nom)) return 'pdf';
  if (cont.trim().length > 180) return 'texto';
  return 'web';
}
function tgSubTipoAporte(r) {
  var n = ((r.nombreArchivo || '') + ' ' + (r.titulo || '')).toLowerCase();
  if (r.subtipo) return r.subtipo;
  if (tgFormato(r) === 'video') return 'video';
  if (n.indexOf('quiz') >= 0) return 'quiz';
  if (n.indexOf('checklist') >= 0) return 'checklist';
  if (n.indexOf('slide') >= 0 || n.indexOf('lecture') >= 0 || n.indexOf('deck') >= 0) return 'slides';
  if (n.indexOf('notes') >= 0 || n.indexOf('apunte') >= 0) return 'apuntes';
  if (n.indexOf('book') >= 0 || n.indexOf('companion') >= 0 || n.indexOf('atlas') >= 0) return 'libro';
  if (n.indexOf('algorit') >= 0 || n.indexOf('resumen') >= 0 || n.indexOf('summary') >= 0 || n.indexOf('esquema') >= 0) return 'esquema';
  if (n.indexOf('eunacom') >= 0 || n.indexOf('exam') >= 0 || n.indexOf('ensayo') >= 0) return 'examen';
  return 'otro';
}
var TG_FMT = {
  youtube: { nombre: 'Video de YouTube', icono: 'youtube', rol: 'video' },
  drive: { nombre: 'Documento de Drive', icono: 'folder-open', rol: 'documento' },
  video: { nombre: 'Video', icono: 'play-circle', rol: 'video' },
  pdf: { nombre: 'Documento PDF', icono: 'file-text', rol: 'documento' },
  imagen: { nombre: 'Imagen / Esquema', icono: 'image', rol: 'imagen' },
  audio: { nombre: 'Audio', icono: 'headphones', rol: 'audio' },
  texto: { nombre: 'Apunte de lectura', icono: 'notebook-pen', rol: 'texto' },
  web: { nombre: 'Archivo del canal', icono: 'send', rol: 'documento' },
};
var TG_SUB = {
  quiz: { nombre: 'Cuestionario', icono: 'clipboard-list' },
  checklist: { nombre: 'Checklist', icono: 'list-checks' },
  slides: { nombre: 'Diapositivas', icono: 'presentation' },
  apuntes: { nombre: 'Apuntes', icono: 'notebook-pen' },
  libro: { nombre: 'Libro', icono: 'book-open' },
  esquema: { nombre: 'Esquema / algoritmo', icono: 'git-branch' },
  examen: { nombre: 'Examen', icono: 'file-badge' },
  video: { nombre: 'Video', icono: 'play-circle' },
  otro: { nombre: 'Material', icono: 'file-text' },
};
function tgRol(r) { return (TG_FMT[tgFormato(r)] || TG_FMT.web).rol; }
function tgNombreFmt(r) { return (TG_FMT[tgFormato(r)] || TG_FMT.web).nombre; }
function tgIconoFmt(r) { return (TG_FMT[tgFormato(r)] || TG_FMT.web).icono; }
function tgNombreSub(r) { return (TG_SUB[tgSubTipoAporte(r)] || TG_SUB.otro).nombre; }
function tgPorId(id) { return tgTodos().filter(function (x) { return x.id === id; })[0] || null; }
function tgFavorito(id) { return !!(PROG.tgFav && PROG.tgFav[id]); }
function tgToggleFav(id) {
  PROG.tgFav = PROG.tgFav || {};
  if (PROG.tgFav[id]) delete PROG.tgFav[id]; else PROG.tgFav[id] = Date.now();
  save();
}
function tgNota(id) { return (PROG.tgNota && PROG.tgNota[id]) || ''; }
function tgGuardarNota(id, txt) {
  PROG.tgNota = PROG.tgNota || {};
  txt = String(txt || '').trim();
  if (txt) PROG.tgNota[id] = txt; else delete PROG.tgNota[id];
  save();
}
// aportes del mismo contexto (para Anterior / Siguiente)
function tgVecinos(r) {
  if (!r) return [];
  var mismos = tgTodos().filter(function (x) { return x.capituloId === r.capituloId && x.seccionId === r.seccionId; });
  if (mismos.length > 1) return mismos;
  var porSec = tgTodos().filter(function (x) { return x.seccionId === r.seccionId; });
  return porSec.length > 1 ? porSec : tgTodos();
}
function tgFecha(r) {
  if (!r.fecha) return '';
  var d = new Date(r.fecha);
  return isNaN(d) ? '' : d.toLocaleDateString('es-CL');
}
// ── descarga del material de Telegram (nombre limpio + conserva la extensión) ──
function tgNombreDescarga(r) {
  if (!r) return 'documento.pdf';
  var ext = (String(r.rutaLocal || '').match(/\.[A-Za-z0-9]{1,6}$/) || [''])[0];
  var n = String(r.nombreArchivo || r.titulo || 'documento')
    .replace(/[\\/:*?"<>|\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!n) n = 'documento';
  if (ext) {
    if (n.toLowerCase().slice(-ext.length) !== ext.toLowerCase()) n += ext;
    if (n.length > 108) n = n.slice(0, 108 - ext.length).trim() + ext;
  } else if (n.length > 108) n = n.slice(0, 108).trim();
  return n;
}
function tgHrefDescarga(r) { return (r && r.rutaLocal) ? r.rutaLocal : ''; }
function tgBotonDescarga(r, clases, etiqueta) {
  var href = tgHrefDescarga(r);
  if (!href) return '';
  var nom = tgNombreDescarga(r);
  return '<a class="' + (clases || 'btn mini soft') + '" href="' + esc(href) + '" download="' + esc(nom) + '"' +
    ' title="Descargar' + (r.peso ? ' · ' + esc(r.peso) : '') + '" aria-label="Descargar ' + esc(nom) + '">' +
    ico('download', 13) + ' ' + esc(etiqueta || 'Descargar') + '</a>';
}
// fila unificada (mismo formato que los videos y los PDF del curso)
function tgFila(r) {
  var visto = tgVisto(r.id);
  var fmt = tgNombreFmt(r), sub = tgNombreSub(r);
  return '<div class="card tg-row tg-fmt-' + esc(tgFormato(r)) + (visto ? ' revisado' : '') + '" data-fmt="' + esc(tgFormato(r)) + '" data-grupo="aportes" style="padding:10px 14px;display:flex;gap:12px;align-items:center;flex-wrap:wrap">' +
    '<div class="tg-ico">' + ico(tgIconoFmt(r), 18) + '</div>' +
    '<div style="flex:1 1 220px;min-width:0">' +
    '<b style="font-size:13.5px">' + esc(r.titulo || r.nombreArchivo || ('Mensaje ' + r.msgId)) + '</b>' +
    '<div class="meta" style="display:flex;gap:6px;flex-wrap:wrap;margin:4px 0 0">' +
    '<span class="badge tg">' + ico('send', 11) + ' ' + esc(fmt) + '</span>' +
    (sub.toLowerCase() === fmt.toLowerCase() ? '' : '<span class="badge soft">' + ico((TG_SUB[tgSubTipoAporte(r)] || TG_SUB.otro).icono, 11) + ' ' + esc(sub) + '</span>') +
    (r.nombreArchivo ? '<span class="badge soft">' + esc(String(r.nombreArchivo).slice(0, 46)) + '</span>' : '') +
    (r.peso ? '<span class="badge soft">' + esc(r.peso) + '</span>' : '') +
    (r.seccionNombre ? '<span class="badge soft">' + esc(r.seccionNombre) + (r.capituloNombre ? ' > ' + esc(String(r.capituloNombre).slice(0, 26)) : '') + '</span>' : '<span class="badge soft">Material complementario</span>') +
    (tgFecha(r) ? '<span class="badge soft">' + tgFecha(r) + '</span>' : '') +
    (r.posibleCuestionario ? '<span class="badge warn">' + ico('clipboard-list', 11) + ' posible cuestionario</span>' : '') +
    (tgFavorito(r.id) ? '<span class="badge ok">' + ico('star', 11) + ' favorito</span>' : '') +
    (tgNota(r.id) ? '<span class="badge soft">' + ico('notebook-pen', 11) + ' con nota</span>' : '') +
    '</div></div>' +
    (visto ? '<span class="badge ok">' + ico('check', 11) + ' revisado</span>' : '') +
    '<div class="row" style="gap:6px">' +
    '<button class="btn mini" data-tg="' + esc(r.id) + '">' + ico('play', 13) + ' Ver aquí</button>' +
    tgBotonDescarga(r, 'btn mini soft', 'Descargar') +
    '<button class="btn mini soft" data-tgvisto="' + esc(r.id) + '">' + (visto ? 'No revisado' : 'Marcar revisado') + '</button>' +
    '</div></div>';
}

// ── Visor Universal de Aportes ──
// Abre el aporte en el panel principal (ruta #visor|id) renderizado según su formato real.
function abrirAporte(id) {
  if (!tgPorId(id)) return;
  state.visorId = id;
  navigate('visor|' + id);
}
function abrirTgPost(id) { abrirAporte(id); }   // compatibilidad con llamadas antiguas

// (el widget oficial de Telegram ya no se usa: el contenido se muestra dentro de la plataforma)
function tgWidget() { return ''; }
function tgCargarWidget() { }
function ytIdDe(r) {
  var t = [r.url, r.titulo, r.texto].join(' ');
  var m = t.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([A-Za-z0-9_-]{11})/);
  return m ? m[1] : '';
}
function driveIdDe(r) {
  var t = [r.texto, r.url].join(' ');
  var m = t.match(/(?:\/d\/|id=)([A-Za-z0-9_-]{20,})/) || t.match(/drive\.google\.com\/file\/d\/([A-Za-z0-9_-]+)/);
  return m ? m[1] : '';
}
// ── cuerpos del visor, uno por formato real ──
function tgCuerpo(r) {
  var f = tgFormato(r);
  if (f === 'youtube') return tgCuerpoYoutube(r);
  if (f === 'drive') return tgCuerpoDrive(r);
  if (f === 'imagen') return tgCuerpoImagen(r);
  if (f === 'texto') return tgCuerpoTexto(r);
  if (f === 'audio') return tgCuerpoAudio(r);
  if (f === 'video') return tgCuerpoVideo(r);
  // comprimidos y office: no se intentan previsualizar (serían MB de binario); se descargan
  if (r.rutaLocal && !/\.pdf$/i.test(r.rutaLocal)) return tgCuerpoDescarga(r);
  return tgCuerpoPdf(r);   // 'pdf' y 'web' (documento nativo del canal)
}
// ── archivo que no es PDF (zip, pptx, docx…): tarjeta de descarga directa ──
function tgCuerpoDescarga(r) {
  var url = r.rutaLocal || '';
  var tme = tgUrlTelegram(r);
  return '<div class="card pract-empty" style="gap:6px"><div>' + ico(tgIconoFmt(r) || 'file-down', 22) + '</div>' +
    '<b>' + esc(r.titulo || r.nombreArchivo || 'Archivo adjunto') + '</b>' +
    '<p class="sub" style="margin:4px 0 0">' + (r.peso ? esc(r.peso) + ' · ' : '') +
    'Este formato no se previsualiza dentro de la plataforma: descárgalo y ábrelo en tu equipo.</p>' +
    '<div class="row" style="gap:8px;justify-content:center;margin-top:8px;flex-wrap:wrap">' +
    (url ? tgBotonDescarga(r, 'btn mini', 'Descargar') +
      '<a class="btn mini soft" href="' + esc(url) + '" target="_blank" rel="noopener">' + ico('external-link', 13) + ' Abrir en nueva pestaña</a>' : '') +
    (tme ? '<a class="btn mini ghost" href="' + esc(tme) + '" target="_blank" rel="noopener">' + ico('send', 13) + ' Ver el mensaje en Telegram</a>' : '') +
    '</div></div>';
}
function tgCuerpoVideo(r) {
  var media = r.rutaLocal
    ? '<video class="visor-video-local" controls preload="metadata" playsinline style="width:100%;border-radius:12px;background:#000" src="' + esc(r.rutaLocal) + '"></video>'
    : '<div class="empty" style="padding:22px">Este video aún no tiene copia local en la plataforma.</div>';
  return '<div class="visor-media">' + media +
    '<div class="visor-media-bar">' + ico('play-circle', 14) + ' Video dentro de la plataforma · ' +
    (r.peso ? '<span class="badge soft">' + esc(r.peso) + '</span>' : '') + '</div></div>';
}
// icono Lucide según la extensión real del archivo (nunca corta la extensión)
function tgIconoArchivo(nombre) {
  var n = String(nombre || '').toLowerCase();
  if (/\.pdf$/.test(n)) return 'file-text';
  if (/\.(pptx?|key)$/.test(n)) return 'presentation';
  if (/\.(docx?|rtf|odt)$/.test(n)) return 'file-type-2';
  if (/\.(xlsx?|csv|ods)$/.test(n)) return 'table-2';
  if (/\.epub$/.test(n)) return 'book-open';
  if (/\.(zip|rar|7z)$/.test(n)) return 'folder-archive';
  if (/\.(mp4|mov|mkv|webm)$/.test(n)) return 'play-circle';
  if (/\.(mp3|m4a|ogg|wav)$/.test(n)) return 'headphones';
  return 'file-text';
}
function tgExtArchivo(r) {
  var m = String(r.nombreArchivo || r.titulo || '').toLowerCase().match(/\.([a-z0-9]{2,5})$/);
  return m ? m[1] : (r.tipo === 'video' ? 'mp4' : '');
}
// hay visor real si el archivo se trajo a la plataforma (o si es YouTube/Drive embebible)
function tgHayVisorReal(r) {
  return !!(r.rutaLocal || r.pdfLocal ||
    /drive\.google|youtube\.com|youtu\.be|\.(mp4|mov|webm|mkv)/i.test(r.titulo || ''));
}

// ── tarjeta compacta de documento (Files de Telegram sin visor embebido) ──
function tgTarjetaDoc(r) {
  var ext = tgExtArchivo(r);
  var nom = String(r.nombreArchivo || r.titulo || 'Documento');
  var tipoTxt = ext ? ext.toUpperCase() : 'Archivo';
  var visto = tgVisto(r.id);
  var nota = tgNota(r.id);
  var desc = String(r.texto || '').trim();
  return '<div class="visor-doc-card">' +
    '<div class="vd-top">' +
    '<div class="vd-ico">' + ico(tgIconoArchivo(r.nombreArchivo), 22) + '</div>' +
    '<div class="vd-main">' +
    '<h3 class="vd-nombre">' + esc(r.titulo || nom) + '</h3>' +
    '<div class="vd-meta">' +
    '<span class="badge soft vd-archivo">' + ico(tgIconoArchivo(r.nombreArchivo), 11) + ' ' + esc(nom) + '</span>' +
    '<span class="badge tg">' + esc(tipoTxt) + '</span>' +
    (r.peso ? '<span class="badge soft">' + esc(r.peso) + '</span>' : '') +
    (r.remitente ? '<span class="badge soft">' + ico('user', 11) + ' ' + esc(String(r.remitente)) + '</span>' : '') +
    (r.seccionNombre ? '<span class="badge soft">' + esc(r.seccionNombre) + '</span>' : '') +
    (r.capituloNombre ? '<span class="badge soft">' + esc(String(r.capituloNombre)) + '</span>' : '') +
    (tgFecha(r) ? '<span class="badge soft">' + tgFecha(r) + '</span>' : '') +
    (visto ? '<span class="badge ok">' + ico('check', 11) + ' estudiado</span>' : '') +
    (nota ? '<span class="badge soft">' + ico('notebook-pen', 11) + ' con nota</span>' : '') +
    '</div></div></div>' +
    (desc ? '<div class="vd-desc">' + fmtExp(desc) + '</div>' : '') +
    '<div class="vd-acciones">' +
    '<button class="btn" data-tg="' + esc(r.id) + '">' + ico('play', 14) + ' Ver dentro de la plataforma</button>' +
    '<button class="btn mini soft" data-tgvisto="' + esc(r.id) + '">' + ico('check-check', 13) + ' ' + (visto ? 'Quitar de estudiados' : 'Marcar como estudiado') + '</button>' +
    '<button class="btn mini soft" data-tgnota="' + esc(r.id) + '">' + ico('notebook-pen', 13) + ' ' + (nota ? 'Editar nota personal' : 'Añadir nota personal') + '</button>' +
    (r.posibleCuestionario ? '<button class="btn mini ghost" data-nav="cuest">' + ico('clipboard-list', 13) + ' Convertir en cuestionario</button>' : '') +
    '</div>' +
    (nota ? '<div class="vd-nota">' + ico('notebook-pen', 12) + ' <b>Mi nota:</b> ' + esc(nota) + '</div>' : '') +
    '</div>';
}

function tgCuerpoPdf(r) {
  var local = r.rutaLocal || r.pdfLocal || '';
  if (!local) return tgCuerpoDocLocal(r);        // sin archivo traído: se explica, sin salir de la plataforma
  return '<div class="visor-doc visor-doc-inline">' +
    '<div class="pdf-toolbar">' +
    '<b class="pdf-name" title="' + esc(String(r.nombreArchivo || 'PDF')) + '">' + ico('file-text', 14) + ' ' + esc(String(r.nombreArchivo || 'Documento')) + '</b>' +
    '<span class="pbtn-spacer"></span>' +
    '<button class="pbtn" data-tgpdf="-">' + ico('zoom-out', 15) + '</button>' +
    '<span class="pdf-zoom" data-tgpdf-zoom="1">120%</span>' +
    '<button class="pbtn" data-tgpdf="+">' + ico('zoom-in', 15) + '</button>' +
    '<button class="pbtn" data-tgpdf="fit">' + ico('move-horizontal', 15) + '</button>' +
    '<button class="pbtn" data-tgpdf="prev">' + ico('chevron-left', 15) + '</button>' +
    '<span class="pdf-page">Página <b data-tgpdf-page>1</b> / <b data-tgpdf-total>?</b></span>' +
    '<button class="pbtn" data-tgpdf="next">' + ico('chevron-right', 15) + '</button>' +
    (tgHrefDescarga(r) ? '<a class="pbtn" href="' + esc(tgHrefDescarga(r)) + '" download="' + esc(tgNombreDescarga(r)) + '" title="Descargar PDF" aria-label="Descargar ' + esc(tgNombreDescarga(r)) + '">' + ico('download', 15) + ' Descargar</a>' : '') +
    '</div>' +
    '<div class="pdf-canvas-wrap" data-tgpdf-wrap style="min-height:420px"><canvas class="pdf-canvas" id="pcanvas"></canvas><div class="empty" data-tgpdf-msg>Preparando el documento…</div></div>' +
    (r.peso ? '<div class="visor-doc-bar"><span class="badge soft">' + esc(r.peso) + '</span><span class="badge ok">' + ico('check', 11) + ' dentro de la plataforma</span></div>' : '') +
    '</div>';
}
// documento sin copia local (p. ej. material que aún no se ha traído)
function tgCuerpoDocLocal(r) {
  var visto = tgVisto(r.id), nota = tgNota(r.id);
  return '<div class="visor-doc"><div class="visor-doc-card">' +
    '<div class="vd-top"><div class="vd-ico">' + ico(tgIconoArchivo(r.nombreArchivo), 22) + '</div>' +
    '<div class="vd-main"><h3 class="vd-nombre">' + esc(r.titulo || r.nombreArchivo || 'Documento') + '</h3>' +
    '<div class="vd-meta"><span class="badge soft vd-archivo">' + ico(tgIconoArchivo(r.nombreArchivo), 11) + ' ' + esc(String(r.nombreArchivo || '')) + '</span>' +
    (r.peso ? '<span class="badge soft">' + esc(r.peso) + '</span>' : '') +
    (r.seccionNombre ? '<span class="badge soft">' + esc(r.seccionNombre) + '</span>' : '') +
    (visto ? '<span class="badge ok">' + ico('check', 11) + ' estudiado</span>' : '') +
    (nota ? '<span class="badge soft">' + ico('notebook-pen', 11) + ' con nota</span>' : '') +
    '</div></div></div>' +
    '<div class="vd-desc">Este documento está inventariado, pero su archivo todavía no se ha traído a la ' +
    'plataforma. Ejecuta <b>python3 scripts/descargar_aportes.py</b> para verlo aquí mismo, sin salir de la web.</div>' +
    '<div class="vd-acciones">' +
    '<button class="btn mini soft" data-tgvisto="' + esc(r.id) + '">' + ico('check-check', 13) + ' ' + (visto ? 'Quitar de estudiados' : 'Marcar como estudiado') + '</button>' +
    '<button class="btn mini soft" data-tgnota="' + esc(r.id) + '">' + ico('notebook-pen', 13) + ' ' + (nota ? 'Editar nota personal' : 'Añadir nota personal') + '</button>' +
    (r.posibleCuestionario ? '<button class="btn mini ghost" data-nav="cuest">' + ico('clipboard-list', 13) + ' Convertir en cuestionario</button>' : '') +
    '</div>' +
    (nota ? '<div class="vd-nota">' + ico('notebook-pen', 12) + ' <b>Mi nota:</b> ' + esc(nota) + '</div>' : '') +
    '</div></div>';
}
function tgCuerpoYoutube(r) {
  var id = ytIdDe(r);
  if (!id) return tgCuerpoPdf(r);
  return '<div class="visor-video" data-ytid="' + esc(id) + '">' +
    '<div class="visor-video-cover" data-ytplay="' + esc(id) + '">' +
    '<img loading="lazy" src="https://img.youtube.com/vi/' + esc(id) + '/hqdefault.jpg" alt="">' +
    '<div class="yt-play">' + ico('play', 22) + '</div></div>' +
    '<div class="visor-media-bar">' + ico('youtube', 14) + ' Clase en video: se reproduce dentro de la plataforma</div></div>';
}
function tgCuerpoDrive(r) {
  var id = driveIdDe(r);
  if (!id) return tgCuerpoPdf(r);
  return '<div class="visor-doc">' +
    '<iframe class="visor-iframe" src="https://drive.google.com/file/d/' + esc(id) + '/preview" allow="autoplay" loading="lazy"></iframe>' +
    '<div class="visor-doc-bar"><span class="badge soft">' + ico('file-text', 11) + ' vista previa dentro de la plataforma</span></div></div>';
}
// galería / lightbox para imágenes y esquemas
function tgImagenesVecinas(r) {
  var vec = tgVecinos(r).filter(function (x) { return tgFormato(x) === 'imagen'; });
  return vec.length ? vec : [r];
}
function tgCuerpoImagen(r) {
  var imgs = tgImagenesVecinas(r);
  var actual = r.rutaLocal ? r : (imgs.filter(function (x) { return x.rutaLocal; })[0] || r);
  var cuerpo = actual.rutaLocal
    ? '<div class="visor-lb-img" data-tgzoom="1"><img src="' + esc(actual.rutaLocal) + '" alt="' + esc(actual.nombreArchivo || actual.titulo || 'Imagen') + '" loading="lazy" style="max-width:100%;border-radius:10px"></div>'
    : '<div class="visor-lb-img" data-tgzoom="1"><div class="empty" style="padding:26px">Esta imagen aún no tiene copia local en la plataforma.</div></div>';
  return '<div class="visor-galeria"><div class="visor-lb">' + cuerpo +
    '<div class="visor-lb-bar">' + ico('image', 13) + ' ' + esc(actual.nombreArchivo || actual.titulo) +
    '<span class="row" style="margin-left:auto;gap:6px">' +
    '<button class="btn mini soft" data-lbzoom="-1">' + ico('zoom-out', 13) + '</button>' +
    '<button class="btn mini soft" data-lbzoom="1">' + ico('zoom-in', 13) + '</button></span></div></div>' +
    (imgs.length > 1 ? '<div class="visor-lb-tiras">' + imgs.map(function (x) {
      return '<button class="tira' + (x.id === actual.id ? ' on' : '') + '" data-tg="' + esc(x.id) + '">' + ico('image', 13) + ' ' + esc(String(x.nombreArchivo || x.titulo).slice(0, 30)) + '</button>';
    }).join('') + '</div>' : '') + '</div>';
}
function tgCuerpoAudio(r) {
  var player = r.rutaLocal
    ? '<audio controls preload="metadata" style="width:100%" src="' + esc(r.rutaLocal) + '"></audio>'
    : '<div class="empty" style="padding:14px">Este audio aún no tiene copia local en la plataforma.</div>';
  return '<div class="visor-audio" style="flex-direction:column;align-items:stretch;gap:10px">' +
    '<div style="display:flex;gap:10px;align-items:center">' + ico('headphones', 26) +
    '<div><b>' + esc(r.titulo || r.nombreArchivo || 'Audio del grupo') + '</b>' +
    '<div class="sub" style="margin:2px 0 0">Audio dentro de la plataforma' + (r.peso ? ' · ' + esc(r.peso) : '') + '</div></div></div>' +
    player + '</div>';
}
// ficha de lectura editorial (apuntes, resúmenes, perlas clínicas)

// ── panel de visualización del aporte (ruta #visor|id) ──
function renderVisorAporte() {
  var id = state.visorId;
  var r = tgPorId(id);
  if (!r) {
    $('#content').innerHTML = '<div class="wrap"><div class="empty">Aporte no encontrado.<br><button class="btn" style="margin-top:12px" data-nav="estudio">Volver a Estudio</button></div></div>';
    refreshIcons(); return;
  }
  var vec = tgVecinos(r);
  var i = vec.map(function (x) { return x.id; }).indexOf(r.id);
  var ant = i > 0 ? vec[i - 1] : null;
  var sig = i >= 0 && i < vec.length - 1 ? vec[i + 1] : null;
  var fmt = tgNombreFmt(r), sub = tgNombreSub(r);
  setCrumb('Aporte · ' + (r.titulo || r.nombreArchivo || ('Mensaje ' + r.msgId)));
  var visto = tgVisto(r.id), fav = tgFavorito(r.id);

  var h = '<div class="row visor-top">' +
    '<button class="btn soft" data-nav="estudio">&larr; Volver</button>' +
    '<span class="badge tg">' + ico('send', 11) + ' @' + esc(tgCanal()) + '</span>' +
    '<div class="row" style="margin-left:auto;gap:6px">' +
    (ant ? '<button class="btn mini soft" data-tg="' + esc(ant.id) + '">&larr; Anterior</button>' : '<button class="btn mini soft" disabled>&larr; Anterior</button>') +
    (sig ? '<button class="btn mini soft" data-tg="' + esc(sig.id) + '">Siguiente &rarr;</button>' : '<button class="btn mini soft" disabled>Siguiente &rarr;</button>') +
    '</div></div>';

  h += '<div class="visor-migas"><span>Estudio</span><i>&rsaquo;</i>' +
    (r.seccionId ? '<a data-nav="sec|' + esc(r.seccionId) + '">' + esc(r.seccionNombre || 'Especialidad') + '</a>' : '<span>Material complementario</span>') +
    '<i>&rsaquo;</i><span>' + esc(r.capituloNombre || 'Capítulo') + '</span><i>&rsaquo;</i>' +
    '<b>' + esc(fmt) + '</b></div>';

  h += '<div class="visor-hero">' +
    '<div class="visor-ico visor-ico-' + esc(tgFormato(r)) + '">' + ico(tgIconoFmt(r), 22) + '</div>' +
    '<div style="min-width:0;flex:1">' +
    '<h2 class="visor-titulo">' + esc(r.titulo || r.nombreArchivo || ('Mensaje ' + r.msgId)) + '</h2>' +
    '<div class="pillbar" style="margin-top:8px">' +
    '<span class="pill acc">' + ico(tgIconoFmt(r), 11) + ' ' + esc(fmt) + '</span>' +
    (sub.toLowerCase() === fmt.toLowerCase() ? '' : '<span class="pill">' + ico((TG_SUB[tgSubTipoAporte(r)] || TG_SUB.otro).icono, 11) + ' ' + esc(sub) + '</span>') +
    (r.peso ? '<span class="pill">' + esc(r.peso) + '</span>' : '') +
    (r.nombreArchivo ? '<span class="pill vd-archivo" title="' + esc(String(r.nombreArchivo)) + '">' + ico(tgIconoArchivo(r.nombreArchivo), 11) + ' ' + esc(String(r.nombreArchivo)) + '</span>' : '') +
    (r.seccionNombre ? '<span class="pill lav">' + esc(r.seccionNombre) + '</span>' : '') +
    (tgFecha(r) ? '<span class="pill">' + tgFecha(r) + '</span>' : '') +
    (r.posibleCuestionario ? '<span class="pill peach">' + ico('clipboard-list', 11) + ' posible cuestionario</span>' : '') +
    (visto ? '<span class="pill ok">' + ico('check', 11) + ' visto</span>' : '') +
    (fav ? '<span class="pill ok">' + ico('star', 11) + ' en favoritos</span>' : '') +
    '</div></div></div>';

  h += '<div class="visor-grid"><div class="visor-main">' + tgCuerpo(r) + tgLectura(r) + '</div>' +
    '<aside class="visor-aside">' + tgAcciones(r, visto, fav) + tgVecinosPanel(r, vec) + '</aside></div>';

  $('#content').innerHTML = '<div class="wrap">' + h + '</div>';
  refreshIcons();
  tgCargarWidget(r);
  tgBindVisor(r);
}

// ficha de lectura: qué contiene el aporte y cómo aprovecharlo
function tgLectura(r) {
  var sub = tgSubTipoAporte(r);
  var guia = {
    quiz: 'Cuestionario del canal. Revísalo aquí y conviértelo en cuestionario interactivo de la plataforma desde «Cuestionarios».',
    slides: 'Diapositivas de clase: repasa el tema como si estuvieras en clase.',
    apuntes: 'Apuntes de estudio: complementa con el capítulo del libro y los videos del tema.',
    libro: 'Libro o material de referencia para profundizar después de estudiar el capítulo.',
    checklist: 'Checklist de aprendizaje: marca lo que ya dominas antes del examen.',
    esquema: 'Esquema o algoritmo clínico: ideal para repasar el enfoque diagnóstico paso a paso.',
    examen: 'Examen o reconstrucción oficial: resuélvelo como simulacro y revisa tus errores.',
    video: 'Video del canal: mira la clase completa sin salir de la plataforma.',
    otro: 'Material complementario del canal, integrado a tu recorrido de estudio.',
  }[sub] || 'Material complementario del canal, integrado a tu recorrido de estudio.';
  return '<div class="visor-ficha"><h4>' + ico('info', 14) + ' Cómo usarlo</h4><p>' + guia + '</p>' +
    '<div class="visor-ficha-meta"><span>' + ico(tgIconoFmt(r), 12) + ' Formato detectado: <b>' + esc(tgNombreFmt(r)) + '</b></span>' +
    '<span>' + ico('tag', 12) + ' Clasificación: <b>' + esc(tgNombreSub(r)) + '</b></span>' +
    (r.confianza ? '<span>' + ico('gauge', 12) + ' Coincidencia temática: <b>' + Math.round(r.confianza * 100) + '%</b></span>' : '') +
    '</div></div>';
}

function tgCuerpoTexto(r) {
  var txt = String(r.texto || '').trim();
  // texto extraído de un documento (docx/pptx/xlsx/zip): se muestra dentro de la plataforma
  var extra = r.textoLocal ? '<div class="visor-lectura visor-lectura-extraido" data-tgtexto="' + esc(r.textoLocal) + '">' +
    '<div class="empty" style="padding:14px">' + ico('loader', 14) + ' Cargando el contenido del documento…</div></div>' : '';
  var parrafos = txt.split(/\n{2,}/).map(function (p) {
    if (/^\s*[-\u2022*]\s/m.test(p)) {
      var items = p.split(/\n/).map(function (l) { return l.replace(/^\s*[-\u2022*]\s*/, '').trim(); }).filter(Boolean);
      return '<ul>' + items.map(function (i) { return '<li>' + esc(i) + '</li>'; }).join('') + '</ul>';
    }
    return '<p>' + esc(p) + '</p>';
  }).join('');
  return '<article class="visor-lectura">' + (parrafos || '') + extra +
    (!parrafos && !extra ? '<p class="sub">Este aporte no incluye texto.</p>' : '') + '</article>';
}

function tgAcciones(r, visto, fav) {
  return '<div class="aside-card"><h4>Acciones</h4><div class="visor-acciones">' +
    '<button class="btn mini' + (visto ? ' soft' : '') + '" data-tgvisto="' + esc(r.id) + '">' + ico('check-check', 13) + ' ' + (visto ? 'Quitar de vistos' : 'Marcar como visto') + '</button>' +
    '<button class="btn mini' + (fav ? ' soft' : '') + '" data-tgfav="' + esc(r.id) + '">' + ico('star', 13) + ' ' + (fav ? 'Quitar de favoritos' : 'Guardar en favoritos') + '</button>' +
    '<button class="btn mini soft" id="visorCopiar">' + ico('copy', 13) + ' Copiar ficha</button>' +
    tgBotonDescarga(r, 'btn mini', 'Descargar archivo') +
    (typeof tgUrlTelegram === 'function' && tgUrlTelegram(r) ? '<a class="btn mini ghost" href="' + esc(tgUrlTelegram(r)) + '" target="_blank" rel="noopener">' + ico('send', 13) + ' Abrir en Telegram</a>' : '') +
    (r.seccionId ? '<button class="btn mini ghost" data-nav="sec|' + esc(r.seccionId) + '">' + ico('folder-tree', 13) + ' Ir a la especialidad</button>' : '') +
    (r.posibleCuestionario ? '<button class="btn mini ghost" data-nav="cuest">' + ico('clipboard-list', 13) + ' Convertir en cuestionario</button>' : '') +
    '</div><label class="visor-nota-lbl">Mi nota personal</label>' +
    '<textarea id="visorNota" class="visor-nota" placeholder="Escribe lo que quieras recordar de este aporte…">' + esc(tgNota(r.id)) + '</textarea>' +
    '<div class="row"><button class="btn mini" id="visorGuardarNota">' + ico('save', 13) + ' Guardar nota</button>' +
    '<span class="sub visor-nota-estado" id="visorNotaEstado">' + (tgNota(r.id) ? 'guardada' : '') + '</span></div></div>';
}
function tgVecinosPanel(r, vec) {
  var otros = vec.filter(function (x) { return x.id !== r.id; }).slice(0, 8);
  return '<div class="aside-card"><h4>Más aportes del capítulo</h4><div class="visor-lista">' +
    (otros.length ? otros.map(function (x) {
      return '<button class="visor-lista-item" data-tg="' + esc(x.id) + '">' + ico(tgIconoFmt(x), 13) +
        '<span>' + esc(String(x.titulo || x.nombreArchivo).slice(0, 44)) + '</span>' +
        (tgVisto(x.id) ? '<i class="ok">' + ico('check', 11) + '</i>' : '') + '</button>';
    }).join('') : '<div class="sub" style="margin:0">No hay más aportes de este capítulo.</div>') +
    '</div><button class="btn mini soft" style="margin-top:10px" data-nav="' + (r.seccionId ? 'sec|' + esc(r.seccionId) : 'estudio') + '">' + ico('arrow-left', 13) + ' Ver en la especialidad</button></div>';
}
function tgBindVisor(r) {
  var zn = 1;
  document.querySelectorAll('[data-lbzoom]').forEach(function (b) {
    b.onclick = function () {
      zn = Math.max(0.6, Math.min(2.4, zn + (+b.getAttribute('data-lbzoom')) * 0.2));
      var img = document.querySelector('.visor-lb-img');
      if (img) img.style.transform = 'scale(' + zn.toFixed(2) + ')';
    };
  });
  document.querySelectorAll('[data-ytplay]').forEach(function (c) {
    c.onclick = function () {
      var id = c.getAttribute('data-ytplay');
      c.parentElement.innerHTML = '<iframe class="visor-iframe" src="https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&rel=0" allow="autoplay; encrypted-media" allowfullscreen loading="lazy"></iframe>';
    };
  });
  var gn = document.getElementById('visorGuardarNota');
  if (gn) gn.onclick = function () {
    var t = document.getElementById('visorNota');
    tgGuardarNota(r.id, t ? t.value : '');
    var e = document.getElementById('visorNotaEstado');
    if (e) e.textContent = 'guardada ' + new Date().toLocaleTimeString('es-CL').slice(0, 5);
  };
  var cp = document.getElementById('visorCopiar');
  if (cp) cp.onclick = function () {
    var t = [r.titulo, tgNombreFmt(r) + ' · ' + tgNombreSub(r), r.seccionNombre, r.nombreArchivo].filter(Boolean).join('\n');
    if (navigator.clipboard) navigator.clipboard.writeText(t);
    cp.innerHTML = ico('check', 13) + ' Copiado';
    if (typeof refreshIcons === 'function') refreshIcons();
  };
  tgCargarTextosExtraidos();
  tgCargarPdfInline(r);
}
// textos extraídos de documentos (docx/pptx/xlsx/zip): se cargan dentro de la página
function tgCargarTextosExtraidos() {
  document.querySelectorAll('[data-tgtexto]').forEach(function (el) {
    var url = el.getAttribute('data-tgtexto');
    fetch(url).then(function (r) { return r.ok ? r.text() : ''; }).then(function (t) {
      el.innerHTML = '<pre class="visor-pre">' + esc(t.slice(0, 200000)) + '</pre>';
    }).catch(function () { el.innerHTML = '<div class="empty">No se pudo cargar el texto.</div>'; });
  });
}
// documento PDF: se pinta con el visor de la plataforma (pdf.js) dentro del propio aporte
// Enlace al mensaje original de Telegram (para abrirlo en la app si algo falla).
function tgUrlTelegram(r) {
  return (r && r.postId) ? 'https://t.me/c/' + String(r.postId) : '';
}
// Enlace al proxy de Netlify (solo si el registro trae el file_id de la Bot API).
function tgUrlProxy(r) {
  if (!r || !r.fileId) return '';
  return '/.netlify/functions/telegram-pdf?file_id=' + encodeURIComponent(r.fileId) +
    '&name=' + encodeURIComponent(r.nombreArchivo || 'documento.pdf');
}
// Tarjeta de respaldo cuando el documento no se puede previsualizar aquí dentro.
function tgTarjetaFallo(r, motivo) {
  var url = (r && r.rutaLocal) || '';
  var tme = tgUrlTelegram(r), prox = tgUrlProxy(r);
  return '<div class="card pract-empty" style="gap:6px"><div>' + ico('file-warning', 22) + '</div>' +
    '<b>No se pudo abrir el documento aquí dentro</b>' +
    (motivo ? '<p class="sub" style="margin:4px 0 0">' + esc(motivo) + '</p>' : '') +
    '<div class="row" style="gap:8px;justify-content:center;margin-top:8px;flex-wrap:wrap">' +
    (url ? '<a class="btn mini" href="' + esc(url) + '" target="_blank" rel="noopener">' + ico('external-link', 13) + ' Abrir PDF en nueva pestaña</a>' +
      '<a class="btn mini soft" href="' + esc(url) + '" download>' + ico('download', 13) + ' Descargar</a>' : '') +
    (prox ? '<a class="btn mini soft" href="' + esc(prox) + '" target="_blank" rel="noopener">' + ico('cloud', 13) + ' Abrir con el proxy de Telegram</a>' : '') +
    (tme ? '<a class="btn mini ghost" href="' + esc(tme) + '" target="_blank" rel="noopener">' + ico('send', 13) + ' Ver el mensaje en Telegram</a>' : '') +
    '</div></div>';
}
function tgCargarPdfInline(r) {
  var wrap = document.querySelector('[data-tgpdf-wrap]');
  if (!wrap || !r.rutaLocal) return;
  if (!window.pdfjsLib) {
    wrap.innerHTML = '<div class="empty">El visor de documentos no está disponible en este navegador.</div>';
    return;
  }
  var msg = wrap.querySelector('[data-tgpdf-msg]');
  var url = r.rutaLocal;
  var mostrarFallo = function (motivo) {
    wrap.innerHTML = tgTarjetaFallo(r, motivo);
    if (typeof refreshIcons === 'function') refreshIcons();
  };
  var pintarVisor = function () {
    return pdfjsLib.getDocument({ url: url }).promise.then(function (doc) {
      PDF_STATE = { doc: doc, numPages: doc.numPages, page: 1, scale: 1.2, fit: true,
        key: 'aporte:' + r.id, url: url, title: r.titulo || r.nombreArchivo, wrapEl: wrap };
      var tot = document.querySelector('[data-tgpdf-total]');
      if (tot) tot.textContent = doc.numPages;
      var pintar = function (n) {
        PDF_STATE.page = Math.min(Math.max(1, n), PDF_STATE.numPages);
        var pg = document.querySelector('[data-tgpdf-page]');
        if (pg) pg.textContent = PDF_STATE.page;
        var zv = document.querySelector('[data-tgpdf-zoom]');
        if (zv) zv.textContent = Math.round(PDF_STATE.scale * 100) + '%';
        renderPdfPage(PDF_STATE.page);
      };
      document.querySelectorAll('[data-tgpdf]').forEach(function (b) {
        b.onclick = function () {
          var a = b.getAttribute('data-tgpdf');
          if (a === '-') { PDF_STATE.fit = false; PDF_STATE.scale = Math.max(0.5, PDF_STATE.scale - 0.2); pintar(PDF_STATE.page); }
          else if (a === '+') { PDF_STATE.fit = false; PDF_STATE.scale = Math.min(3, PDF_STATE.scale + 0.2); pintar(PDF_STATE.page); }
          else if (a === 'fit') { PDF_STATE.fit = true; pintar(PDF_STATE.page); }
          else if (a === 'prev') pintar(PDF_STATE.page - 1);
          else if (a === 'next') pintar(PDF_STATE.page + 1);
        };
      });
      pintar(1);
      if (msg) msg.style.display = 'none';
    }).catch(function (err) {
      console.error('[telegram-pdf] pdf.js no pudo procesar «' + url + '»:', (err && err.name) + ' · ' + ((err && err.message) || err));
      mostrarFallo('El documento no se pudo procesar (puede estar dañado o protegido).');
    });
  };
  // comprobación previa: si el archivo no está en el deploy queda registrado con su código HTTP exacto
  fetch(url, { method: 'HEAD' }).then(function (res) {
    if (!res.ok && res.status !== 405) {
      console.error('[telegram-pdf] HTTP ' + res.status + ' al pedir «' + url + '» (' +
        (res.headers.get('content-type') || 'sin content-type') + '). En Netlify esto significa que el archivo ' +
        'no se publicó (revisa .gitignore/deploy) o que la ruta no existe.');
      mostrarFallo('El archivo no está disponible en el servidor (HTTP ' + res.status + ').');
      return null;
    }
    return pintarVisor();
  }).catch(function (err) {
    console.error('[telegram-pdf] error de red al pedir «' + url + '»:', (err && err.message) || err);
    mostrarFallo('No se pudo contactar al servidor para traer el documento.');
  });
}
// texto plano: no se convierten urls en enlaces (cero salidas de la plataforma)
function tgEnlaces(t) {
  return esc(String(t || '').replace(/https?:\/\/[^\s<]+/g, ''));
}



// ── filtro sutil de la vista de curso (Todos | Videos | PDFs | Imágenes | Apuntes) ──
function aplicarFiltroSec() {
  var f = state.secFiltro || 'todos';
  if (f === 'todos') return;
  var nodos = document.querySelectorAll('#content .card, #content .tg-row, #content details');
  nodos.forEach(function (el) {
    var txt = (el.textContent || '');
    var filaTg = el.getAttribute('data-fmt') || (el.classList.contains('tg-row') && /fmt-([a-z]+)/.test(el.className) ? RegExp.$1 : '');
    var esAporte = !!el.querySelector('[data-tg], .badge.tg') || el.classList.contains('tg-row') || (el.getAttribute('data-grupo') === 'aportes');
    var esVideo = filaTg === 'video' || !!el.querySelector('[data-gplay]') || !!el.querySelector('[data-embed]');
    var esPdf = filaTg === 'pdf' || !!el.querySelector('[data-nav^="pdfdir|"]') || (!!el.querySelector('.badge.soft') && /PDF/.test(txt));
    var esImg = filaTg === 'imagen' || /Imagen \/ Esquema|Diapositivas/.test(txt);
    var esApun = filaTg === 'texto' || /Apuntes|Esquema \/ algoritmo|Checklist/.test(txt);
    var esPrueba = /cuestionario/i.test(txt) && !esAporte;
    var visible = f === 'aportes' ? esAporte : f === 'videos' ? esVideo : f === 'pdf' ? esPdf :
      f === 'imagenes' ? esImg : f === 'apuntes' ? esApun : f === 'pruebas' ? esPrueba : true;
    if (!visible) el.style.display = 'none';
  });
}
// conteo por formato (para los chips y el panel de aportes)
function tgConteoFormatos(lista) {
  var t = lista || tgTodos(), c = { total: t.length, video: 0, pdf: 0, imagen: 0, texto: 0, audio: 0 };
  t.forEach(function (r) { var f = tgFormato(r); if (c[f] === undefined) c.pdf++; else c[f]++; });
  return c;
}

function tgStats() {
  var t = tgTodos();
  var vistos = t.filter(function (r) { return tgVisto(r.id); }).length;
  return { total: t.length, vistos: vistos, pct: t.length ? Math.round(vistos / t.length * 100) : 0 };
}
// delegación de eventos (funciona en todas las vistas)
document.addEventListener('click', function (e) {
  // las descargas (a[download]) y enlaces externos se dejan pasar sin interceptar
  if (e.target.closest && e.target.closest('a[download]')) return;
  var b = e.target.closest('[data-tg]');
  if (b) { e.preventDefault(); abrirAporte(b.getAttribute('data-tg')); return; }
  var fv = e.target.closest('[data-tgfav]');
  if (fv) {
    e.preventDefault();
    var idf = fv.getAttribute('data-tgfav');
    tgToggleFav(idf);
    if (state.view === 'visor') renderVisorAporte();
    else if (state.view === 'sec') openSeccion(state.sec);
    else if (state.view === 'tema' && state.tema) openTema(state.tema.si, state.tema.ci, state.tema.ti, state.temaView);
    else render();
    return;
  }
  var v = e.target.closest('[data-tgvisto]');
  if (v) {
    e.preventDefault();
    var id = v.getAttribute('data-tgvisto');
    tgMarcar(id, !tgVisto(id));
    if (state.view === 'visor') renderVisorAporte();
    else if (state.view === 'sec') openSeccion(state.sec);
    else if (state.view === 'tema' && state.tema) openTema(state.tema.si, state.tema.ci, state.tema.ti, state.temaView);
    else render();
    return;
  }
  // nota personal desde la tarjeta del aporte
  var n = e.target.closest('[data-tgnota]');
  if (n) {
    e.preventDefault();
    var idn = n.getAttribute('data-tgnota');
    var actual = tgNota(idn);
    var txt = window.prompt('Nota personal para este aporte:', actual || '');
    if (txt === null) return;
    tgGuardarNota(idn, txt);
    if (state.view === 'visor') renderVisorAporte();
    else if (typeof render === 'function') render();
  }
});