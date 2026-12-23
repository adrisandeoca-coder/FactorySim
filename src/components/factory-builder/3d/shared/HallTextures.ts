import * as THREE from 'three';

/** Drawn surfaces for the hall. Each returns null where there is no canvas (tests). */

function draw(w: number, h: number, paint: (c: CanvasRenderingContext2D, rnd: () => number) => void): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  let c: CanvasRenderingContext2D | null = null;
  try { c = canvas.getContext('2d'); } catch { return null; }
  if (!c) return null;
  let s = 7; // same drawing on every load
  paint(c, () => { s = (s * 16807) % 2147483647; return s / 2147483647; });
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
const once = <T>(make: () => T) => { let v: T | undefined; return () => (v === undefined ? (v = make()) : v); };

/** Power-floated concrete, 6 × 6 m, with saw-cut joints. Near white: the material gives the tone. */
export const concreteMap = once(() => draw(1024, 1024, (c, rnd) => {
  c.fillStyle = '#f1f1ef'; c.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 90; i++) {
    const x = rnd() * 1024, y = rnd() * 1024, r = 60 + rnd() * 190, dark = rnd() < 0.55;
    for (const ox of [-1024, 0, 1024]) for (const oy of [-1024, 0, 1024]) { // tiles without a seam
      const g = c.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
      g.addColorStop(0, dark ? 'rgba(96,100,104,0.05)' : 'rgba(255,255,255,0.10)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
    }
  }
  for (let i = 0; i < 9000; i++) { c.fillStyle = `rgba(${rnd() < 0.5 ? '70,72,74' : '255,255,255'},${0.04 + rnd() * 0.08})`; c.fillRect(rnd() * 1024, rnd() * 1024, 1 + rnd() * 2, 1 + rnd() * 2); }
  c.strokeStyle = 'rgba(90,94,98,0.05)'; c.lineWidth = 1.5;
  for (let i = 0; i < 26; i++) { c.beginPath(); c.arc(rnd() * 1024, rnd() * 1024, 200 + rnd() * 500, rnd() * 6, rnd() * 6); c.stroke(); }
  c.fillStyle = 'rgba(70,74,78,0.55)'; c.fillRect(0, 0, 1024, 2); c.fillRect(0, 0, 2, 1024);
  c.fillStyle = 'rgba(255,255,255,0.5)'; c.fillRect(0, 2, 1024, 1); c.fillRect(2, 0, 1, 1024);
}));

/** Sandwich panels, 2 × 2 m: ribs every 0.25 m, a joint every metre. */
export const claddingMap = once(() => draw(512, 512, (c) => {
  c.fillStyle = '#f4f5f6'; c.fillRect(0, 0, 512, 512);
  for (let x = 0; x < 512; x += 64) {
    const joint = x % 256 === 0;
    c.fillStyle = joint ? '#aeb5bb' : '#dfe3e6'; c.fillRect(x, 0, joint ? 5 : 4, 512);
    c.fillStyle = '#ffffff'; c.fillRect(x + (joint ? 5 : 4), 0, 3, 512);
  }
}));

/** Yellow and black diagonals */
export const hazardMap = once(() => draw(128, 128, (c) => {
  c.fillStyle = '#f0b400'; c.fillRect(0, 0, 128, 128);
  c.fillStyle = '#1c1d1f';
  for (const x of [-128, 0, 128]) { c.beginPath(); c.moveTo(x, 128); c.lineTo(x + 64, 128); c.lineTo(x + 192, 0); c.lineTo(x + 128, 0); c.fill(); }
}));

/** Team board: safety, quality, delivery, cost, people, each with a month and a trend */
export const boardMap = once(() => draw(1024, 534, (c, rnd) => {
  c.fillStyle = '#fbfbfa'; c.fillRect(0, 0, 1024, 534);
  c.fillStyle = '#24527a'; c.fillRect(0, 0, 1024, 62);
  c.fillStyle = '#ffffff'; c.font = '600 34px sans-serif'; c.fillText('Team board', 24, 43);
  ['Safety', 'Quality', 'Delivery', 'Cost', 'People'].forEach((name, i) => {
    const x = 20 + i * 200;
    c.fillStyle = '#e9edf0'; c.fillRect(x, 80, 184, 40);
    c.fillStyle = '#22303c'; c.font = '600 24px sans-serif'; c.fillText(name, x + 12, 108);
    for (let d = 0; d < 28; d++) { c.fillStyle = d > 21 ? '#e3e6e8' : rnd() < 0.84 ? '#4ea56d' : rnd() < 0.6 ? '#e4b23a' : '#cf4a3c'; c.fillRect(x + (d % 7) * 26 + 2, 134 + Math.floor(d / 7) * 26, 22, 22); }
    c.fillStyle = '#ffffff'; c.strokeStyle = '#b9c1c7'; c.lineWidth = 2; c.fillRect(x, 256, 184, 118); c.strokeRect(x, 256, 184, 118);
    c.strokeStyle = '#24527a'; c.lineWidth = 4; c.beginPath();
    for (let k = 0; k < 8; k++) c.lineTo(x + 12 + k * 23, 340 - k * 4 - rnd() * 34);
    c.stroke();
    c.strokeStyle = '#cf4a3c'; c.lineWidth = 2; c.setLineDash([8, 6]); c.beginPath(); c.moveTo(x + 8, 300); c.lineTo(x + 176, 300); c.stroke(); c.setLineDash([]);
    for (let k = 0; k < 2; k++) { c.fillStyle = ['#ffe58a', '#ffc9a3', '#bfe3f5'][(i + k) % 3]; c.fillRect(x + 6 + k * 90, 392 + (k % 2) * 12, 78, 78); c.fillStyle = 'rgba(40,50,60,0.5)'; for (let q = 0; q < 3; q++) c.fillRect(x + 14 + k * 90, 408 + (k % 2) * 12 + q * 16, 40 + rnd() * 20, 4); }
  });
}));
