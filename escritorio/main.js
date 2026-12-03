/*
  Fonoestratonika — app de escritorio (Electron)
  Carga el mismo index.html de la raíz del repo. Lo que agrega la app:
  - OSC directo por UDP desde este proceso, sin el puente (IPC ⇄ window.fonoNative).
  - Permiso de Web MIDI concedido (sin SysEx).
  - La ventana de salida limpia como ventana nativa, sin barra ni HUD, que no se frena en segundo plano.
  - Fotos propias desde ~/Documents/Fonoestratonika/fotos (listado.txt + imágenes).
  - Syphon (v087): la ventana de salida limpia se captura aquí (beginFrameSubscription, asíncrono,
    sin frenar la página) y se publica como servidor Syphon «Fonoestratonika» con node-syphon (Metal).
  Siguiente etapa: NDI (ver LEEME.md).

  Diseño, investigación y desarrollo: Héctor Cruz Juárez — https://hectorcruz.com.mx
  Colección Alchemy of Meaning. Licencia GPL-3.0-or-later.
*/
'use strict';
const { app, BrowserWindow, Menu, ipcMain, protocol, net, session, shell, dialog, screen } = require('electron');
const path = require('path'), fs = require('fs'), dgram = require('dgram');
const { pathToFileURL } = require('url');
const { encode, decode } = require('./osc.js');

const SCHEME = 'fono';
/* empacada: la copia de index.html en web/ (scripts/copiar-web.js); en desarrollo: la raíz del repo */
const WEB = app.isPackaged ? path.join(__dirname, 'web') : path.join(__dirname, '..');
const USER_FOTOS = path.join(app.getPath('documents'), 'Fonoestratonika', 'fotos');

protocol.registerSchemesAsPrivileged([{
  scheme: SCHEME,
  privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true }
}]);

if (!app.requestSingleInstanceLock()) app.quit();

let win = null, outWin = null;

/* ---------- archivos: fono://app/… ---------- */
function resolveFile(urlPath) {
  let u = decodeURIComponent(urlPath || '/');
  if (u.endsWith('/')) u += 'index.html';
  /* las fotos del usuario tienen prioridad sobre las que vengan en la app */
  if (u.startsWith('/fotos/')) {
    const f = path.resolve(USER_FOTOS, '.' + u.slice('/fotos'.length));
    if (f.startsWith(USER_FOTOS + path.sep) && fs.existsSync(f)) return f;
  }
  const f = path.resolve(WEB, '.' + u);
  if (!f.startsWith(WEB + path.sep)) return null;
  return f;
}
function registerFiles() {
  protocol.handle(SCHEME, req => {
    const f = resolveFile(new URL(req.url).pathname);
    if (!f || !fs.existsSync(f) || !fs.statSync(f).isFile())
      return new Response('no encontrado', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
    return net.fetch(pathToFileURL(f).toString());
  });
}

/* ---------- permisos: MIDI ----------
   Electron (Chromium reciente) entrega TODA petición de Web MIDI como 'midiSysex', aunque index.html
   pida { sysex: false }. Por eso se concede: la app nunca manda SysEx. Probado en Electron 45. */
const ALLOW = new Set(['midi', 'midiSysex', 'fullscreen', 'clipboard-sanitized-write']);
function registerPermissions() {
  const ses = session.defaultSession;
  ses.setPermissionRequestHandler((wc, perm, cb, details) => {
    if (process.env.FONO_DEBUG) console.log('[permiso pedido]', perm, JSON.stringify(details));
    cb(ALLOW.has(perm));
  });
  ses.setPermissionCheckHandler((wc, perm, origin, details) => {
    if (process.env.FONO_DEBUG) console.log('[permiso revisado]', perm, origin, JSON.stringify(details));
    return ALLOW.has(perm);
  });
}

/* ---------- OSC por UDP ---------- */
const O = { targets: [], inPort: 0, tx: null, rx: null };
function parseTargets(str) {
  return String(str || '').split(',').map(s => {
    const i = s.lastIndexOf(':');
    return { host: s.slice(0, i).trim(), port: +s.slice(i + 1) };
  }).filter(t => t.host && t.port > 0 && t.port < 65536);
}
function oscStop() {
  if (O.rx) { try { O.rx.close(); } catch (e) { } O.rx = null; }
  O.inPort = 0;
}
function oscConfig(cfg) {
  return new Promise(resolve => {
    O.targets = parseTargets(cfg && cfg.out);
    if (!O.tx) {
      O.tx = dgram.createSocket('udp4');
      O.tx.on('error', e => console.error('[osc salida]', e.message));
    }
    const out = O.targets.map(t => t.host + ':' + t.port).join(', ') || '(ningún destino)';
    const port = Math.round(+(cfg && cfg.in)) || 9001;
    if (O.rx && O.inPort === port) return resolve({ ok: true, out, in: port });
    oscStop();
    const rx = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    let done = false;
    rx.on('error', e => {
      if (!done) { done = true; O.rx = null; try { rx.close(); } catch (x) { } resolve({ ok: false, sendOk: true, out, in: port, error: e.code === 'EADDRINUSE' ? `envía · puerto ${port} ocupado` : `envía · puerto ${port}: ${e.code || e.message}` }); }
      else console.error('[osc entrada]', e.message);
    });
    rx.on('message', m => {
      let list = [];
      try { list = decode(m, []); } catch (e) { return; }
      if (list.length && win && !win.isDestroyed()) win.webContents.send('osc:msg', list);
    });
    rx.bind(port, () => { done = true; O.rx = rx; O.inPort = port; resolve({ ok: true, out, in: port }); });
  });
}
function oscSend(json) {
  if (!O.tx || !O.targets.length) return;
  let list;
  try { list = JSON.parse(json); } catch (e) { return; }
  for (const m of (Array.isArray(list) ? list : [list])) {
    if (!m || typeof m.a !== 'string' || m.a[0] !== '/') continue;
    let b; try { b = encode(m.a, m.t, m.v); } catch (e) { continue; }
    for (const t of O.targets) O.tx.send(b, t.port, t.host);
  }
}
ipcMain.handle('osc:config', (e, cfg) => oscConfig(cfg));
ipcMain.on('osc:send', (e, json) => oscSend(json));
ipcMain.on('osc:stop', () => oscStop());

/* ---------- Syphon: la salida limpia como servidor «Fonoestratonika» ---------- */
const SY = { lib: undefined, server: null, on: false, size: '1920x1080', capturing: false,
  frames: 0, fps: 0, w: 0, h: 0, ms: 0, error: '', timer: null };
function syLib() {
  if (SY.lib !== undefined) return SY.lib;
  SY.lib = null;
  if (process.env.FONO_SYPHON_FALSO) return (SY.lib = require('./prueba-syphon.js').falso);
  if (process.platform !== 'darwin') { SY.error = 'Syphon solo existe en macOS'; return null; }
  try { SY.lib = require('node-syphon'); }
  catch (e) { SY.error = 'no pude cargar Syphon: ' + e.message.split('\n')[0]; console.error('[syphon]', e); }
  return SY.lib;
}
function syStatus() {
  return { available: !!syLib(), on: SY.on, capturing: SY.capturing, w: SY.w, h: SY.h, fps: SY.fps,
    clients: !!(SY.server && SY.server.hasClients), ms: +SY.ms.toFixed(2), error: SY.error };
}
function sySend() { if (win && !win.isDestroyed()) win.webContents.send('syphon:status', syStatus()); }
function syFrame(image) {
  if (!SY.on || !SY.server) return;
  const t0 = process.hrtime.bigint();
  const { width, height } = image.getSize();
  if (!width || !height) return;
  let buf = image.toBitmap(); /* BGRA, width*4 bytes por fila */
  if (buf.byteOffset & 3) buf = Buffer.from(buf); /* alinear para leer de 4 en 4 bytes */
  /* node-syphon (Metal) sube los datos como RGBA: intercambiar rojo y azul en el mismo búfer.
     En little-endian cada píxel BGRA es 0xAARRGGBB; queda 0xAABBGGRR. */
  const px = new Uint32Array(buf.buffer, buf.byteOffset, buf.length >>> 2);
  for (let i = 0, n = px.length; i < n; i++) {
    const x = px[i];
    px[i] = (x & 0xff00ff00) | ((x >>> 16) & 0xff) | ((x & 0xff) << 16);
  }
  try {
    SY.server.publishImageData(new Uint8ClampedArray(buf.buffer, buf.byteOffset, buf.length),
      { x: 0, y: 0, width, height }, { width, height }, false);
  } catch (e) { SY.error = 'error al publicar: ' + e.message; return; }
  SY.w = width; SY.h = height; SY.frames++;
  SY.ms = SY.ms * 0.9 + Number(process.hrtime.bigint() - t0) / 1e6 * 0.1;
}
/* ajusta la ventana de salida para que mida esos píxeles (en Retina, la mitad en puntos) */
function sySize() {
  const m = /^(\d+)x(\d+)$/.exec(SY.size);
  if (!m || !outWin || outWin.isDestroyed() || outWin.isFullScreen()) return;
  const sf = screen.getDisplayMatching(outWin.getBounds()).scaleFactor || 1;
  outWin.setContentSize(Math.round(+m[1] / sf), Math.round(+m[2] / sf));
}
function syAttach() {
  if (!SY.on || SY.capturing || !outWin || outWin.isDestroyed()) return;
  sySize();
  outWin.webContents.beginFrameSubscription(false, syFrame);
  SY.capturing = true;
}
function syDetach() {
  if (SY.capturing && outWin && !outWin.isDestroyed()) { try { outWin.webContents.endFrameSubscription(); } catch (e) { } }
  SY.capturing = false; SY.w = SY.h = SY.fps = 0;
}
function syStart(opts) {
  const lib = syLib();
  if (!lib) { sySend(); return syStatus(); }
  if (opts && typeof opts.size === 'string') SY.size = opts.size;
  if (!SY.server) {
    try { SY.server = new lib.SyphonMetalServer('Fonoestratonika'); SY.error = ''; }
    catch (e) { SY.error = 'no pude crear el servidor: ' + e.message; sySend(); return syStatus(); }
  }
  SY.on = true;
  if (SY.capturing) sySize(); else syAttach();
  if (!SY.timer) SY.timer = setInterval(() => { SY.fps = SY.capturing ? SY.frames : 0; SY.frames = 0; sySend(); }, 1000);
  sySend();
  return syStatus();
}
function syStop() {
  syDetach(); SY.on = false;
  if (SY.server) { try { SY.server.dispose(); } catch (e) { } SY.server = null; }
  if (SY.timer) { clearInterval(SY.timer); SY.timer = null; }
  sySend();
  return syStatus();
}
ipcMain.handle('syphon:start', (e, opts) => syStart(opts));
ipcMain.handle('syphon:stop', () => syStop());
ipcMain.handle('syphon:status', () => syStatus());

/* ---------- carpeta de fotos ---------- */
function openFotos() {
  try {
    fs.mkdirSync(USER_FOTOS, { recursive: true });
    const l = path.join(USER_FOTOS, 'listado.txt');
    if (!fs.existsSync(l)) fs.writeFileSync(l,
      '# Fonoestratonika — una foto por línea (nombre del archivo en esta carpeta).\n# Las líneas con # se ignoran. Recarga la app (⌘R) después de editar.\n');
  } catch (e) { dialog.showErrorBox('Fonoestratonika', 'No pude crear la carpeta de fotos:\n' + e.message); return; }
  shell.openPath(USER_FOTOS);
}

/* ---------- ventanas ---------- */
const WEBPREFS = {
  preload: path.join(__dirname, 'preload.js'),
  contextIsolation: true,
  nodeIntegration: false,
  sandbox: true,
  backgroundThrottling: false
};
function createWindow() {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 800, minHeight: 560,
    backgroundColor: '#000000', title: 'Fonoestratonika',
    webPreferences: WEBPREFS
  });
  /* salida limpia (window.open de index.html): ventana nativa negra, sin menú, mismo preload */
  win.webContents.setWindowOpenHandler(({ url, frameName }) => {
    if (frameName === 'fonoestratonika_out' || url === 'about:blank') {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 1280, height: 720, backgroundColor: '#000000', title: 'Fonoestratonika — salida',
          autoHideMenuBar: true, webPreferences: WEBPREFS
        }
      };
    }
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('did-create-window', (child, { frameName }) => {
    if (frameName !== 'fonoestratonika_out') return;
    outWin = child;
    syAttach();
    child.on('closed', () => { if (outWin === child) { outWin = null; SY.capturing = false; SY.w = SY.h = SY.fps = 0; sySend(); } });
  });
  /* al recargar la página, la salida limpia se cierra: Syphon espera la nueva */
  win.webContents.on('did-start-navigation', (e) => { if (e.isMainFrame && !e.isSameDocument) syDetach(); });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith(SCHEME + '://')) { e.preventDefault(); if (/^https?:/i.test(url)) shell.openExternal(url); }
  });
  win.on('closed', () => { win = null; oscStop(); syStop(); });
  win.loadURL(SCHEME + '://app/index.html');
}

function buildMenu() {
  const mac = process.platform === 'darwin';
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(mac ? [{ role: 'appMenu' }] : []),
    { label: 'Archivo', submenu: [
      { label: 'Abrir carpeta de fotos', click: openFotos },
      { type: 'separator' },
      mac ? { role: 'close' } : { role: 'quit' }
    ] },
    { role: 'editMenu' },
    { label: 'Ver', submenu: [
      { role: 'reload', label: 'Recargar' },
      { role: 'toggleDevTools', label: 'Herramientas de desarrollo' },
      { type: 'separator' },
      { role: 'togglefullscreen', label: 'Pantalla completa' }
    ] },
    { role: 'windowMenu' }
  ]));
}

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(() => {
  registerFiles();
  registerPermissions();
  buildMenu();
  createWindow();
  if (process.env.FONO_PRUEBA_SYPHON) require('./prueba-syphon.js')({ app, win, SY, syStatus, getOut: () => outWin });
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
});
app.on('window-all-closed', () => {
  oscStop(); syStop();
  if (O.tx) { try { O.tx.close(); } catch (e) { } O.tx = null; }
  app.quit();
});
