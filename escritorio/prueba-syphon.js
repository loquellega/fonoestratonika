/*
  Prueba automática de Syphon (solo corre con FONO_PRUEBA_SYPHON=<carpeta>).
  La usa GitHub Actions en una Mac real: arranca la app, activa Syphon desde la ventana Enlace
  como lo haría una persona, pinta marcas de color en la salida limpia, se conecta como cliente
  Syphon al servidor «Fonoestratonika», cuenta los cuadros que llegan y guarda uno como PNG.

  Diseño, investigación y desarrollo: Héctor Cruz Juárez — https://hectorcruz.com.mx
  Colección Alchemy of Meaning. Licencia GPL-3.0-or-later.
*/
'use strict';
const fs = require('fs'), path = require('path');
const { nativeImage } = require('electron');
const wait = ms => new Promise(r => setTimeout(r, ms));

module.exports = function ({ app, win, SY, syStatus, getOut }) {
  const dir = path.resolve(process.env.FONO_PRUEBA_SYPHON);
  fs.mkdirSync(dir, { recursive: true });
  const R = { inicio: new Date().toISOString(), pasos: [] };
  const paso = s => { R.pasos.push(s); console.log('[prueba-syphon]', s); };
  const fin = code => {
    R.ok = code === 0;
    fs.writeFileSync(path.join(dir, 'resultado.json'), JSON.stringify(R, null, 2));
    console.log('[prueba-syphon] resultado', JSON.stringify(R));
    setTimeout(() => app.exit(code), 300);
  };
  setTimeout(() => { paso('tiempo agotado'); fin(1); }, 60000);

  win.webContents.once('did-finish-load', async () => {
    try {
      await wait(2500);
      paso('página cargada');
      const ui = await win.webContents.executeJavaScript(`(() => {
        const s = document.querySelector('#bStart'); if (s) s.click();
        const sel = document.querySelector('#lkSyRes'), b = document.querySelector('#lkSy');
        if (!sel || !b) return 'sin controles de Syphon';
        sel.value = '1280x720'; sel.dispatchEvent(new Event('change'));
        if (b.getAttribute('aria-pressed') !== 'true') b.click();
        return 'ok';
      })()`, true);
      paso('interfaz: ' + ui);
      await wait(3000);
      const out = getOut();
      if (!out) { paso('no se abrió la salida limpia'); return fin(1); }
      paso('salida limpia: ' + JSON.stringify(out.getContentBounds()));
      /* marcas: rojo arriba a la izquierda, verde abajo a la derecha (orientación y orden de color) */
      await out.webContents.executeJavaScript(`(() => {
        const m = (css) => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;width:20%;height:20%;' + css; document.body.appendChild(d); };
        m('left:0;top:0;background:#ff0000'); m('right:0;bottom:0;background:#00ff00');
        return 'ok';
      })()`);
      await wait(1500);
      R.servidor = syStatus();
      if (!SY.server) { paso('no hay servidor Syphon: ' + SY.error); return fin(1); }
      paso('servidor: ' + JSON.stringify(SY.server.description));

      /* el cliente nativo pide también la versión del diccionario (0 en Syphon) */
      const client = new SY.lib.SyphonMetalClient({ SyphonServerDescriptionDictionaryVersionKey: 0, ...SY.server.description });
      let n = 0, last = null;
      client.on('data', f => { n++; last = f; });
      await wait(5000);
      R.cliente = { cuadros: n, fps: +(n / 5).toFixed(1) };
      R.servidor = syStatus();
      if (last) {
        const { width: w, height: h, buffer: b } = last;
        R.cliente.tamano = w + 'x' + h;
        R.cliente.bytes = b.length;
        const px = (x, y) => { const i = (Math.floor(y) * w + Math.floor(x)) * 4; return [b[i], b[i + 1], b[i + 2], b[i + 3]]; };
        R.cliente.pixel_arriba_izq = px(w * 0.1, h * 0.1);
        R.cliente.pixel_abajo_der = px(w * 0.9, h * 0.9);
        /* el cliente Metal de node-syphon entrega RGBA: rojo arriba a la izquierda = [255,0,0], verde abajo a la derecha = [0,255,0] */
        const cerca = (p, rgb) => rgb.every((v, i) => Math.abs(p[i] - v) < 40);
        R.cliente.color_ok = cerca(R.cliente.pixel_arriba_izq, [255, 0, 0]) && cerca(R.cliente.pixel_abajo_der, [0, 255, 0]);
        R.cliente.rojo_azul_cambiados = cerca(R.cliente.pixel_arriba_izq, [0, 0, 255]);
        R.cliente.de_cabeza = cerca(R.cliente.pixel_arriba_izq, [0, 255, 0]) || cerca(R.cliente.pixel_abajo_der, [255, 0, 0]);
        const bgra = Buffer.from(b); /* a BGRA para guardar el PNG */
        for (let i = 0; i < bgra.length; i += 4) { const t = bgra[i]; bgra[i] = bgra[i + 2]; bgra[i + 2] = t; }
        fs.writeFileSync(path.join(dir, 'cuadro-syphon.png'), nativeImage.createFromBitmap(bgra, { width: w, height: h }).toPNG());
      }
      const cap = await out.webContents.capturePage();
      fs.writeFileSync(path.join(dir, 'ventana-salida.png'), cap.toPNG());
      try { client.dispose(); } catch (e) { }
      fin(n > 0 && R.cliente.color_ok ? 0 : 1);
    } catch (e) {
      paso('error: ' + (e && e.stack || e));
      fin(1);
    }
  });
};

/* Syphon simulado para probar el recorrido completo fuera de macOS (FONO_SYPHON_FALSO=1):
   el «servidor» guarda el último cuadro y el «cliente» lo recibe como lo haría node-syphon. */
module.exports.falso = (() => {
  const servers = new Map();
  class SyphonMetalServer {
    constructor(name) { this.name = name; this.clients = new Set(); this.description = { SyphonServerDescriptionNameKey: name, SyphonServerDescriptionAppNameKey: 'Fonoestratonika', SyphonServerDescriptionUUIDKey: 'falso-' + Date.now() }; servers.set(this.description.SyphonServerDescriptionUUIDKey, this); }
    publishImageData(data, region, dim, flipped) {
      if (!(data instanceof Uint8ClampedArray)) throw new Error('data no es Uint8ClampedArray');
      if (data.length !== dim.width * dim.height * 4) throw new Error('tamaño de datos inesperado');
      const f = { buffer: Buffer.from(data.buffer, data.byteOffset, data.length), width: dim.width, height: dim.height };
      for (const c of this.clients) c(f);
    }
    get hasClients() { return this.clients.size > 0; }
    dispose() { servers.delete(this.description.SyphonServerDescriptionUUIDKey); }
  }
  class SyphonMetalClient {
    constructor(desc) { this.s = servers.get(desc.SyphonServerDescriptionUUIDKey); this.fns = []; this.h = f => this.fns.forEach(fn => fn(f)); if (this.s) this.s.clients.add(this.h); }
    on(ch, fn) { if (ch === 'data' || ch === 'frame') this.fns.push(fn); }
    dispose() { if (this.s) this.s.clients.delete(this.h); }
  }
  return { SyphonMetalServer, SyphonMetalClient };
})();
