// THE RENDERED PICTURES (art/atlas.webp): loads them and draws one by name.
// Until they have loaded, or if one is missing, render.js draws its own
// simpler shapes instead.
import { FRAMES } from '../art/atlas.js';
import { STATE_FRAMES } from '../art/states.js';
import { GEM_SETS } from '../art/gemsets.js';
import { POWER_SETS } from '../art/powersets.js';

let sheet = null;

// (v96) The "hit already" pictures in another colour (tools/art/states.py):
// yellow = one ordinary match left, orange = two. Used when loaded.
let stateSheet = null;

export function loadArt() {
  const states = new Promise((done) => {
    if (typeof Image === 'undefined') { done(false); return; }
    const img = new Image();
    img.onload = () => { stateSheet = img; done(true); };
    img.onerror = () => done(false);
    img.src = new URL('../art/states.webp', import.meta.url).href;
  });
  const main = new Promise((done) => {
    if (typeof Image === 'undefined') { done(false); return; }
    const img = new Image();
    img.onload = () => { sheet = img; done(true); };
    img.onerror = () => done(false);
    img.src = new URL('../art/atlas.webp', import.meta.url).href;
  });
  return Promise.all([main, states]).then(([ok]) => ok);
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

// ---- THE POWER-UPS AND BOOSTERS: ui/main.js picks the look of each when the
// game opens. 'now' = the older ones in atlas.webp.
// One choice can cover two pictures: the Missile lying and standing, the Magic
// Ball and its Super form.
const POWER_GROUP = { 'spot-h': 'spot', 'spot-v': 'spot', 'prism-super': 'prism' };
const POWER_CHOICES = Object.fromEntries(Object.entries(POWER_SETS.names).map(([kind, names]) => [kind, [...names, 'now']]));
const powerSet = Object.fromEntries(Object.keys(POWER_CHOICES).map((kind) => [kind, 'now'])); // under = Ninja Star, show = Grenade
let powerSheet = null;
let powerLoading = null;
export const currentPower = (kind) => powerSet[kind];
// Use this look. With none chosen yet, the first new one is used. Resolves
// once its picture is ready to draw.
export function usePower(kind, name) {
  powerSet[kind] = POWER_CHOICES[kind].includes(name) ? name : POWER_CHOICES[kind][0];
  if (powerSheet || typeof Image === 'undefined') return Promise.resolve();
  powerLoading = powerLoading || new Promise((done) => {
    const img = new Image();
    img.onload = () => { powerSheet = img; done(); };
    img.onerror = () => { powerLoading = null; done(); };
    img.src = new URL('../art/powersets.webp', import.meta.url).href;
  });
  return powerLoading;
}
function drawPowerArt(ctx, name, cx, cy, w, h, look) {
  const kind = name.replace('-bare', '');
  const row = POWER_SETS.rows.indexOf(kind);
  const group = POWER_GROUP[kind] || kind;
  const col = row < 0 ? -1 : POWER_SETS.names[group].indexOf(look || powerSet[group]);
  if (col < 0 || !powerSheet) return false;
  const c = POWER_SETS.cell;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(powerSheet, col * c, row * c, c, c, cx - w / 2, cy - h / 2, w, h);
  return true;
}

export const hasArt = (name) => Boolean(sheet && FRAMES[name]);

// Draw a picture centered at (cx, cy), w x h in size. False if there is none.
// `look` (power-ups and boosters only): draw that look instead of the chosen one.
export function drawArt(ctx, name, cx, cy, w, h, look) {
  if (drawPowerArt(ctx, name, cx, cy, w, h, look)) return true; // the power-ups and boosters
  if (!hasArt(name)) return false;
  const state = stateSheet && STATE_FRAMES[name];
  const [x, y, fw, fh] = state || FRAMES[name];
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(state ? stateSheet : sheet, x, y, fw, fh, cx - w / 2, cy - h / 2, w, h);
  return true;
}
