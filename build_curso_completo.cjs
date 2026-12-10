#!/usr/bin/env node
// Genera eunacom_curso_completo.html a partir de los datos del curso.
// Sin login, sin pagos: todo el contenido embebido en un único HTML autónomo.
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const OUT = path.join(ROOT, 'eunacom_curso_completo.html');

function readJSON(p) { return JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8')); }

// ────────────────────────────────────────────────────────────────
// 1) CURRÍCULO (MASTER_CURRICULUM_547_CATALOG.json)
// ────────────────────────────────────────────────────────────────
const MODULE_FULL = {
  'Módulo 1': 'Módulo 1 · Medicina Interna',
  'Módulo 2': 'Módulo 2 · Cirugía y Especialidades',
  'Módulo 3': 'Módulo 3 · Materno-Infantil',
  'Módulo 4': 'Módulo 4 · Salud Pública',
};

const curriculumRaw = readJSON('eunacom-master-curriculum/MASTER_CURRICULUM_547_CATALOG.json');
const modules = [];
for (const key of Object.keys(curriculumRaw)) {
  const s = curriculumRaw[key];
  const m = key.match(/^(Módulo\s*\d+)\s*[-–—]\s*(.+)$/);
  const modKey = m ? m[1] : 'Otros';
  const specName = m ? m[2] : key;
  let mod = modules.find(x => x.key === modKey);
  if (!mod) { mod = { key: modKey, name: MODULE_FULL[modKey] || modKey, specialties: [] }; modules.push(mod); }
  mod.specialties.push({
    name: specName,
    subsystem: s.subsystem || '',
    totalClasses: s.totalClasses || 0,
    classes: (s.classes || []).map(c => ({
      topic: c.topic || '',
      code: c.eunacomCode || '',
      situation: c.eunacomSituation || null,
      summary: c.summary || '',
      keyPoints: Array.isArray(c.keyPoints) ? c.keyPoints : [],
      quizCount: c.quizQuestionsCount || 0,
    })),
  });
}
modules.sort((a, b) => (Number(a.key.match(/\d+/)?.[0]) || 0) - (Number(b.key.match(/\d+/)?.[0]) || 0));

// ────────────────────────────────────────────────────────────────
// 2) PERFIL V3 (perfil_v3_full.json)
// ────────────────────────────────────────────────────────────────
const perfilRaw = readJSON('eunacom-master-curriculum/perfil_v3_full.json');
const areas = [];
for (const sp of perfilRaw.specialties || []) {
  let area = areas.find(a => a.name === sp.areaName);
  if (!area) { area = { name: sp.areaName || ('Área ' + sp.area), specialties: [] }; areas.push(area); }
  const sections = {};
  for (const code of (sp.codes || [])) {
    const section = code.section || 'otro';
    if (!sections[section]) sections[section] = [];
    sections[section].push({ code: code.code, name: code.name, dx: code.dx, tx: code.tx, seg: code.seg, nivel: code.nivel });
  }
  area.specialties.push({ name: sp.specialty, specKey: sp.specKey, counts: sp.counts || {}, sections });
}
areas.sort((a, b) => ((a.specialties[0]?.specKey || '99') < (b.specialties[0]?.specKey || '99') ? -1 : 1));
// ────────────────────────────────────────────────────────────────
// 3) BANCO DE PREGUNTAS (questionDB.json)
// ────────────────────────────────────────────────────────────────
const questionsRaw = readJSON('eunacom-app-v2/src/data/questionDB.json');
const normS = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const questionModules = [];
for (const q of questionsRaw) {
  const cat = q.category || 'Sin clasificar';
  const topic = q.topic || '';
  let m = questionModules.find(x => x.name === cat);
  if (!m) { m = { name: cat, topics: [] }; questionModules.push(m); }
  let t = m.topics.find(x => x.key === normS(topic));
  if (!t) { t = { key: normS(topic), label: topic, questions: [] }; m.topics.push(t); }
  t.questions.push({
    id: q.id,
    question: q.question,
    choices: (q.choices || []).map(c => ({ id: c.id, text: c.text })),
    correct: q.correctAnswer,
    explanation: q.explanation || '',
    wrong: q.incorrectExplanations || '',
  });
}
questionModules.sort((a, b) => (Number(a.name.match(/\d+/)?.[0]) || 0) - (Number(b.name.match(/\d+/)?.[0]) || 0));
for (const m of questionModules) m.topics.sort((a, b) => b.questions.length - a.questions.length);

const totalQuestions = questionsRaw.length;
const totalClasses = modules.reduce((n, m) => n + m.specialties.reduce((x, s) => x + s.classes.length, 0), 0);

// Embeber JSON de forma segura (escapa '</' para no romper </script>)
function embed(obj) {
  const B = String.fromCharCode(92); // backslash
  return JSON.stringify(obj).split('</').join('<' + B + '/');
}

// ────────────────────────────────────────────────────────────────
// Plantilla: CSS
// ────────────────────────────────────────────────────────────────
const CSS = `
:root{--bg:#0f172a;--bg2:#1e293b;--panel:#16213a;--line:#2a3950;--txt:#e2e8f0;--muted:#94a3b8;--acc:#38bdf8;--acc2:#818cf8;--ok:#34d399;--warn:#fbbf24;--bad:#f87171;--radius:12px}
*{box-sizing:border-box}
html,body{margin:0;padding:0;background:var(--bg);color:var(--txt);font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.55}
a{color:var(--acc)}
button{font-family:inherit;cursor:pointer}
.top{position:sticky;top:0;z-index:50;background:linear-gradient(180deg,#0b1220,#0f172a);border-bottom:1px solid var(--line);padding:10px 16px;display:flex;flex-wrap:wrap;gap:10px;align-items:center}
.brand{font-weight:800;font-size:17px;display:flex;align-items:center;gap:8px;margin-right:8px}
.brand .dot{width:10px;height:10px;border-radius:50%;background:var(--acc);box-shadow:0 0 12px var(--acc)}
.brand small{font-weight:500;color:var(--muted);font-size:12px}
.tabs{display:flex;gap:6px;flex-wrap:wrap}
.tabs button{border:1px solid var(--line);background:var(--bg2);color:var(--txt);padding:7px 12px;border-radius:999px;font-size:13px;font-weight:600}
.tabs button.on{background:var(--acc);color:#06202e;border-color:var(--acc)}
.search{flex:1;min-width:220px;position:relative}
.search input{width:100%;padding:8px 12px 8px 32px;border-radius:999px;border:1px solid var(--line);background:var(--bg2);color:var(--txt);font-size:13.5px}
.search svg{position:absolute;left:11px;top:50%;transform:translateY(-50%);opacity:.5}
.stat{font-size:12px;color:var(--muted);white-space:nowrap}
.stat b{color:var(--txt)}
.layout{display:flex;height:calc(100vh - 61px)}
.side{width:300px;min-width:300px;border-right:1px solid var(--line);overflow-y:auto;background:var(--panel);padding:10px}
.main{flex:1;overflow-y:auto;padding:20px 24px 120px}
.side h4{margin:12px 4px 6px;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
.side button.item{display:flex;width:100%;text-align:left;border:none;background:transparent;color:var(--txt);padding:7px 9px;border-radius:8px;font-size:13.5px;gap:8px;align-items:center}
.side button.item:hover{background:var(--bg2)}
.side button.item.on{background:var(--acc);color:#06202e;font-weight:700}
.side button.item .count{margin-left:auto;font-size:11px;opacity:.7;font-weight:600}
.breadcrumb{color:var(--muted);font-size:13px;margin-bottom:10px}
.card{background:var(--panel);border:1px solid var(--line);border-radius:var(--radius);padding:16px 18px;margin-bottom:12px}
.card h3{margin:0 0 6px;font-size:16.5px}
.card .meta{display:flex;gap:10px;flex-wrap:wrap;font-size:12px;color:var(--muted);margin-bottom:8px}
.badge{display:inline-block;background:rgba(56,189,248,.12);color:var(--acc);border:1px solid rgba(56,189,248,.3);border-radius:6px;padding:1px 7px;font-size:11.5px;font-weight:600}
.badge.muted{background:rgba(148,163,184,.12);color:var(--muted);border-color:rgba(148,163,184,.3)}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:12px}
.kp{list-style:none;padding:0;margin:8px 0 0}
.kp li{position:relative;padding-left:18px;margin:4px 0;font-size:13.5px;color:var(--txt)}
.kp li:before{content:'▸';position:absolute;left:2px;color:var(--acc)}
.summary{white-space:pre-wrap;color:#cbd5e1;font-size:14px}
.md p{margin:6px 0}
.md strong{color:#fff}
.md ul,.md ol{margin:6px 0;padding-left:20px}
.md code{background:var(--bg2);padding:1px 5px;border-radius:5px;font-size:12.5px}
.q{border-left:3px solid var(--acc2);padding:14px 16px}
.q .stem{font-weight:600;margin-bottom:10px;white-space:pre-wrap}
.q .opt{display:block;width:100%;text-align:left;border:1px solid var(--line);background:var(--bg2);color:var(--txt);border-radius:9px;padding:9px 12px;margin:5px 0;font-size:14px}
.q .opt:hover{border-color:var(--acc)}
.q .opt.correct{background:rgba(52,211,153,.15);border-color:var(--ok)}
.q .opt.wrong{background:rgba(248,113,113,.12);border-color:var(--bad)}
.q .opt:disabled{cursor:default;opacity:.9}
.q .expl{margin-top:10px;padding:12px;border-radius:9px;background:rgba(52,211,153,.08);border:1px solid rgba(52,211,153,.25);font-size:13.5px}
.q .expl.bad{background:rgba(248,113,113,.08);border-color:rgba(248,113,113,.25)}
.q .row{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;align-items:center}
.btn{border:1px solid var(--acc);background:var(--acc);color:#06202e;padding:8px 14px;border-radius:9px;font-weight:700;font-size:13px}
.btn.ghost{background:transparent;color:var(--acc)}
.btn.ghost2{background:var(--bg2);border-color:var(--line);color:var(--txt)}
.code-t{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12.5px;color:var(--acc)}
table{width:100%;border-collapse:collapse;font-size:13.5px}
th,td{text-align:left;padding:8px 10px;border-bottom:1px solid var(--line);vertical-align:top}
th{color:var(--muted);font-weight:600;font-size:12px}
.empty{padding:30px;text-align:center;color:var(--muted)}
.loadmore{display:block;margin:14px auto;padding:10px 18px}
.hidden{display:none!important}
.mobile-nav{display:none}
@media(max-width:800px){.side{position:fixed;left:0;top:61px;bottom:0;z-index:40;transform:translateX(-100%);transition:.2s}.side.open{transform:none}.mobile-nav{display:inline-flex}}
`;
// ────────────────────────────────────────────────────────────────
// Plantilla: JS de la app
// ────────────────────────────────────────────────────────────────
const JS = `
'use strict';
function $(s){return document.querySelector(s)}
function $$(s,ctx){return Array.from((ctx||document).querySelectorAll(s))}
function norm(s){return String(s||'').normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').toLowerCase()}
function readJSON(id){try{return JSON.parse(document.getElementById(id).textContent)}catch(e){console.error(e);return null}}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function md(src){
  var lines=String(src||'').split('\\n');var out=[];var list=null;
  function closeList(){if(list){out.push('</'+list+'>');list=null}}
  function inline(t){return esc(t)
    .replace(/\\*\\*(.+?)\\*\\*/g,'<strong>$1</strong>')
    .replace(/(^|[^*])\\*(?!\\*)([^*]+)\\*/g,'$1<em>$2</em>')
    .replace(/\\u0060([^\\u0060]+)\\u0060/g,'<code>$1</code>')}
  for(var i=0;i<lines.length;i++){
    var l=lines[i];var t=l.trim();
    if(!t){closeList();continue}
    if(/^(#{1,4})\\s/.test(t)){closeList();out.push('<p><strong>'+inline(t.replace(/^#{1,4}\\s+/,''))+'</strong></p>');continue}
    var ul=t.match(/^[-*]\\s+/);var ol=t.match(/^\\d+[.)]\\s+/);
    if(ul){if(list!=='ul'){closeList();out.push('<ul>');list='ul'}out.push('<li>'+inline(t.replace(/^[-*]\\s+/,''))+'</li>');continue}
    if(ol){if(list!=='ol'){closeList();out.push('<ol>');list='ol'}out.push('<li>'+inline(t.replace(/^\\d+[.)]\\s+/,''))+'</li>');continue}
    closeList();out.push('<p>'+inline(t)+'</p>');
  }
  closeList();return out.join('');
}

var state={view:'curso',modIdx:0,specIdx:0,classIdx:-1,qMod:0,qTopic:null,search:'',perArea:0,perSpec:0};
var DATA={cur:readJSON('data-cur')||[],per:readJSON('data-per')||[],q:readJSON('data-q')||[]};
var PROG={};
try{PROG=JSON.parse(localStorage.getItem('eunacom_curso_v1')||'{}')}catch(e){PROG={}}
if(!PROG.seen)PROG.seen={};if(!PROG.q)PROG.q={};
function saveProg(){try{localStorage.setItem('eunacom_curso_v1',JSON.stringify(PROG))}catch(e){}}
function resetProg(){if(confirm('¿Borrar todo el progreso guardado?')){PROG={seen:{},q:{}};saveProg();render();renderStats()}}

function classKey(modKey,spec,idx){return modKey+'|'+spec+'|'+idx}
function curTotals(){return DATA.cur.reduce(function(n,m){return n+m.specialties.reduce(function(x,s){return x+s.classes.length},0)},0)}
function qTotal(){return DATA.q.reduce(function(n,m){return n+m.topics.reduce(function(x,t){return x+t.questions.length},0)},0)}

function renderStats(){
  var seen=Object.keys(PROG.seen).length;
  var answered=Object.keys(PROG.q).length;
  var correct=Object.values(PROG.q).filter(function(v){return v}).length;
  document.getElementById('stat-class').textContent=seen+' / '+curTotals()+' clases vistas';
  document.getElementById('stat-q').textContent=answered+' / '+qTotal()+' preguntas';
  document.getElementById('stat-ok').textContent=answered?Math.round(correct/answered*100)+'% correctas':'—';
}

function renderSide(){
  var side=document.getElementById('side');var html='';
  if(state.view==='curso'){
    DATA.cur.forEach(function(m,mi){
      html+='<h4>'+esc(m.name)+'</h4>';
      m.specialties.forEach(function(s,si){
        var done=s.classes.filter(function(c,i){return PROG.seen[classKey(m.key,s.name,i)]}).length;
        html+='<button class="item'+(mi===state.modIdx&&si===state.specIdx&&state.classIdx<0?' on':'')+'" data-mod="'+mi+'" data-spec="'+si+'"><span>'+esc(s.name)+'</span><span class="count">'+done+'/'+s.classes.length+'</span></button>';
      });
    });
  } else if(state.view==='perfil'){
    DATA.per.forEach(function(a,ai){
      html+='<h4>'+esc(a.name)+'</h4>';
      a.specialties.forEach(function(sp,si){
        var n=0;Object.keys(sp.sections).forEach(function(k){n+=sp.sections[k].length});
        html+='<button class="item'+(ai===state.perArea&&si===state.perSpec?' on':'')+'" data-area="'+ai+'" data-spec="'+si+'"><span>'+esc(sp.name)+'</span><span class="count">'+n+'</span></button>';
      });
    });
  } else {
    DATA.q.forEach(function(m,mi){
      html+='<h4>'+esc(m.name)+'</h4>';
      var total=m.topics.reduce(function(n,t){return n+t.questions.length},0);
      html+='<button class="item'+(mi===state.qMod&&state.qTopic===null?' on':'')+'" data-qmod="'+mi+'" data-qtopic=""><span>Todas</span><span class="count">'+total+'</span></button>';
      m.topics.forEach(function(t){
        html+='<button class="item'+(mi===state.qMod&&state.qTopic===t.key?' on':'')+'" data-qmod="'+mi+'" data-qtopic="'+esc(t.key)+'"><span style="text-transform:capitalize">'+esc(t.label)+'</span><span class="count">'+t.questions.length+'</span></button>';
      });
    });
  }
  side.innerHTML=html;
}
function renderCur(){
  var m=DATA.cur[state.modIdx]||DATA.cur[0];if(!m){document.getElementById('main').innerHTML='<div class="empty">Sin datos</div>';return}
  var s=m.specialties[state.specIdx]||m.specialties[0];
  var main=document.getElementById('main');
  var head='<div class="breadcrumb">'+esc(m.name)+' › '+esc(s.name)+'</div>';
  if(state.classIdx>=0 && s.classes[state.classIdx]){
    var c=s.classes[state.classIdx];
    head+='<button class="btn ghost2" onclick="goBack()">← Volver a la especialidad</button>';
    var seen=PROG.seen[classKey(m.key,s.name,state.classIdx)];
    var kp=c.keyPoints.length?'<h4 style="margin:14px 0 6px">Puntos clave</h4><ul class="kp">'+c.keyPoints.map(function(k){return '<li>'+esc(k)+'</li>'}).join('')+'</ul>':'';
    main.innerHTML=head+'<div class="card"><h3>'+esc(c.topic)+'</h3><div class="meta"><span class="badge">'+esc(c.code||'sin código')+'</span><span class="badge muted">'+esc(s.subsystem||m.name)+'</span>'+(c.situation?'<span class="badge muted">'+esc(c.situation)+'</span>':'')+(c.quizCount?'<span class="badge muted">'+c.quizCount+' preguntas</span>':'')+'</div><div class="summary md">'+md(c.summary)+'</div>'+kp+'<div class="row" style="margin-top:14px"><button class="btn" onclick="toggleSeen('+state.classIdx+')">'+(seen?'✓ Visto (quitar)':'Marcar como visto')+'</button><button class="btn ghost2" onclick="nextClass(1)">Siguiente →</button></div></div>';
    return;
  }
  var q=String(state.search||'').trim().toLowerCase();
  var list=s.classes.map(function(c,i){return {i:i,c:c}}).filter(function(o){return !q||norm(o.c.topic+' '+(o.c.code||'')+' '+(o.c.summary||'')).indexOf(q)>=0});
  head+=(q?'<div class="stat" style="margin-bottom:8px">'+list.length+' resultado(s)</div>':'')+'<div class="grid">';
  for(var k=0;k<list.length;k++){
    var o=list[k],c=o.c,seen2=PROG.seen[classKey(m.key,s.name,o.i)];
    head+='<div class="card"><h3 style="font-size:15px">'+esc(c.topic)+'</h3><div class="meta"><span class="badge">'+esc(c.code||'')+'</span>'+(c.quizCount?'<span class="badge muted">quiz: '+c.quizCount+'</span>':'')+'</div><p class="summary" style="font-size:13.5px">'+(c.summary?esc(c.summary.slice(0,220))+(c.summary.length>220?'…':''):'')+'</p><div class="row"><button class="btn ghost" onclick="openClass('+o.i+')">'+(seen2?'Continuar leyendo':'Leer')+'</button>'+(seen2?'<span class="badge" style="align-self:center">✓ visto</span>':'')+'</div></div>';
  }
  head+='</div>';
  main.innerHTML=head;
}

function renderPer(){
  var a=DATA.per[state.perArea]||DATA.per[0];if(!a){document.getElementById('main').innerHTML='<div class="empty">Sin datos</div>';return}
  var sp=a.specialties[state.perSpec]||a.specialties[0];
  var q=String(state.search||'').trim().toLowerCase();
  var secs=Object.keys(sp.sections).sort();
  var html='<div class="breadcrumb">'+esc(a.name)+' › '+esc(sp.name)+'</div>';
  html+='<div class="card"><h3>'+esc(sp.name)+'</h3><div class="meta">'+Object.keys(sp.counts).map(function(k){return '<span class="badge muted">'+esc(k)+': '+sp.counts[k]+'</span>'}).join('')+'</div></div>';
  secs.forEach(function(sec){
    var codes=sp.sections[sec].filter(function(c){return !q||norm(c.name+' '+c.code).indexOf(q)>=0});
    if(!codes.length)return;
    html+='<div class="card"><h3 style="text-transform:capitalize">'+esc(sec)+' <span class="badge muted">'+codes.length+'</span></h3><table><thead><tr><th style="width:110px">Código</th><th>Tema</th><th>Dx</th><th>Tx</th></tr></thead><tbody>';
    codes.forEach(function(c){html+='<tr><td class="code-t">'+esc(c.code)+'</td><td>'+esc(c.name)+'</td><td>'+esc(c.dx||'—')+'</td><td>'+esc(c.tx||'—')+'</td></tr>'});
    html+='</tbody></table></div>';
  });
  document.getElementById('main').innerHTML=html;
}
var PAGE_SIZE=100;
function qPool(){
  var m=DATA.q[state.qMod]||DATA.q[0];if(!m)return[];
  var q=String(state.search||'').trim().toLowerCase();
  var pool=[];
  m.topics.forEach(function(t){
    if(state.qTopic && t.key!==state.qTopic)return;
    for(var i=0;i<t.questions.length;i++){
      var qq=t.questions[i];
      if(!q||norm(qq.question+(qq.explanation||'')).indexOf(q)>=0)pool.push({t:t,q:qq});
    }
  });
  return pool;
}
function renderQ(){
  var m=DATA.q[state.qMod]||DATA.q[0];if(!m){document.getElementById('main').innerHTML='<div class="empty">Sin datos</div>';return}
  var pool=qPool();
  var topicLabel=state.qTopic?((m.topics.find(function(t){return t.key===state.qTopic})||{}).label||'') : '';
  var head='<div class="breadcrumb">'+esc(m.name)+(topicLabel?' › '+esc(topicLabel):' · '+pool.length+' resultados')+'</div>';
  document.getElementById('main').innerHTML=head+'<div id="qlist"></div>';
  renderQPage(pool);
  window._qpool=pool;
}
function renderQPage(pool){
  pool=pool||window._qpool||[];
  var wrap=document.getElementById('qlist');if(!wrap)return;
  var end=Math.min(PAGE_SIZE,pool.length);
  var html='';
  for(var i=0;i<end;i++){
    var p=pool[i],qq=p.q,hint=p.t.label;
    html+='<div class="card q" id="qq-'+esc(qq.id)+'"><div class="stem">'+esc(qq.question)+'</div><div class="meta"><span class="badge muted">'+esc(hint)+'</span></div>';
    qq.choices.forEach(function(c){html+='<button class="opt" data-qid="'+esc(qq.id)+'" data-a="'+esc(c.id)+'">'+esc(c.id)+') '+esc(c.text)+'</button>'});
    if(PROG.q[qq.id]!==undefined){html+=resBlock(qq,PROG.q[qq.id]);}
    else {html+='<div class="row"><button class="btn ghost2" data-reveal="'+esc(qq.id)+'">Mostrar respuesta</button></div>';}
    html+='</div>';
  }
  wrap.innerHTML=html;
  if(pool.length>PAGE_SIZE){
    var more=document.createElement('button');more.className='btn ghost2 loadmore';more.textContent='Mostrar más ('+(pool.length-PAGE_SIZE)+' restantes)';
    more.onclick=function(){PAGE_SIZE+=100;renderQ()};
    wrap.appendChild(more);
  }
}
function resBlock(qq,ok){
  return '<div class="expl '+(ok?'':'bad')+'"><strong>'+(ok?'✓ Correcta':'✗ Incorrecta · La correcta es '+esc(qq.correct))+'</strong></div>'
    +'<div class="expl" style="background:rgba(148,163,184,.06);border-color:var(--line)">'+md(qq.explanation)+(qq.wrong?'<div style="margin-top:6px">'+md(qq.wrong)+'</div>':'')+'</div>';
}
function findQ(id){for(var i=0;i<DATA.q.length;i++){var m=DATA.q[i];for(var j=0;j<m.topics.length;j++){var t=m.topics[j];for(var k=0;k<t.questions.length;k++){if(t.questions[k].id===id)return t.questions[k]}}}return null}
function answer(id,choice){
  var qq=findQ(id);if(!qq)return;
  if(PROG.q[id]!==undefined)return;
  var ok=choice===qq.correct;PROG.q[id]=ok;saveProg();renderStats();
  var card=document.getElementById('qq-'+esc(id));
  $$('.opt',card).forEach(function(b){b.disabled=true;if(b.getAttribute('data-a')===qq.correct)b.classList.add('correct');else if(b.getAttribute('data-a')===choice)b.classList.add('wrong')});
  card.insertAdjacentHTML('beforeend',resBlock(qq,ok));
}
function revealQuestion(id){
  var qq=findQ(id);if(!qq)return;
  var card=document.getElementById('qq-'+esc(id));
  $$('.opt',card).forEach(function(b){b.disabled=true;if(b.getAttribute('data-a')===qq.correct)b.classList.add('correct')});
  card.insertAdjacentHTML('beforeend','<div class="expl" style="background:rgba(148,163,184,.06);border-color:var(--line)"><strong>Respuesta: '+esc(qq.correct)+'</strong><div style="margin-top:4px">'+md(qq.explanation)+(qq.wrong?'<div style="margin-top:6px">'+md(qq.wrong)+'</div>':'')+'</div></div>');
}

function openClass(i){state.classIdx=i;renderSide();renderCur();window.scrollTo(0,0)}
function goBack(){state.classIdx=-1;renderSide();renderCur()}
function nextClass(d){var m=DATA.cur[state.modIdx],s=m.specialties[state.specIdx];var i=state.classIdx+d;if(i>=0&&i<s.classes.length){state.classIdx=i;renderSide();renderCur()}window.scrollTo(0,0)}
function toggleSeen(i){var m=DATA.cur[state.modIdx],s=m.specialties[state.specIdx];var k=classKey(m.key,s.name,i);if(PROG.seen[k])delete PROG.seen[k];else PROG.seen[k]=Date.now();saveProg();renderStats();renderSide();renderCur()}

function setView(v){state.view=v;state.classIdx=-1;state.qTopic=null;PAGE_SIZE=100;document.getElementById('search').value='';state.search='';renderSide();render();window.scrollTo(0,0)}

function render(){
  renderSide();
  if(state.view==='curso')renderCur();
  else if(state.view==='perfil')renderPer();
  else renderQ();
}
`;
// ────────────────────────────────────────────────────────────────
// Eventos de la app
// ────────────────────────────────────────────────────────────────
const JS_EVENTS = `
document.addEventListener('DOMContentLoaded',function(){
  window.openClass=openClass;window.goBack=goBack;window.nextClass=nextClass;
  window.toggleSeen=toggleSeen;window.revealQuestion=revealQuestion;
  $$('.tabs button').forEach(function(b){b.onclick=function(){setView(b.getAttribute('data-view'))}});
  document.getElementById('search').addEventListener('input',function(e){
    state.search=e.target.value;
    if(state.view==='curso'){state.classIdx=-1;renderCur()}
    else if(state.view==='perfil'){renderPer()}
    else {PAGE_SIZE=100;renderQ()}
  });
  document.getElementById('reset').onclick=resetProg;
  document.getElementById('burger').onclick=function(){document.getElementById('side').classList.toggle('open')};
  document.addEventListener('click',function(e){
    var b=e.target.closest('[data-mod]');
    if(b&&state.view==='curso'){state.modIdx=+b.getAttribute('data-mod');state.specIdx=+b.getAttribute('data-spec');state.classIdx=-1;render();return}
    var a=e.target.closest('[data-area]');
    if(a){state.perArea=+a.getAttribute('data-area');state.perSpec=+a.getAttribute('data-spec');render();return}
    var qm=e.target.closest('[data-qmod]');
    if(qm){state.qMod=+qm.getAttribute('data-qmod');state.qTopic=qm.getAttribute('data-qtopic')||null;PAGE_SIZE=100;render();return}
    var opt=e.target.closest('.opt');
    if(opt&&!opt.disabled){answer(opt.getAttribute('data-qid'),opt.getAttribute('data-a'));return}
    var rv=e.target.closest('[data-reveal]');
    if(rv){revealQuestion(rv.getAttribute('data-reveal'));return}
  });
  render();renderStats();
});
`;

const HTML = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Curso EUNACOM Completo</title>
<style>${CSS}</style>
</head>
<body>
<header class="top">
  <div class="brand"><span class="dot"></span><div>Curso EUNACOM <small>Compilado completo · sin pagos</small></div></div>
  <button class="btn ghost2 mobile-nav" id="burger">☰</button>
  <div class="tabs">
    <button class="on" data-view="curso">📚 Curso (clases)</button>
    <button data-view="perfil">📋 Perfil V3</button>
    <button data-view="banco">🧪 Banco de preguntas</button>
  </div>
  <div class="search"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.35-4.35"/></svg><input id="search" type="search" placeholder="Buscar tema, código, pregunta…"></div>
  <div class="stat" id="stat-class"></div>
  <div class="stat" id="stat-q"></div>
  <div class="stat" id="stat-ok"></div>
  <button class="btn ghost2" id="reset" title="Borrar progreso">↺</button>
</header>
<div class="layout">
  <nav class="side" id="side"></nav>
  <main class="main" id="main"></main>
</div>
<script type="application/json" id="data-cur">${embed(modules)}</script>
<script type="application/json" id="data-per">${embed(areas)}</script>
<script type="application/json" id="data-q">${embed(questionModules)}</script>
<script>${JS}
${JS_EVENTS}</script>
</body>
</html>`;

fs.writeFileSync(OUT, HTML, 'utf8');
const mb = (fs.statSync(OUT).size / 1048576).toFixed(1);
console.log('OK -> ' + OUT);
console.log('Tamaño: ' + mb + ' MB');
console.log('Clases: ' + totalClasses + ' · Especialidades (currículo): ' + modules.reduce((n,m)=>n+m.specialties.length,0));
console.log('Áreas perfil: ' + areas.length + ' · Especialidades perfil: ' + areas.reduce((n,a)=>n+a.specialties.length,0) + ' · Códigos: ' + perfilRaw.totalCodes);
