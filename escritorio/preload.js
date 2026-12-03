/*
  Fonoestratonika — puente seguro entre index.html y el proceso principal.
  index.html detecta window.fonoNative y, si existe, manda OSC por aquí en lugar del WebSocket
  y muestra los controles de Syphon.

  Diseño, investigación y desarrollo: Héctor Cruz Juárez — https://hectorcruz.com.mx
  Colección Alchemy of Meaning. Licencia GPL-3.0-or-later.
*/
'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('fonoNative', {
  platform: process.platform,
  osc: {
    /* json: el mismo texto que antes iba por WebSocket, un lote [{a,t,v}, …] */
    send: json => { if (typeof json === 'string') ipcRenderer.send('osc:send', json); },
    /* cfg: { out: 'host:puerto, …', in: puerto } → { ok, out, in, error } */
    config: cfg => ipcRenderer.invoke('osc:config', { out: String(cfg && cfg.out || ''), in: +(cfg && cfg.in) || 0 }),
    stop: () => ipcRenderer.send('osc:stop'),
    /* fn(lista [{a,v}, …]); devuelve una función para dejar de escuchar */
    onMessage: fn => {
      const h = (e, list) => fn(list);
      ipcRenderer.on('osc:msg', h);
      return () => ipcRenderer.removeListener('osc:msg', h);
    }
  },
  /* Syphon (v087): publica la ventana de salida limpia. size: 'ventana' | '1920x1080' | … */
  syphon: {
    start: opts => ipcRenderer.invoke('syphon:start', { size: String(opts && opts.size || '1920x1080') }),
    stop: () => ipcRenderer.invoke('syphon:stop'),
    status: () => ipcRenderer.invoke('syphon:status'),
    /* fn({ available, on, capturing, w, h, fps, clients, ms, error }) cada segundo y en cada cambio */
    onStatus: fn => {
      const h = (e, st) => fn(st);
      ipcRenderer.on('syphon:status', h);
      ipcRenderer.invoke('syphon:status').then(fn).catch(() => { });
      return () => ipcRenderer.removeListener('syphon:status', h);
    }
  }
});
