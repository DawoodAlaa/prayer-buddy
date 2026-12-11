// Generates the PWA icons from the design's mosque skyline + crescent.
import sharp from 'sharp';
const sky = `<rect x="30" y="30" width="10" height="90"/><rect x="27" y="55" width="16" height="4"/><path d="M30 30 L35 12 L40 30 Z"/>
<path d="M80 120 V100 C80 88 90 82 97 80 C104 82 114 88 114 100 V120 Z"/>
<path d="M110 120 V88 C110 60 135 44 160 40 C185 44 210 60 210 88 V120 Z"/><rect x="158.5" y="24" width="3" height="16"/><circle cx="160" cy="22" r="3"/>
<path d="M206 120 V100 C206 88 216 82 223 80 C230 82 240 88 240 100 V120 Z"/>
<rect x="280" y="24" width="10" height="96"/><rect x="277" y="50" width="16" height="4"/><path d="M280 24 L285 6 L290 24 Z"/>`;
const svg = (size, pad, round) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">
<rect width="512" height="512" rx="${round}" fill="#0A3B2E"/>
<g transform="translate(${256 - 180 * pad} ${300 - 60 * pad - 20}) scale(${pad})">
  <g fill="#E3EFE9">${sky}</g>
  <path fill="#E9B872" d="M332 18 a12 12 0 1 0 12 18 a9 9 0 1 1 -12 -18 Z" transform="translate(-170 -10) scale(1)"/>
</g>
<rect x="${256 - 180 * pad}" y="${300 - 60 * pad - 20 + 112 * pad}" width="${360 * pad}" height="${8 * pad}" rx="${4 * pad}" fill="#E3EFE9"/>
</svg>`;
const badge = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 360 120"><g fill="#fff" transform="translate(0 -10)">${sky}</g></svg>`;
const out = 'public/icons/';
await sharp(Buffer.from(svg(512, 1.25, 112))).png().toFile(out + 'icon-512.png');
await sharp(Buffer.from(svg(512, 1.25, 112))).resize(192).png().toFile(out + 'icon-192.png');
await sharp(Buffer.from(svg(512, 0.8, 0))).png().toFile(out + 'maskable-512.png');
await sharp(Buffer.from(svg(512, 1.2, 0))).resize(180).png().toFile(out + 'apple-touch-icon.png');
await sharp(Buffer.from(badge)).resize(96, 96, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toFile(out + 'badge-96.png');
console.log('icons ok');
