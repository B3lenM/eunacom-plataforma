#!/usr/bin/env node
// Genera el HASH de la contraseña de la administradora (para el modo demo).
// Uso:  node tools/hash_admin.cjs "TuClaveSecreta"
// Copia el resultado en  window.ADMIN_PASS_HASH  de assets/js/firebase-config.js
const path = require('path');
const P = require(path.join(__dirname, '..', 'eunacom_web/assets/js/auth-policy.js'));
const CFG = path.join(__dirname, '..', 'eunacom_web/assets/js/firebase-config.js');
const fs = require('fs');

(async () => {
  const clave = process.argv[2];
  const cfg = fs.readFileSync(CFG, 'utf8');
  const m = /pepper:\s*'([^']*)'/.exec(cfg);
  const pepper = m ? m[1] : '';
  if (!clave) {
    console.log('Uso: node tools/hash_admin.cjs "TuClaveSecreta"');
    console.log('pepper actual detectado:', pepper);
    return;
  }
  const h = await P.hashTexto(clave, pepper);
  console.log('pepper :', pepper);
  console.log('hash   :', h);
  console.log('\nPega esto en assets/js/firebase-config.js:');
  console.log("window.ADMIN_PASS_HASH = '" + h + "';");
})();
