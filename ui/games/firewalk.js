// THE FIRE WALK: its own play screen (rules in meta/events/firewalk.js).
// A striped big top, a pit of glowing stage coals and seven stepping stones
// across it. Your walker (piggy, cat, fox, owl or bunny) hops one stone for
// every level won on the first try. After each hop the crowd count drops
// with a big "-30!". A slip is a puff of smoke and a bounce back to the shore.
//
// The hops happen while you play levels, so this screen replays whatever it
// has not shown yet when it opens (the rules keep `seen` for that).
import {
  openGame, panel, bigText, ribbon, chest, coin, burst, sparks, floaters, rays, rr,
  ease, clamp01, lerp, TAU, HOUSE,
} from './kit.js';
import { addPicture } from '../eventicons.js';
import { WALK_ART as A } from '../../art/firewalk.js';

// v61: the painted pictures (tools/art/pack_firewalk.py). Until they have
// loaded, the older drawn shapes below stand in for them.
let sheet = null;
let runway = null;
function loadArt() {
  if (sheet || typeof Image === 'undefined') return;
  sheet = new Image();
  sheet.src = new URL('../../art/firewalk.webp', import.meta.url).href;
  runway = new Image();
  runway.src = new URL('../../art/firewalk-bg.webp', import.meta.url).href;
}
const ready = (img) => !!img && img.complete && img.naturalWidth > 0;
const painted = () => ready(sheet) && ready(runway);
// Where things are in the runway picture, as parts of its height: the curtain
// ends, the far deck ends (the coals start), the near ledge starts.
const CUT = [0, 0.155, 0.225, 0.892, 1];

// A painted walker, feet on (x, y); `s` is about the piggy's height.
function paintWalker(ctx, kind, x, y, s, o = {}) {
  const b = A[kind] || A.piggy;
  if (!ready(sheet)) { drawWalker(ctx, kind, x, y, s, o); return; }
  const { sx = 1, sy = 1, dizzy = 0, t = 0, sooty = 0 } = o;
  const k = s / A.piggy[3];
  const w = b[2] * k;
  const h = b[3] * k;
  ctx.save();
  ctx.translate(x, y);
  if (dizzy > 0) ctx.rotate(Math.sin(t * 5) * 0.06);
  ctx.scale(sx, sy);
  ctx.drawImage(sheet, b[0], b[1], b[2], b[3], -w / 2, -h, w, h);
  if (sooty > 0) {
    ctx.fillStyle = `rgba(40,34,34,${0.4 * sooty})`;
    for (const [a, c, d] of [[-0.2, 0.3, 0.09], [0.2, 0.62, 0.07], [0.06, 0.22, 0.06]]) { ctx.beginPath(); ctx.arc(s * a, -s * c, s * d, 0, TAU); ctx.fill(); }
  }
  ctx.restore();
  if (dizzy > 0) {
    ctx.save();
    ctx.globalAlpha *= Math.min(1, dizzy);
    for (let i = 0; i < 3; i++) {
      const a = t * 4 + (i * TAU) / 3;
      star(ctx, x + Math.cos(a) * s * 0.42, y - s * sy * 1.02 + Math.sin(a) * s * 0.12, s * 0.1, '#ffe070');
    }
    ctx.restore();
  }
}

// A painted stone; (x, y) is the middle of its flat top, w its width.
function paintStone(ctx, x, y, w, crossed, pulse, seed) {
  if (!ready(sheet)) { stoneRock(ctx, x, y, w, crossed, pulse, seed); return; }
  const k = w / A.stone[2];
  const b = crossed ? A.gold : A.stone;
  const bottom = y + A.stone[3] * k * 0.6;
  const gl = ctx.createRadialGradient(x, bottom - w * 0.14, w * 0.2, x, bottom - w * 0.14, w * 0.68);
  gl.addColorStop(0, 'rgba(255,140,40,.75)');
  gl.addColorStop(1, 'rgba(255,90,0,0)');
  ctx.fillStyle = gl;
  ctx.fillRect(x - w * 0.7, y - w * 0.5, w * 1.4, w * 1.3);
  if (pulse > 0) {
    ctx.fillStyle = `rgba(255,236,150,${0.35 + 0.5 * pulse})`;
    ctx.beginPath();
    ctx.ellipse(x, y + w * 0.06, w * (0.53 + 0.04 * pulse), w * (0.33 + 0.03 * pulse), 0, 0, TAU);
    ctx.fill();
  }
  // the painted gold stone is a little narrower: draw both the same width
  const h = b[3] * (w / b[2]);
  ctx.save();
  if (seed % 3 === 0) { ctx.translate(x, 0); ctx.scale(-1, 1); ctx.translate(-x, 0); }
  ctx.drawImage(sheet, b[0], b[1], b[2], b[3], x - w / 2, bottom - h, w, h);
  ctx.restore();
}

// v59: the screen's colors in one place. A light warm big top: pale rose and
// cream tent stripes, a light wood stage floor, and a bed of glowing coals
// (warm amber, with orange-red embers) instead of a black night.
const LOOK = {
  pageTop: '#fff3e6', pageBottom: '#f8dcc4',      // the page round the canvas
  stripes: ['#fbe3dc', '#fff8ee'],                // tent stripes: pale rose, cream
  tentWash: ['rgba(255,248,238,0)', 'rgba(255,236,214,.55)'], // a soft warm wash down the tent
  valanceEdge: HOUSE.goldDark,
  floor: ['#f7e2c0', '#efcd9c'], floorLine: 'rgba(150,95,40,.16)', // the light wood stage floor
  pit: ['#ffe6c0', '#ffd3a0', '#ffbc80'],         // the coal bed: warm amber, hotter near you
  coal: [[226, 96, 40], [200, 62, 30]],           // coal lumps (rgb ranges): orange-red embers
  crack: '#ffe070',                               // the hot cracks in the coals
  shore: ['#eabf86', '#d29a5c'], shoreEdge: '#fff0c8', shoreLine: 'rgba(130,70,20,.28)', // the near-shore planks
  farDeck: ['#f6d6a4', '#dcaa6a'], pole: '#8a5a30', flag: '#ffc21a',
  stone: ['#eee3d8', '#bfa898'], stoneEdge: '#86634e', stoneBase: '#9a6a4e', stoneSide: ['#b08a74', '#ff9a40'],
  stoneCrack: 'rgba(100,60,40,.4)',
  shadow: 'rgba(120,60,20,.32)',                  // the walker's shadow
  hot: ['#ffa040', '#e0541a'],                    // the PLAYERS LEFT plaque
  ember: ['#ffb02a', '#ff6a1a'],
  slipRibbon: ['#c8b8cc', '#8e7a96'],             // after a slip: a soft lilac grey
  veil: 'rgba(255,246,234,.78)',                  // behind the walker chooser
  none: 'rgba(0,0,0,0)',
};

// ---- The walkers ----
const LOOKS = {
  piggy: { body: '#ffb0c8', dark: '#d8708e', ear: '#ff8fb0', name: 'Piggy' },
  cat: { body: '#ffb35a', dark: '#c2742a', ear: '#ffcf96', name: 'Cat' },
  fox: { body: '#ff7a2a', dark: '#b84a10', ear: '#3a1a08', name: 'Fox' },
  owl: { body: '#b48a5e', dark: '#6e4e30', ear: '#8a643e', name: 'Owl' },
  bunny: { body: '#f4eefc', dark: '#b8a8d8', ear: '#ffb8d0', name: 'Bunny' },
};

// One walker, standing on (x, y) (its feet), `s` tall. sx / sy squash and
// stretch it; blink 0..1 closes the eyes; dizzy draws stars round its head.
export function drawWalker(ctx, kind, x, y, s, { sx = 1, sy = 1, blink = 0, dizzy = 0, t = 0, sooty = 0 } = {}) {
  const L = LOOKS[kind] || LOOKS.piggy;
  const r = s * 0.42;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sx, sy);
  ctx.translate(0, -r);
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(1.5, s * 0.04);
  ctx.strokeStyle = '#3a1020';
  const fillBody = () => {
    const g = ctx.createRadialGradient(-r * 0.3, -r * 0.4, r * 0.1, 0, 0, r * 1.1);
    g.addColorStop(0, '#fff');
    g.addColorStop(0.25, L.body);
    g.addColorStop(1, L.dark);
    return g;
  };
  // ears (behind the head)
  ctx.fillStyle = L.body;
  if (kind === 'bunny') {
    for (const d of [-1, 1]) {
      ctx.save();
      ctx.rotate(d * 0.18);
      ctx.beginPath();
      ctx.ellipse(d * r * 0.38, -r * 1.25, r * 0.22, r * 0.62, 0, 0, TAU);
      ctx.fillStyle = L.body;
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(d * r * 0.38, -r * 1.22, r * 0.1, r * 0.45, 0, 0, TAU);
      ctx.fillStyle = L.ear;
      ctx.fill();
      ctx.restore();
    }
  } else if (kind === 'owl') {
    for (const d of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(d * r * 0.35, -r * 0.75);
      ctx.lineTo(d * r * 0.85, -r * 1.25);
      ctx.lineTo(d * r * 0.8, -r * 0.45);
      ctx.closePath();
      ctx.fillStyle = L.ear;
      ctx.fill();
      ctx.stroke();
    }
  } else {
    const tall = kind === 'fox' ? 1.35 : kind === 'cat' ? 1.15 : 0.95;
    for (const d of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(d * r * 0.2, -r * 0.8);
      ctx.lineTo(d * r * 0.72, -r * tall);
      ctx.lineTo(d * r * 0.88, -r * 0.35);
      ctx.closePath();
      ctx.fillStyle = L.body;
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(d * r * 0.36, -r * 0.72);
      ctx.lineTo(d * r * 0.7, -r * (tall - 0.12));
      ctx.lineTo(d * r * 0.78, -r * 0.48);
      ctx.closePath();
      ctx.fillStyle = L.ear;
      ctx.fill();
    }
  }
  // head / body: one round shape
  ctx.beginPath();
  ctx.ellipse(0, 0, r, r * 0.96, 0, 0, TAU);
  ctx.fillStyle = fillBody();
  ctx.fill();
  ctx.stroke();
  // face patches
  if (kind === 'fox') {
    ctx.fillStyle = '#fff6ea';
    ctx.beginPath();
    ctx.moveTo(-r * 0.85, r * 0.05);
    ctx.quadraticCurveTo(-r * 0.3, r * 0.05, 0, r * 0.55);
    ctx.quadraticCurveTo(r * 0.3, r * 0.05, r * 0.85, r * 0.05);
    ctx.quadraticCurveTo(r * 0.6, r * 0.85, 0, r * 0.92);
    ctx.quadraticCurveTo(-r * 0.6, r * 0.85, -r * 0.85, r * 0.05);
    ctx.fill();
  }
  if (kind === 'owl') {
    ctx.fillStyle = '#f6e2c0';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.45, r * 0.5, r * 0.42, 0, 0, TAU);
    ctx.fill();
    for (const d of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(d * r * 0.36, -r * 0.12, r * 0.33, 0, TAU);
      ctx.fillStyle = '#fff4dc';
      ctx.fill();
      ctx.strokeStyle = '#8a5a2a';
      ctx.stroke();
    }
    ctx.strokeStyle = '#3a1020';
  }
  // eyes
  const ey = kind === 'owl' ? -r * 0.12 : -r * 0.12;
  const ex = kind === 'owl' ? r * 0.36 : r * 0.34;
  const er = kind === 'owl' ? r * 0.16 : r * 0.12;
  for (const d of [-1, 1]) {
    if (dizzy > 0) {
      ctx.strokeStyle = '#2a0a1a';
      ctx.lineWidth = Math.max(1.5, s * 0.035);
      ctx.beginPath();
      ctx.moveTo(d * ex - er, ey - er);
      ctx.lineTo(d * ex + er, ey + er);
      ctx.moveTo(d * ex + er, ey - er);
      ctx.lineTo(d * ex - er, ey + er);
      ctx.stroke();
      continue;
    }
    ctx.fillStyle = '#2a0a1a';
    ctx.beginPath();
    ctx.ellipse(d * ex, ey, er, er * Math.max(0.12, 1 - blink), 0, 0, TAU);
    ctx.fill();
    if (blink < 0.5) {
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(d * ex - er * 0.35, ey - er * 0.4, er * 0.38, 0, TAU);
      ctx.fill();
    }
  }
  ctx.strokeStyle = '#3a1020';
  ctx.lineWidth = Math.max(1.5, s * 0.04);
  // noses and mouths
  if (kind === 'piggy') {
    ctx.fillStyle = '#ff8fb0';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.3, r * 0.3, r * 0.2, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#9a2a4a';
    for (const d of [-1, 1]) { ctx.beginPath(); ctx.ellipse(d * r * 0.1, r * 0.3, r * 0.05, r * 0.08, 0, 0, TAU); ctx.fill(); }
  } else if (kind === 'owl') {
    ctx.fillStyle = '#ffb21a';
    ctx.beginPath();
    ctx.moveTo(-r * 0.12, r * 0.08);
    ctx.lineTo(r * 0.12, r * 0.08);
    ctx.lineTo(0, r * 0.34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.fillStyle = kind === 'bunny' ? '#ff8fb0' : '#3a1020';
    ctx.beginPath();
    ctx.moveTo(-r * 0.1, r * 0.14);
    ctx.lineTo(r * 0.1, r * 0.14);
    ctx.lineTo(0, r * 0.25);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-r * 0.16, r * 0.34);
    ctx.quadraticCurveTo(-r * 0.05, r * 0.42, 0, r * 0.28);
    ctx.quadraticCurveTo(r * 0.05, r * 0.42, r * 0.16, r * 0.34);
    ctx.stroke();
    if (kind === 'bunny') {
      ctx.fillStyle = '#fff';
      ctx.fillRect(-r * 0.07, r * 0.36, r * 0.14, r * 0.14);
      ctx.strokeRect(-r * 0.07, r * 0.36, r * 0.14, r * 0.14);
    }
    if (kind === 'cat') {
      ctx.lineWidth = Math.max(1, s * 0.02);
      for (const d of [-1, 1]) for (const k of [0, 1]) {
        ctx.beginPath();
        ctx.moveTo(d * r * 0.25, r * (0.2 + k * 0.1));
        ctx.lineTo(d * r * 0.75, r * (0.12 + k * 0.2));
        ctx.stroke();
      }
    }
  }
  // rosy cheeks
  ctx.fillStyle = 'rgba(255,80,120,.28)';
  for (const d of [-1, 1]) { ctx.beginPath(); ctx.ellipse(d * r * 0.6, r * 0.22, r * 0.14, r * 0.09, 0, 0, TAU); ctx.fill(); }
  // a little soot after a slip
  if (sooty > 0) {
    ctx.globalAlpha = 0.45 * sooty;
    ctx.fillStyle = '#2a2a2a';
    for (const [a, b, c] of [[-0.5, 0.5, 0.2], [0.45, -0.55, 0.16], [0.2, 0.6, 0.12]]) { ctx.beginPath(); ctx.arc(r * a, r * b, r * c, 0, TAU); ctx.fill(); }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  if (dizzy > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, dizzy);
    for (let i = 0; i < 3; i++) {
      const a = t * 4 + (i * TAU) / 3;
      star(ctx, x + Math.cos(a) * r * 0.9, y - s * 0.98 + Math.sin(a) * r * 0.25, s * 0.09, '#ffe070');
    }
    ctx.restore();
  }
}

function star(ctx, x, y, s, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let k = 0; k < 10; k++) {
    const rr2 = k % 2 ? s * 0.45 : s;
    const a = -Math.PI / 2 + (k * TAU) / 10;
    ctx.lineTo(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2);
  }
  ctx.closePath();
  ctx.fill();
}

// A flame tongue standing on (x, y), `h` tall, flickering with t.
function flame(ctx, x, y, w, h, t, seed) {
  const f = 0.85 + 0.15 * Math.sin(t * 9 + seed * 3.1) + 0.08 * Math.sin(t * 17 + seed);
  const top = y - h * f;
  const lean = Math.sin(t * 3 + seed) * w * 0.25;
  ctx.beginPath();
  ctx.moveTo(x - w / 2, y);
  ctx.quadraticCurveTo(x - w * 0.6, y - h * 0.5 * f, x + lean, top);
  ctx.quadraticCurveTo(x + w * 0.6, y - h * 0.5 * f, x + w / 2, y);
  ctx.closePath();
  ctx.fill();
}

// A stepping stone: a flat rock lit orange from the coals underneath.
function stoneRock(ctx, x, y, w, crossed, pulse, seed) {
  const h = w * 0.42;
  ctx.save();
  // glow from below
  const gl = ctx.createRadialGradient(x, y + h * 0.4, 0, x, y + h * 0.4, w * 0.8);
  gl.addColorStop(0, 'rgba(255,150,40,.55)');
  gl.addColorStop(1, 'rgba(255,90,0,0)');
  ctx.fillStyle = gl;
  ctx.fillRect(x - w, y - h, w * 2, h * 2.4);
  // side
  ctx.fillStyle = LOOK.stoneBase;
  ctx.beginPath();
  ctx.ellipse(x, y + h * 0.28, w * 0.5, h * 0.55, 0, 0, TAU);
  ctx.fill();
  const side = ctx.createLinearGradient(0, y, 0, y + h * 0.8);
  side.addColorStop(0, LOOK.stoneSide[0]);
  side.addColorStop(1, LOOK.stoneSide[1]);
  ctx.fillStyle = side;
  ctx.beginPath();
  ctx.ellipse(x, y + h * 0.2, w * 0.48, h * 0.5, 0, 0, Math.PI);
  ctx.fill();
  // top
  const top = ctx.createLinearGradient(0, y - h * 0.5, 0, y + h * 0.3);
  if (crossed) { top.addColorStop(0, '#fff0a8'); top.addColorStop(1, '#d08a20'); }
  else { top.addColorStop(0, LOOK.stone[0]); top.addColorStop(1, LOOK.stone[1]); }
  ctx.fillStyle = top;
  ctx.strokeStyle = crossed ? '#7a4000' : LOOK.stoneEdge;
  ctx.lineWidth = Math.max(1.5, w * 0.03);
  ctx.beginPath();
  ctx.ellipse(x, y, w * 0.48, h * 0.42, 0, 0, TAU);
  ctx.fill();
  ctx.stroke();
  // a crack and a highlight
  ctx.strokeStyle = crossed ? 'rgba(120,60,0,.4)' : LOOK.stoneCrack;
  ctx.beginPath();
  ctx.moveTo(x - w * 0.2, y - h * 0.05 + (seed % 3) * 2);
  ctx.lineTo(x - w * 0.02, y + h * 0.08);
  ctx.lineTo(x + w * 0.16, y - h * 0.1);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,.28)';
  ctx.beginPath();
  ctx.ellipse(x - w * 0.16, y - h * 0.16, w * 0.14, h * 0.08, -0.2, 0, TAU);
  ctx.fill();
  if (pulse > 0) {
    ctx.strokeStyle = `rgba(255,230,120,${0.5 + 0.5 * pulse})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(x, y, w * (0.56 + 0.06 * pulse), h * (0.52 + 0.06 * pulse), 0, 0, TAU);
    ctx.stroke();
  }
  ctx.restore();
}

const fmt = (n) => Math.round(n).toLocaleString('en-US');
function timeLeft(ms) {
  const m = Math.max(0, Math.floor(ms / 60000));
  const h = Math.floor(m / 60);
  return h > 0 ? `${h}h ${String(m % 60).padStart(2, '0')}m` : `${m}m`;
}
const DOT_COLORS = ['#ff4f7a', '#3a9bff', '#18c060', '#ffb21a', '#a64bff', '#ff8412', '#0fb4d0', '#ffe070'];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// How long the walker crouches at the edge before each jump (it jumps by
// itself; thousandths of a second).
const CROUCH_MS = 550;

function paintCoinChip(c, cx, cy, s) { coin(c, cx, cy, s * 0.4); }

// api: { view(), act(action), play(), changed() }
export function openFirewalk(api) {
  let v = api.view();
  if (!v || !v.game) return null;
  loadArt();
  const g = openGame({ title: v.title, top: LOOK.pageTop, bottom: LOOK.pageBottom });
  const fx = [];
  const words = [];
  const embers = [];
  let bg = null; // the theatre and the coals, drawn once per size
  let bgPainted = false; // bg was made from the painted picture
  const L = {};

  // What is on screen (it lags the rules while animations play).
  let shownStone = 0;   // where the walker stands: 0 = shore, 1..7 stones, 8 = far side
  let leftShown = 100;  // the players-left number as drawn
  let leftTo = 100;
  let leftBump = 0;
  let anim = null;      // the animation playing now
  let busy = false;
  let picking = false;  // the avatar chooser is open
  let blinkAt = 2;
  let crowdDots = [];   // the 100 dots of the opening crowd
  let banner = null;    // { text, color, age }
  let celebrate = 0;
  let soot = 0;
  let idleHop = 0;   // a little jump when the walker is tapped
  let crouch = 0;    // > 0 while the walker waits for the tap to jump
  let endShown = false; // today's slip or finish has been played

  function layout() {
    const W = g.w;
    const H = g.h;
    L.hudY = 8;
    L.hudH = 70;
    // the tub on the far deck, below the counters
    L.tubW = Math.min(W * 0.3, 150);
    L.tubH = (L.tubW * A.tub[3]) / A.tub[2];
    L.farY = L.hudY + L.hudH + 52 + L.tubH;
    L.nearY = H - 54;
    L.tubX = W / 2;
    L.tubY = L.farY - 14;                      // its foot
    L.waterY = L.tubY - L.tubH * 0.7;          // the middle of the water
    // Seven big stones, left and right in turn: each a bit smaller and closer
    // to the last, the way they would look going away from you.
    const wide = Math.min(W, 520);
    const w = (i) => wide * lerp(0.36, 0.19, (i - 1) / 6);
    L.spots = [{ x: W / 2, y: L.nearY + 4, w: w(1), s: wide * 0.24 }];
    const first = L.nearY - w(1) * 0.42;
    const last = L.farY + w(7) * 0.42;
    let sum = 0;
    for (let i = 2; i <= 7; i++) sum += w(i) + w(i - 1);
    let y = first;
    for (let i = 1; i <= 7; i++) {
      if (i > 1) y -= ((first - last) * (w(i) + w(i - 1))) / sum;
      L.spots.push({ x: W / 2 + (i % 2 ? -1 : 1) * w(i) * 0.54, y, w: w(i), s: w(i) * 0.7 });
    }
    const s8 = L.tubW * 0.54;
    L.spots.push({ x: L.tubX, y: L.waterY + s8 * 0.4, w: L.tubW, s: s8 });
    bg = null;
  }

  // The runway picture is drawn in four bands (curtain, far deck, coals, near
  // ledge), each stretched a little so the deck and ledge land on farY / nearY.
  function bands() {
    const deck = Math.min(L.farY * 0.5, ((CUT[2] - CUT[1]) * 1152 * g.w) / 768);
    return [[0, L.farY - deck], [L.farY - deck, L.farY], [L.farY, L.nearY], [L.nearY, g.h]];
  }

  // The side flames of the picture, rippled strip by strip and added on top.
  function sideFlames(ctx, t) {
    const [fx0, fy0, fw, fh] = A.flames;
    const N = 26;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let pass = 0; pass < 2; pass++) {
      const up = (t * (0.9 + pass * 0.35) + pass * 0.5) % 1; // rises, fading in and out
      ctx.globalAlpha = Math.sin(up * Math.PI) * 0.6;
      for (let i = 0; i < N; i++) {
        const a = lerp(CUT[2] - 0.03, CUT[3], i / N);
        const e = lerp(CUT[2] - 0.03, CUT[3], (i + 1) / N);
        const yOf = (q) => L.farY + ((q - CUT[2]) / (CUT[3] - CUT[2])) * (L.nearY - L.farY);
        const d = i / N;
        const x = Math.sin(t * 6 + i * 0.9 + pass * 2) * lerp(1, 4, d);
        ctx.drawImage(sheet, fx0, fy0 + a * fh, fw, (e - a) * fh, x, yOf(a) - up * lerp(6, 22, d), g.w, yOf(e) - yOf(a) + 0.5);
      }
    }
    ctx.restore();
  }

  // The tub of water at the end, where the walker cools its feet.
  function drawTub(ctx, t) {
    const x = L.tubX - L.tubW / 2;
    const y = L.tubY - L.tubH;
    ctx.fillStyle = 'rgba(40,14,6,.4)';
    ctx.beginPath();
    ctx.ellipse(L.tubX, L.tubY - 3, L.tubW * 0.42, 6, 0, 0, TAU);
    ctx.fill();
    if (ready(sheet)) ctx.drawImage(sheet, ...A.tub, x, y, L.tubW, L.tubH);
    else {
      ctx.fillStyle = '#a8562e';
      rr(ctx, x + 8, y + L.tubH * 0.3, L.tubW - 16, L.tubH * 0.7, 12);
      ctx.fill();
      ctx.fillStyle = '#48b8e0';
      ctx.beginPath();
      ctx.ellipse(L.tubX, L.waterY, L.tubW * 0.46, L.tubH * 0.22, 0, 0, TAU);
      ctx.fill();
    }
    // a slow glint on the water
    ctx.strokeStyle = `rgba(255,255,255,${0.25 + 0.2 * Math.sin(t * 2)})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(L.tubX + Math.sin(t) * 5, L.waterY + 4, L.tubW * 0.2, L.tubH * 0.07, 0, 0.3, 2.4);
    ctx.stroke();
  }

  // The walker sitting in the tub: only what is above the water, with rings.
  function bather(ctx, kind, x, y, s, o, t) {
    const wl = L.waterY + s * 0.06;
    const rx = s * 0.46;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x - s * 2, wl - s * 4, s * 4, s * 4);
    ctx.ellipse(x, wl, rx, s * 0.13, 0, 0, Math.PI);
    ctx.clip();
    paintWalker(ctx, kind, x, y, s, o);
    ctx.restore();
    for (let i = 0; i < 2; i++) {
      const k = (t * 0.5 + i * 0.5) % 1;
      ctx.strokeStyle = `rgba(255,255,255,${0.75 * (1 - k)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(x, wl + 1, rx * (1 + k * 0.4), s * 0.13 * (1 + k * 0.6), 0, -0.15, Math.PI + 0.15);
      ctx.stroke();
    }
  }

  // The still parts, drawn once: tent stripes, valance, bunting, the pit.
  function paintBackdrop() {
    const W = g.w;
    const H = g.h;
    const c = document.createElement('canvas');
    c.width = Math.round(W * g.dpr);
    c.height = Math.round(H * g.dpr);
    const b = c.getContext('2d');
    b.setTransform(g.dpr, 0, 0, g.dpr, 0, 0);
    bgPainted = painted();
    if (bgPainted) {
      const iw = runway.naturalWidth;
      const ih = runway.naturalHeight;
      bands().forEach(([y0, y1], i) => b.drawImage(runway, 0, CUT[i] * ih, iw, (CUT[i + 1] - CUT[i]) * ih, 0, y0, W, y1 - y0 + 0.6));
      bg = c;
      return;
    }
    // the tent: stripes fanning from a peak above the screen
    const px = W / 2;
    const py = -H * 0.35;
    const n = 18;
    for (let i = 0; i < n; i++) {
      const a0 = Math.PI * 0.18 + (Math.PI * 0.64 * i) / n;
      const a1 = Math.PI * 0.18 + (Math.PI * 0.64 * (i + 1)) / n;
      b.fillStyle = LOOK.stripes[i % 2];
      b.beginPath();
      b.moveTo(px, py);
      b.lineTo(px + Math.cos(a0) * H * 3, py + Math.sin(a0) * H * 3);
      b.lineTo(px + Math.cos(a1) * H * 3, py + Math.sin(a1) * H * 3);
      b.closePath();
      b.fill();
    }
    // a soft warm wash toward the bottom (light, never a dark shadow)
    const dk = b.createLinearGradient(0, 0, 0, H);
    dk.addColorStop(0, LOOK.tentWash[0]);
    dk.addColorStop(1, LOOK.tentWash[1]);
    b.fillStyle = dk;
    b.fillRect(0, 0, W, H);
    // the light wood stage floor the pit is set into
    const fy = L.farY - 18;
    const fl = b.createLinearGradient(0, fy, 0, H);
    fl.addColorStop(0, LOOK.floor[0]);
    fl.addColorStop(1, LOOK.floor[1]);
    b.fillStyle = fl;
    b.fillRect(0, fy, W, H - fy);
    b.strokeStyle = LOOK.floorLine;
    b.lineWidth = 1;
    for (let y = fy + 22; y < H; y += 26) { b.beginPath(); b.moveTo(0, y); b.lineTo(W, y); b.stroke(); }
    // the gold valance with scallops along the top (behind the counters)
    b.fillStyle = LOOK.valanceEdge;
    b.fillRect(0, 0, W, 6);
    const sc = 26;
    for (let x = 0; x < W + sc; x += sc) {
      const gg = b.createLinearGradient(0, 0, 0, sc * 0.6);
      gg.addColorStop(0, '#ffe070');
      gg.addColorStop(1, '#c07000');
      b.fillStyle = gg;
      b.beginPath();
      b.arc(x, 4, sc / 2, 0, Math.PI);
      b.fill();
    }
    // the pit of coals between the shores
    const top = L.farY - 4;
    const bot = L.nearY + 4;
    b.save();
    b.beginPath();
    b.moveTo(W * 0.2, top);
    b.lineTo(W * 0.8, top);
    b.lineTo(W + 20, bot);
    b.lineTo(-20, bot);
    b.closePath();
    const pit = b.createLinearGradient(0, top, 0, bot);
    pit.addColorStop(0, LOOK.pit[0]);
    pit.addColorStop(0.5, LOOK.pit[1]);
    pit.addColorStop(1, LOOK.pit[2]);
    b.fillStyle = pit;
    b.fill();
    b.clip();
    // coal lumps with hot cracks (glowing orange-red, not black)
    const [c0, c1] = LOOK.coal;
    let s = 1234;
    const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let i = 0; i < 260; i++) {
      const y = lerp(top, bot, Math.sqrt(rnd()));
      const d = (y - top) / (bot - top);
      const x = rnd() * W;
      const r = lerp(3, 11, d) * (0.6 + rnd() * 0.6);
      const m = rnd();
      b.fillStyle = `rgba(${lerp(c0[0], c1[0], m)},${lerp(c0[1], c1[1], m)},${lerp(c0[2], c1[2], m)},.78)`;
      b.beginPath();
      b.ellipse(x, y, r, r * 0.6, 0, 0, TAU);
      b.fill();
      if (rnd() < 0.6) {
        b.strokeStyle = LOOK.crack;
        b.lineWidth = 1;
        b.beginPath();
        b.moveTo(x - r * 0.5, y);
        b.lineTo(x + r * 0.1, y - r * 0.2);
        b.lineTo(x + r * 0.5, y + r * 0.1);
        b.stroke();
      }
    }
    b.restore();
    // the far side: a little platform with a flag
    const far = L.spots[8];
    panel(b, far.x - 70, far.y - 4, 140, 22, 8, LOOK.farDeck, true);
    b.fillStyle = LOOK.pole;
    b.fillRect(far.x + 52, far.y - 46, 3, 44);
    b.fillStyle = LOOK.flag;
    b.beginPath();
    b.moveTo(far.x + 55, far.y - 46);
    b.lineTo(far.x + 78, far.y - 39);
    b.lineTo(far.x + 55, far.y - 32);
    b.closePath();
    b.fill();
    // the near shore: stage planks
    const ny = L.nearY;
    const planks = b.createLinearGradient(0, ny, 0, H);
    planks.addColorStop(0, LOOK.shore[0]);
    planks.addColorStop(1, LOOK.shore[1]);
    b.fillStyle = planks;
    b.fillRect(0, ny, W, H - ny);
    b.fillStyle = LOOK.shoreEdge;
    b.fillRect(0, ny, W, 3);
    b.strokeStyle = LOOK.shoreLine;
    b.lineWidth = 1;
    for (let x = 30; x < W; x += 46) { b.beginPath(); b.moveTo(x, ny + 3); b.lineTo(x - 8, H); b.stroke(); }
    bg = c;
  }

  g.onResize = layout;
  layout();

  // ---- the footer, the chip and the note ----
  function refresh() {
    v = api.view();
    if (!v || !v.game) { g.close(); return; }
    const G = v.game;
    g.chip(fmt(G.pot), paintCoinChip);
    const list = [];
    if (G.state === 'offer') list.push({ text: 'Start the walk', cls: 'primary', onClick: startWalk });
    else if (G.state === 'running') list.push({ text: 'Play a level', cls: 'primary', onClick: () => { g.close(); api.play(); } });
    list.push({ text: `Walker: ${LOOKS[G.avatar]?.name || 'Piggy'}`, cls: '', onClick: () => { picking = !picking; } });
    g.buttons(list);
    if (G.state === 'offer') {
      const last = G.last;
      g.note(last && last.result === 'won' ? `Yesterday you made it across: ${fmt(last.share)} coins. Again?`
        : 'Win 7 levels in a row, each on the first try, before midnight.');
    } else if (G.state === 'running') {
      const left = G.stones - G.stone;
      g.note(`${left} more first-try ${left === 1 ? 'win' : 'wins'} to cross. A loss or a retry and you slip.`);
    } else if (G.state === 'won') {
      g.note(G.others ? `You and ${G.others} ${G.others === 1 ? 'other' : 'others'} shared ${fmt(G.pot)}. The next competition is ready.` : `You crossed alone: all ${fmt(G.pot)} were yours. The next competition is ready.`);
    } else {
      g.note(`You slipped on stone ${G.fell}. The next competition is ready.`);
    }
  }

  function startWalk() {
    if (busy) return;
    const out = api.act({ start: true });
    api.changed();
    refresh();
    if (out && out.ok) play();
  }

  // ---- the replay: crowd, hops, then the ending ----
  async function play() {
    if (busy) return;
    busy = true;
    let G = v.game;
    if (G.state !== 'offer' && !G.seenStart) {
      await crowdIntro(G.players);
      api.act({ seenStart: true });
    }
    G = (v = api.view()).game;
    for (let k = G.seen + 1; k <= G.stone; k++) {
      await readyToJump();
      await hop(k, G.counts[k - 1] - G.counts[k], G.counts[k]);
      api.act({ seen: k });
      await wait(250);
    }
    G = (v = api.view()).game;
    if (!G.seenEnd && (G.state === 'won' || G.state === 'lost')) {
      await readyToJump();
      if (G.state === 'won') await finish(G);
      else await slip();
      endShown = true;
      api.act({ seenEnd: true });
    }
    api.changed();
    refresh();
    busy = false;
    g.showDone(); // (the auto-show moves on in a moment)
  }

  // The walker crouches at the edge of its stone, then jumps by itself
  // (no tap: the player just watches the jump).
  async function readyToJump() {
    crouch = 0.0001;
    await wait(CROUCH_MS);
    crouch = 0;
  }

  // An animation that runs for `dur` seconds; draw(k, age) is called each frame.
  const run = (kind, dur) => new Promise((done) => { anim = { kind, dur, age: 0, done }; });

  function crowdIntro(players) {
    const sp = L.spots[0];
    crowdDots = [];
    for (let i = 0; i < players; i++) {
      const a = Math.random() * TAU;
      const r = 30 + Math.random() * Math.min(g.w * 0.42, 170);
      crowdDots.push({ x0: sp.x, y0: sp.y - 10, x1: sp.x + Math.cos(a) * r, y1: sp.y - 20 + Math.sin(a) * r * 0.35, c: DOT_COLORS[i % DOT_COLORS.length], d: Math.random() * 0.6 });
    }
    leftShown = 0;
    leftTo = 0;
    banner = { text: `${players} players step up!`, color: ['#ffb21a', '#b05a00'], age: 0 };
    return run('crowd', 2.4).then(() => { crowdDots = []; leftShown = players; leftTo = players; });
  }

  // One hop to stone `to`; then the crowd count drops by `drop` to `left`.
  async function hop(to, drop, left) {
    await run('hop', 1.15);
    shownStone = to;
    await wait(180); // a beat of suspense before the number
    leftTo = left;
    leftBump = 1;
    if (drop > 0) words.push({ text: `-${drop}!`, x: g.w / 2, y: L.hudY + L.hudH + 120, age: 0, size: 60, life: 1.6, color: '#ff5a3a', stroke: HOUSE.redShadow });
    else words.push({ text: 'Nobody fell!', x: g.w / 2, y: L.hudY + L.hudH + 120, age: 0, size: 28, life: 1.4, color: '#fff', stroke: HOUSE.roseDark });
    await wait(700);
  }

  function slip() {
    return run('slip', 2.6).then(() => {
      shownStone = 0;
      banner = { text: 'Slipped! So close', color: LOOK.slipRibbon, age: 0 };
      return wait(900);
    });
  }

  async function finish(G) {
    await run('hop', 1.15);
    shownStone = 8;
    celebrate = 0.0001;
    banner = { text: 'Across the coals!', color: ['#3ee07a', '#0a8a3a'], age: 0 };
    words.push({ text: 'Aaah!', x: L.tubX + L.tubW * 0.62, y: L.waterY - 10, age: 0, size: 24, life: 1.8, color: '#fff', stroke: '#1a6a9a' });
    burst(fx, L.spots[8].x, L.spots[8].y - 30, { n: 60, colors: ['#ffe070', '#fff', '#ff7ab0', '#7ad8ff'], speed: 420, size: 6, kind: 'star', life: 1.5 });
    await wait(2300); // let the banner finish first
    const sub = G.others
      ? `You and ${G.others} ${G.others === 1 ? 'other' : 'others'} share ${fmt(G.pot)}: ${fmt(G.share)} each.`
      : `You walked it alone: all ${fmt(G.pot)} coins are yours!`;
    await g.prize({ coins: G.share }, 'You crossed!', sub);
  }

  // ---- taps: only the avatar chooser lives on the canvas ----
  function pickerCells() {
    const n = v.game.avatars.length;
    const cw = Math.min(64, (g.w - 60) / n);
    const x0 = (g.w - cw * n) / 2;
    const y = g.h * 0.5;
    return v.game.avatars.map((a, i) => ({ a, x: x0 + cw * i + cw / 2, y, r: cw / 2 }));
  }
  g.onTap = (x, y) => {
    if (!picking) {
      // a tap on the walker makes it jump for joy
      const sp = L.spots[shownStone];
      if (!anim && Math.hypot(x - sp.x, y - (sp.y - 30)) < 50) { idleHop = 0.0001; burst(fx, sp.x, sp.y - 20, { n: 8, colors: ['#ffe070', '#fff'], speed: 140, size: 4, kind: 'star', gravity: 0, life: 0.5 }); }
      return;
    }
    for (const c of pickerCells()) {
      if (Math.hypot(x - c.x, y - c.y) < c.r + 6) {
        const out = api.act({ avatar: c.a });
        if (out && out.ok) {
          burst(fx, c.x, c.y, { n: 18, colors: ['#ffe070', '#fff', '#ff7ab0'], speed: 200, size: 5, kind: 'star', life: 0.8 });
          words.push({ text: LOOKS[c.a].name + '!', x: c.x, y: c.y - c.r - 10, age: 0, size: 22, color: '#fff', stroke: HOUSE.roseDark });
          setTimeout(() => { picking = false; refresh(); }, 450);
          v = api.view();
        }
        return;
      }
    }
    picking = false;
  };

  // ---- drawing ----
  function walkerAt(i) { const sp = L.spots[i]; return { x: sp.x, y: sp.y + (i > 0 && i < 8 ? sp.w * 0.05 : 0), s: sp.s }; }

  g.draw = (ctx, dt, t) => {
    const G = v.game;
    if (!bg || (!bgPainted && painted())) paintBackdrop();
    ctx.drawImage(bg, 0, 0, g.w, g.h);

    // the coals breathe
    const glow = 0.22 + 0.08 * Math.sin(t * 2.3) + 0.04 * Math.sin(t * 7.1);
    const mid = (L.farY + L.nearY) / 2;
    const gl = ctx.createRadialGradient(g.w / 2, mid + 40, 10, g.w / 2, mid + 40, g.h * 0.55);
    gl.addColorStop(0, `rgba(255,190,60,${glow})`);
    gl.addColorStop(1, 'rgba(255,80,0,0)');
    ctx.fillStyle = gl;
    ctx.fillRect(0, L.farY - 20, g.w, L.nearY - L.farY + 40);

    if (bgPainted) sideFlames(ctx, t);
    // flames licking up along both sides of the pit (before the picture loads)
    ctx.fillStyle = 'rgba(255,120,20,.75)';
    for (let i = 0; i < 4 && !bgPainted; i++) {
      const d = (i + 0.5) / 4;
      const y = lerp(L.farY + 20, L.nearY - 4, d);
      const xl = lerp(g.w * 0.2, -10, d) + 14;
      const xr = g.w - xl;
      const h = lerp(26, 52, d);
      flame(ctx, xl, y, h * 0.5, h, t, i);
      flame(ctx, xr, y, h * 0.5, h, t, i + 7);
    }
    ctx.fillStyle = 'rgba(255,230,120,.8)';
    for (let i = 0; i < 4 && !bgPainted; i++) {
      const d = (i + 0.5) / 4;
      const y = lerp(L.farY + 20, L.nearY - 4, d);
      const xl = lerp(g.w * 0.2, -10, d) + 14;
      const h = lerp(13, 26, d);
      flame(ctx, xl, y, h * 0.5, h, t * 1.3, i + 3);
      flame(ctx, g.w - xl, y, h * 0.5, h, t * 1.3, i + 11);
    }

    // embers drifting up
    if (embers.length < 46 && Math.random() < dt * 30) {
      embers.push({ x: g.w * (0.1 + Math.random() * 0.8), y: lerp(L.farY, L.nearY, Math.random()), vy: -30 - Math.random() * 50, life: 1.2 + Math.random() * 1.6, age: 0, r: 1 + Math.random() * 2.2, ph: Math.random() * TAU });
    }
    for (let i = embers.length - 1; i >= 0; i--) {
      const e = embers[i];
      e.age += dt;
      if (e.age > e.life) { embers.splice(i, 1); continue; }
      e.y += e.vy * dt;
      const x = e.x + Math.sin(t * 2 + e.ph) * 8;
      ctx.globalAlpha = 1 - e.age / e.life;
      ctx.fillStyle = e.r > 2 ? LOOK.ember[0] : LOOK.ember[1];
      ctx.beginPath();
      ctx.arc(x, e.y, e.r, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // the stones, far ones first
    // after a slip the walker is back on the shore, but the stones it
    // reached stay gold
    const reached = endShown && G.state === 'lost' ? G.stone : Math.min(7, shownStone);
    for (let i = 7; i >= 1; i--) {
      const sp = L.spots[i];
      const next = G.state === 'running' && !busy && i === shownStone + 1;
      paintStone(ctx, sp.x, sp.y, sp.w, i <= reached, next ? 0.5 + 0.5 * Math.sin(t * 5) : 0, i);
      if (next) bigText(ctx, String(i), sp.x, sp.y, sp.w * 0.24, '#fff', HOUSE.roseDark);
    }

    drawTub(ctx, t);

    // the opening crowd: dots burst out of the shore, then fly to the counter
    if (crowdDots.length && anim) {
      const age = anim.age;
      const hudX = g.w / 2;
      const hudY = L.hudY + L.hudH / 2;
      let arrived = 0;
      for (const d of crowdDots) {
        const k1 = ease.outBack(clamp01(age / 0.6));
        let x = lerp(d.x0, d.x1, k1);
        let y = lerp(d.y0, d.y1, k1) - Math.sin(clamp01(age / 0.6) * Math.PI) * 30;
        const k2 = clamp01((age - 0.8 - d.d) / 0.55);
        if (k2 >= 1) { arrived++; continue; }
        if (k2 > 0) {
          const e = ease.in(k2);
          x = lerp(x, hudX, e);
          y = lerp(y, hudY, e) - Math.sin(k2 * Math.PI) * 40;
        }
        ctx.fillStyle = d.c;
        ctx.beginPath();
        ctx.arc(x, y, 4.5 * (1 - k2 * 0.4), 0, TAU);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.7)';
        ctx.beginPath();
        ctx.arc(x - 1.3, y - 1.5, 1.4, 0, TAU);
        ctx.fill();
      }
      if (arrived > leftShown) leftBump = 0.4;
      leftShown = leftTo = arrived;
    }

    if (G.state === 'offer' && !crowdDots.length) {
      // the crowd waiting on the shore
      const sp = L.spots[0];
      for (let i = 0; i < 26; i++) {
        const x = sp.x + (i - 12.5) * Math.min(12, g.w / 30) + Math.sin(i * 7.3) * 4;
        const y = sp.y + 12 + Math.sin(i * 3.1) * 5 - Math.abs(Math.sin(t * 3 + i)) * 3;
        ctx.fillStyle = DOT_COLORS[i % DOT_COLORS.length];
        ctx.beginPath();
        ctx.arc(x, y, 4.5, 0, TAU);
        ctx.fill();
      }
    }
    // ---- the walker ----
    blinkAt -= dt;
    let blink = 0;
    if (blinkAt < 0.12) blink = 1 - Math.abs(blinkAt / 0.06 - 1);
    if (blinkAt < 0) blinkAt = 2 + Math.random() * 3;
    let wx;
    let wy;
    let ws;
    let sx = 1;
    let sy = 1;
    let dizzy = 0;
    const here = walkerAt(shownStone);
    wx = here.x; wy = here.y; ws = here.s;
    const breathe = 1 + 0.03 * Math.sin(t * 3);
    sy = breathe; sx = 2 - breathe;
    if (soot > 0) soot = Math.max(0, soot - dt * 0.2);

    if (anim) {
      anim.age += dt;
      const a = anim.age;
      if (anim.kind === 'hop') {
        // HOP: wind-up squash, flight with stretch, landing squash
        const from = walkerAt(shownStone);
        const to = walkerAt(Math.min(8, shownStone + 1));
        if (a < 0.2) {
          const k = a / 0.2;
          sx = 1 + 0.3 * ease.out(k); sy = 1 - 0.3 * ease.out(k);
        } else if (a < 0.72) {
          const k = (a - 0.2) / 0.52;
          wx = lerp(from.x, to.x, k);
          // a high arc, but never up behind the counters
          const lift = Math.min(48 + Math.abs(to.y - from.y) * 0.3, Math.min(from.y, to.y) - (L.hudY + L.hudH + 40));
          wy = lerp(from.y, to.y, k) - Math.sin(k * Math.PI) * Math.max(20, lift);
          ws = lerp(from.s, to.s, k);
          const st = Math.sin(k * Math.PI);
          sx = 1 - 0.18 * (1 - st); sy = 1 + 0.25 * (1 - st);
          if (Math.random() < 0.5) burst(fx, wx, wy, { n: 1, colors: ['#ffe070', '#ff8a2a'], speed: 30, size: 3, gravity: -60, life: 0.4 });
        } else {
          const k = clamp01((a - 0.72) / 0.43);
          wx = to.x; wy = to.y; ws = to.s;
          if (!anim.landed && shownStone === 7) {
            anim.landed = true;
            soot = 0;
            burst(fx, L.tubX, L.waterY, { n: 46, colors: ['#ffffff', '#9be4ff', '#4fc0ee'], speed: 330, size: 6, life: 1 });
            burst(fx, L.tubX, L.waterY - 8, { n: 12, colors: ['rgba(255,255,255,.8)'], speed: 70, size: 9, gravity: -90, life: 1.4 }); // the feet hiss
            words.push({ text: 'Splash!', x: L.tubX, y: L.farY + 34, age: 0, size: 30, color: '#fff', stroke: '#1a6a9a' });
          }
          if (!anim.landed) {
            anim.landed = true;
            burst(fx, to.x, to.y, { n: 18, colors: ['#ffe070', '#ff8a2a', '#fff'], speed: 220, size: 4, life: 0.7 });
            burst(fx, to.x, to.y, { n: 8, colors: ['#ffc21a'], speed: 120, size: 6, kind: 'star', gravity: 0, life: 0.6 });
          }
          const sq = Math.sin(k * Math.PI) * (1 - k);
          sx = 1 + 0.35 * sq; sy = 1 - 0.35 * sq;
        }
      } else if (anim.kind === 'slip') {
        // SLIP: jump for the next stone, fall short, puff of smoke, bounce home
        const from = walkerAt(shownStone);
        const goal = walkerAt(Math.min(7, shownStone + 1));
        const pitX = lerp(from.x, goal.x, 0.55);
        const pitY = lerp(from.y, goal.y, 0.55) + 10;
        const home = walkerAt(0);
        if (a < 0.2) { const k = a / 0.2; sx = 1 + 0.3 * k; sy = 1 - 0.3 * k; }
        else if (a < 0.65) {
          const k = (a - 0.2) / 0.45;
          wx = lerp(from.x, pitX, k);
          wy = lerp(from.y, pitY, k) - Math.sin(k * Math.PI) * 50;
          ws = lerp(from.s, goal.s, k * 0.5);
        } else if (a < 1.25) {
          wx = pitX; wy = pitY + 18; ws = from.s; sx = 1.1; sy = 0.4;
          if (!anim.puffed) {
            anim.puffed = true;
            burst(fx, pitX, pitY, { n: 26, colors: ['#d8d0e0', '#9a90a8', '#ffffff', '#6a6070'], speed: 160, size: 11, gravity: -120, life: 1.2 });
            burst(fx, pitX, pitY, { n: 12, colors: ['#ffe070', '#ff8a2a'], speed: 260, size: 3, life: 0.6 });
            words.push({ text: 'Ouch!', x: pitX, y: pitY - 40, age: 0, size: 30, color: '#fff', stroke: HOUSE.redShadow });
            soot = 1;
          }
          ctx.globalAlpha = 0; // hidden in the smoke
        } else {
          // boing, boing, home
          const k = clamp01((a - 1.25) / 1.1);
          const hops = 2;
          const seg = Math.min(hops - 1, Math.floor(k * hops));
          const kk = k * hops - seg;
          const p0 = seg === 0 ? { x: pitX, y: pitY } : { x: lerp(pitX, home.x, 0.5), y: lerp(pitY, home.y, 0.5) };
          const p1 = seg === 0 ? { x: lerp(pitX, home.x, 0.5), y: lerp(pitY, home.y, 0.5) } : home;
          wx = lerp(p0.x, p1.x, kk);
          wy = lerp(p0.y, p1.y, kk) - Math.sin(kk * Math.PI) * (seg === 0 ? 110 : 50);
          ws = lerp(from.s, home.s, k);
          dizzy = 1;
          const st = Math.sin(kk * Math.PI);
          sx = 1 - 0.12 * (1 - st); sy = 1 + 0.15 * (1 - st);
        }
      } else if (anim.kind === 'crowd') {
        // the crowd intro: the walker bounces with excitement
        wy -= Math.abs(Math.sin(a * 8)) * 10;
      }
      if (anim.age >= anim.dur) {
        const done = anim.done;
        anim = null;
        ctx.globalAlpha = 1;
        done();
      }
    } else if (crouch > 0) {
      // ready, set ... : a low crouch that trembles, sparks at its feet
      crouch += dt;
      const k = clamp01(crouch / 0.3);
      sx = 1 + 0.16 * k + 0.02 * Math.sin(t * 30); sy = 1 - 0.18 * k;
      if (Math.random() < dt * 6) burst(fx, wx + (Math.random() - 0.5) * ws * 0.6, wy, { n: 1, colors: ['#ffe070', '#ff8a2a'], speed: 40, size: 3, gravity: -80, life: 0.5 });
    } else if (idleHop > 0) {
      idleHop += dt;
      const k = clamp01(idleHop / 0.5);
      wy -= Math.sin(k * Math.PI) * 30;
      sx = 1 - 0.1 * Math.sin(k * Math.PI); sy = 1 + 0.12 * Math.sin(k * Math.PI);
      if (k >= 1) idleHop = 0;
    } else if (v.game.state === 'lost') {
      dizzy = 0.6;
    }
    const how = { sx, sy, blink, dizzy, t, sooty: soot };
    // in the tub, or splashing down into it (the last part of the last hop)
    const bathing = anim ? anim.kind === 'hop' && shownStone === 7 && !!anim.landed : shownStone === 8;
    if (bathing) {
      const dip = anim ? Math.sin(clamp01((anim.age - 0.72) / 0.43) * Math.PI) * ws * 0.3 : 0;
      wy += dip + Math.sin(t * 2.2) * 1.5;
      bather(ctx, v.game.avatar, wx, wy, ws, { ...how, sx: 1, sy: 1 }, t);
      if (Math.random() < dt * 3) burst(fx, wx + (Math.random() - 0.5) * L.tubW * 0.6, L.waterY, { n: 1, colors: ['rgba(255,255,255,.85)', '#c8f0ff'], speed: 24, size: 4, gravity: -50, life: 1 });
    } else {
      ctx.save();
      ctx.fillStyle = LOOK.shadow;
      const ground = walkerAt(shownStone);
      ctx.beginPath();
      ctx.ellipse(wx, Math.max(wy, ground.y) + 1, ws * 0.36, ws * 0.09, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
      paintWalker(ctx, v.game.avatar, wx, wy, ws, how);
    }
    ctx.globalAlpha = 1;
    if (v.game.state === 'won' && shownStone === 8 && !anim) {
      // a little crown for the one who crossed
      ctx.fillStyle = '#ffc21a';
      ctx.strokeStyle = '#7a4000';
      ctx.lineWidth = 1.5;
      const cy = wy - (ws * (A[v.game.avatar] || A.piggy)[3]) / A.piggy[3] * (v.game.avatar === 'bunny' ? 0.72 : 0.97);
      ctx.beginPath();
      ctx.moveTo(wx - 12, cy + 8); ctx.lineTo(wx - 12, cy - 2); ctx.lineTo(wx - 6, cy + 3); ctx.lineTo(wx, cy - 6);
      ctx.lineTo(wx + 6, cy + 3); ctx.lineTo(wx + 12, cy - 2); ctx.lineTo(wx + 12, cy + 8); ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    if (celebrate > 0) {
      celebrate += dt;
      if (Math.random() < dt * 8) burst(fx, Math.random() * g.w, L.farY - 20, { n: 6, colors: DOT_COLORS, speed: 120, size: 4, kind: 'chip', gravity: 300, life: 1.4 });
    }

    // ---- the HUD: pot, players left, time left ----
    const gap = 8;
    const pw = (g.w - 24 - gap * 2) / 3;
    const y0 = L.hudY;
    const ph = L.hudH;
    // players left (middle, biggest)
    if (Math.abs(leftShown - leftTo) > 0.01) leftShown = leftTo < leftShown ? Math.max(leftTo, leftShown - dt * Math.max(20, (leftShown - leftTo) * 3)) : leftTo;
    if (leftBump > 0) leftBump = Math.max(0, leftBump - dt * 2);
    const bump = 1 + 0.25 * ease.out(leftBump);
    panel(ctx, 12, y0, pw, ph, 14); // ivory with a gold rim
    bigText(ctx, 'POT', 12 + pw / 2, y0 + 14, 12, HOUSE.roseDark, LOOK.none);
    coin(ctx, 12 + 16, y0 + 44, 9);
    bigText(ctx, fmt(G.pot), 12 + pw / 2 + 8, y0 + 44, Math.min(22, pw * 0.2), '#fff', HOUSE.roseDark);
    const mx = 12 + pw + gap;
    panel(ctx, mx, y0 - 4, pw, ph + 8, 16, LOOK.hot);
    bigText(ctx, 'PLAYERS LEFT', mx + pw / 2, y0 + 10, Math.min(12, pw * 0.11), '#fff', HOUSE.redShadow);
    bigText(ctx, String(Math.round(G.state === 'offer' && !crowdDots.length ? G.players : leftShown)), mx + pw / 2, y0 + 42, 34 * bump, '#fff', HOUSE.redShadow);
    const rx = 12 + 2 * (pw + gap);
    panel(ctx, rx, y0, pw, ph, 14);
    bigText(ctx, 'TIME LEFT', rx + pw / 2, y0 + 14, 12, HOUSE.roseDark, LOOK.none);
    bigText(ctx, timeLeft(G.endsAt - Date.now()), rx + pw / 2, y0 + 44, Math.min(20, pw * 0.18), '#fff', HOUSE.roseDark);

    // stone progress pips under the HUD
    const pipY = y0 + ph + 18;
    const pipW = Math.min(26, (g.w - 80) / 7);
    const px0 = g.w / 2 - (pipW * 7 + 6 * 6) / 2;
    for (let i = 0; i < 7 && shownStone < 8; i++) {
      const on = i < reached;
      const x = px0 + i * (pipW + 6);
      ctx.fillStyle = on ? '#ffc21a' : HOUSE.cream;
      ctx.strokeStyle = on ? HOUSE.goldDark : HOUSE.gold;
      ctx.lineWidth = 1.5;
      rr(ctx, x, pipY - 6, pipW, 12, 6);
      ctx.fill();
      ctx.stroke();
    }

    // the state ribbon over the near shore
    if (!anim && !banner) {
      const by = L.nearY + 26;
      if (G.state === 'offer') ribbon(ctx, 'Press Start to walk', g.w / 2, by, 210, 30, ['#ffb21a', '#b05a00']);
      else if (G.state === 'running' && !busy) ribbon(ctx, shownStone ? `Stone ${shownStone} of 7` : 'Win to hop on!', g.w / 2, by, 170, 30);
      else if (G.state === 'won') ribbon(ctx, `${fmt(G.share)} coins each`, g.w / 2, by, 200, 30, ['#3ee07a', '#0a8a3a']);
      else if (G.state === 'lost') ribbon(ctx, 'Better luck next time', g.w / 2, by, 170, 30, LOOK.slipRibbon);
    }
    if (banner) {
      banner.age += dt;
      const k = ease.outBack(clamp01(banner.age / 0.35));
      const fade = banner.age > 1.8 ? 1 - clamp01((banner.age - 1.8) / 0.4) : 1;
      ctx.globalAlpha = fade;
      ctx.save();
      ctx.translate(g.w / 2, g.h * 0.46);
      ctx.scale(k, k);
      ribbon(ctx, banner.text, 0, 0, Math.min(g.w - 60, 290), 42, banner.color);
      ctx.restore();
      ctx.globalAlpha = 1;
      if (banner.age > 2.2) banner = null;
    }

    sparks(ctx, fx, dt);
    floaters(ctx, words, dt);

    // ---- the avatar chooser ----
    if (picking) {
      ctx.fillStyle = LOOK.veil;
      ctx.fillRect(0, 0, g.w, g.h);
      const cells = pickerCells();
      const top = cells[0].y - cells[0].r - 70;
      panel(ctx, 16, top, g.w - 32, cells[0].r * 2 + 120, 20); // ivory with a gold rim
      bigText(ctx, 'Choose your walker', g.w / 2, top + 26, 22, '#fff', HOUSE.roseDark);
      for (const c of cells) {
        const mine = c.a === v.game.avatar;
        if (mine) rays(ctx, c.x, c.y, c.r * 1.2, t, 'rgba(255,230,140,.3)', 10);
        ctx.fillStyle = mine ? 'rgba(255,214,110,.55)' : HOUSE.cream;
        ctx.beginPath();
        ctx.arc(c.x, c.y, c.r, 0, TAU);
        ctx.fill();
        paintWalker(ctx, c.a, c.x, c.y + c.r * 0.72, c.r * 1.15, { t });
        bigText(ctx, LOOKS[c.a].name, c.x, c.y + c.r + 16, 13, mine ? '#fff' : HOUSE.roseDark, mine ? HOUSE.roseDark : LOOK.none);
      }
      bigText(ctx, 'Tap one', g.w / 2, cells[0].y + cells[0].r + 40, 14, HOUSE.ink, LOOK.none);
    }
  };

  // Start where the screen last left off, then replay what is new.
  refresh();
  {
    const G = v.game;
    shownStone = G.state === 'won' && G.seenEnd ? 8 : G.state === 'lost' && G.seenEnd ? 0 : Math.min(G.seen, G.stone);
    endShown = !!G.seenEnd;
    const base = G.seenStart ? G.counts[Math.min(shownStone, G.stone)] ?? G.players : G.players;
    leftShown = leftTo = G.state === 'offer' ? G.players : base;
    if (G.state !== 'offer') play();
    else g.showDone();
  }
  return g;
}

// ---- The Home badge: a stepping stone over glowing coals, with a flame ----
addPicture('firewalk', {
  types: ['firewalk'],
  colors: ['#ff6a1a', '#6a1400'],
  badge: ['#ffe2c0', '#e07a30'],
  paint(ctx) {
    const pit = ctx.createLinearGradient(0, 56, 0, 92);
    pit.addColorStop(0, '#c83200');
    pit.addColorStop(1, '#ff8a10');
    ctx.fillStyle = pit;
    ctx.beginPath();
    ctx.ellipse(50, 74, 40, 16, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#3a1008';
    for (const [x, y, r] of [[30, 74, 5], [44, 80, 6], [62, 78, 5], [72, 72, 4], [38, 68, 3]]) { ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.6, 0, 0, TAU); ctx.fill(); }
    ctx.fillStyle = 'rgba(255,140,20,.9)';
    flame(ctx, 26, 70, 14, 30, 0.3, 1);
    flame(ctx, 76, 70, 12, 24, 0.9, 4);
    ctx.fillStyle = '#ffe070';
    flame(ctx, 26, 70, 7, 15, 0.3, 2);
    stoneRock(ctx, 50, 66, 40, false, 0, 1);
    drawWalker(ctx, 'piggy', 50, 64, 40, {});
  },
});
