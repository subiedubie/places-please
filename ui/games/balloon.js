// BALLOON RISE: its own screen (a ladder with `balloons`; rules in
// meta/events/ladder.js). Three riders share the ten clouds, each in a sky of
// their own (FLIGHTS): the panda and the fox, the little elephant, the two
// mouse sailors. They float up past the numbered steps, each carrying its
// prize, to the big prize at the top of their sky; then the next riders set
// off. Every win lifts them; every lost level pops one balloon; when the last
// one pops they sink to the start of the cloud they were climbing to, and a
// fresh bunch is tied on.
// When the screen opens it replays what happened since the last look: the
// pops (and any drop), then the climb. A "Tap to lift!" ring waits on the
// riders first; the player's tap (or a moment) sets the replay off.
// The pictures are made by tools/art/pack_balloon.py.
import { addPicture } from '../eventicons.js';
import { openGame, bigText, burst, sparks, floaters, rays, rr, ease, clamp01, lerp, TAU } from './kit.js';
import { emoji, clockText, drawReward, seenNote, footer } from './showkit.js';
import { PAINT, loadPics, pieces, signBox, fitText, signBar } from './painted.js';
import { BALLOON_ART as A } from '../../art/balloon.js';

// ---- Look (all tunable here) ----
// One flight each: `upto` = its last cloud; `step` = the picture of a step,
// with where a chest stands on it (shares of the picture); `h` = the riders'
// height; `knot` = where the balloons are tied (shares of the riders' picture,
// up is negative) and `ropes` = the ropes from there down to the riders.
const FLIGHTS = [
  { who: 'panda', upto: 3, step: 'cloud', stand: [0.5, 0.36], h: 136, balloon: 'round', knot: [0.5, -0.16], ropes: [[0.05, 0.56], [0.92, 0.56]] },
  { who: 'elephant', upto: 6, step: 'wood', stand: [0.38, 0.36], h: 162, balloon: 'heart', knot: [0.53, 0.02], ropes: [] },
  { who: 'mice', upto: 10, step: 'island', stand: [0.5, 0.24], h: 162, balloon: 'stripe', knot: [0.5, -0.12], ropes: [[0.07, 0.6], [0.66, 0.03], [0.93, 0.5]] },
];
const RATIO = 1664 / 768;   // the skies' shape
const SKY_ZOOM = 1.18;      // the sky is a little taller than the screen, so it slides as they rise
const GAP = 0.4;            // from one step to the next, in shares of the open sky
const TOP_ROOM = 0.3;       // how far (in steps) they rise above their usual place at the top
const BALLOON = 86;         // a balloon's height
const STEP_W = 132;         // a step's width
const POP_COLORS = { round: ['#ff4a4a', '#ffd23a', '#3a9aff'], heart: ['#ff7ac0', '#ff8a2a', '#2ad0c0'], stripe: ['#e84a4a', '#3ab05a', '#8a6ad0'] };
const LOOK = {
  before: '#8fd0f8', string: '#fffaf0', stringEdge: 'rgba(120,80,40,.55)', rope: ['#8a5a2a', '#e0b070'],
  tag: ['#fffaf0', '#f6dfb4'], gold: '#f0c05a', goldEdge: '#8a5a14',
  num: PAINT.token, numPassed: ['#4ac06a', '#1f8a3e'], glow: '255,240,170',
};
const COLORS = [['#ff3a5a', '#a0102c'], ['#3a8bff', '#1a4aa0'], ['#ffb21a', '#a06000'], ['#18c060', '#087a3a'], ['#a64bff', '#5a1aa0']]; // the badge's balloons

function balloon(ctx, x, y, r, c, squash = 0) {
  r = Math.max(1, r);
  ctx.save();
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.45, r * 0.1, x, y, r * 1.2);
  g.addColorStop(0, '#fff');
  g.addColorStop(0.2, c[0]);
  g.addColorStop(1, c[1]);
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.ellipse(x, y, r * (0.92 + squash), r * (1.1 - squash), 0, 0, TAU); ctx.fill();
  ctx.fillStyle = c[1];
  ctx.beginPath(); ctx.moveTo(x, y + r * 1.05); ctx.lineTo(x - r * 0.16, y + r * 1.26); ctx.lineTo(x + r * 0.16, y + r * 1.26); ctx.closePath(); ctx.fill();
  ctx.restore();
}

function basket(ctx, x, y, s, face) {
  ctx.save();
  emoji(ctx, face, x, y - s * 0.42, s * 0.8);
  const g = ctx.createLinearGradient(0, y - s * 0.2, 0, y + s * 0.4);
  g.addColorStop(0, '#e0a060');
  g.addColorStop(1, '#7a3a10');
  ctx.fillStyle = g;
  ctx.strokeStyle = '#4a2000';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x - s * 0.5, y - s * 0.12);
  ctx.lineTo(x + s * 0.5, y - s * 0.12);
  ctx.lineTo(x + s * 0.38, y + s * 0.38);
  ctx.lineTo(x - s * 0.38, y + s * 0.38);
  ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(60,20,0,.45)';
  ctx.lineWidth = 1.2;
  for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(x - s * 0.5 + i * s * 0.25, y - s * 0.12); ctx.lineTo(x - s * 0.38 + i * s * 0.19, y + s * 0.38); ctx.stroke(); }
  ctx.fillStyle = '#ffc21a';
  ctx.fillRect(x - s * 0.52, y - s * 0.16, s * 1.04, s * 0.08);
  ctx.restore();
}

addPicture('balloonrise', {
  ids: ['balloonrise'],
  colors: ['#3a8bff', '#0a3a8a'],
  badge: ['#e0f0ff', '#8ab8e8'],
  paint(ctx) {
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.5;
    for (const [x, y] of [[34, 30], [52, 22], [68, 32]]) { ctx.beginPath(); ctx.moveTo(x, y + 14); ctx.lineTo(50, 66); ctx.stroke(); }
    balloon(ctx, 34, 30, 13, COLORS[0]);
    balloon(ctx, 68, 32, 13, COLORS[2]);
    balloon(ctx, 52, 22, 14, COLORS[3]);
    basket(ctx, 50, 74, 30, '🦊');
  },
});

let art = null;
let piece = () => {};
const skies = {};
function loadArt() {
  if (art || typeof Image === 'undefined') return;
  art = loadPics({ sheet: 'balloon' });
  piece = pieces(art, A);
}
function sky(who) {
  if (!skies[who] && typeof Image !== 'undefined') skies[who] = loadPics({ bg: `balloon-bg-${who}` });
  return skies[who];
}
const flightOf = (pos) => { const i = FLIGHTS.findIndex((f) => pos < f.upto - 1e-6); return i < 0 ? FLIGHTS.length - 1 : i; };
const startOf = (i) => (i > 0 ? FLIGHTS[i - 1].upto : 0);

export function openBalloon(api) {
  loadArt();
  let v = api.view();
  if (!v || !v.game) return null;
  const g = openGame({ title: v.title, top: LOOK.before, bottom: LOOK.before, onClose: () => api.changed() });
  g.root.classList.add('mg-painted', 'mg-pale'); // the picture fills the screen (ui/games/games.css)
  const fx = [];
  const words = [];
  const seen = seenNote(api, v);
  const before = seen.get();
  const G0 = v.game;
  const posOf = (G) => (G.step >= G.stepCount ? G.stepCount : G.step + clamp01(G.have / Math.max(1, G.need)));
  // What is shown now (replays toward the real state).
  // (Only a drop takes the riders down, so without one they never start above where they are.)
  const fell = before && G0.falls > (before.falls || 0);
  let pos = before && Number.isFinite(before.pos) ? (fell ? before.pos : Math.min(before.pos, posOf(G0))) : posOf(G0);
  let held = before && Number.isFinite(before.balloons) ? before.balloons : G0.balloons;
  let popsLeft = before ? Math.max(0, G0.pops - (before.pops || 0)) : 0;
  let target = pos;
  let flight = flightOf(pos);
  let change = 0;    // on to the next riders: 0 = no, else seconds since the top
  let camera = null;
  let busy = 0.6;    // a beat before the replay starts
  let inflate = 1;   // new balloons growing (0..1)
  let popping = -1;  // the age of the pop playing now
  let poppedIdx = -1;
  let sad = 0;       // seconds of worried faces left
  let hop = 0;       // a happy hop at a step: 1..0
  const reached = new Map(); // step -> seconds since it was reached
  let doneCheer = false;
  // The replay waits for the player's tap when there is one; until then
  // the riders and their balloons are as they were seen last time.
  let started = !(popsLeft > 0 || pos !== posOf(G0) || held !== G0.balloons);
  let asked = false; // the "Tap to lift!" ring has been put up
  let told = false;  // g.showDone has been called

  const L = {};
  function layout() {
    const root = g.root.getBoundingClientRect();
    const head = g.head.getBoundingClientRect();
    const seq = g.root.querySelector('.mg-seq');
    const foot = g.foot.getBoundingClientRect();
    L.w = Math.min(g.w, g.h * 0.72);
    L.cx = g.w / 2;
    L.x = L.cx - L.w / 2;
    L.signW = Math.min(L.w - 2 * 58, 330);
    L.signH = (L.signW * A.sign[3]) / A.sign[2];
    L.signY = head.top - root.top + Math.max(6, (head.height - L.signH) / 2) + L.signH / 2;
    L.top = Math.max(L.signY + L.signH / 2, seq ? seq.getBoundingClientRect().bottom - root.top : 0) + 24;
    L.foot = foot.top - root.top - 4;
    L.play = Math.max(120, L.foot - L.top);
    L.u = Math.max(0.5, Math.min(1.25, L.play / 500, L.w / 370)); // everything's size
    L.gap = L.play * GAP;
    L.base = L.foot - 16 * L.u; // the riders' feet
    L.riderX = L.cx - L.w * 0.23;
    L.stepX = L.cx + L.w * 0.25;
  }
  g.onResize = layout;
  layout();

  const paintBalloonChip = (c, x, y, s) => {
    const go = () => piece(c, `${FLIGHTS[flight].balloon}0`, x, y, s * 0.74);
    if (!art) return;
    if (art.sheet.complete && art.sheet.naturalWidth) go();
    else art.sheet.addEventListener('load', go, { once: true });
  };
  const chip = () => g.chip(String(held), paintBalloonChip);

  function refresh() {
    v = api.view();
    if (!v || !v.game) { g.close(); return; }
    const G = v.game;
    if (G.step >= G.stepCount) { g.buttons([]); window.dispatchEvent(new Event('resize')); } else footer(g, api);
    g.note(G.step >= G.stepCount ? 'You floated to the very top!' : 'Win to float up. A loss pops a balloon.');
  }
  refresh();
  chip();
  window.dispatchEvent(new Event('resize')); // (the painted style makes the canvas taller)
  seen.set({ pos: posOf(G0), balloons: G0.balloons, pops: G0.pops, falls: G0.falls });

  g.onTap = (x, y) => {
    burst(fx, x, y, { n: 8, colors: ['#fff', '#ffe070'], speed: 120, size: 3, gravity: 0, life: 0.4 });
  };

  // The replay: pops (with drops) first, then the climb.
  function script(dt) {
    if (busy > 0) { busy -= dt; return; }
    const G = v.game;
    if (popping >= 0 || change > 0) return; // a pop or a change of riders is playing
    if (popsLeft > 0) {
      popsLeft--;
      popping = 0;
      poppedIdx = held - 1;
      sad = 1.6;
      return;
    }
    target = posOf(G);
    if (held !== G.balloons) { held = G.balloons; chip(); }
  }

  function popDone() {
    held--;
    popping = -1;
    busy = 0.35;
    if (held <= 0) {
      // the last one: sink to the start of the step, then a fresh bunch
      target = Math.max(startOf(flight), Math.floor(pos + 1e-6)); // sink (the climb follows after)
      words.push({ text: 'Down we go!', x: g.w / 2, y: L.top + L.play * 0.3, age: 0, size: 28, color: '#fff', stroke: PAINT.dark, life: 1.8 });
      held = v.game.maxBalloons;
      inflate = 0;
      busy = 1;
      sad = 2;
    }
    chip();
  }

  // A cream tag with a gold edge and the prize on it.
  function tag(ctx, reward, x, y, size, faded, max = 2) {
    ctx.save();
    if (faded) ctx.globalAlpha *= 0.6;
    // measured by drawing it out of sight first
    const w = drawReward(ctx, reward, -9999, y, size, 'center', max) + size * 0.9;
    const h = size * 1.5;
    x = Math.min(x, L.cx + Math.min(g.w / 2, L.w * 0.56) - 6 - w / 2);
    ctx.fillStyle = LOOK.goldEdge; rr(ctx, x - w / 2, y - h / 2 + 2, w, h, h / 2); ctx.fill();
    ctx.fillStyle = LOOK.gold; rr(ctx, x - w / 2, y - h / 2, w, h, h / 2); ctx.fill();
    const f = ctx.createLinearGradient(0, y - h / 2, 0, y + h / 2);
    f.addColorStop(0, LOOK.tag[0]); f.addColorStop(1, LOOK.tag[1]);
    ctx.fillStyle = f; rr(ctx, x - w / 2 + 2, y - h / 2 + 2, w - 4, h - 4, h / 2 - 2); ctx.fill();
    drawReward(ctx, reward, x, y, size, 'center', max);
    ctx.restore();
  }

  function disc(ctx, x, y, r, passed, text) {
    ctx.fillStyle = LOOK.goldEdge; ctx.beginPath(); ctx.arc(x, y + 2, r + 2.5, 0, TAU); ctx.fill();
    ctx.fillStyle = PAINT.rim; ctx.beginPath(); ctx.arc(x, y, r + 2.5, 0, TAU); ctx.fill();
    const c = passed ? LOOK.numPassed : LOOK.num;
    const f = ctx.createLinearGradient(0, y - r, 0, y + r);
    f.addColorStop(0, c[0]); f.addColorStop(1, c[1]);
    ctx.fillStyle = f; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    bigText(ctx, passed ? '✓' : text, x, y + 1, r * 1.25, PAINT.cream, PAINT.dark);
  }

  g.draw = (ctx, dt, t) => {
    const G = v.game;
    const u = L.u;
    if (started) script(dt);
    let F = FLIGHTS[flight];
    // climb toward the target, but no higher than this sky's top
    const limit = Math.min(target, F.upto);
    if (pos < limit && change === 0) {
      const was = Math.floor(pos + 1e-6);
      pos = Math.min(limit, pos + Math.max(dt * 0.45, (limit - pos) * dt * 1.4));
      if (Math.floor(pos + 1e-6) > was) reached.set(Math.floor(pos + 1e-6), 0);
    } else if (pos > target) pos = Math.max(target, pos - dt * 1.6);
    // at the top of this sky: a cheer, then the next riders set off
    if (pos >= F.upto - 1e-6 && flight < FLIGHTS.length - 1 && started && popsLeft === 0 && popping < 0) {
      sky(FLIGHTS[flight + 1].who); // (fetched during the cheer)
      change += dt;
      if (change > 2.3) {
        flight++;
        F = FLIGHTS[flight];
        camera = null;
        change = -0.5; // the veil lifts
        inflate = 0;
        chip();
      }
    } else if (change < 0) change = Math.min(0, change + dt);
    const at = pos - startOf(flight); // how far up this sky
    const high = F.upto - startOf(flight);
    const look = Math.min(at, high - TOP_ROOM); // at the top the riders leave the lower edge, so the prize shows whole
    camera = camera === null ? look : camera + (look - camera) * Math.min(1, dt * 3.5);
    const toY = (p) => L.base - (p - camera) * L.gap;

    // ---- the sky slides down as they rise ----
    const pic = sky(F.who);
    if (pic && pic.ok()) {
      const bh = Math.max(g.h * SKY_ZOOM, g.w * RATIO);
      const bw = bh / RATIO;
      ctx.drawImage(pic.bg, (g.w - bw) / 2, lerp(g.h - bh, 0, clamp01(camera / (high - TOP_ROOM))), bw, bh);
    } else { ctx.fillStyle = LOOK.before; ctx.fillRect(0, 0, g.w, g.h); }
    if (!art || !art.ok()) return;

    // ---- the numbered steps with their prizes ----
    const steps = v.steps || [];
    for (let c = startOf(flight) + 1; c <= F.upto; c++) {
      const y = toY(c - startOf(flight)); // where a chest stands
      if (y < -L.play * 0.3 || y > g.h + 160) continue;
      const passed = c <= Math.floor(pos + 1e-6);
      const next = c === Math.floor(pos + 1e-6) + 1;
      const top = c === F.upto;
      const x = L.stepX + (c % 2 ? 1 : -1) * 6 * u;
      const drift = Math.sin(t * 1.1 + c * 2) * 3 * u;
      if (reached.has(c)) {
        const age = reached.get(c);
        reached.set(c, age + dt);
        if (age === 0) {
          hop = 1;
          burst(fx, x, y - 26 * u, { n: top ? 60 : 34, colors: ['#ffe070', '#fff', '#ff7ab0', '#7ad8ff'], speed: top ? 400 : 300, size: 6, kind: 'star', life: 1.2 });
          words.push({ text: c === G.stepCount ? 'THE TOP!' : `Cloud ${c}!`, x: L.cx, y: L.top + L.play * 0.3, age: 0, size: 36, color: '#ffe070', stroke: PAINT.dark, life: 1.6 });
        }
        if (age < 1.8) rays(ctx, x, y - 30 * u, 100 * u, t, `rgba(${LOOK.glow},${0.6 * (1 - age / 1.8)})`, 12);
      }
      if (next) {
        const r = (top ? 120 : 92) * u;
        const gl = ctx.createRadialGradient(x, y, 0, x, y, r);
        gl.addColorStop(0, `rgba(${LOOK.glow},${0.65 + 0.25 * Math.sin(t * 3)})`);
        gl.addColorStop(1, `rgba(${LOOK.glow},0)`);
        ctx.fillStyle = gl;
        ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
      }
      let tagY;
      if (top) {
        // the big prize: its picture stands on the riders' height
        const b = A[`${F.who}Top`];
        const w = Math.min((168 * u * b[2]) / b[3], 2 * (L.cx + Math.min(g.w / 2, L.w * 0.56) - 6 - x)); // (never past the edge)
        const h = (w * b[3]) / b[2];
        piece(ctx, `${F.who}Top`, x, y - h * 0.22 + drift, w);
        tagY = y + h * 0.36 + drift;
        disc(ctx, x - Math.max(52 * u, w * 0.5), y + drift, 14 * u, passed, String(c));
      } else {
        const b = A[F.step];
        const w = STEP_W * u;
        const h = (w * b[3]) / b[2];
        piece(ctx, F.step, x + w * (0.5 - F.stand[0]), y + h * (0.5 - F.stand[1]) + drift, w);
        if (!passed) piece(ctx, 'chest', x, y - 17 * u + drift, 58 * u);
        tagY = y + h * (0.92 - F.stand[1]) + drift - 8 * u;
        disc(ctx, x - w * 0.42, y + 8 * u + drift, 14 * u, passed, String(c));
      }
      const reward = c === G.stepCount ? G.grand : steps[c - 1] && steps[c - 1].reward;
      if (reward) tag(ctx, reward, x, tagY, (c === G.stepCount ? 17 : 21) * Math.max(0.8, u), passed, top ? 3 : 2); // (the grand prize is a long one)
    }

    // ---- the riders and their balloons ----
    sad = Math.max(0, sad - dt);
    hop = Math.max(0, hop - dt * 1.4);
    const pb = A[F.who];
    const rh = F.h * u;
    const rw = (rh * pb[2]) / pb[3];
    const rx = L.riderX + Math.sin(t * 0.9) * 5 * u;
    const ry = toY(at) - rh / 2 + Math.sin(t * 1.7) * 4 * u - Math.abs(Math.sin(hop * Math.PI * 2)) * 16 * u;
    const tilt = Math.sin(t * 0.9 + 0.6) * 0.03;
    const on = (sx, sy) => { // a place on the riders' picture, tilted with it
      const dx = (sx - 0.5) * rw;
      const dy = (sy - 0.5) * rh;
      return [rx + dx * Math.cos(tilt) - dy * Math.sin(tilt), ry + dx * Math.sin(tilt) + dy * Math.cos(tilt)];
    };
    const knot = on(...F.knot);
    const line = (from, to, wide, q, bend = 0) => {
      ctx.strokeStyle = q; ctx.lineWidth = wide; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(...from); ctx.quadraticCurveTo((from[0] + to[0]) / 2 + bend, (from[1] + to[1]) / 2, ...to); ctx.stroke();
    };
    for (const r of F.ropes) { line(knot, on(...r), 5 * u, LOOK.rope[0]); line(knot, on(...r), 3 * u, LOOK.rope[1]); }
    inflate = Math.min(1, inflate + dt * 1.6);
    const maxB = G.maxBalloons || 3;
    const list = [];
    for (let i = 0; i < maxB; i++) {
      if (i >= held && !(popping >= 0 && i === poppedIdx)) continue;
      const side = [-1, 1, 0][i % 3];
      list.push({
        i,
        x: knot[0] + side * 43 * u + Math.sin(t * 1.3 + i * 2) * 3 * u,
        y: knot[1] - (side ? 26 : 54) * u + Math.cos(t * 1.6 + i) * 3 * u, // the balloon's own knot
        lean: side * 0.16 + Math.sin(t * 1.3 + i * 2) * 0.04,
      });
    }
    list.sort((a, b) => a.y - b.y); // the middle one behind
    for (const s of list) { line(knot, [s.x, s.y], 3.2 * u, LOOK.stringEdge, 3); line(knot, [s.x, s.y], 1.8 * u, LOOK.string, 3); }
    for (const s of list) {
      let size = Math.max(0.01, ease.outBack(inflate));
      let squash = 0;
      if (popping >= 0 && s.i === poppedIdx) {
        popping += dt;
        // it swells and wobbles, then bursts
        const p = clamp01(popping / 0.5);
        size *= 1 + 0.25 * p;
        squash = Math.sin(popping * 40) * 0.08 * p;
        if (popping >= 0.5) {
          const q = POP_COLORS[F.balloon][s.i % 3];
          burst(fx, s.x, s.y - 40 * u, { n: 20, colors: [q, '#fff', q], speed: 280, size: 6, kind: 'chip', life: 0.8 });
          words.push({ text: 'POP!', x: s.x, y: s.y - 40 * u, age: 0, size: 34, color: '#fff', stroke: PAINT.dark });
          popDone();
          continue;
        }
      }
      const name = `${F.balloon}${s.i % 3}`;
      const b = A[name];
      const h = BALLOON * u * size;
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.lean);
      ctx.scale(1 + squash, 1 - squash);
      piece(ctx, name, 0, -h / 2 + 2, (h * b[2]) / b[3]);
      ctx.restore();
    }
    ctx.save();
    ctx.translate(rx, ry);
    ctx.rotate(tilt);
    piece(ctx, sad > 0 ? `${F.who}Sad` : F.who, 0, 0, rw);
    ctx.restore();
    // before the tap: the ring on the riders (the frame loop keeps going)
    if (!started && !asked) {
      asked = true;
      g.waitTap(rx, ry, 'Tap to lift!').then(() => { started = true; });
    }
    // the replay is over: moment over
    if (!told && started && busy <= 0 && popping < 0 && popsLeft === 0 && inflate >= 1 && change === 0
      && Math.abs(pos - target) < 1e-6 && Math.abs(target - posOf(G)) < 1e-6) { told = true; g.showDone(); }

    // ---- the sign ----
    const over = G.step >= G.stepCount;
    const sign = signBox(A, L.cx, L.signY, L.signW);
    piece(ctx, 'sign', L.cx, L.signY, L.signW);
    fitText(ctx, 'Balloon Rise', L.cx, sign.y + sign.h * 0.29, sign.h * 0.42, sign.w - 10, PAINT.words);
    signBar(ctx, sign.x + 2, sign.y + sign.h * 0.55, sign.w - 4, sign.h * 0.4, over ? 1 : G.have / G.need,
      over ? 'Top of the sky!' : `Cloud ${G.step + 1}: ${G.have} of ${G.need}`);
    if (v.endsAt) clockText(ctx, v.endsAt, L.cx, L.signY + L.signH / 2 + 10, 14);
    if (over && !doneCheer && pos >= G.stepCount - 1e-6) {
      doneCheer = true;
      burst(fx, L.cx, L.top + L.play * 0.3, { n: 60, colors: ['#ffe070', '#fff', '#ff7ab0', '#7ad8ff'], speed: 420, size: 6, kind: 'star', life: 1.5 });
    }

    sparks(ctx, fx, dt);
    floaters(ctx, words, dt);
    // the white cloud between two skies
    const veil = change > 1.8 ? (change - 1.8) / 0.5 : change < 0 ? -change / 0.5 : 0;
    if (veil > 0) { ctx.fillStyle = `rgba(255,255,255,${clamp01(veil)})`; ctx.fillRect(0, 0, g.w, g.h); }
  };
  return g;
}
