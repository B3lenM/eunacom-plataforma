#!/usr/bin/env node
// Purga los overrides V3 ANTIGUOS que apuntaban a mensajes del canal anterior
// (los msgId del canal y del grupo se solapan y contaminaban la clasificación).
const fs = require('fs');
const path = require('path');
const BASE = path.join(__dirname, '..');
const P = path.join(BASE, 'data/overrides_v3.json');
const ov = JSON.parse(fs.readFileSync(P, 'utf8'));
const antes = Object.keys(ov).length;
let quitados = 0;
Object.keys(ov).forEach(function (k) {
  if (/^Eunacom2026-/.test(k)) { delete ov[k]; quitados++; }
});
fs.writeFileSync(P, JSON.stringify(ov, null, 1));
console.log('overrides de Telegram antiguos eliminados:', quitados);
console.log('total antes:', antes, '→ ahora:', Object.keys(ov).length, '(solo overrides válidos de otras fuentes)');
