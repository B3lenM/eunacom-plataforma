#!/usr/bin/env node
// Lista TODOS los dominios externos que aparecen en campos `url` de los datos de la web
const fs = require('fs');
const path = require('path');
const BASE = path.join(__dirname, '..');
const doms = {};
function reco(obj, ctx) {
  if (Array.isArray(obj)) { obj.forEach(function (v, i) { reco(v, ctx + '[' + i + ']'); }); return; }
  if (obj && typeof obj === 'object') {
    Object.keys(obj).forEach(function (k) {
      const v = obj[k];
      if (typeof v === 'string' && /^https?:\/\//i.test(v) && /url|link|href/i.test(k)) {
        const d = v.replace(/^https?:\/\//i, '').split('/')[0].replace(/^www\./, '');
        doms[d] = doms[d] || { n: 0, ej: [] };
        doms[d].n++;
        if (doms[d].ej.length < 2) doms[d].ej.push(ctx + '.' + k + ' → ' + v.slice(0, 70));
      } else reco(v, ctx + '.' + k);
    });
  }
}
['eunacom_web/assets/data/videos.json', 'eunacom_web/assets/data/secciones.json',
 'eunacom_web/assets/data/telegram_eunacom2026.json', 'eunacom_web/assets/data/cuestionarios.json',
 'eunacom_web/assets/data/libros.json'].forEach(function (rel) {
  const p = path.join(BASE, rel);
  if (!fs.existsSync(p)) return;
  try { reco(JSON.parse(fs.readFileSync(p, 'utf8')), rel.split('/').pop().replace('.json', '')); } catch (e) { }
});
console.log('══ dominios externos en campos url/link ══');
Object.keys(doms).sort(function (a, b) { return doms[b].n - doms[a].n; }).forEach(function (d) {
  console.log('  ' + String(doms[d].n).padStart(4), d.padEnd(34), doms[d].ej.join(' | ').slice(0, 120));
});
