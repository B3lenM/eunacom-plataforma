#!/usr/bin/env node
// Comprueba falsos negativos de la purga: nombres/títulos con señales claras de español
const fs = require('fs');
const path = require('path');
const BASE = path.join(__dirname, '..');
const d = JSON.parse(fs.readFileSync(path.join(BASE, 'data/telegram_eunacom2026.json'), 'utf8'));
const prev = JSON.parse(fs.readFileSync(path.join(BASE, 'scripts/telegram_remaining_messages.json'), 'utf8'));
const lista = Array.isArray(prev) ? prev : (prev.recursos || prev.archivos || Object.values(prev)[0] || []);
const nombres = lista.map(function (x) { return typeof x === 'string' ? x : (x.file_name || x.nombre || x.nombreArchivo || ''); }).filter(Boolean);

console.log('══ RESULTADO DE LA PURGA ══');
console.log('  aportes en la web tras purgar:', d.total, '· resumen purga:', JSON.stringify(d.resumen.purga || {}));
d.recursos.forEach(function (r) { console.log('   ✔', r.nombreArchivo, '·', r.seccionNombre, '>', r.capituloNombre); });

const ES_SENAL = /[áéíóúñÁÉÍÓÚÑ¿¡]|\b(el|la|los|las|de|del|con|para|por|guia|guía|resumen|apuntes|clase|tema|capítulo|capitulo|cuestionario|prueba|apunte|manual|libro|preguntas|respuestas|ensayo|repaso|generalidades|manejo|tratamiento|enfermedad|síndrome|sindrome|insuficiencia|casos clínicos|casos)\b/i;
const candidatos = nombres.filter(function (n) { return ES_SENAL.test(n); });
console.log('\n  nombres del canal con señales de español:', candidatos.length);
candidatos.slice(0, 25).forEach(function (n) { console.log('   ·', n.slice(0, 78)); });

const famoso = nombres.filter(function (n) { return /famed/i.test(n); });
console.log('\n  nombres con «famed»:', famoso.length);

// distribución de idioma estimada
const en = nombres.filter(function (n) { return /\b(quiz|slides?|chapter|treatment|management|review|questions?|book|notes?|overview|approach|clinical|usmle|step|dna|cell|surgery|anesthesia|pediatric|cardiac|renal)\b/i.test(n); });
console.log('  nombres claramente en inglés:', en.length, '(' + (en.length / nombres.length * 100).toFixed(1) + '%)');
console.log('  nombres sin señal de idioma:', nombres.length - en.length - candidatos.length);
