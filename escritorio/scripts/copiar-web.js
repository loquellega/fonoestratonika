/*
  Copia la app web (index.html y fotos/listado.txt) de la raíz del repo a escritorio/web/
  antes de empacar, para no duplicar index.html en el repo.
*/
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const DEST = path.join(__dirname, '..', 'web');
fs.rmSync(DEST, { recursive: true, force: true });
fs.mkdirSync(path.join(DEST, 'fotos'), { recursive: true });
fs.copyFileSync(path.join(ROOT, 'index.html'), path.join(DEST, 'index.html'));
const l = path.join(ROOT, 'fotos', 'listado.txt');
if (fs.existsSync(l)) fs.copyFileSync(l, path.join(DEST, 'fotos', 'listado.txt'));
const kb = Math.round(fs.statSync(path.join(DEST, 'index.html')).size / 1024);
if (kb < 100) { console.error('index.html parece vacío o incompleto (' + kb + ' KB)'); process.exit(1); }
console.log('web/ lista: index.html (' + kb + ' KB)');
