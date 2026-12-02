# Fonoestratonika — app de Mac

La misma Fonoestratonika (`index.html` de la raíz del repo) como app de Mac, con:

- **OSC nativo**, sin el puente: la app manda y recibe UDP sola. La ventana **Enlace OSC · MIDI** dice «OSC — nativo». El campo de texto lleva los destinos (`127.0.0.1:1234`, o varios separados por coma, p. ej. una IP de Tailscale) y el campo numérico el puerto de entrada (`9001`). Las direcciones y tipos son los mismos del puente (ver `../puente/LEEME.md`).
- **MIDI**: Web MIDI con el permiso ya concedido. La app pide `sysex: false` y nunca manda SysEx.
- **Salida limpia** como ventana nativa negra, sin barra ni HUD, para el monitor o proyector. No se frena aunque la ventana principal quede atrás.
- **Tus fotos**: menú **Archivo → Abrir carpeta de fotos** crea `Documentos/Fonoestratonika/fotos/` con un `listado.txt`. Copia ahí tus imágenes, escribe sus nombres en el listado (una por línea) y recarga con ⌘R.

Siguiente etapa: la salida limpia como servidor **Syphon** «Fonoestratonika» (Isadora, Resolume, MadMapper). Después, NDI.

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

## Compilación en GitHub

`.github/workflows/mac-dmg.yml` compila en `macos-latest` (Apple Silicon) cada vez que cambia `index.html` o `escritorio/` en `main`, y deja el `.dmg` en Artifacts. Al crear una etiqueta `v…` desde **Releases**, lo adjunta a ese Release.

Para firmar y notarizar más adelante: poner en los secretos del repo el certificado Developer ID (`CSC_LINK`, `CSC_KEY_PASSWORD`) y `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID`; quitar `afterPack` y `identity: null` de `package.json` y activar `notarize`.

---

Diseño, investigación y desarrollo: Héctor Cruz Juárez — https://hectorcruz.com.mx  
Colección Alchemy of Meaning.

Licencia GPL-3.0-or-later.
