// Copia los PDFs del libro (libro_eunacom_v3) DENTRO de la carpeta publicada
// eunacom_web/, respetando exactamente la estructura que espera la app:
//   eunacom_web/assets/libro/libro_eunacom_v3/<capDir>/<file>
// Fuentes de la lista: eunacom_web/assets/data/libros.json (Biblioteca) y
// eunacom_web/assets/data/secciones.json (pestaña «Libro (PDF)» de cada tema).
// Uso:  node tools/copiar_libro_pdf.cjs [--dry]
const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '..');
const ORIGEN = path.join(RAIZ, 'eunacom-app-v2', 'book', 'libro_eunacom_v3');
const DESTINO = path.join(RAIZ, 'eunacom_web', 'assets', 'libro', 'libro_eunacom_v3');
const DRY = process.argv.includes('--dry');

const libros = JSON.parse(fs.readFileSync(path.join(RAIZ, 'eunacom_web/assets/data/libros.json'), 'utf8'));
const secciones = JSON.parse(fs.readFileSync(path.join(RAIZ, 'eunacom_web/assets/data/secciones.json'), 'utf8'));

const pedidos = new Map();   // 'capDir/file' -> motivo
(libros.modulos || []).forEach((m) => (m.capitulos || []).forEach((c) =>
  (c.pdfs || []).forEach((p) => pedidos.set(c.dir + '/' + p.file, 'libros.json'))));
(secciones.secciones || secciones || []).forEach((s) => (s.capitulos || []).forEach((c) =>
  (c.temas || []).forEach((t) => { if (t.pdf && t.pdf.capDir && t.pdf.file) pedidos.set(t.pdf.capDir + '/' + t.pdf.file, 'secciones.json'); })));

let copiados = 0, existian = 0, faltan = [], bytes = 0;
[...pedidos.keys()].sort().forEach((rel) => {
  const src = path.join(ORIGEN, rel);
  const dst = path.join(DESTINO, rel);
  if (!fs.existsSync(src)) { faltan.push(rel); return; }
  const kb = fs.statSync(src).size;
  if (fs.existsSync(dst)) { existian++; bytes += kb; return; }
  if (!DRY) {
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(src, dst);
  }
  copiados++; bytes += kb;
});
console.log('referenciados por la web :', pedidos.size);
console.log((DRY ? 'a copiar               : ' : 'copiados               : '), copiados);
console.log('ya estaban             :', existian, '· peso total:', (bytes / 1048576).toFixed(1), 'MB');
console.log('faltantes en el origen :', faltan.length, faltan.slice(0, 5));
console.log('destino                :', path.relative(RAIZ, DESTINO) + '/');
process.exit(faltan.length ? 1 : 0);
