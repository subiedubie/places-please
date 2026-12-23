// Shared drawing for the painted mini-game screens (.mg-painted in
// games.css): picture sheets, the carved sign, words that fit, the round
// tokens. The packers in tools/art make the sheets.
import { bigText } from './kit.js';

export const PAINT = {
  words: '#7a1830',                  // dark crimson words on cream
  cream: '#fff3d6', dark: '#5a1020', // cream words with a dark crimson edge
  barWell: '#d9bf94', barFill: ['#7ee58a', '#1f9a3e'],
  token: ['#d63a50', '#8e1426'], rim: '#ffd873',
  side: ['#8e1f33', '#b8354a'],      // plain curtain beside the stage on wide screens
};

// Load art/<file>.webp for each { name: file }. pics.ok() = all there.
export function loadPics(files) {
  const pics = {};
  if (typeof Image !== 'undefined') {
    for (const [k, f] of Object.entries(files)) {
      pics[k] = new Image();
      pics[k].src = new URL(`../../art/${f}.webp`, import.meta.url).href;
    }
  }
  const good = (i) => !!i && i.complete && i.naturalWidth > 0;
  pics.ok = () => Object.keys(files).every((k) => good(pics[k]));
  return pics;
}

// A drawing function for one sheet: piece(ctx, name, middle x, middle y, w).
export function pieces(pics, map, sheet = 'sheet') {
  return (ctx, name, cx, cy, w, sx = 1) => {
    const b = map[name];
    const img = pics[sheet];
    if (!b || !img || !img.complete || !img.naturalWidth) return;
    const h = (w * b[3]) / b[2];
    ctx.drawImage(img, b[0], b[1], b[2], b[3], cx - (w * sx) / 2, cy - h / 2, w * sx, h);
  };
}

// The carved sign: its cream part, for a sign w wide in the middle of (cx, cy).
export function signBox(map, cx, cy, w) {
  const h = (w * map.sign[3]) / map.sign[2];
  return { x: cx - w * 0.335, y: cy - h * 0.255, w: w * 0.67, h: h * 0.505, top: cy - h / 2, bottom: cy + h / 2 };
}

// Words that shrink to fit `max` wide.
export function fitText(ctx, text, x, y, size, max, color, edge = 'rgba(0,0,0,0)', align = 'center') {
  ctx.save();
  ctx.font = `${size}px Signika, system-ui, sans-serif`;
  const w = ctx.measureText(text).width;
  ctx.restore();
  bigText(ctx, text, x, y, w > max ? (size * max) / w : size, color, edge, align);
}

// A crimson plaque with a plain gold edge.
export function plaque(ctx, x, y, w, h, r) {
  const box = (px, py, pw, ph, pr) => { ctx.beginPath(); ctx.roundRect(px, py, pw, ph, pr); ctx.fill(); };
  ctx.fillStyle = 'rgba(40,10,10,.35)'; box(x, y + 5, w, h, r);
  ctx.fillStyle = '#8a5a14'; box(x, y + 3, w, h, r);
  ctx.fillStyle = '#f0c05a'; box(x, y, w, h, r);
  const f = ctx.createLinearGradient(0, y, 0, y + h);
  f.addColorStop(0, '#b8283f'); f.addColorStop(1, '#7a1226');
  ctx.fillStyle = f; box(x + 3, y + 3, w - 6, h - 6, Math.max(2, r - 3));
}

// A bar in a cream well with words over it; part = 0..1.
export function signBar(ctx, x, y, w, h, part, words) {
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, w, h, h / 2); ctx.clip();
  ctx.fillStyle = PAINT.barWell; ctx.fillRect(x, y, w, h);
  if (part > 0) {
    const f = ctx.createLinearGradient(0, y, 0, y + h);
    f.addColorStop(0, PAINT.barFill[0]); f.addColorStop(1, PAINT.barFill[1]);
    ctx.fillStyle = f; ctx.fillRect(x, y, w * Math.min(1, part), h);
  }
  ctx.restore();
  fitText(ctx, words, x + w / 2, y + h / 2 + 1, h * 0.86, w - 10, PAINT.cream, PAINT.dark);
}

// A prize in a few words for the ribbon: "500 coins + pack".
export function prizeWords(r) {
  if (!r) return '';
  const out = [];
  if (r.gold) out.push('gold pack');
  if (r.coins) out.push(`${r.coins} coins`);
  if (r.packs) out.push(r.packs === 1 ? 'pack' : `${r.packs} packs`);
  if (r.boosters) { const n = Object.values(r.boosters).reduce((a, b) => a + b, 0); out.push(n === 1 ? 'booster' : `${n} boosters`); }
  if (r.boost) out.push(`${r.boost.minutes}-min boost`);
  return out.slice(0, 2).join(' + ');
}
