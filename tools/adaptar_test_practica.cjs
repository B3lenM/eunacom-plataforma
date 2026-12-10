// Adapta test_practica.cjs a la práctica INLINE global (nuevo componente).
const fs = require('fs');
const P = 'test_practica.cjs';
let s = fs.readFileSync(P, 'utf8');
const antes = s.length;

// 1) selectores de la interfaz vieja → nuevos del componente inline
s = s.split('[data-pract-tab]').join('[data-pi-filtro]');
s = s.split('.pract-card').join('.pi-q');
s = s.split("document.querySelector('[data-pract]')").join("document.querySelector('[data-pi-todo]')");

// 2) el bloque «lista con botones bot�n por pregunta» ya no existe: se reemplaza por la
//    comprobación de corrección directa inline (alternativas clicables)
const iniT = s.indexOf('    // «bot�n por pregunta» / clic en la tarjeta → abre ESA pregunta en el motor');
const finT = s.indexOf("    console.log('   «bot�n por pregunta» → 1 pregunta en el motor (' + unaRun.view + ')');");
if (iniT < 0 || finT < 0) { console.error('no se localizó el bloque de la interfaz vieja'); process.exit(1); }
const finT2 = s.indexOf('\n', finT) + 1;
const nuevoT = [
  '    // la pregunta se corrige ahí mismo (sin abrir otra pantalla)',
  '    const inline = await page.evaluate(function () {',
  '      var n = document.querySelector(".pi-q");',
  '      var qid = n && n.dataset.piQ;',
  '      var alts = n ? n.querySelectorAll(".pi-alt") : [];',
  '      if (alts.length) alts[0].click();',
  '      return { qid: qid, alts: alts.length, exp: !!(n && n.querySelector("[data-pi-exp]") && !n.querySelector("[data-pi-exp]").hidden),',
  '        nav: (n && n.querySelector("[data-nav]")) ? 1 : 0 };',
  '    });',
  '    if (inline.alts < 2) throw new Error("la pregunta no muestra alternativas clicables");',
  '    if (inline.nav) throw new Error("queda un botón de navegación por pregunta (interfaz vieja)");',
  '    if (!inline.exp) throw new Error("la corrección no se desplegó inline");',
  '    console.log("   corrección inline con " + inline.alts + " alternativas: OK");',
].join('\n');
s = s.slice(0, iniT) + nuevoT + s.slice(finT2);
// la vista ya no cambia: el contador de teclado se sigue comprobando más abajo
s = s.replace(/ \|\| 0\)\);\n/, ' || 0));\n');

// 3) título del bloque: ya no hay tarjetas con botón
s = s.replace('pestaña Práctica: tarjeta clicable, filtros y acciones (un solo listener, sin congelar)',
  'pestaña Práctica: preguntas inline, filtros y acciones (un solo listener, sin congelar)');

fs.writeFileSync(P, s);
console.log('test_practica.cjs adaptado (' + antes + ' → ' + s.length + ' bytes)');
console.log('rastros «bot�n por pregunta»:', (s.match(/bot�n por pregunta/g) || []).length,
  '· .pract-card:', (s.match(/pract-card/g) || []).length, '· data-pract-tab:', (s.match(/data-pract-tab/g) || []).length);
