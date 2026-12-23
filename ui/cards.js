// THE PAINTED PLAYBILL CARDS: each set is one picture (art/cards/<name>.webp,
// three rows of three, frames included, made by tools/art/pack_cards.py) that
// is fetched the first time it is needed. The names and stars are written here.
import { GAME_FONT, TAU } from './games/kit.js';

// ---- Settings: positions are shares of the card's width and height ----
const NAME = { size: 0.115, y: 0.886, goldY: 0.889, width: 0.7, goldWidth: 0.62, ink: '#4a2410', goldInk: '#4a2000' };
const STARS = { size: 0.058, y: 0.778, goldY: 0.778, gap: 2.1, fill: '#ffc21a', edge: '#5a2a00' };
const COMMON = { back: 0, goldBack: 1, pack: 2, goldPack: 3 }; // order in art/cards-common.webp

const sheets = {}; // name -> { img, ready, waiting }

// Fetch a sheet (once). Calls then() when it can be drawn, at once if it
// already can. A sheet that did not arrive is asked for again next time.
export function loadCards(name, then) {
  let s = sheets[name];
  if (!s && typeof Image !== 'undefined') {
    s = sheets[name] = { img: new Image(), ready: false, waiting: [] };
    s.img.onload = () => { s.ready = true; s.waiting.splice(0).forEach((f) => f()); };
    s.img.onerror = () => { delete sheets[name]; };
    s.img.src = name === 'common' ? 'art/cards-common.webp' : `art/cards/${name}.webp`;
  }
  if (!s) return false;
  if (s.ready) { if (then) then(); return true; }
  if (then) s.waiting.push(then);
  return false;
}

// The red (or gold) card back or pack. False when it is not here yet.
export function drawCommon(ctx, what, x, y, w, h) {
  if (!loadCards('common')) return false;
  const { img } = sheets.common;
  const cw = img.naturalWidth / 4;
  ctx.drawImage(img, COMMON[what] * cw, 0, cw, img.naturalHeight, x, y, w, h);
  return true;
}

// Card number k (0 to 8) of a set, with its name and stars.
export function drawPainted(ctx, set, k, card, x, y, w, h) {
  if (!loadCards(set)) return false;
  const { img } = sheets[set];
  const cw = img.naturalWidth / 3;
  const ch = img.naturalHeight / 3;
  ctx.save();
  ctx.drawImage(img, (k % 3) * cw, Math.floor(k / 3) * ch, cw, ch, x, y, w, h);
  const mid = x + w / 2;
  // stars, just above the ribbon
  const n = card.stars || 1;
  const r = w * STARS.size;
  const sy = y + h * (card.gold ? STARS.goldY : STARS.y);
  ctx.lineJoin = 'round';
  for (let i = 0; i < n; i++) {
    const sx = mid + (i - (n - 1) / 2) * r * STARS.gap;
    ctx.beginPath();
    for (let p = 0; p < 10; p++) {
      const q = p % 2 ? r * 0.5 : r;
      const a = -Math.PI / 2 + (p * TAU) / 10;
      ctx.lineTo(sx + Math.cos(a) * q, sy + Math.sin(a) * q);
    }
    ctx.closePath();
    ctx.lineWidth = r * 0.55;
    ctx.strokeStyle = STARS.edge;
    ctx.stroke();
    ctx.fillStyle = STARS.fill;
    ctx.fill();
  }
  // the name on the ribbon, smaller when it is long
  let size = w * NAME.size;
  ctx.font = `${size}px ${GAME_FONT}`;
  const wide = ctx.measureText(card.name).width;
  const room = w * (card.gold ? NAME.goldWidth : NAME.width);
  if (wide > room) size *= room / wide;
  ctx.font = `${size}px ${GAME_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = card.gold ? NAME.goldInk : NAME.ink;
  ctx.fillText(card.name, mid, y + h * (card.gold ? NAME.goldY : NAME.y));
  ctx.restore();
  return true;
}

// A set's cover: the painting of one of its cards without the frame.
export function drawCover(ctx, set, k, w, h) {
  if (!loadCards(set)) return false;
  const { img } = sheets[set];
  const cw = img.naturalWidth / 3;
  const ch = img.naturalHeight / 3;
  // the part inside the frame (the gold frame, number 8, is thicker)
  const [l, t, pw, ph] = k === 8 ? [0.13, 0.145, 0.74, 0.62] : [0.1, 0.075, 0.8, 0.7];
  let sw = cw * pw;
  let sh = (sw * h) / w;
  if (sh > ch * ph) { sh = ch * ph; sw = (sh * w) / h; }
  ctx.drawImage(img, (k % 3) * cw + cw * (l + pw / 2) - sw / 2, Math.floor(k / 3) * ch + ch * t, sw, sh, 0, 0, w, h);
  return true;
}
