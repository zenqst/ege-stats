/* Генератор PNG-иконок приложения (без внешних зависимостей).
   Геометрия повторяет favicon-SVG: тёмный скруглённый квадрат 32x32 (rx=8)
   и три столбика, выровненных по низу: красный x=6 y=14 h=12, синий x=13 y=9 h=17,
   зелёный x=20 y=5 h=21 (ширина 5, rx=2). Со сглаживанием (суперсэмплинг). */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

function crc32(buf) {
  let table = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  let crc = 0xFFFFFFFF;
  for (const b of buf) crc = table[(crc ^ b) & 0xFF] ^ (crc >>> 8);
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const t = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])));
  return Buffer.concat([len, t, data, crc]);
}

function encodePng(w, h, px) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  let o = 0;
  for (let y = 0; y < h; y++) {
    raw[o++] = 0;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      raw[o++] = px[i];
      raw[o++] = px[i + 1];
      raw[o++] = px[i + 2];
      raw[o++] = px[i + 3];
    }
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

function inRounded(x, y, l, t, r, b, rad) {
  const rr = Math.min(rad, (r - l) / 2, (b - t) / 2);
  const nx = Math.max(l + rr, Math.min(x, r - rr));
  const ny = Math.max(t + rr, Math.min(y, b - rr));
  const dx = x - nx, dy = y - ny;
  return dx * dx + dy * dy <= rr * rr;
}

function genIcon(size, maskable) {
  const SUB = 4;
  const px = new Uint8Array(size * size * 4);
  const bg = [24, 26, 32];
  const bars = [
    { l: 6, t: 14, w: 5, h: 12, c: [240, 83, 79] },
    { l: 13, t: 9, w: 5, h: 17, c: [45, 108, 223] },
    { l: 20, t: 5, w: 5, h: 21, c: [23, 178, 106] }
  ];
  const S = size / 32;
  const radius = (maskable ? 0 : 8) * S;
  const k = maskable ? 0.78 : 1; // для maskable содержимое в безопасной зоне
  const sc = (v) => 16 + (v - 16) * k;
  const barR = 2 * k;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < SUB; sy++) {
        for (let sx = 0; sx < SUB; sx++) {
          const X = x + (sx + 0.5) / SUB;
          const Y = y + (sy + 0.5) / SUB;
          let col = null;
          if (inRounded(X, Y, 0, 0, size, size, radius)) col = bg;
          if (col) {
            for (const bar of bars) {
              const l = sc(bar.l) * S, rr = sc(bar.l + bar.w) * S;
              const t = sc(bar.t) * S, bb = sc(bar.t + bar.h) * S;
              if (inRounded(X, Y, l, t, rr, bb, barR * S)) { col = bar.c; break; }
            }
          }
          if (col) { r += col[0]; g += col[1]; b += col[2]; a += 255; }
        }
      }
      const n = SUB * SUB;
      const i = (y * size + x) * 4;
      px[i] = Math.round(r / n);
      px[i + 1] = Math.round(g / n);
      px[i + 2] = Math.round(b / n);
      px[i + 3] = Math.round(a / n);
    }
  }
  return encodePng(size, size, px);
}

const dir = path.join(__dirname, '..', 'icons');
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, 'icon-192.png'), genIcon(192, false));
fs.writeFileSync(path.join(dir, 'icon-512.png'), genIcon(512, false));
fs.writeFileSync(path.join(dir, 'icon-maskable-512.png'), genIcon(512, true));
fs.writeFileSync(path.join(dir, 'apple-touch-icon.png'), genIcon(180, false));
console.log('icons written to', dir);