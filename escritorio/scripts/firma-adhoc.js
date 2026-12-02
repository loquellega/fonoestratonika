/*
  afterPack de electron-builder: firma ad hoc la .app (sin Developer ID).
  En Apple Silicon una app con la firma rota sale como «dañada»; con firma ad hoc
  macOS solo avisa que el desarrollador no está identificado.
  Cuando haya Developer ID: quitar este hook y poner mac.identity en package.json.
*/
'use strict';
const { execFileSync } = require('child_process');
const path = require('path');
exports.default = async function (ctx) {
  if (ctx.electronPlatformName !== 'darwin') return;
  if (process.platform !== 'darwin') { console.log('  • firma ad hoc omitida (solo en macOS)'); return; }
  const app = path.join(ctx.appOutDir, ctx.packager.appInfo.productFilename + '.app');
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', app], { stdio: 'inherit' });
  execFileSync('codesign', ['--verify', '--deep', '--strict', '--verbose=2', app], { stdio: 'inherit' });
  console.log('  • firmada ad hoc: ' + app);
};
