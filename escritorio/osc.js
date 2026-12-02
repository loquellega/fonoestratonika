/*
  Fonoestratonika — codificación y decodificación OSC 1.0
  Copiado tal cual de puente/puente.js (v078), que sigue siendo independiente y sin dependencias.
  Si cambias una, cambia la otra.

  Diseño, investigación y desarrollo: Héctor Cruz Juárez — https://hectorcruz.com.mx
  Colección Alchemy of Meaning. Licencia GPL-3.0-or-later.
*/
'use strict';
/* ---------- OSC ---------- */
const pad4 = n => (4 - (n % 4)) % 4;
function oscStr(s) {
  const b = Buffer.from(String(s), 'utf8');
  return Buffer.concat([b, Buffer.alloc(1 + pad4(b.length + 1))]);
}
function encode(a, t, v) {
  v = Array.isArray(v) ? v : [];
  if (typeof t !== 'string' || t.length !== v.length)
    t = v.map(x => typeof x === 'string' ? 's' : Number.isInteger(x) ? 'i' : 'f').join('');
  const parts = [oscStr(a), oscStr(',' + t)];
  for (let i = 0; i < t.length; i++) {
    const c = t[i], x = v[i];
    if (c === 'i') { const b = Buffer.alloc(4); b.writeInt32BE(Math.max(-2147483648, Math.min(2147483647, Math.round(+x) || 0))); parts.push(b); }
    else if (c === 'f') { const b = Buffer.alloc(4); b.writeFloatBE(+x || 0); parts.push(b); }
    else if (c === 'd') { const b = Buffer.alloc(8); b.writeDoubleBE(+x || 0); parts.push(b); }
    else if (c === 's') parts.push(oscStr(x));
  }
  return Buffer.concat(parts);
}
function rStr(buf, o) {
  let e = o; while (e < buf.length && buf[e] !== 0) e++;
  const n = e - o + 1;
  return [buf.toString('utf8', o, e), o + n + pad4(n)];
}
function decode(buf, out) {
  if (buf.length < 4) return out;
  let [a, o] = rStr(buf, 0);
  if (a === '#bundle') {
    o += 8;
    while (o + 4 <= buf.length) {
      const n = buf.readInt32BE(o); o += 4;
      if (n <= 0 || o + n > buf.length) break;
      decode(buf.subarray(o, o + n), out); o += n;
    }
    return out;
  }
  let t = '';
  if (o < buf.length && buf[o] === 44) { [t, o] = rStr(buf, o); t = t.slice(1); }
  const v = [];
  for (const c of t) {
    if (c === 'i' || c === 'c' || c === 'r' || c === 'm') { v.push(buf.readInt32BE(o)); o += 4; }
    else if (c === 'f') { v.push(buf.readFloatBE(o)); o += 4; }
    else if (c === 's' || c === 'S') { let s; [s, o] = rStr(buf, o); v.push(s); }
    else if (c === 'd') { v.push(buf.readDoubleBE(o)); o += 8; }
    else if (c === 'h') { v.push(Number(buf.readBigInt64BE(o))); o += 8; }
    else if (c === 't') o += 8;
    else if (c === 'T') v.push(1);
    else if (c === 'F') v.push(0);
    else if (c === 'b') { const n = buf.readInt32BE(o); o += 4 + n + pad4(n); }
    else if (c === 'N' || c === 'I' || c === '[' || c === ']') { }
    else break;
  }
  out.push({ a, v });
  return out;
}

module.exports = { encode, decode };
