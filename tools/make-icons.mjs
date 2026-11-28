// Draws the website's Home Screen icon (an original mark: a small network of threads) as SVG and PNG. No deps.
//   node tools/make-icons.mjs    -> server/public/icon.svg, icon-180.png, icon-192.png, icon-512.png
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const OUT = new URL('../server/public/', import.meta.url);
const TOP = [118, 118, 232];
const BOTTOM = [79, 79, 201];
const INK = [255, 255, 255];
// 512 grid. Everything stays inside the maskable safe circle (r 205 around the centre).
const nodes = [
  [256, 262, 40], [146, 160, 24], [370, 150, 20], [386, 348, 26], [134, 352, 18], [214, 92, 12], [298, 422, 12],
];
const lines = [
  [0, 1, 18, 1], [0, 2, 16, 1], [0, 3, 18, 1], [0, 4, 15, 1], [1, 5, 10, 1], [3, 6, 10, 1], [2, 3, 8, 0.55], [1, 4, 8, 0.55],
];

function svg() {
  const hex = (c) => `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
  const l = lines.map(([a, b, w, o]) => `<line x1="${nodes[a][0]}" y1="${nodes[a][1]}" x2="${nodes[b][0]}" y2="${nodes[b][1]}" stroke-width="${w}" stroke-opacity="${o}"/>`);
  const c = nodes.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${hex(TOP)}"/><stop offset="1" stop-color="${hex(BOTTOM)}"/></linearGradient></defs>
<rect width="512" height="512" rx="112" fill="url(#g)"/>
<g stroke="#fff" stroke-linecap="round">${l.join('')}</g>
<g fill="#fff">${c.join('')}</g>
</svg>
`;
}

function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

/** Full-bleed square (iOS rounds the corners itself). 4x4 supersampling. */
function raster(size) {
  const s = 512 / size;
  const px = Buffer.alloc(size * size * 3);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let ink = 0;
      for (let sy = 0; sy < 4; sy++) {
        for (let sx = 0; sx < 4; sx++) {
          const X = (x + (sx + 0.5) / 4) * s;
          const Y = (y + (sy + 0.5) / 4) * s;
          let a = 0;
          for (const [cx, cy, r] of nodes) if (Math.hypot(X - cx, Y - cy) <= r) a = 1;
          for (const [i, j, w, o] of lines) {
            if (a >= o) continue;
            if (segDist(X, Y, nodes[i][0], nodes[i][1], nodes[j][0], nodes[j][1]) <= w / 2) a = Math.max(a, o);
          }
          ink += a / 16;
        }
      }
      const t = y / (size - 1);
      for (let k = 0; k < 3; k++) {
        const bg = TOP[k] + (BOTTOM[k] - TOP[k]) * t;
        px[(y * size + x) * 3 + k] = Math.round(bg + (INK[k] - bg) * ink);
      }
    }
  }
  return px;
}

const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function png(size) {
  const rgb = raster(size);
  const rows = Buffer.alloc(size * (size * 3 + 1));
  for (let y = 0; y < size; y++) rgb.copy(rows, y * (size * 3 + 1) + 1, y * size * 3, (y + 1) * size * 3);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(rows, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

writeFileSync(new URL('icon.svg', OUT), svg());
for (const size of [180, 192, 512]) writeFileSync(new URL(`icon-${size}.png`, OUT), png(size));
console.log('wrote icon.svg, icon-180.png, icon-192.png, icon-512.png');
