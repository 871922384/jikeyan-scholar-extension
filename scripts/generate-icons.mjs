#!/usr/bin/env node
/**
 * Jikeyan Scholar — zero-dependency icon generator.
 *
 * Draws the brand mark (open book + sparkle on a teal-to-blue rounded tile) at
 * 4x supersampling and writes real PNG files with correct dimensions.
 */

import zlib from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SS = 4;

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let c = 0xffffffff;
  for (const byte of buffer) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([length, body, crc]);
}

function encodePng(width, height, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // truecolour with alpha
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0; // filter: none
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, y * stride + stride);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

function createCanvas(size) {
  return { size, data: new Float32Array(size * size * 4) };
}

function blend(canvas, x, y, r, g, b, a) {
  if (a <= 0) return;
  const i = (y * canvas.size + x) * 4;
  const data = canvas.data;
  const da = data[i + 3];
  const outA = a + da * (1 - a);
  if (outA <= 0) return;
  data[i] = (r * a + data[i] * da * (1 - a)) / outA;
  data[i + 1] = (g * a + data[i + 1] * da * (1 - a)) / outA;
  data[i + 2] = (b * a + data[i + 2] * da * (1 - a)) / outA;
  data[i + 3] = outA;
}

function roundedRectContains(x, y, x0, y0, x1, y1, radius) {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  const rx = Math.min(Math.max(x, x0 + radius), x1 - radius);
  const ry = Math.min(Math.max(y, y0 + radius), y1 - radius);
  if (x === rx || y === ry) return true;
  return (x - rx) ** 2 + (y - ry) ** 2 <= radius ** 2;
}

function polygonContains(points, x, y) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
    const [xi, yi] = points[i];
    const [xj, yj] = points[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function distanceToSegment(x, y, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lengthSq = dx * dx + dy * dy;
  const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / lengthSq));
  return Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy));
}

function fill(canvas, test, colorAt) {
  const { size } = canvas;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      if (!test(x, y)) continue;
      const color = colorAt(x, y);
      if (!color) continue;
      blend(canvas, x, y, color[0], color[1], color[2], color[3] ?? 1);
    }
  }
}

function drawBook(canvas, detailed = true) {
  const s = canvas.size;
  const pageColor = [248, 251, 250, 1];

  const leftPage = [
    [0.5, 0.425],
    [0.205, 0.34],
    [0.205, 0.665],
    [0.5, 0.745]
  ];
  const rightPage = [
    [0.5, 0.425],
    [0.795, 0.34],
    [0.795, 0.665],
    [0.5, 0.745]
  ];

  fill(
    canvas,
    (x, y) => polygonContains(leftPage, x / s, y / s) && x / s < 0.495,
    () => pageColor
  );
  fill(
    canvas,
    (x, y) => polygonContains(rightPage, x / s, y / s) && x / s > 0.505,
    () => pageColor
  );

  if (!detailed) return;

  const ink = [13, 148, 136, 0.5];
  for (let row = 0; row < 3; row += 1) {
    const y0 = 0.47 + row * 0.075;
    fill(
      canvas,
      (x, y) => {
        const nx = x / s;
        const ny = y / s;
        if (nx >= 0.495 || nx <= 0.235) return false;
        return (
          polygonContains(leftPage, nx, ny) && distanceToSegment(nx, ny, 0.245, y0, 0.455, y0 + 0.036) < 0.011
        );
      },
      () => ink
    );
    fill(
      canvas,
      (x, y) => {
        const nx = x / s;
        const ny = y / s;
        if (nx <= 0.505 || nx >= 0.765) return false;
        return (
          polygonContains(rightPage, nx, ny) && distanceToSegment(nx, ny, 0.545, y0 + 0.036, 0.755, y0) < 0.011
        );
      },
      () => ink
    );
  }

  // Soft shadow under the book.
  fill(
    canvas,
    (x, y) => {
      const nx = x / s;
      const ny = y / s;
      return nx > 0.22 && nx < 0.78 && ny > 0.735 && ny < 0.79;
    },
    (x, y) => {
      const nx = x / s;
      const ny = y / s;
      const alpha = 0.16 * (1 - Math.abs(ny - 0.762) / 0.028);
      return [4, 47, 46, Math.max(0, alpha)];
    }
  );
}

function drawSparkle(canvas) {
  const s = canvas.size;
  const points = [
    [0.752, 0.175],
    [0.769, 0.238],
    [0.828, 0.255],
    [0.769, 0.272],
    [0.752, 0.335],
    [0.735, 0.272],
    [0.676, 0.255],
    [0.735, 0.238]
  ];
  fill(canvas, (x, y) => polygonContains(points, x / s, y / s), () => [253, 230, 138, 1]);
  fill(
    canvas,
    (x, y) => Math.hypot(x / s - 0.752, y / s - 0.255) < 0.02,
    () => [255, 255, 255, 0.9]
  );
}

function drawIcon(size) {
  const s = size * SS;
  const canvas = createCanvas(s);

  fill(
    canvas,
    (x, y) => roundedRectContains(x / s, y / s, 0.015, 0.015, 0.985, 0.985, 0.235),
    (x, y) => {
      const nx = x / s;
      const ny = y / s;
      const t = Math.min(1, Math.max(0, (nx + ny) / 2));
      const top = [13, 148, 136];
      const bottom = [17, 74, 128];
      const color = top.map((value, index) => Math.round(value + (bottom[index] - value) * t));
      const glow = Math.max(0, 1 - Math.hypot(nx - 0.18, ny - 0.12) / 0.7) * 0.1;
      return [color[0] + glow * 255, color[1] + glow * 255, color[2] + glow * 255, 1];
    }
  );

  // Inner hairline highlight.
  fill(
    canvas,
    (x, y) => {
      const nx = x / s;
      const ny = y / s;
      return (
        roundedRectContains(nx, ny, 0.015, 0.015, 0.985, 0.985, 0.235) &&
        !roundedRectContains(nx, ny, 0.045, 0.045, 0.955, 0.955, 0.205)
      );
    },
    () => [255, 255, 255, 0.12]
  );

  drawBook(canvas, size >= 32);
  drawSparkle(canvas);

  // Downsample with premultiplied alpha to keep edges clean.
  const out = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let dy = 0; dy < SS; dy += 1) {
        for (let dx = 0; dx < SS; dx += 1) {
          const i = ((y * SS + dy) * s + (x * SS + dx)) * 4;
          const alpha = canvas.data[i + 3];
          r += canvas.data[i] * alpha;
          g += canvas.data[i + 1] * alpha;
          b += canvas.data[i + 2] * alpha;
          a += alpha;
        }
      }
      const samples = SS * SS;
      const index = (y * size + x) * 4;
      if (a > 0) {
        out[index] = Math.round(Math.min(255, r / a));
        out[index + 1] = Math.round(Math.min(255, g / a));
        out[index + 2] = Math.round(Math.min(255, b / a));
        out[index + 3] = Math.round(Math.min(255, (a / samples) * 255));
      }
    }
  }
  return encodePng(size, size, out);
}

export function generateIcons(outDir = path.join(ROOT, 'icons')) {
  fs.mkdirSync(outDir, { recursive: true });
  const written = [];
  for (const size of [16, 32, 48, 128]) {
    const file = path.join(outDir, `icon-${size}.png`);
    fs.writeFileSync(file, drawIcon(size));
    written.push(file);
  }
  return written;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const files = generateIcons();
  for (const file of files) {
    process.stdout.write(`${path.relative(ROOT, file)} — ${fs.statSync(file).size} bytes\n`);
  }
}
