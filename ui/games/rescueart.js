// SAVE THE VIOLINIST: its painted pictures (made by tools/art/pack_violinists.py).
// Three violinists take turns (config/rescue.js cast): a woman in a ruby dress
// at the theater, a cricket on the seaside plaza, a cat on a wooden deck. Each
// has seven moods (one picture each) and a stage of its own; any danger can
// come to any of them. The curtain fire brings its own arch and curtain.
// Only the pictures of the one on stage are loaded.
import { VIOLINISTS, PROPS } from '../../art/violinist.js';
import { FIRE_STAGES } from '../../art/rescue-fire.js';

// ---- Look (all tunable here) ----
const TALL = 112;         // how tall they stand, in the scenes' units (u)
const SWAY = 0.022;       // how far they sway while they play (radians)
const FLOOR_SHARE = 0.87; // their feet are this far down the scene
// Where on each stage picture (1200 x 960) their feet go (share of its height).
const FEET_AT = { ruby: 0.78, cricket: 0.9, cat: 0.8 };
const STAGE = { w: 1200, h: 960 };
const ARCH = { w: 1248, h: 832, floor: 0.64 }; // the arch that burns

let who = 'ruby';
let herPic = null, stagePic = null, propPic = null, firePic = null, archPic = null;
const pics = {};
function pic(name) {
  if (typeof Image === 'undefined') return null;
  if (!pics[name]) {
    pics[name] = new Image();
    pics[name].src = new URL(`../../art/${name}.webp`, import.meta.url).href;
  }
  return pics[name];
}
const ok = (img) => Boolean(img && img.complete && img.naturalWidth);

// Load what `cast` ('ruby' | 'cricket' | 'cat') needs for a scene.
export function loadRescueArt(cast, sceneId) {
  who = VIOLINISTS[cast] ? cast : 'ruby';
  herPic = pic(`violinist-${who}`);
  stagePic = pic(`violinist-stage-${who}`);
  if (Object.keys(PROPS).length) propPic = pic('violinist-props');
  if (sceneId === 'fire') { firePic = pic('rescue-fire'); archPic = pic('violinist-arch'); }
}
export const rescueArtReady = () => ok(herPic) && ok(stagePic);

// Where the floor and the unit go for a scene R: the space they have starts at
// R.y + R.clear (the sign covers what is above). `up` = extra height wanted (u).
export function paintedLayout(R, up = 0) {
  const floorY = R.y + R.h * FLOOR_SHARE;
  const u = Math.max(0.6, Math.min((floorY - R.y - (R.clear || 0)) / (TALL + 14 + up), R.w / 165));
  return { floorY, u };
}

// The stage, covering R, with the feet's place on floorY.
export function drawStage(ctx, R, floorY) {
  if (!ok(stagePic)) return false;
  const { w, h } = STAGE, fy = FEET_AT[who] * h;
  const k = Math.max(R.w / w, (floorY - R.y) / fy, (R.y + R.h - floorY) / (h - fy));
  ctx.drawImage(stagePic, R.x + (R.w - w * k) / 2, floorY - fy * k, w * k, h * k);
  return true;
}

// The arch with its curtain, its foot a little behind the violinist.
function archFit(R, floorY) {
  const { w, h, floor } = ARCH;
  const foot = floorY - R.h * 0.04;
  const k = Math.max(R.w / (w * 0.86), (foot - R.y) / (floor * h));
  return { k, x: R.x + (R.w - w * k) / 2, y: foot - floor * h * k };
}
export function drawArch(ctx, R, floorY) {
  if (!ok(archPic)) return;
  const { k, x, y } = archFit(R, floorY);
  ctx.drawImage(archPic, x, y, ARCH.w * k, ARCH.h * k);
}

// ---- v61: the curtain really burning (art/rescue-fire.webp): the painted
// arch repainted in three stages of fire, two paintings of each. Which
// stage shows follows the danger; the two paintings swap softly, and the
// flames alone are drawn again on top, rippling upward, so it flickers. ----
const FIRE_IN = [[0, 0.06], [0.22, 0.42], [0.62, 0.86]]; // the danger at which each stage starts to show, and is fully there
const SWAP_S = 0.34;      // seconds from one painting to the other
const RIPPLE = 5;         // how far the flames ripple sideways (stage pixels)
const STRIP = 14;         // height of the slices that ripple (sheet pixels)
const fireReady = () => ok(firePic) && ok(archPic);
// d: the danger 0..1; amount: 1 burning, fading to 0 as it is put out.
export function drawCurtainFire(ctx, R, floorY, d, t, amount = 1, still = false) {
  if (!fireReady() || amount <= 0) return false;
  const { k, x, y } = archFit(R, floorY);
  const shows = FIRE_IN.map(([a, b]) => Math.max(0, Math.min(1, (d - a) / (b - a || 1))));
  // The biggest stage showing, and the one under it while it grows in.
  let top = 0;
  for (let i = 0; i < shows.length; i++) if (shows[i] > 0) top = i;
  const beat = still ? 0 : t / SWAP_S;
  const mix = still ? 0 : 0.5 - 0.5 * Math.cos(beat * Math.PI);
  ctx.save();
  for (let i = Math.max(0, top - 1); i <= top; i++) {
    const [a, b] = FIRE_STAGES[i];
    const show = (i === 0 ? Math.max(0.55, shows[0]) : shows[i]) * amount;
    piece(a, show);
    piece(b, show * mix);
    if (still) continue;
    ctx.globalCompositeOperation = 'lighter';
    ripple(a, show * (0.34 + 0.14 * Math.sin(t * 11)) * (1 - mix), i);
    ripple(b, show * (0.34 + 0.14 * Math.sin(t * 13 + 2)) * mix, i + 5);
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.restore();
  return true;

  function piece(f, alpha) {
    if (alpha <= 0.01) return;
    ctx.globalAlpha = Math.min(1, alpha);
    const [sx, sy, w, h] = f.at;
    ctx.drawImage(firePic, sx, sy, w, h, x + f.on[0] * k, y + f.on[1] * k, f.on[2] * k, f.on[3] * k);
  }
  function ripple(f, alpha, seed) {
    if (alpha <= 0.01) return;
    ctx.globalAlpha = Math.min(1, alpha);
    const [, , w, h] = f.at;
    const [sx, sy] = f.hot;
    const m = f.on[3] / h; // stage pixels per sheet pixel
    for (let v = 0; v < h; v += STRIP) {
      const n = Math.min(STRIP, h - v);
      const dx = Math.sin(v * 0.045 + t * 9 + seed) * RIPPLE + Math.sin(v * 0.11 + t * 15) * RIPPLE * 0.4;
      const dy = -4 - 5 * Math.sin(t * 6 + seed);
      ctx.drawImage(firePic, sx, sy + v, w, n, x + (f.on[0] + dx) * k, y + (f.on[1] + v * m + dy) * k, f.on[2] * k, n * m * k + 0.5);
    }
  }
}
// Where embers start for danger d: a random spot in the fire, on the screen.
export function emberSpot(R, floorY, d) {
  const { k, x, y } = archFit(R, floorY);
  const i = d > FIRE_IN[2][0] ? 2 : d > FIRE_IN[1][0] ? 1 : 0;
  const [bx, by, bw, bh] = FIRE_STAGES[i][0].on;
  // (the fire is an upside-down L: up the left curtain, then along the top)
  const along = i > 0 && Math.random() < 0.5;
  return along ? { x: x + (bx + Math.random() * bw * 0.9) * k, y: y + (by + bh * 0.2) * k }
    : { x: x + (bx + Math.random() * Math.min(bw, 190)) * k, y: y + (by + Math.random() * bh) * k };
}

// Which painted mood a pose shows.
function moodFrame(pose) {
  const f = pose.face;
  if (f === 'soggy' || f === 'soot' || f === 'dizzy') return f;
  if (f === 'happy' && pose.cheer) return 'happy';
  if (f === 'scared' || f === 'worried') return f;
  return 'calm';
}

// The violinist, standing on (cx, floorY). pose:
//   face 'calm' | 'worried' | 'scared' | 'happy' | 'soggy' | 'soot' | 'dizzy'
//   cheer (arms up)  shake  wobble  squash  hop  still (not playing)  noShadow
export function drawViolinist(ctx, cx, floorY, u, t, pose) {
  if (!ok(herPic)) return false;
  const her = VIOLINISTS[who];
  const fr = her.moods[moodFrame(pose)];
  const [sx, sy, w, h] = fr.at;
  const k = (TALL * u) / her.tall;
  const shake = pose.shake ? Math.sin(t * 40) * pose.shake * u : 0;
  const playing = !pose.still && !pose.cheer && pose.face !== 'scared';
  ctx.save();
  ctx.translate(cx + shake, floorY - (pose.hop || 0) * u);
  if (!pose.noShadow) {
    ctx.save();
    ctx.scale(1, 0.17);
    const sh = ctx.createRadialGradient(0, 0, 0, 0, 0, 40 * u);
    sh.addColorStop(0, 'rgba(70,30,10,.42)');
    sh.addColorStop(1, 'rgba(70,30,10,0)');
    ctx.fillStyle = sh;
    ctx.beginPath();
    ctx.arc(0, 0, 40 * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  if (pose.wobble) ctx.rotate(Math.sin(t * 9) * pose.wobble);
  if (playing) ctx.rotate(Math.sin(t * 2.6) * SWAY);
  if (pose.squash) ctx.scale(1 + pose.squash * 0.6, 1 - pose.squash);
  if (playing) ctx.scale(1, 1 + Math.sin(t * 5.5) * 0.008);
  ctx.drawImage(herPic, sx, sy, w, h, -fr.floor[0] * k, -fr.floor[1] * k, w * k, h * k);
  ctx.restore();
  return true;
}

// A prop `tall` units high: its middle on (x, y), or its foot with `stand`,
// or its top with `hang`; turned by `angle` about that point.
export function drawProp(ctx, name, x, y, u, tall, { angle = 0, stand = false, hang = false, flip = false } = {}) {
  const f = PROPS[name];
  if (!f || !ok(propPic)) return false;
  const [sx, sy, w, h] = f;
  const k = (tall * u) / h;
  ctx.save();
  ctx.translate(x, y);
  if (angle) ctx.rotate(angle);
  if (flip) ctx.scale(-1, 1);
  ctx.drawImage(propPic, sx, sy, w, h, (-w * k) / 2, stand ? -h * k : hang ? 0 : (-h * k) / 2, w * k, h * k);
  ctx.restore();
  return true;
}
