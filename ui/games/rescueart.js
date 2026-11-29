// SAVE THE VIOLINIST: her rendered pictures (art/rescue.webp, made by
// tools/art/violinist.py and tools/art/pack_rescue.py). Her body, head and
// chair are separate pictures, so the screen can bob her head, play the bow
// stroke, shake her, lift her onto the chair or make her bow.
// Until the sheet has loaded (or if it is missing) these return false and
// ui/games/rescue.js draws its older flat version instead.
import { PPU, RESCUE_FRAMES as F } from '../../art/rescue.js';

// One Blender unit is this many of the screen's units (`u`): she sits about
// 120 units tall in the scenes' own measure, and 3 Blender units tall.
const UNITS_PER_BU = 40;
const BOW_STROKES_PER_S = 0.9; // bow strokes a second while she plays

let sheet = null;
let loading = null;
export function loadRescueArt() {
  if (sheet || loading || typeof Image === 'undefined') return loading;
  loading = new Promise((done) => {
    const img = new Image();
    img.onload = () => { sheet = img; done(true); };
    img.onerror = () => done(false);
    img.src = new URL('../../art/rescue.webp', import.meta.url).href;
  });
  return loading;
}
export const rescueArtReady = () => Boolean(sheet);

// Draw picture `name` so that its anchor point `pin` ('floor' or 'head')
// lands on (x, y); k = screen pixels per picture pixel.
function put(ctx, name, pin, x, y, k) {
  const f = F[name];
  if (!sheet || !f) return false;
  const [sx, sy, w, h] = f.at;
  const [ax, ay] = f[pin] || [w / 2, h];
  ctx.drawImage(sheet, sx, sy, w, h, x - ax * k, y - ay * k, w * k, h * k);
  return true;
}

// A prop standing on the floor at (x, floorY), `size` = its scale (1 = as
// tall as it is next to her).
export function drawProp(ctx, name, x, floorY, u, size = 1) {
  return put(ctx, name, 'floor', x, floorY, (UNITS_PER_BU * u * size) / PPU);
}

// A prop centred on (x, y) instead (a sandbag on its ropes, a duck afloat,
// a thrown rose), turned by `angle`.
export function drawPropAt(ctx, name, x, y, u, size = 1, angle = 0) {
  const f = F[name];
  if (!sheet || !f) return false;
  const k = (UNITS_PER_BU * u * size) / PPU;
  const [sx, sy, w, h] = f.at;
  ctx.save();
  ctx.translate(x, y);
  if (angle) ctx.rotate(angle);
  ctx.drawImage(sheet, sx, sy, w, h, -w * k / 2, -h * k / 2, w * k, h * k);
  ctx.restore();
  return true;
}

// Her, in a pose (the same pose object ui/games/rescue.js builds):
//   sit 1 on the chair, 0 standing     onChair: standing ON the chair
//   arms 'play' | 'up' | 'out'         face 'calm' | 'worried' | 'scared' |
//   'happy' | 'soggy' | 'soot' | 'dizzy'
//   bow 0..1  shake  wobble  squash  hop  still (no bow stroke)
export function drawViolinist(ctx, cx, floorY, u, t, pose) {
  if (!sheet) return false;
  const k = (UNITS_PER_BU * u) / PPU;
  const sit = pose.sit ?? 1;
  const arms = pose.arms || 'play';
  let body;
  if (arms === 'play') {
    // the bow stroke: frames 0 1 2 3 2 1 ...
    const i = pose.still ? 1 : Math.floor(t * BOW_STROKES_PER_S * 6) % 6;
    body = 'body-play' + [0, 1, 2, 3, 2, 1][i];
  } else if (arms === 'out') body = 'body-standout';
  else body = sit && !pose.onChair ? 'body-situp' : 'body-standup';
  const head = F['head-' + pose.face] ? 'head-' + pose.face : 'head-calm';
  const shake = pose.shake ? Math.sin(t * 40) * pose.shake * u : 0;

  ctx.save();
  ctx.translate(cx + shake, floorY - (pose.hop || 0) * u);
  // the shadow on the floor
  ctx.fillStyle = 'rgba(0,0,0,.32)';
  ctx.beginPath();
  ctx.ellipse(0, 0, 34 * u, 5 * u, 0, 0, Math.PI * 2);
  ctx.fill();
  if (pose.wobble) ctx.rotate(Math.sin(t * 9) * pose.wobble);
  // the chair behind her (she steps in front of it to stand and bow)
  put(ctx, 'chair', 'floor', 0, 0, k);
  if (pose.onChair) ctx.translate(0, -30 * u);
  if (pose.squash) ctx.scale(1 + pose.squash * 0.6, 1 - pose.squash);
  const bow = pose.bow || 0;
  if (bow) ctx.scale(1, 1 - bow * 0.12);
  put(ctx, body, 'floor', 0, 0, k);
  // the head, on the neck of this body; it sways a little with the music
  const f = F[body];
  const hx = (f.head[0] - f.floor[0]) * k;
  const hy = (f.head[1] - f.floor[1]) * k;
  const sway = arms === 'play' && !pose.still ? Math.sin(t * 2.6) * 0.07 : 0;
  ctx.save();
  ctx.translate(hx, hy + bow * 16 * u);
  ctx.rotate(sway + bow * 0.35);
  put(ctx, head, 'head', 0, 0, k);
  ctx.restore();
  ctx.restore();
  return true;
}

// A scene's rendered backdrop (stage-flood, stage-fire, stage-sandbags,
// stage-trapdoor), as wide as the scene, its floor line on floorY.
export function drawStage(ctx, name, R, floorY) {
  const f = F[name];
  if (!sheet || !f) return false;
  const [sx, sy, w, h] = f.at;
  const k = R.w / w;
  const top = floorY - f.floor[1] * k;
  // (if the picture is shorter than the scene, its top row is stretched up)
  if (top > R.y) ctx.drawImage(sheet, sx, sy, w, 2, R.x, R.y, R.w, top - R.y + 1);
  ctx.drawImage(sheet, sx, sy, w, h, R.x, top, R.w, h * k);
  return true;
}
