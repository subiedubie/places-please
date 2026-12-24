// THE ANIMALS A PLAYER CAN BE, painted (art/faces.webp, made by
// tools/art/pack_faces.py). An animal without a painting is drawn as its emoji.
const ORDER = ['piggy', 'cat', 'fox', 'owl', 'bunny', 'bear', 'frog', 'panda']; // cells of the picture
const HAVE = ['piggy', 'cat', 'fox', 'owl', 'bunny', 'bear', 'frog', 'panda']; // the painted ones: add a name when its picture is in
const EMOJI = { '🐷': 'piggy', '🐱': 'cat', '🦊': 'fox', '🦉': 'owl', '🐰': 'bunny', '🐻': 'bear', '🐸': 'frog', '🐼': 'panda' };

const SIZE = 2.0; // the picture's side, in radii of its round window

let img = null;
let ready = false;
const waiting = [];

// Calls then() when the picture is here (at once if it already is).
export function loadFaces(then) {
  if (ready) { if (then) then(); return true; }
  if (then) waiting.push(then);
  if (!img && typeof Image !== 'undefined') {
    img = new Image();
    img.onload = () => { ready = true; waiting.splice(0).forEach((f) => f()); };
    img.onerror = () => { img = null; };
    img.src = 'art/faces.webp';
  }
  return false;
}

// Draw an animal (its name or its emoji) in a round window of radius r.
// False when there is no painting of it, or it is not here yet.
export function drawFace(ctx, who, cx, cy, r) {
  const name = EMOJI[who] || who;
  if (!HAVE.includes(name) || !loadFaces()) return false;
  const cell = img.naturalHeight;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  const s = r * SIZE;
  ctx.drawImage(img, ORDER.indexOf(name) * cell, 0, cell, cell, cx - s / 2, cy + r - s, s, s);
  ctx.restore();
  return true;
}
