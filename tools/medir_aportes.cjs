// Mide el material de Telegram referenciado por la app (eunacom_web/assets/aportes/)
// agrupado por extensión, para decidir qué publicar en Netlify.
const fs = require('fs');
const path = require('path');
const d = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'eunacom_web/assets/data/telegram_eunacom2026.json'), 'utf8'));
const porExt = {};
let sinRuta = 0, faltan = 0;
d.recursos.forEach((r) => {
  if (!r.rutaLocal) { sinRuta++; return; }
  const f = path.join(__dirname, '..', 'eunacom_web', r.rutaLocal);
  const ext = (path.extname(r.rutaLocal) || '(sin ext)').toLowerCase();
  porExt[ext] = porExt[ext] || { n: 0, mb: 0, ej: '' };
  if (!fs.existsSync(f)) { faltan++; porExt[ext].n++; return; }
  porExt[ext].n++;
  porExt[ext].mb += fs.statSync(f).size / 1048576;
  if (!porExt[ext].ej) porExt[ext].ej = r.rutaLocal;
});
console.log('recursos totales:', d.recursos.length, '· sin rutaLocal:', sinRuta, '· faltantes en disco:', faltan);
let total = 0;
Object.keys(porExt).sort((a, b) => porExt[b].mb - porExt[a].mb).forEach((k) => {
  total += porExt[k].mb;
  console.log('  ' + k.padEnd(8) + String(porExt[k].n).padStart(5) + ' archivos  ' + porExt[k].mb.toFixed(1).padStart(8) + ' MB   ej: ' + porExt[k].ej.slice(0, 60));
});
console.log('TOTAL referenciado:', total.toFixed(1), 'MB');
