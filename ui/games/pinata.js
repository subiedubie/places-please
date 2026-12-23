// PINATA PARTY: its own screen (a ladder with `pinata: true`; rules in
// meta/events/ladder.js). Three painted pinatas, one per step, each hanging at
// a party of its own (PARTIES): the donkey in the courtyard, the star over the
// stage with three llamas, the dinosaur under the tree with the raccoon.
// Candies from levels won fill the one hanging now (harder levels pay more).
// When it is full its prize is already in the tray, and the screen hands you
// the bat: tap to whack it (it swings and cracks); on the last hit it bursts
// open, showering candy and showing the prize.
//   api.act({ smash: step })  tells the rules it was opened
// The pictures are made by tools/art/pack_pinata.py.
import { addPicture } from '../eventicons.js';
import { openGame, bigText, burst, sparks, floaters, rays, rr, ease, clamp01, lerp, TAU } from './kit.js';
import { num, clockText, seenNote, footer, prizeTag } from './showkit.js';
import { PAINT, loadPics, pieces, signBox, fitText, signBar } from './painted.js';
import { PINATA_ART as A } from '../../art/pinata.js';

// ---- Look (all tunable here) ----
// One party for each pinata: `rope` = where its rope ends (shares of its
// picture), `size` = its height against the others, `body` = its middle.
const PARTIES = [
  { who: 'donkey', rope: [0.718, 0.012], size: 1, body: 0.52, friends: 'gifts' },
  { who: 'star', rope: [0.5, 0.03], size: 0.92, body: 0.52, friends: 'llamas' },
  { who: 'dino', rope: [0.51, 0.012], size: 0.88, body: 0.55, friends: 'raccoon' },
];
const RATIO = 1664 / 768;   // the parties' shape
const PAPER = [
  ['#ff4f9a', '#ffd23a', '#3ad0ff', '#7a3ad8'],
  ['#ff7a1a', '#3ee07a', '#ff3a5a', '#ffe070'],
  ['#ffd23a', '#ffb000', '#fff3a0', '#ff4f9a'],
];
const CANDY = ['#ff3a5a', '#3a8bff', '#ffd23a', '#3ee07a', '#a64bff', '#ff7ab0'];
const LOOK = {
  before: '#8fd0f8', rope: ['#7a4a20', '#d8a868'], rays: 'rgba(255,240,170,.3)',
  disc: ['#fffaf0', '#f6dfb4'], discNow: ['#fff3a0', '#ffc94a'], gold: '#f0c05a', goldEdge: '#8a5a14', done: ['#4ac06a', '#1f8a3e'],
  shadow: 'rgba(60,20,10,.22)',
};

// A star pinata, `s` across, with crack lines (0..1) and a swing angle.
function pinata(ctx, x, y, s, colors, crack = 0, angle = 0, t = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  // the cones
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i * TAU) / 5;
    ctx.save();
    ctx.rotate(a);
    const g = ctx.createLinearGradient(s * 0.25, 0, s * 0.62, 0);
    g.addColorStop(0, colors[i % 4]);
    g.addColorStop(1, colors[(i + 1) % 4]);
    ctx.fillStyle = g;
    ctx.strokeStyle = 'rgba(60,0,40,.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(s * 0.22, -s * 0.13);
    ctx.lineTo(s * 0.6, 0);
    ctx.lineTo(s * 0.22, s * 0.13);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    // a tassel on each tip
    ctx.strokeStyle = colors[(i + 2) % 4];
    ctx.lineWidth = 2;
    for (let k = -2; k <= 2; k++) {
      ctx.beginPath();
      ctx.moveTo(s * 0.6, 0);
      ctx.lineTo(s * 0.68 + Math.sin(t * 6 + k + i) * 2, k * 3);
      ctx.stroke();
    }
    ctx.restore();
  }
  // the round body with frilly paper stripes
  ctx.save();
  ctx.beginPath(); ctx.arc(0, 0, s * 0.3, 0, TAU); ctx.clip();
  for (let k = -4; k <= 4; k++) {
    ctx.fillStyle = colors[(k + 8) % 4];
    ctx.fillRect(-s * 0.3, k * s * 0.075 - s * 0.0375, s * 0.6, s * 0.075);
    // the fringe
    ctx.fillStyle = 'rgba(255,255,255,.25)';
    for (let f = -6; f <= 6; f++) {
      ctx.beginPath();
      ctx.moveTo(f * s * 0.05, k * s * 0.075 + s * 0.0375);
      ctx.lineTo(f * s * 0.05 + s * 0.025, k * s * 0.075 + s * 0.0375);
      ctx.lineTo(f * s * 0.05 + s * 0.0125, k * s * 0.075 + s * 0.012);
      ctx.fill();
    }
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(60,0,40,.55)';
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(0, 0, s * 0.3, 0, TAU); ctx.stroke();
  // cracks
  if (crack > 0) {
    ctx.strokeStyle = '#2a0a1a';
    ctx.lineWidth = Math.max(1.5, s * 0.012);
    const n = Math.ceil(crack * 6);
    for (let i = 0; i < n; i++) {
      let px = Math.cos(i * 2.4) * s * 0.06;
      let py = Math.sin(i * 2.4) * s * 0.06;
      ctx.beginPath();
      ctx.moveTo(px, py);
      for (let j = 0; j < 4; j++) {
        px += Math.cos(i * 2.4 + j * 0.8 - 0.4) * s * 0.07 * crack;
        py += Math.sin(i * 2.4 + j * 1.1) * s * 0.07 * crack;
        ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
  }
  // a smiley face
  ctx.fillStyle = '#2a0a1a';
  ctx.beginPath(); ctx.arc(-s * 0.09, -s * 0.05, s * 0.025, 0, TAU); ctx.arc(s * 0.09, -s * 0.05, s * 0.025, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#2a0a1a';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(0, s * 0.02, s * 0.08, 0.2, Math.PI - 0.2); ctx.stroke();
  ctx.restore();
}

addPicture('pinata', {
  ids: ['pinata'],
  colors: ['#ff4f9a', '#8a0a4a'],
  badge: ['#ffe6f1', '#ef9fc2'],
  paint(ctx) {
    ctx.strokeStyle = '#7a4a2a';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(50, 4); ctx.lineTo(50, 22); ctx.stroke();
    pinata(ctx, 50, 52, 76, PAPER[0], 0, 0.12, 0);
  },
});

let art = null;
let piece = () => {};
const places = {};
function loadArt() {
  if (art || typeof Image === 'undefined') return;
  art = loadPics({ sheet: 'pinata' });
  piece = pieces(art, A);
}
function place(i) {
  const p = PARTIES[i];
  if (p && !places[i] && typeof Image !== 'undefined') places[i] = loadPics({ bg: `pinata-bg-${p.who}` });
  return places[i];
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export function openPinata(api) {
  loadArt();
  let v = api.view();
  if (!v || !v.game) return null;
  const g = openGame({ title: v.title, top: LOOK.before, bottom: LOOK.before, onClose: () => api.changed() });
  g.root.classList.add('mg-painted', 'mg-pale'); // the picture fills the screen (ui/games/games.css)
  const fx = [];
  const words = [];
  const flying = []; // candies on their way into the pinata: { x, y, c, age, bend, last }
  const candies = []; // falling candies: { x, y, vx, vy, c, spin, vs, age, s }
  const seen = seenNote(api, v);
  const before = seen.get();
  let swing = 0; // how fast it swings
  let angle = 0;
  let hits = 0;
  let whack = -1; // the bat's swing: its age
  let struck = false;
  let burstAge = -1; // the pinata bursting
  let busy = false;
  let hop = 0; // the friends jump: 1..0
  let veil = 0; // the white cloud between two parties
  let shownCur = -1;
  let told = false;
  let shownHave = before && before.step === v.game.step ? Math.min(before.have || 0, v.game.have) : v.game.have;
  const nowOf = (G) => (G.toSmash.length ? G.toSmash[0] : Math.min(G.step, G.stepCount - 1));

  const L = {};
  function layout() {
    const root = g.root.getBoundingClientRect();
    const head = g.head.getBoundingClientRect();
    const seq = g.root.querySelector('.mg-seq');
    const foot = g.foot.getBoundingClientRect();
    L.w = Math.min(g.w, g.h * 0.72);
    L.cx = g.w / 2;
    L.signW = Math.min(L.w - 2 * 58, 330);
    L.signH = (L.signW * A.sign[3]) / A.sign[2];
    L.signY = head.top - root.top + Math.max(6, (head.height - L.signH) / 2) + L.signH / 2;
    L.sign = L.signY + L.signH / 2;
    L.top = Math.max(L.sign, seq ? seq.getBoundingClientRect().bottom - root.top : 0) + 22;
    L.foot = foot.top - root.top - 4;
    L.play = Math.max(120, L.foot - L.top);
    L.u = Math.max(0.42, Math.min(1.3, L.play / 520, L.w / 370)); // everything's size
    L.floor = L.foot - 4 * L.u; // where the friends stand
  }
  g.onResize = layout;
  layout();

  const paintChip = (name) => (c, x, y, s) => {
    const go = () => { const b = A[name]; piece(c, name, x, y, Math.min(s, (s * b[2]) / b[3])); };
    if (!art) return;
    if (art.sheet.complete && art.sheet.naturalWidth) go();
    else art.sheet.addEventListener('load', go, { once: true });
  };

  function refresh() {
    v = api.view();
    if (!v || !v.game) { g.close(); return; }
    const G = v.game;
    if (G.toSmash.length) {
      g.buttons([]);
      window.dispatchEvent(new Event('resize'));
      g.chip(String(G.hits - hits), paintChip('bat'));
      g.note('Tap the piñata to swing the bat!');
    } else {
      footer(g, api);
      const pt = G.perTier || [1, 1, 1, 1];
      g.chip(`+${pt[0]}`, paintChip('candy0'));
      g.note(`Each win gives ${pt[0]} to ${pt[3]} candies.`);
    }
  }
  refresh();
  window.dispatchEvent(new Event('resize')); // (the painted style makes the canvas taller)
  seen.set({ step: v.game.step, have: v.game.have });
  // Candies won since the last look fly in.
  if (before && v.game.toSmash.length === 0 && v.game.have > shownHave) {
    const from = shownHave;
    const gain = v.game.have - from;
    const n = Math.min(18, Math.max(5, Math.round(gain / 5)));
    for (let i = 0; i < n; i++) flying.push({ x: L.cx + (Math.random() - 0.5) * L.w * 0.8, y: g.h + 20, c: i % 6, age: -0.6 - i * 0.08, bend: (Math.random() - 0.5) * 160, to: from + (gain * (i + 1)) / n, last: i === n - 1, gain });
  } else shownHave = v.game.have;

  g.onTap = (x, y) => {
    const G = v.game;
    if (!G.toSmash.length || busy || burstAge >= 0) {
      burst(fx, x, y, { n: 8, colors: CANDY, speed: 120, size: 3, gravity: 0, life: 0.4 });
      if (Math.abs(x - L.px) < 90 * L.u && Math.abs(y - L.py) < 130 * L.u) { swing += (x < L.px ? 1 : -1) * 0.8; hop = 1; } // it can be nudged
      return;
    }
    if (whack >= 0) return;
    whack = 0; // wind up, then hit (see draw)
    struck = false;
  };

  function hit() {
    const G = v.game;
    hits++;
    hop = 1;
    swing -= 1.6 + hits * 0.35; // (the bat comes from the right)
    g.chip(String(Math.max(0, G.hits - hits)), paintChip('bat'));
    burst(fx, L.px + 40 * L.u, L.py, { n: 16, colors: PAPER[Math.min(G.toSmash[0], 2)], speed: 260, size: 6, kind: 'chip', life: 0.8 });
    words.push({ text: hits >= G.hits ? 'SMASH!' : ['WHACK!', 'BONK!', 'THWACK!'][hits % 3], x: L.cx + (Math.random() - 0.5) * 60, y: L.top + 40 * L.u, age: 0, size: 32 + hits * 3, color: '#ffe070', stroke: PAINT.dark });
    if (hits >= G.hits) smash();
    else for (let k = 0; k < hits * 2; k++) toss(0.5);
  }

  // One candy out of the pinata.
  function toss(k) {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.6;
    const sp = (200 + Math.random() * 420) * k;
    candies.push({ x: L.px, y: L.py + 20 * L.u, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, c: Math.floor(Math.random() * 6), spin: Math.random() * TAU, vs: (Math.random() - 0.5) * 10, age: 0, s: 30 + Math.random() * 14 });
  }

  async function smash() {
    const i = v.game.toSmash[0];
    busy = true;
    const out = api.act({ smash: i });
    if (!out || !out.ok) { busy = false; hits = 0; refresh(); return; }
    burstAge = 0;
    burst(fx, L.px, L.py, { n: 60, colors: [...PAPER[Math.min(i, 2)], '#fff'], speed: 460, size: 7, kind: 'chip', life: 1.3 });
    burst(fx, L.px, L.py, { n: 30, colors: ['#fff3a0', '#fff'], speed: 380, size: 6, kind: 'star', life: 1.1 });
    for (let k = 0; k < 46; k++) toss(1);
    await wait(1900);
    if (g.closed) return;
    await g.prize(out.reward, `Piñata ${i + 1} smashed!`, 'Sweet!');
    if (out.grand) await g.prize(out.grand, 'Party complete!', 'The grand prize, for all three.');
    hits = 0;
    burstAge = -1;
    busy = false;
    api.changed();
    if (out.allDone) { g.close(); return; }
    refresh();
    if (v && v.game) shownHave = v.game.have;
  }

  // Something standing on the floor, with its shadow.
  function stand(ctx, name, x, w, jump = 0) {
    const b = A[name];
    const h = (w * b[3]) / b[2];
    ctx.fillStyle = LOOK.shadow;
    ctx.beginPath(); ctx.ellipse(x, L.floor - 2 * L.u, w * 0.42, 6 * L.u, 0, 0, TAU); ctx.fill();
    piece(ctx, name, x, L.floor - h / 2 - jump, w);
  }

  g.draw = (ctx, dt, t) => {
    const G = v.game;
    const u = L.u;
    const cur = nowOf(G);
    const P = PARTIES[Math.min(cur, PARTIES.length - 1)];
    if (cur !== shownCur) { // on to the next party
      if (shownCur >= 0) { veil = 1; angle = 0; swing = 0; }
      shownCur = cur;
      place(cur + 1); // (fetched ahead)
    }
    const pic = place(Math.min(cur, PARTIES.length - 1));
    if (pic && pic.ok()) {
      const bh = Math.max(g.h, g.w * RATIO);
      ctx.drawImage(pic.bg, (g.w - bh / RATIO) / 2, g.h - bh, bh / RATIO, bh);
    } else { ctx.fillStyle = LOOK.before; ctx.fillRect(0, 0, g.w, g.h); }
    if (!art || !art.ok()) return;
    const smashing = G.toSmash.length > 0;
    hop = Math.max(0, hop - dt * 1.3);
    const jump = (i) => Math.abs(Math.sin(clamp01(hop * 1.25 - i * 0.12) * Math.PI * 2)) * 18 * u + Math.abs(Math.sin(t * 2.2 + i * 1.1)) * 2.5 * u;

    // ---- the friends behind it ----
    if (P.friends === 'llamas') ['blue', 'red', 'green'].forEach((c, i) => stand(ctx, `llama_${c}`, L.cx + (i - 1) * 104 * u, 92 * u, jump(i)));
    if (P.friends === 'raccoon') stand(ctx, 'raccoon', L.cx - (smashing ? 44 : 0) * u, 172 * u, 0);
    if (P.friends === 'gifts') [[-118, 62], [-44, 84], [44, 70], [116, 56]].forEach(([x, w], i) => { if (!smashing || i < 3) stand(ctx, `gift${i % 3}`, L.cx + x * u, w * u, jump(i) * 0.6); });

    // ---- the pinata on its rope (a pendulum that settles) ----
    swing += -angle * 22 * dt;
    swing *= Math.pow(0.3, dt);
    angle += swing * dt;
    const ang = angle * 0.7 + Math.sin(t * 1.4) * 0.025;
    const room = L.floor - L.top;
    const h = Math.min(room * 0.7, 340 * u) * P.size;
    const b = A[P.who];
    const w = (h * b[2]) / b[3];
    const ropeLen = Math.max(14 * u, room * 0.05) + (L.top - L.sign);
    const off = (0.5 - P.rope[0]) * w; // (a donkey's rope is not over its middle)
    const [ax, ay] = [L.cx - off + 12 * u, L.sign - 8]; // it hangs from under the sign, clear of the steps on the left
    const down = ropeLen + h * P.body;
    L.px = ax - Math.sin(ang) * down + Math.cos(ang) * off;
    L.py = ay + Math.cos(ang) * down + Math.sin(ang) * off;
    const last = burstAge >= 0;
    if (last) burstAge += dt;
    if (smashing) rays(ctx, L.px, L.py, h * 0.72, t * 1.5, LOOK.rays, 14);
    const shake = whack >= 0.26 ? (Math.random() - 0.5) * 6 * u : 0;
    const state = last ? 'Open' : smashing && hits * 2 >= G.hits ? 'Cracked' : '';
    ctx.save();
    ctx.translate(ax + shake, ay);
    ctx.rotate(ang);
    for (const [wide, q] of [[5, LOOK.rope[0]], [3, LOOK.rope[1]]]) {
      ctx.strokeStyle = q; ctx.lineWidth = wide * u; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, ropeLen + 3 * u); ctx.stroke();
    }
    const puff = last ? 1 + 0.12 * Math.sin(clamp01(burstAge / 0.35) * Math.PI) : 1 + (shownHave / Math.max(1, G.need || 1)) * 0.03 * Math.sin(t * 3);
    ctx.translate(0, ropeLen);
    ctx.scale(puff, puff);
    piece(ctx, P.who + state, off, h * (0.5 - P.rope[1]), w);
    ctx.restore();

    // ---- the bat ----
    if (smashing && !last) {
      let a = 0.5 + Math.sin(t * 2) * 0.05; // leaning away to the right
      if (whack >= 0) {
        whack += dt;
        if (whack < 0.16) a = lerp(0.5, 1.05, ease.out(whack / 0.16)); // wind up
        else if (whack < 0.26) a = lerp(1.05, -0.62, ease.in((whack - 0.16) / 0.1));
        else a = lerp(-0.62, 0.5, clamp01((whack - 0.26) / 0.24));
        if (whack >= 0.26 && !struck) { struck = true; hit(); }
        if (whack >= 0.5) whack = -1;
      }
      const bh = 180 * u;
      ctx.save();
      ctx.translate(L.cx + 112 * u, L.floor - 34 * u); // the hand on the grip
      ctx.rotate(a);
      piece(ctx, 'bat', 0, -bh * 0.42, (bh * A.bat[2]) / A.bat[3]);
      ctx.restore();
    }

    // ---- candies ----
    for (let i = candies.length - 1; i >= 0; i--) {
      const c = candies[i];
      c.age += dt;
      c.vy += 900 * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.spin += c.vs * dt;
      if (c.y > L.foot + 8) { c.y = L.foot + 8; c.vy *= -0.4; c.vx *= 0.7; c.vs *= 0.5; }
      if (c.age > 3.2) { candies.splice(i, 1); continue; }
      ctx.save();
      ctx.globalAlpha = clamp01((3.2 - c.age) * 2);
      ctx.translate(c.x, c.y);
      ctx.rotate(c.spin);
      piece(ctx, `candy${c.c}`, 0, 0, c.s * Math.max(0.8, u));
      ctx.restore();
    }
    for (let i = flying.length - 1; i >= 0; i--) {
      const f = flying[i];
      f.age += dt;
      if (f.age < 0) continue;
      const k = clamp01(f.age / 0.75);
      const e = ease.inOut(k);
      ctx.save();
      ctx.translate(lerp(f.x, L.px, e) + Math.sin(k * Math.PI) * f.bend, lerp(f.y, L.py, e));
      ctx.rotate(k * 5);
      piece(ctx, `candy${f.c}`, 0, 0, 38 * Math.max(0.8, u) * (1 - 0.4 * k));
      ctx.restore();
      if (k >= 1) {
        flying.splice(i, 1);
        shownHave = f.last ? G.have : Math.min(G.have, f.to);
        swing += (Math.random() - 0.5) * 0.5;
        burst(fx, L.px, L.py, { n: 4, colors: ['#fff3a0', CANDY[f.c]], speed: 110, size: 4, kind: 'star', life: 0.4 });
        if (f.last) { hop = 1; words.push({ text: `+${num(f.gain)} candies!`, x: L.cx, y: L.top + 40 * u, age: 0, size: 32, color: '#ffe070', stroke: PAINT.dark, life: 1.6 }); }
      }
    }
    if (!told && !smashing && !flying.length) { told = true; g.showDone(); }

    // ---- the three pinatas as steps, down the left side ----
    const r = Math.max(15, 22 * u);
    const sx = Math.max(r + 8, L.cx - L.w * 0.5 + r + 8);
    for (let i = 0; i < G.stepCount; i++) {
      const y = L.top + r + 4 + i * (r * 2 + 10 * u);
      const done = G.smashed.includes(i);
      const now = i === cur && !done;
      const q = done ? LOOK.done : now ? LOOK.discNow : LOOK.disc;
      const rad = r * (now ? 1.08 + 0.03 * Math.sin(t * 4) : 1);
      ctx.fillStyle = LOOK.goldEdge; ctx.beginPath(); ctx.arc(sx, y + 2, rad + 2.5, 0, TAU); ctx.fill();
      ctx.fillStyle = LOOK.gold; ctx.beginPath(); ctx.arc(sx, y, rad + 2.5, 0, TAU); ctx.fill();
      const f = ctx.createLinearGradient(0, y - rad, 0, y + rad);
      f.addColorStop(0, q[0]); f.addColorStop(1, q[1]);
      ctx.fillStyle = f; ctx.beginPath(); ctx.arc(sx, y, rad, 0, TAU); ctx.fill();
      if (done) bigText(ctx, '✓', sx, y + 1, rad * 1.3, PAINT.cream, PAINT.dark);
      else {
        const m = A[`${PARTIES[i % 3].who}Mini`];
        piece(ctx, `${PARTIES[i % 3].who}Mini`, sx, y, Math.min(rad * 1.6, (rad * 1.7 * m[2]) / m[3]));
      }
    }

    // ---- the sign and what is inside ----
    const sign = signBox(A, L.cx, L.signY, L.signW);
    piece(ctx, 'sign', L.cx, L.signY, L.signW);
    fitText(ctx, 'Piñata Party', L.cx, sign.y + sign.h * 0.29, sign.h * 0.42, sign.w - 10, PAINT.words);
    const over = G.step >= G.stepCount && !smashing;
    signBar(ctx, sign.x + 2, sign.y + sign.h * 0.55, sign.w - 4, sign.h * 0.4, smashing || over ? 1 : shownHave / G.need,
      over ? 'All three smashed!' : smashing ? 'Full! Smash it!' : `${num(Math.round(shownHave))} of ${num(G.need)} candies`);
    if (v.endsAt && !g.root.querySelector('.mg-seq')) clockText(ctx, v.endsAt, L.cx, L.sign + 10, 14);
    const reward = v.steps[cur] && v.steps[cur].reward;
    if (reward && !last && !over) prizeTag(ctx, reward, L.cx - (smashing ? 30 * u : 0), L.floor - 14 * u, 21 * Math.max(0.8, u), false, 3);

    // ---- "Tap to smash!" ----
    if (smashing && hits === 0 && whack < 0 && !last) {
      const k = 1 + 0.05 * Math.sin(t * 6);
      bigText(ctx, 'Tap to smash!', L.cx, L.top + 26 * u, 34 * Math.max(0.75, u) * k, '#ffe070', PAINT.dark);
    }

    sparks(ctx, fx, dt);
    floaters(ctx, words, dt);
    if (veil > 0) { ctx.fillStyle = `rgba(255,255,255,${veil})`; ctx.fillRect(0, 0, g.w, g.h); veil = Math.max(0, veil - dt * 1.8); }
  };
  return g;
}
