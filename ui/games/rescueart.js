// SAVE THE VIOLINIST: her rendered pictures (art/rescue.webp, made by
// tools/art/violinist.py and tools/art/pack_rescue.py). Her body, head and
// chair are separate pictures, so the screen can bob her head, play the bow
// stroke, shake her, lift her onto the chair or make her bow.
// Until the sheet has loaded (or if it is missing) these return false and
// ui/games/rescue.js draws its older flat version instead.
import { PPU, RESCUE_FRAMES as F } from '../../art/rescue.js';
import { VIOLINIST as V, STAGE } from '../../art/violinist.js';

// One Blender unit is this many of the screen's units (`u`): she sits about
// 120 units tall in the scenes' own measure, and 3 Blender units tall.
const UNITS_PER_BU = 40;
const BOW_STROKES_PER_S = 0.9; // bow strokes a second while she plays

let sheet = null;
let loading = null;
export function loadRescueArt() {
  loadPainted();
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

// ---- v58: the painted violinist and her painted stage (art/violinist.webp,
// art/rescue-stage.webp; frames in art/violinist.js). While these load (or
// if they are missing) the older rendered pictures above are used. ----
const HER_UNITS = 112;   // how tall she stands, in the scenes' units (u); the sandbag hangs at 138
const SWAY = 0.022;      // how far she sways while she plays (radians)
const FLOOR_SHARE = 0.78; // her floor sits this far down the scene; the pit shows below
let painted = null;
let stagePic = null;
function loadPainted() {
  if (painted || typeof Image === 'undefined') return;
  painted = new Image();
  painted.src = new URL('../../art/violinist.webp', import.meta.url).href;
  stagePic = new Image();
  stagePic.src = new URL('../../art/rescue-stage.webp', import.meta.url).href;
}
const ok = (img) => Boolean(img && img.complete && img.naturalWidth);
export const paintedReady = () => ok(painted) && ok(stagePic);

// Where the floor and the unit go on the painted stage, for a scene R.
export function paintedLayout(R) {
  const floorY = R.y + R.h * FLOOR_SHARE;
  const u = Math.max(0.6, Math.min((floorY - R.y - 40) / 150, R.w / 150));
  return { floorY, u };
}

// The painted stage, covering R, its floor on floorY.
function drawPaintedStage(ctx, R, floorY) {
  const W = STAGE.w, H = STAGE.h, fy = STAGE.floor * H;
  const k = Math.max(R.w / W, (floorY - R.y) / fy, (R.y + R.h - floorY) / (H - fy));
  const x = R.x + (R.w - W * k) / 2;
  ctx.drawImage(stagePic, x, floorY - fy * k, W * k, H * k);
}

// Which painted mood a pose shows.
function moodFrame(pose) {
  const f = pose.face;
  if (f === 'soggy' || f === 'soot' || f === 'dizzy') return f;
  if (f === 'happy' || pose.bow || pose.arms === 'out') return 'happy';
  if (f === 'scared' || pose.arms === 'up') return 'scared';
  if (f === 'worried') return 'worried';
  return 'calm';
}

function drawPaintedHer(ctx, cx, floorY, u, t, pose) {
  const fr = V[moodFrame(pose)];
  const [sx, sy, w, h] = fr.at;
  const k = (HER_UNITS * u) / V.calm.at[3];
  const shake = pose.shake ? Math.sin(t * 40) * pose.shake * u : 0;
  const playing = (pose.arms || 'play') === 'play' && !pose.still;
  ctx.save();
  ctx.translate(cx + shake, floorY - (pose.hop || 0) * u);
  // a soft shadow on the boards
  const sh = ctx.createRadialGradient(0, 0, 0, 0, 0, 40 * u);
  sh.addColorStop(0, 'rgba(70,30,10,.38)');
  sh.addColorStop(1, 'rgba(70,30,10,0)');
  ctx.fillStyle = sh;
  ctx.beginPath();
  ctx.ellipse(0, 0, 40 * u, 7 * u, 0, 0, Math.PI * 2);
  ctx.fill();
  if (pose.wobble) ctx.rotate(Math.sin(t * 9) * pose.wobble);
  if (playing) ctx.rotate(Math.sin(t * 2.6) * SWAY);
  if (pose.squash) ctx.scale(1 + pose.squash * 0.6, 1 - pose.squash);
  const bow = pose.bow || 0;
  if (bow) ctx.scale(1, 1 - bow * 0.06);
  if (playing) ctx.scale(1, 1 + Math.sin(t * 5.5) * 0.008);
  ctx.drawImage(painted, sx, sy, w, h, -fr.floor[0] * k, -fr.floor[1] * k, w * k, h * k);
  ctx.restore();
}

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
  if (paintedReady()) { drawPaintedHer(ctx, cx, floorY, u, t, pose); return true; }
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
  if (paintedReady()) { drawPaintedStage(ctx, R, floorY); return true; }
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
