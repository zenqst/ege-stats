/* Генератор PNG-иконок приложения (без внешних зависимостей). */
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
  ihdr[8] = 8;  // bit depth
  ihdr[9] = 6;  // color type RGBA
  const raw = Buffer.alloc((w * 4 + 1) * h);
  let o = 0;
  for (let y = 0; y < h; y++) {
    raw[o++] = 0; // filter none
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
  const px = new Uint8Array(size * size * 4);
  const bg = [24, 26, 32, 255];
  const radius = maskable ? 0 : Math.round(size * 0.19);
  const bars = [
    { x: -0.235, w: 0.125, h: 0.55, c: [240, 83, 79] },
    { x: 0, w: 0.125, h: 0.78, c: [45, 108, 223] },
    { x: 0.235, w: 0.125, h: 0.62, c: [23, 178, 106] }
  ];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let col = null;
      if (inRounded(x, y, 0, 0, size, size, radius)) col = bg;
      if (col) {
        const base = Math.round(size * 0.12);
        for (const b of bars) {
          const l = (b.x - b.w / 2) * size, r = (b.x + b.w / 2) * size;
          const hh = b.h * size;
          if (inRounded(x, y, l, size - base - hh, r, size - base, b.w * size / 2)) {
            col = b.c;
            break;
          }
        }
      }
      const i = (y * size + x) * 4;
      if (col) { px[i] = col[0]; px[i + 1] = col[1]; px[i + 2] = col[2]; px[i + 3] = col[3]; }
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