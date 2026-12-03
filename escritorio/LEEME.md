# Fonoestratonika — app de Mac

La misma Fonoestratonika (`index.html` de la raíz del repo) como app de Mac, con:

- **OSC nativo**, sin el puente: la app manda y recibe UDP sola. La ventana **Enlace OSC · MIDI** dice «OSC — nativo». El campo de texto lleva los destinos (`127.0.0.1:1234`, o varios separados por coma, p. ej. una IP de Tailscale) y el campo numérico el puerto de entrada (`9001`). Las direcciones y tipos son los mismos del puente (ver `../puente/LEEME.md`).
- **MIDI**: Web MIDI con el permiso ya concedido. La app pide `sysex: false` y nunca manda SysEx.
- **Salida limpia** como ventana nativa negra, sin barra ni HUD, para el monitor o proyector. No se frena aunque la ventana principal quede atrás.
- **Tus fotos**: menú **Archivo → Abrir carpeta de fotos** crea `Documentos/Fonoestratonika/fotos/` con un `listado.txt`. Copia ahí tus imágenes, escribe sus nombres en el listado (una por línea) y recarga con ⌘R.

- **Syphon** (v087): la ventana de salida limpia se publica como servidor Syphon **«Fonoestratonika»** para Isadora, Resolume, MadMapper o TouchDesigner (ver abajo).

Siguiente etapa: NDI.

## Syphon

1. En **Enlace OSC · MIDI**, fila **Syphon**: elige el tamaño y pulsa **publicar**. Si la salida limpia no está abierta, se abre sola.
2. En Isadora: actor **Syphon Receiver** y elige «Fonoestratonika». En Resolume o MadMapper aparece en la lista de fuentes Syphon.
3. El estado muestra el tamaño real en píxeles, los cuadros por segundo y «en uso» cuando hay un cliente conectado.

Lo que sale por Syphon es exactamente lo que dibuja la ventana de salida limpia:
- **Tamaño**: «1920 × 1080» ajusta la ventana a esos píxeles (en Retina, la mitad en puntos). Si la pantalla es más chica que ese tamaño, macOS achica la ventana y Syphon sale al tamaño real, que el estado indica. «Tamaño de la ventana» respeta lo que tú le des, incluida la pantalla completa en un proyector.
- La ventana de salida puede quedar en otro monitor o detrás de otras ventanas, pero **no la minimices**: minimizada, macOS deja de dibujarla.
- En la app, la salida limpia ya no lleva el botón flotante de pantalla completa. Usa la tecla **f** o el menú **Ver**.

Cómo funciona: el proceso principal se suscribe a los cuadros de la ventana (`beginFrameSubscription`, asíncrono, sin frenar la página). Intercambia rojo y azul, porque node-syphon sube los datos como RGBA y Electron los entrega en BGRA, y publica con `SyphonMetalServer.publishImageData`. En la prueba en GitHub tarda unos 5 ms por cuadro a 1280×645.

Probado en GitHub Actions (`macos-latest`): `prueba-syphon.js` abre la app, activa Syphon desde la interfaz, pinta un cuadro rojo arriba a la izquierda y uno verde abajo a la derecha, se conecta como cliente Syphon y revisa que lleguen cuadros con el color y la orientación correctos. Corre sola con `FONO_PRUEBA_SYPHON=<carpeta>`. Con `FONO_SYPHON_FALSO=1` se usa un Syphon simulado para probar el recorrido en otra plataforma.

## Instalar

1. Descarga el `.dmg`: de **Releases** (si hay una etiqueta `v…`) o de **Actions → App de Mac (.dmg) → la última ejecución → Artifacts** (llega dentro de un .zip).
2. Abre el `.dmg` y arrastra Fonoestratonika a **Aplicaciones**.
3. La primera vez macOS avisa que no puede verificar al desarrollador, porque la app está firmada ad hoc y no con Developer ID:
   - **macOS 15 (Sequoia) o más nuevo:** intenta abrirla una vez, luego ve a **Ajustes del Sistema → Privacidad y seguridad**, baja hasta el aviso de Fonoestratonika y pulsa **Abrir de todos modos**.
   - **macOS 14 o anterior:** clic derecho sobre la app → **Abrir** → **Abrir**.
   - Si dice que está «dañada»: en Terminal, `xattr -cr /Applications/Fonoestratonika.app` y vuelve a abrirla.
4. La primera vez que actives OSC, macOS puede preguntar por la **red local**: acepta, o el OSC hacia otras máquinas no saldrá.

Solo Apple Silicon (M1, M2, M3…).

## Desarrollar

Requiere Node 20 o más reciente.

```
cd escritorio
npm install
npm run dev      # abre la app con el index.html de la raíz (⌘R recarga los cambios)
npm run dist     # en una Mac: escritorio/dist/Fonoestratonika-<versión>-arm64.dmg
```

- `main.js`: ventanas, archivos (`fono://app/…`), permisos y OSC por UDP.
- `preload.js`: expone `window.fonoNative` (`osc.send`, `osc.config`, `osc.stop`, `osc.onMessage`). `index.html` lo detecta y, si existe, usa OSC nativo en lugar del WebSocket del puente.
- `osc.js`: codificación y decodificación OSC, copiada de `puente/puente.js`. Si cambias una, cambia la otra.
- `scripts/copiar-web.js`: copia `index.html` y `fotos/listado.txt` a `web/` antes de empacar, para no duplicarlos en el repo.
- `scripts/firma-adhoc.js`: firma ad hoc la `.app` (en Apple Silicon una app sin firma sale como dañada).
- `FONO_DEBUG=1 npm run dev` muestra en consola los permisos que pide la página.
- `node-syphon` 1.5.5 (MIT, Benoît Lahoz) trae su binario universal ya compilado. Al instalar descarga `Syphon.framework`, y la app lo lleva fuera del asar (`asarUnpack`).

## Compilación en GitHub

`.github/workflows/mac-dmg.yml` compila en `macos-latest` (Apple Silicon) cada vez que cambia `index.html` o `escritorio/` en `main`, y deja el `.dmg` en Artifacts. Al crear una etiqueta `v…` desde **Releases**, lo adjunta a ese Release.

Para firmar y notarizar más adelante: poner en los secretos del repo el certificado Developer ID (`CSC_LINK`, `CSC_KEY_PASSWORD`) y `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID`; quitar `afterPack` y `identity: null` de `package.json` y activar `notarize`.

---

Diseño, investigación y desarrollo: Héctor Cruz Juárez — https://hectorcruz.com.mx  
Colección Alchemy of Meaning.

Licencia GPL-3.0-or-later.
