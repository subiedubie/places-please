// THE RENDERED PICTURES (art/atlas.webp): loads them and draws one by name.
// Until they have loaded, or if one is missing, render.js draws its own
// simpler shapes instead.
import { FRAMES } from '../art/atlas.js';
import { GEM_SETS } from '../art/gemsets.js';

let sheet = null;

export function loadArt() {
  return new Promise((done) => {
    if (typeof Image === 'undefined') { done(false); return; }
    const img = new Image();
    img.onload = () => { sheet = img; done(true); };
    img.onerror = () => done(false);
    img.src = new URL('../art/atlas.webp', import.meta.url).href;
  });
}

// ---- THE GEM SETS (v61, on trial): five other looks for the gems, switched
// with the "Gems" button on the level screen or in Settings. 'now' = the
// gems in atlas.webp. The picture is fetched the first time a set is used.
export const GEM_CHOICES = ['now', ...GEM_SETS.names];
let gemSet = 'now';
let gemSheet = null;
let gemLoading = null;
export const currentGems = () => gemSet;
// Use this set. Resolves once its picture is ready to draw.
export function useGems(name) {
  gemSet = GEM_CHOICES.includes(name) ? name : 'now';
  if (gemSet === 'now' || gemSheet || typeof Image === 'undefined') return Promise.resolve();
  gemLoading = gemLoading || new Promise((done) => {
    const img = new Image();
    img.onload = () => { gemSheet = img; done(); };
    img.onerror = () => { gemLoading = null; done(); };
    img.src = new URL('../art/gemsets.webp', import.meta.url).href;
  });
  return gemLoading;
}
// Draw gem number `color` of the chosen set. False if atlas.webp's is wanted.
export function drawGemArt(ctx, color, cx, cy, size) {
  const row = GEM_SETS.names.indexOf(gemSet);
  if (row < 0 || !gemSheet) return false;
  const c = GEM_SETS.cell;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(gemSheet, color * c, row * c, c, c, cx - size / 2, cy - size / 2, size, size);
  return true;
}

export const hasArt = (name) => Boolean(sheet && FRAMES[name]);

// Draw a picture centered at (cx, cy), w x h in size. False if there is none.
export function drawArt(ctx, name, cx, cy, w, h) {
  if (!hasArt(name)) return false;
  const [x, y, fw, fh] = FRAMES[name];
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(sheet, x, y, fw, fh, cx - w / 2, cy - h / 2, w, h);
  return true;
}
