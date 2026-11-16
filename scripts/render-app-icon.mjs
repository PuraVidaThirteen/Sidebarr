#!/usr/bin/env node
/**
 * Rasterize LogoMark from src/components/brand/logo.tsx.
 * Same boxes, same 52° rotations, same dots. The 2px stroke is the stroke
 * at the 64pt welcome mark, scaled up so the icon matches that drawing.
 *
 *   node scripts/render-app-icon.mjs
 */
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';

const REF = 64;
const START = [0x5b, 0x5b, 0xd6];
const END = [0x7c, 0x5b, 0xe0];

function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i];
    for (let k = 0; k < 8; k += 1) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function chunk(type, data) {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, crc]);
}

function encodePng(size, rgba, { opaque = false } = {}) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = opaque ? 2 : 6;
  const channels = opaque ? 3 : 4;
  const raw = Buffer.alloc(size * (1 + size * channels));
  for (let y = 0; y < size; y += 1) {
    const row = y * (1 + size * channels);
    raw[row] = 0;
    for (let x = 0; x < size; x += 1) {
      const src = (y * size + x) * 4;
      const dst = row + 1 + x * channels;
      raw[dst] = rgba[src];
      raw[dst + 1] = rgba[src + 1];
      raw[dst + 2] = rgba[src + 2];
      if (!opaque) raw[dst + 3] = rgba[src + 3];
    }
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function markShapes(mark) {
  const h = 2 * (mark / REF);
  return {
    lines: [
      { left: 0.3 * mark, top: 0.34 * mark, width: 0.4 * mark, height: h, deg: 52 },
      { left: 0.3 * mark, top: 0.34 * mark, width: 0.4 * mark, height: h, deg: -52 },
      { left: 0.33 * mark, top: 0.66 * mark, width: 0.34 * mark, height: h, deg: 0 },
    ],
    dots: [
      { left: 0.42 * mark, top: 0.2 * mark, d: 0.16 * mark },
      { left: 0.22 * mark, top: 0.58 * mark, d: 0.16 * mark },
      { left: 0.62 * mark, top: 0.58 * mark, d: 0.16 * mark },
    ],
  };
}

function onLine(px, py, line) {
  const cx = line.left + line.width / 2;
  const cy = line.top + line.height / 2;
  const rad = (line.deg * Math.PI) / 180;
  const dx = px - cx;
  const dy = py - cy;
  const x = dx * Math.cos(rad) + dy * Math.sin(rad);
  const y = -dx * Math.sin(rad) + dy * Math.cos(rad);
  return Math.abs(x) <= line.width / 2 && Math.abs(y) <= line.height / 2;
}

function paint(size, { scale = 1, background = 'gradient', samples = 3, opaque = false } = {}) {
  const rgba = Buffer.alloc(size * size * 4);
  const step = 1 / samples;
  const mark = size * scale;
  const origin = (size - mark) / 2;
  const { lines, dots } = markShapes(mark);

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let sy = 0; sy < samples; sy += 1) {
        for (let sx = 0; sx < samples; sx += 1) {
          const px = x + (sx + 0.5) * step - origin;
          const py = y + (sy + 0.5) * step - origin;
          const inside = px >= 0 && py >= 0 && px < mark && py < mark;
          let cr = 0;
          let cg = 0;
          let cb = 0;
          let ca = 0;
          if (inside && background === 'gradient') {
            const t = Math.min(1, Math.max(0, (px / (mark - 1) + py / (mark - 1)) / 2));
            cr = START[0] + (END[0] - START[0]) * t;
            cg = START[1] + (END[1] - START[1]) * t;
            cb = START[2] + (END[2] - START[2]) * t;
            ca = 255;
          }
          if (inside) {
            let hit = false;
            for (const line of lines) {
              if (onLine(px, py, line)) {
                hit = true;
                break;
              }
            }
            if (hit) {
              const alpha = 0.55;
              cr = cr * (1 - alpha) + 255 * alpha;
              cg = cg * (1 - alpha) + 255 * alpha;
              cb = cb * (1 - alpha) + 255 * alpha;
              ca = background === 'none' ? Math.round(255 * alpha) : 255;
            }
            for (const dot of dots) {
              const dx = px - (dot.left + dot.d / 2);
              const dy = py - (dot.top + dot.d / 2);
              if (dx * dx + dy * dy <= (dot.d / 2) * (dot.d / 2)) {
                cr = 255;
                cg = 255;
                cb = 255;
                ca = 255;
                break;
              }
            }
          }
          r += cr;
          g += cg;
          b += cb;
          a += ca;
        }
      }
      const n = samples * samples;
      const i = (y * size + x) * 4;
      rgba[i] = Math.round(r / n);
      rgba[i + 1] = Math.round(g / n);
      rgba[i + 2] = Math.round(b / n);
      rgba[i + 3] = Math.round(a / n);
    }
  }
  return encodePng(size, rgba, { opaque });
}

const icon = paint(1024, { opaque: true });
const targets = [
  ['assets/images/icon.png', icon],
  ['ios/Sidebarr/Images.xcassets/AppIcon.appiconset/Icon-1024.png', icon],
  ['assets/images/splash-icon.png', paint(256, { background: 'none' })],
  ['assets/images/favicon.png', paint(48, { samples: 2 })],
  ['assets/images/android-icon-foreground.png', paint(512, { scale: 0.62, background: 'none' })],
  ['assets/images/android-icon-background.png', paint(512, { background: 'gradient' })],
  ['assets/images/android-icon-monochrome.png', paint(432, { scale: 0.62, background: 'none' })],
];
for (const [path, png] of targets) {
  writeFileSync(new URL(`../${path}`, import.meta.url), png);
  console.log(path, png.length);
}
