/*
  Fonoestratonika — puente seguro entre index.html y el proceso principal.
  index.html detecta window.fonoNative y, si existe, manda OSC por aquí en lugar del WebSocket.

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
  }
});
