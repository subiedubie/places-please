// PIGLET TAKES FLIGHT: the flying game's own play screen (rules, courses and
// how the piglet moves: meta/events/flight.js). Hold anywhere to rise, let go
// to sink; catch the stars, dodge the sandbags and the birds. A mole in a hard
// hat hauls the ropes from below. The sky, the clouds and the wooden hills
// slide by at different speeds. Pictures: tools/art/pack_piglet.py.
import { addPicture } from '../eventicons.js';
import { openGame, burst, sparks, floaters, rays, ease, clamp01, lerp, TAU } from './kit.js';
import { num, clockText, prizeTag } from './showkit.js';
import { PAINT, loadPics, pieces, signBox, fitText, signBar, plaque } from './painted.js';
import { move, foeAt } from '../../meta/events/flight.js';
import { BALLOON_ART as SIGN_ART } from '../../art/balloon.js'; // (the carved sign is on that sheet)
import { PIGLET as AT } from '../../art/piglet.js';

// ---- Look (tunable) ----
const LOOK = { behind: '#8fd0ff', rope: ['#8a5a28', '#e0b878'], gold: '#ffe070', heart: ['#ff7a8a', '#e0283f'], gone: 'rgba(60,20,30,.35)' };
// How big things are drawn, in units (the air is 100 units high): the width of
// the piglet's whole picture, the height of a sandbag, widths of the others.
const SIZE = { piglet: 30, cheer: 44, bag: 19, bird: 19, star: 10 };
const AHEAD = 0.27;       // where the piglet flies, across the screen
const PAGE_MAX = 620;     // the stage is never wider than this
const READY_Y = 46;       // how high he waits
const SAFE = 1.6;         // seconds without another bump
const OUCH = 0.75;        // seconds he looks bumped
const PULLEY = [0.43, 0.53]; // where his two ropes are, across his picture
const CONFETTI = ['#fff', '#ffe070', '#ff7ab0', '#7ad8ff', '#9af0a0'];
const CHEERS = ['Yum!', 'Yippee!', 'Shiny!', 'Oink!', 'Whee!'];
const OUCHES = ['Oof!', 'Bonk!', 'Ouch!'];

const pause = (ms) => new Promise((r) => setTimeout(r, ms));
let pics = null, sign = null;
function loadArt() {
  if (!pics) pics = loadPics({ bg: 'piglet-bg', hills: 'piglet-hills', sheet: 'piglet' });
  if (!sign) sign = loadPics({ sheet: 'balloon' });
}

// Home's badge, when the painted sheet does not have it.
addPicture('piglet', {
  ids: ['piglet'], types: ['flight'], colors: ['#2f9cf0', '#0a4c94'], badge: ['#cfeaff', '#7ab8e8'],
  paint(ctx) {
    ctx.fillStyle = '#2a62c8'; ctx.beginPath(); ctx.moveTo(44, 40); ctx.lineTo(12, 34); ctx.lineTo(22, 56); ctx.lineTo(44, 62); ctx.fill();
    ctx.fillStyle = '#ffb0a8'; ctx.beginPath(); ctx.arc(56, 52, 22, 0, TAU); ctx.fill();
    ctx.fillStyle = '#f08a88'; ctx.beginPath(); ctx.ellipse(66, 56, 9, 7, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#4a1a10'; for (const [x, y, r] of [[50, 44, 3], [66, 44, 3], [63, 56, 1.8], [69, 56, 1.8]]) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); }
  },
});

// api: { view(), act(action), play(), changed() }
export function openPiglet(api) {
  loadArt();
  let v = api.view();
  if (!v || !v.game) return null;
  // (the app closed in the middle of a flight: its stars are counted now)
  if (v.game.air) { api.act({ land: true }); v = api.view(); if (!v || !v.game) return null; }
  let G = v.game;
  // 'ready' (he waits), 'fly', 'end' (the flight is over, he shows off)
  let mode = 'ready';
  const g = openGame({ title: v.title, top: LOOK.behind, bottom: LOOK.behind, onClose: () => { if (mode === 'fly') land(false, true); api.changed(); } });
  g.root.classList.add('mg-painted', 'mg-pale'); // the picture fills the screen (ui/games/games.css)
  const signPiece = pieces(sign, SIGN_ART);
  const fx = [], words = [], caught = []; // caught: stars flying up to the sign
  const L = {};
  const p = { y: READY_Y, vy: 0 };
  let course = null;      // the one being flown, with { got } on its stars
  let x = 0;              // how far along it he is
  let world = 0;          // how far everything has slid by, in units
  let hold = false;
  let got = 0, bumps = 0, unsaid = 0; // stars and bumps of this flight; stars not reported yet
  let safe = 0, ouch = 0, tilt = 0, endAge = 0, clean = false, run = 0;
  let mole = 0, moleY = null; // his arms' own time; where he stands
  let count = G.have;     // the stars on the sign
  let lastNo = -10;
  const opened = performance.now();

  function layout() {
    const root = g.root.getBoundingClientRect();
    const head = g.head.getBoundingClientRect();
    const seq = g.root.querySelector('.mg-seq');
    L.w = Math.min(g.w, PAGE_MAX);
    L.left = (g.w - L.w) / 2;
    L.cx = g.w / 2;
    L.signW = Math.min(L.w - 2 * 58, 330);
    L.signH = (L.signW * SIGN_ART.sign[3]) / SIGN_ART.sign[2];
    L.signY = head.top - root.top + Math.max(6, (head.height - L.signH) / 2) + L.signH / 2;
    L.top = Math.max(L.signY + L.signH / 2 + 18, seq ? seq.getBoundingClientRect().bottom - root.top : 0) + 6;
    L.foot = g.foot.getBoundingClientRect().top - root.top;
    L.hillsH = Math.min(g.h * 0.2, 170);
    L.floor = g.h - L.hillsH * 0.5;
    L.u = (L.floor - L.top) / 100;
    L.px = L.left + Math.max(L.w * AHEAD, SIZE.piglet * L.u * 0.5);
  }
  g.onResize = layout;
  const yOf = (y) => L.top + y * L.u;
  const xOf = (at) => L.px + (at - x) * L.u;

  const paintChip = (c, cx, cy, s) => {
    const go = () => { const b = AT.fly; const w = s * 1.15; c.drawImage(pics.sheet, b[0] + b[2] * 0.42, b[1], b[2] * 0.48, b[3] * 0.62, cx - w / 2, cy - w * 0.42, w, (w * b[3] * 0.62) / (b[2] * 0.48)); };
    if (pics.sheet.complete && pics.sheet.naturalWidth) go(); else pics.sheet.addEventListener('load', go, { once: true });
  };
  function note() {
    const n = G.flightsPerWin[0];
    g.note(G.over ? 'What a flight. Bravo!' : G.flights < 1 ? `Win a level for ${n === 1 ? 'a flight' : `${n} flights`} or more.` : 'Hold to rise. Let go to sink.');
  }
  function refresh() {
    v = api.view();
    if (!v || !v.game) { g.close(); return false; }
    G = v.game;
    count = G.have;
    g.chip(String(G.flights), paintChip);
    note();
    if (!G.flights && g.show) g.nudgeNext();
    return true;
  }
  g.buttons([{ text: 'Play a level', cls: 'primary', onClick: () => { g.close(); api.play(); } }]);
  g.chip(String(G.flights), paintChip);
  note();
  layout();
  window.dispatchEvent(new Event('resize')); // (the painted style makes the canvas taller)

  // While he flies the button is out of the way (a thumb is on the glass).
  const footer = (on) => { g.foot.style.transition = 'opacity .25s'; g.foot.style.opacity = on ? '1' : '0'; g.foot.classList.toggle('mg-foot-off', !on); };

  function takeOff() {
    const out = api.act({ fly: true });
    if (!out || !out.ok) { refresh(); return; }
    course = { ...out.course, stars: out.course.stars.map((s) => ({ ...s })) };
    G.flights = out.flights;
    g.chip(String(G.flights), paintChip);
    x = 0; got = 0; bumps = 0; unsaid = 0; safe = 0; ouch = 0; run = 0; clean = false;
    p.y = READY_Y; p.vy = 0;
    mode = 'fly';
    footer(false);
    g.stay();
    burst(fx, L.px, yOf(p.y), { n: 16, colors: ['#fff', '#d8f0ff'], speed: 200, size: 6, gravity: 40, life: 0.6 });
    api.changed();
  }
  function report() { if (unsaid) { api.act({ stars: unsaid }); unsaid = 0; } }

  // The flight is over: to the end, or after the last bump.
  async function land(there, closing = false) {
    report();
    clean = there && bumps === 0;
    const out = api.act({ land: true, clean });
    mode = 'end'; endAge = 0; hold = false;
    if (closing || !out || !out.ok) return;
    const total = out.got + out.bonus;
    if (there) burst(fx, L.cx, yOf(45), { n: 60, colors: CONFETTI, speed: 430, size: 7, kind: 'star', life: 1.4 });
    if (out.bonus) { await pause(900); if (g.closed) return; count += out.bonus; words.push({ text: `No bumps! +${out.bonus}`, x: L.cx, y: yOf(18), age: 0, size: 30, color: LOOK.gold, stroke: PAINT.dark, life: 1.5 }); }
    await pause(there ? 1500 : 1300);
    if (g.closed) return;
    for (const q of out.done) {
      await g.prize(q.reward, `Prize ${q.step + 1}!`, `${num(total)} star${total === 1 ? '' : 's'} on this flight.`);
      if (g.closed) return;
    }
    if (out.allDone) { await g.prize(out.grand, 'Grand prize!', 'The best flying pig in show business.'); if (g.closed) return; }
    api.changed();
    if (!refresh()) return;
    mode = 'ready'; course = null; p.y = READY_Y; p.vy = 0; tilt = 0;
    footer(true);
  }

  g.onDrag = {
    start() {
      if (mode === 'fly') { hold = true; return; }
      if (mode !== 'ready' || G.over || !pics.ok() || performance.now() - opened < 400) return; // (a tap meant for the screen before)
      if (G.flights < 1) {
        if (g.t - lastNo > 1.2) { g.toast('No flights left. Win a level for more!'); lastNo = g.t; }
        g.chip(String(G.flights), paintChip);
        return;
      }
      hold = true;
      takeOff();
    },
    end() { hold = false; },
    cancel() { hold = false; },
  };

  function flyOn(dt) {
    // (small steps, so that nothing is jumped over when the phone stutters)
    for (let left = dt; left > 1e-6; left -= 1 / 60) {
      const s = Math.min(left, 1 / 60);
      move(p, hold, s, G.fly);
      x += course.speed * s; world += course.speed * s;
      safe = Math.max(0, safe - s);
      for (const q of course.stars) {
        if (q.got || Math.abs(q.x - x) > 20 || Math.hypot(q.x - x, q.y - p.y) >= G.size.star) continue;
        q.got = true; got++; unsaid++; run++;
        const sx = xOf(q.x), sy = yOf(q.y);
        caught.push({ x: sx, y: sy, age: 0 });
        burst(fx, sx, sy, { n: 9, colors: ['#fff', '#ffe070', '#ffc21a'], speed: 170, size: 5, kind: 'star', gravity: 120, life: 0.55 });
        if (run % 10 === 0) words.push({ text: `${CHEERS[(run / 10 - 1) % CHEERS.length]}`, x: L.px + 20, y: yOf(p.y) - 50, age: 0, size: 30, color: LOOK.gold, stroke: PAINT.dark });
        if (unsaid >= 5) report();
      }
      if (!safe) {
        for (const f of course.foes) {
          const at = foeAt(f, x);
          if (Math.hypot(at.x - x, at.y - p.y) >= G.size[f.kind]) continue;
          bumps++; safe = SAFE; ouch = OUCH; run = 0;
          f.hit = 1;
          p.vy = (p.y < at.y ? -1 : 1) * G.fly.fastest * 0.6;
          words.push({ text: OUCHES[(bumps - 1) % OUCHES.length], x: L.px + 30, y: yOf(p.y) - 46, age: 0, size: 34, color: '#fff', stroke: PAINT.dark });
          burst(fx, xOf(lerp(x, at.x, 0.5)), yOf(lerp(p.y, at.y, 0.5)), { n: 16, colors: ['#fff', '#ffe0a0', '#ffd23a'], speed: 240, size: 6, kind: 'star', life: 0.6 });
          break;
        }
      }
      if (bumps >= G.bumps) { land(false); return; }
      if (x >= course.length) { land(true); return; }
    }
  }

  // ---- drawing ----
  // A picture placed as its whole painted frame: middle, middle, width.
  function whole(ctx, n, cx, cy, w, turn = 0, sx = 1, sy = 1) {
    const [ax, ay, aw, ah, ox, oy, keep, fw, fh] = AT[n];
    const k = w / fw;
    ctx.save();
    ctx.translate(cx, cy); if (turn) ctx.rotate(turn); if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);
    ctx.drawImage(pics.sheet, ax, ay, aw, ah, -w / 2 + ox * k, (-fh * k) / 2 + oy * k, (aw / keep) * k, (ah / keep) * k);
    ctx.restore();
  }
  function rope(ctx, x0, y0, x1, y1, wide = 3) {
    ctx.lineCap = 'round';
    for (const [w, c] of [[wide + 1.6, LOOK.rope[0]], [wide * 0.62, LOOK.rope[1]]]) {
      ctx.strokeStyle = c; ctx.lineWidth = w;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    }
  }
  // A picture that joins left to right, slid along.
  function strip(ctx, img, y, h, slid) {
    const w = (h * img.naturalWidth) / img.naturalHeight;
    for (let at = -((slid % w) + w) % w; at < g.w; at += w) ctx.drawImage(img, at, y, w + 0.7, h);
  }

  function scenery(ctx) {
    strip(ctx, pics.bg, 0, Math.max(g.h, g.w), world * L.u * 0.08);
    const u = L.u;
    // the sun and the clouds: wood on strings, far away
    const far = (n, every, at, y, w, slow) => {
      const wide = Math.max(g.w + w * 2, every * u);
      const sx = ((((at * u - world * u * slow) % wide) + wide) % wide) - w;
      const h = (w * AT[n][8]) / AT[n][7];
      ctx.save(); ctx.globalAlpha = 0.55;
      for (const k of [-0.2, 0.2]) rope(ctx, sx + w * k, 0, sx + w * k, y - h * 0.2, 1);
      ctx.restore();
      whole(ctx, n, sx, y, w);
    };
    far('sun', 170, 86, yOf(16), 25 * u, 0.1);
    far('cloud', 150, 22, yOf(12), 27 * u, 0.2);
    far('cloud', 150, 95, yOf(38), 21 * u, 0.26);
    far('cloud', 150, 140, yOf(24), 33 * u, 0.32);
  }

  function piglet(ctx, dt, t) {
    const wait = mode === 'ready', w = SIZE.piglet * L.u;
    let y = p.y, pose = 'fly', turn = 0, size = w, sx = 1, cx = L.px;
    if (wait) y = READY_Y + Math.sin(t * 1.8) * 2.2;
    else if (mode === 'fly') {
      if (ouch > 0) { ouch -= dt; pose = 'bump'; turn = Math.sin((ouch / OUCH) * TAU) * 0.35; }
      else pose = p.vy < -13 ? 'up' : p.vy > 17 ? 'down' : 'fly';
      tilt += ((p.vy / G.fly.fastest) * 0.16 - tilt) * Math.min(1, dt * 10);
      turn += tilt;
    } else { // the end: a bow in the middle of the stage, or hauled up and off
      const k = clamp01(endAge / 0.6);
      if (endAge > 0 && x >= (course ? course.length : 0)) {
        pose = k > 0.35 ? 'cheer' : 'fly';
        cx = lerp(L.px, L.cx, ease.inOut(k)); y = lerp(p.y, 47, ease.inOut(k)) + Math.sin(endAge * 5) * 2;
        size = pose === 'cheer' ? SIZE.cheer * L.u * ease.outBack(clamp01((k - 0.35) / 0.65)) : w;
      } else { pose = 'bump'; y = p.y - ease.in(clamp01((endAge - 0.5) / 0.8)) * 130; turn = Math.sin(endAge * 9) * 0.2; }
    }
    if (G.over && wait) { pose = 'cheer'; size = SIZE.cheer * L.u; cx = L.cx; }
    const py = yOf(y);
    if (pose === 'cheer' && size > 8) rays(ctx, cx, py, size * 0.95, t, 'rgba(255,250,200,.4)', 14);
    for (const k of PULLEY) rope(ctx, cx + (k - 0.5) * w, -4, cx + (k - 0.5) * w * 0.9, py, Math.max(2, 0.5 * L.u));
    if (safe > 0 && ouch <= 0 && mode === 'fly' && Math.floor(t * 9) % 2) ctx.globalAlpha = 0.55; // (nothing can hit him now)
    if (size > 1) whole(ctx, pose, cx, py, size, turn, sx);
    ctx.globalAlpha = 1;
  }

  // The mole on the rope: he hauls while the piglet rises.
  function haul(ctx, dt) {
    const h = Math.min(g.h * 0.3, 235), busy = mode === 'fly';
    mole += dt * (busy ? (hold ? 3.4 : 0.9) : 0.7);
    const n = mole % 1 > 0.5 ? 'mole-2' : 'mole-1';
    const cx = L.left + L.w * 0.14, stand = busy ? g.h - 2 : Math.min(g.h - 2, L.foot + 2);
    moleY = moleY === null ? stand : moleY + (stand - moleY) * Math.min(1, dt * 7);
    const by = moleY;
    const b = AT[n], k = h / b[8], w = b[7] * k;
    const top = by - h + b[5] * k + 3;
    const rx = cx - w / 2 + (b[4] + (n === 'mole-1' ? 0.44 : 0.535) * (b[2] / b[6])) * k;
    rope(ctx, rx + (n === 'mole-1' ? 3 : 26), -4, rx, top, 2);
    ctx.fillStyle = 'rgba(10,60,10,.25)';
    ctx.beginPath(); ctx.ellipse(cx, by - 3, h * 0.2, 6, 0, 0, TAU); ctx.fill();
    whole(ctx, n, cx, by - h / 2, w);
  }

  function things(ctx, dt, t) {
    if (!course) return;
    const u = L.u, right = g.w + 20 * u;
    for (const s of course.stars) {
      const sx = xOf(s.x);
      if (s.got || sx < -10 * u || sx > right) continue;
      whole(ctx, 'star', sx, yOf(s.y) + Math.sin(t * 3 + s.x) * u * 0.7, SIZE.star * u, Math.sin(t * 2.2 + s.x * 0.2) * 0.16);
    }
    for (const f of course.foes) {
      const at = foeAt(f, x), fx0 = xOf(at.x), fy = yOf(at.y);
      if (fx0 < -20 * u || fx0 > right) continue;
      if (f.hit > 0) f.hit = Math.max(0, f.hit - dt);
      const shake = f.hit ? Math.sin(f.hit * 30) * 0.2 * f.hit : 0;
      if (f.kind === 'bag') { // hanging on its own rope, swinging a little
        const h = SIZE.bag * u, w = (h * AT.sandbag[7]) / AT.sandbag[8], a = Math.sin(t * 1.6 + f.sway) * 0.03 + shake;
        rope(ctx, fx0, -4, fx0 + Math.sin(a) * h * 0.5, fy - h * 0.58, Math.max(1.6, 0.4 * u));
        whole(ctx, 'sandbag', fx0, fy - h * 0.13, w, a);
      } else { // a wooden bird on two strings, flapping stiffly
        const w = SIZE.bird * u;
        ctx.save(); ctx.globalAlpha = 0.6; rope(ctx, fx0, -4, fx0, fy, 1); ctx.restore();
        whole(ctx, 'bird', fx0, fy, w, Math.sin(t * 7 + f.sway) * 0.09 + shake, 1, 1 + Math.sin(t * 7 + f.sway) * 0.12);
      }
    }
  }

  // Stars that were caught fly up to the sign.
  function flying(ctx, dt) {
    for (let i = caught.length - 1; i >= 0; i--) {
      const c = caught[i];
      c.age += dt;
      const k = clamp01(c.age / 0.5), e = ease.in(k);
      whole(ctx, 'star', lerp(c.x, L.cx, e), lerp(c.y, L.signY + 10, e), lerp(SIZE.star * L.u, 18, k), k * 4);
      if (k >= 1) { caught.splice(i, 1); count++; }
    }
  }

  function heart(ctx, hx, hy, s, on) {
    ctx.save(); ctx.translate(hx, hy); ctx.scale(s / 40, s / 40);
    ctx.beginPath(); ctx.moveTo(0, 17); ctx.bezierCurveTo(-26, -2, -17, -20, -7, -17); ctx.quadraticCurveTo(-1, -15, 0, -9); ctx.quadraticCurveTo(1, -15, 7, -17); ctx.bezierCurveTo(17, -20, 26, -2, 0, 17);
    const f = ctx.createLinearGradient(0, -18, 0, 18); f.addColorStop(0, LOOK.heart[0]); f.addColorStop(1, LOOK.heart[1]);
    ctx.fillStyle = on ? f : LOOK.gone; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3.4; ctx.lineJoin = 'round';
    ctx.stroke(); ctx.fill();
    ctx.restore();
  }

  function board(ctx, t) {
    if (!sign.ok()) return;
    const b = signBox(SIGN_ART, L.cx, L.signY, L.signW), under = L.signY + L.signH / 2;
    signPiece(ctx, 'sign', L.cx, L.signY, L.signW);
    fitText(ctx, v.title, L.cx, b.y + b.h * 0.27, b.h * 0.36, b.w - 10, PAINT.words);
    signBar(ctx, b.x + 2, b.y + b.h * 0.52, b.w - 4, b.h * 0.42, G.over ? 1 : count / G.need, G.over ? 'All done!' : `${num(count)} of ${num(G.need)} stars`);
    const seq = g.root.querySelector('.mg-seq');
    if (mode === 'ready') { if (v.endsAt && !seq) clockText(ctx, v.endsAt, L.cx, under + 10, 14); }
    else if (course) { // how far along he is, and the bumps he can still take
      const w = Math.min(L.w * 0.5, 210), x0 = L.cx - w / 2 - 26, y0 = (seq ? L.top : under) + 14;
      ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.beginPath(); ctx.roundRect(x0, y0 - 4, w, 8, 4); ctx.fill();
      ctx.fillStyle = '#ff7ab0'; ctx.beginPath(); ctx.roundRect(x0, y0 - 4, Math.max(8, w * clamp01(x / course.length)), 8, 4); ctx.fill();
      const px = x0 + w * clamp01(x / course.length), a = AT.fly, s = 30;
      ctx.drawImage(pics.sheet, a[0] + a[2] * 0.42, a[1], a[2] * 0.48, a[3] * 0.62, px - s / 2, y0 - s * 0.5, s, (s * a[3] * 0.62) / (a[2] * 0.48));
      for (let i = 0; i < G.bumps; i++) heart(ctx, x0 + w + 26 + i * 22, y0, 20 * (i >= G.bumps - bumps && ouch > 0 ? 1.2 : 1), i < G.bumps - bumps);
    }
    if (mode !== 'ready') return;
    if (G.over) return;
    if (G.reward) {
      const y = L.foot - 26;
      fitText(ctx, `Prize ${G.step + 1} of ${G.stepCount}`, L.left + L.w * 0.66, y - 32, 20, L.w * 0.5, '#fff', PAINT.dark);
      prizeTag(ctx, G.reward, L.left + L.w * 0.66, y, 22, false, 3, L.left + L.w - 10);
    }
    if (G.flights > 0) {
      const k = 1 + 0.05 * Math.sin(t * 5);
      fitText(ctx, 'Hold to fly!', L.cx, yOf(READY_Y) + SIZE.piglet * L.u * 0.62, 38 * Math.max(0.75, Math.min(1, L.u / 5)) * k, L.w - 40, LOOK.gold, PAINT.dark);
    } else {
      const w = Math.min(L.w - 60, 300), y = yOf(READY_Y) + SIZE.piglet * L.u * 0.45;
      plaque(ctx, L.cx - w / 2, y, w, 74, 20);
      fitText(ctx, 'No flights left!', L.cx, y + 25, 28, w - 24, PAINT.cream, PAINT.dark);
      fitText(ctx, 'Win a level to fly again', L.cx, y + 53, 19, w - 24, LOOK.gold, PAINT.dark);
    }
  }

  g.draw = (ctx, dt, t) => {
    ctx.fillStyle = LOOK.behind;
    ctx.fillRect(0, 0, g.w, g.h);
    if (!pics.ok()) return;
    if (mode === 'fly') flyOn(dt);
    else { world += dt * 7; if (mode === 'end') { endAge += dt; if (course && x < course.length) x += dt * 6; } }
    scenery(ctx);
    strip(ctx, pics.hills, g.h - L.hillsH, L.hillsH, world * L.u);
    const show = mode === 'end' || G.over; // (the light behind the piglet stays behind the mole)
    if (!show) haul(ctx, dt);
    things(ctx, dt, t);
    piglet(ctx, dt, t);
    if (show) haul(ctx, dt);
    if (mode === 'end' && endAge > 0.3) {
      const k = ease.outBack(clamp01((endAge - 0.3) / 0.4));
      fitText(ctx, `${num(got)} star${got === 1 ? '' : 's'}!`, L.cx, yOf(82), 50 * k * Math.max(0.7, Math.min(1, L.u / 5)), L.w - 40, LOOK.gold, PAINT.dark);
    }
    flying(ctx, dt);
    board(ctx, t);
    sparks(ctx, fx, dt);
    floaters(ctx, words, dt);
  };
  // (for the test page)
  g.pilot = () => ({ mode, x, y: p.y, vy: p.vy, course, got, bumps, press: (on) => { hold = on; } });
  return g;
}
