// ENCORE: fifty levels won and the chest opens (rules in meta/events/chest.js).
// Three painted scenes take turns, one for each chest: two kittens with a lamp
// and a polishing cloth, a bunny and a fox throwing roses, and the lion with
// the key beside the white cat. Every level won since the last look is a heart,
// a rose or a jewel thrown at the chest; they pile up around it. The fiftieth
// opens it. Pictures: tools/art/pack_encore.py.
import {
  openGame, panel, bigText, burst, sparks, floaters, rays, clamp01, lerp, TAU,
} from './kit.js';
import { num, clockText, counter, footer, bar, prizeTag } from './showkit.js';
import { PAINT, loadPics, pieces, signBox, fitText } from './painted.js';
import { BALLOON_ART as SIGN_ART } from '../../art/balloon.js'; // (the carved sign is on that sheet)
import { ENCORE } from '../../art/encore.js';

// ---- Look (tunable) ----
const LOOK = {
  behind: '#f3d9c0',                    // before the picture is here
  words: PAINT.words, quiet: '#94694a', edge: 'rgba(0,0,0,0)',
  card: ['#fffdf6', '#fdf1da'], fill: ['#ffe066', '#f09a10'], rim: '#d9a441',
  medal: ['#fff8e6', '#f3dcb0'], medalOn: ['#ffe58a', '#f0a51c'],
};
// Each scene, in the measure of its painting (1080 x 2340, back to front):
//   chest, who    middle across, bottom, height of its whole picture
//   pile          what was thrown lies here: middle down, how deep, how wide each way
//   top, bottom   the part that has to fit between the count and the button
//   gift          what is thrown
const SCENES = [
  { name: 'spotlight', gift: 'heart', chest: [540, 1800, 960], who: [['kitten-lamp', 165, 1850, 660], ['kitten-polish', 912, 1850, 660]],
    pile: [1822, 40, 330], top: 800, bottom: 1900, lamp: true,
    colors: ['#ff5a78', '#ffd0d8', '#ffe070'] },
  { name: 'roses', gift: 'rose', chest: [540, 1175, 760], who: [['bunny', 235, 1970, 800], ['fox', 805, 1985, 800]],
    pile: [1176, 34, 430], top: 400, bottom: 2010, petals: true,
    colors: ['#ff3a50', '#ffb0bc', '#ffe070'] },
  { name: 'royal', gift: 'jewel', chest: [540, 1690, 840], who: [['lion', 172, 1790, 760], ['whitecat', 912, 1790, 730]],
    pile: [1722, 34, 330], top: 820, bottom: 1935,
    colors: ['#b06bff', '#6fe0b0', '#ffe070'] },
];
const FRAME = [1000, 1200];  // the painted picture of a chest or an animal
const PAGE_MAX = 480;        // the scene is never wider than this
const FLY = 0.75;            // seconds a gift is in the air
const MOST = 14;             // no more gifts than this in one go
const OPEN = 0.45;           // seconds for the chest to jump open

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const art = {};
let sign = null;
function loadArt(name) {
  if (!art[name]) art[name] = loadPics({ bg: `encore-bg-${name}`, sheet: `encore-${name}` });
  if (!sign) sign = loadPics({ sheet: 'balloon' });
  return art[name];
}
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

export function openEncore(api) {
  let v = api.view();
  if (!v || !v.game) return null;
  const need = v.game.need, total = v.game.count;
  // What was seen at the last look, kept on this phone: the wins, and how many
  // chests came before this run (so the scenes go on taking turns).
  const noteKey = 'pp-encore-seen';
  let note = null;
  try { note = JSON.parse(localStorage.getItem(noteKey) || 'null'); } catch { /* none */ }
  if (note && note.run !== v.endsAt) note = { run: v.endsAt, total: 0, turn: (note.turn || 0) + Math.floor((note.total || 0) / need) + 1 };
  const then = note ? Math.min(note.total || 0, total) : total;
  const gained = total - then;
  const S = SCENES[(((note && note.turn) || 0) + Math.floor(then / need)) % SCENES.length];
  const opens = Math.floor(total / need) > Math.floor(then / need);
  try { localStorage.setItem(noteKey, JSON.stringify({ run: v.endsAt, total, turn: (note && note.turn) || 0 })); } catch { /* fine */ }

  const AT = ENCORE[S.name];
  const pics = loadArt(S.name);
  const signPiece = pieces(sign, SIGN_ART);
  const g = openGame({ title: v.title, top: LOOK.behind, bottom: LOOK.behind, onClose: () => api.changed() });
  g.root.classList.add('mg-painted', ...(S.lamp ? [] : ['mg-pale'])); // (cream words on the dark stage)
  // the picture fills the screen (ui/games/games.css)
  const still = reduced();
  const fx = [], words = [], gifts = [], petals = [];
  const L = {};
  const wins = counter(then % need);
  let shown = then % need;          // wins on screen, in whole numbers
  let cheer = 0, bump = 0, thud = 0; // seconds of cheering left; the count jumps; the chest is hit
  let openAt = -1;                  // seconds since the chest opened (-1 = closed)
  let shake = 0;

  footer(g, api);
  g.note(`A chest for every ${num(need)} levels you win.`);

  function layout() {
    const root = g.root.getBoundingClientRect();
    const head = g.head.getBoundingClientRect();
    const seq = g.root.querySelector('.mg-seq');
    L.cx = g.w / 2;
    L.signW = Math.min(g.w - 2 * 58, 330);
    L.signH = (L.signW * SIGN_ART.sign[3]) / SIGN_ART.sign[2];
    L.signY = head.top - root.top + Math.max(6, (head.height - L.signH) / 2) + L.signH / 2;
    L.goal = Math.max(L.signY + L.signH / 2 + 22, seq ? seq.getBoundingClientRect().bottom - root.top : 0) + 4;
    L.goalH = 72;
    L.goalW = Math.min(g.w - 24, 400);
    L.foot = g.foot.getBoundingClientRect().top - root.top;
    const from = L.goal + L.goalH + 4, to = L.foot - 2;
    L.u = Math.min(g.w, PAGE_MAX) / 1080;
    L.vs = Math.min(1, (to - from) / ((S.bottom - S.top) * L.u)); // squeezed on a short phone
    L.y = (py) => to - (S.bottom - py) * L.u * L.vs;
    L.x = (px) => L.cx + (px - 540) * L.u;
    L.k = L.u * L.vs;
    const [cx, cy, ch] = S.chest;
    L.chest = { x: L.x(cx), y: L.y(cy), h: ch * L.k, w: (ch * L.k * FRAME[0]) / FRAME[1] };
    L.lock = { x: L.chest.x, y: L.chest.y - L.chest.h * 0.33 };
  }
  g.onResize = layout;
  layout();

  // ---- the gifts ----
  function throwGift(n, per, count, resolve) {
    const [, px, py, ph] = S.who[n % S.who.length];
    gifts.push({
      x: L.x(px), y: L.y(py) - ph * L.k * 0.6, tx: L.lock.x + (Math.random() - 0.5) * L.chest.w * 0.4, ty: L.lock.y + (Math.random() - 0.5) * L.chest.h * 0.14,
      age: -n * 0.15, spin: (n % 2 ? -1 : 1) * (4 + Math.random() * 3), per, last: n === count - 1, resolve,
    });
  }
  function giftLands(o) {
    wins.to = Math.min(need, wins.to + o.per);
    shown = Math.round(wins.to);
    bump = 1; thud = 1;
    cheer = Math.max(cheer, 0.7);
    burst(fx, o.tx, o.ty, { n: 9, colors: S.colors, speed: 170, size: 4, kind: 'star', life: 0.6 });
    if (o.last) o.resolve();
  }
  function throwAll(wanted) {
    const n = Math.min(MOST, wanted);
    if (n <= 0) return Promise.resolve();
    words.push({ text: `+${num(wanted)} win${wanted === 1 ? '' : 's'}`, x: L.cx, y: L.goal + L.goalH + 34, age: -0.2, size: 30, color: '#fff', stroke: PAINT.dark, life: 1.6 });
    // (a phone that falls asleep stops the drawing: never wait for ever)
    return Promise.race([
      new Promise((done) => { for (let i = 0; i < n; i++) throwGift(i, wanted / n, n, done); }),
      pause((n * 0.15 + FLY + 2) * 1000),
    ]);
  }
  function dropPetals(n) {
    if (!S.petals || still) return;
    for (let i = 0; i < n; i++) petals.push({ x: Math.random() * g.w, y: -20 - Math.random() * g.h * 0.5, vy: 60 + Math.random() * 70, a: Math.random() * TAU, s: 12 + Math.random() * 14 });
  }

  async function intro() {
    await pause(300);
    if (g.closed) return;
    if (!gained) { g.showDone(); return; }
    for (let k = 0; k < 60 && !pics.ok() && !g.closed; k++) await pause(50);
    if (g.closed) return;
    await g.waitTap(L.lock.x, L.lock.y, 'Tap to throw!');
    if (g.closed) return;
    await throwAll(opens ? need - (then % need) : gained);
    if (g.closed) return;
    gifts.length = 0;
    if (!opens) {
      wins.to = total % need; shown = wins.to;
      await pause(900);
      if (!g.closed) g.showDone();
      return;
    }
    wins.v = wins.to = shown = need;
    shake = 1;
    await pause(still ? 200 : 850);
    if (g.closed) return;
    shake = 0; openAt = 0; cheer = 6;
    dropPetals(40);
    burst(fx, L.lock.x, L.lock.y - L.chest.h * 0.2, { n: 70, colors: ['#ffe070', '#fff', ...S.colors], speed: 460, size: 7, kind: 'star', life: 1.4 });
    words.push({ text: 'Encore!', x: L.cx, y: L.goal + L.goalH + 46, age: 0, size: 44, color: '#fff', stroke: PAINT.dark, life: 1.8 });
    await pause(1900);
    if (g.closed) return;
    await g.prize(v.game.reward, 'Encore!', `${num(need)} levels won. Bravo!`);
    if (g.closed) return;
    openAt = -1;                    // the next chest begins with what is left over
    wins.v = wins.to = shown = total % need;
    g.showDone();
  }

  g.onTap = (x, y) => {
    burst(fx, x, y, { n: 8, colors: ['#fff', '#ffe070'], speed: 120, size: 3, gravity: 0, life: 0.4 });
    for (const [, px, py, ph] of S.who) {
      if (Math.abs(x - L.x(px)) < ph * L.k * 0.32 && y < L.y(py) && y > L.y(py) - ph * L.k * 0.95) { cheer = 1.6; dropPetals(8); return; }
    }
    if ((y > L.goal && y < L.goal + L.goalH) || (Math.abs(x - L.chest.x) < L.chest.w / 2 && y < L.chest.y && y > L.chest.y - L.chest.h * 0.7)) {
      if (openAt < 0) thud = 1;
      const left = need - shown;
      g.toast(left > 0 ? `Win ${num(left)} more level${left === 1 ? '' : 's'} to open the chest.` : 'It is open!', 2200);
    }
  };
  intro();

  // ---- drawing ----
  // A picture placed as its whole painted frame: middle across, bottom, height.
  function whole(ctx, n, cx, by, h) {
    const [ax, ay, aw, ah, ox, oy, keep] = AT[n];
    const k = h / FRAME[1];
    ctx.drawImage(pics.sheet, ax, ay, aw, ah, cx - (FRAME[0] * k) / 2 + ox * k, by - h + oy * k, (aw / keep) * k, (ah / keep) * k);
  }
  function backdrop(ctx) {
    const { naturalWidth: w, naturalHeight: h } = pics.bg;
    const k = Math.max(g.w / w, g.h / h);
    // its floor where the chest stands
    const y = Math.min(0, Math.max(g.h - h * k, L.chest.y - (S.chest[1] / 2340) * h * k));
    ctx.drawImage(pics.bg, (g.w - w * k) / 2, y, w * k, h * k);
  }
  // A heart, a rose or a jewel, s tall.
  function gift(ctx, x, y, s, turn, n = 0) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(turn);
    if (S.gift === 'rose') {
      const [ax, ay, aw, ah] = AT.rose;
      ctx.drawImage(pics.sheet, ax, ay, aw, ah, (-s * aw) / ah / 2, -s / 2, (s * aw) / ah, s);
    } else {
      ctx.scale(s / 40, s / 40);
      const jewel = S.gift === 'jewel';
      const c = jewel ? [['#e0a8ff', '#8a2be0', '#5a1296'], ['#9dffd0', '#19b878', '#0a6a44'], ['#a8dcff', '#2b8ae8', '#12509a']][n % 3] : ['#ff9aa8', '#f0304e', '#a01030'];
      const f = ctx.createLinearGradient(0, -18, 0, 18);
      f.addColorStop(0, c[0]); f.addColorStop(0.55, c[1]); f.addColorStop(1, c[2]);
      ctx.fillStyle = f; ctx.strokeStyle = '#ffd873'; ctx.lineWidth = 3; ctx.lineJoin = 'round';
      ctx.beginPath();
      if (jewel) { ctx.moveTo(-10, -16); ctx.lineTo(10, -16); ctx.lineTo(18, -5); ctx.lineTo(0, 18); ctx.lineTo(-18, -5); ctx.closePath(); }
      else { ctx.moveTo(0, 17); ctx.bezierCurveTo(-26, -2, -17, -20, -7, -17); ctx.quadraticCurveTo(-1, -15, 0, -9); ctx.quadraticCurveTo(1, -15, 7, -17); ctx.bezierCurveTo(17, -20, 26, -2, 0, 17); }
      ctx.fill(); ctx.stroke();
      if (jewel) { ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(-18, -5); ctx.lineTo(18, -5); ctx.moveTo(-6, -5); ctx.lineTo(0, 18); ctx.lineTo(6, -5); ctx.stroke(); }
      ctx.fillStyle = 'rgba(255,255,255,.75)';
      ctx.beginPath(); ctx.ellipse(-8, -10, 4.4, 2.6, -0.6, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
  // What was thrown so far lies tossed around the chest, one for every two wins
  // (always the same places: each takes the emptiest of a few).
  let roll = 7;
  const any = () => { roll = (roll * 16807) % 2147483647; return roll / 2147483647; };
  const heap = [];
  for (let i = 0; i < need / 2; i++) {
    let best = null;
    for (let k = 0; k < 8; k++) {
      const c = { x: any() * 2 - 1, y: any() - 0.5, r: (any() - 0.5) * (S.gift === 'rose' ? 5 : 1.4), n: i };
      c.far = Math.min(9, ...heap.map((o) => Math.hypot(o.x - c.x, (o.y - c.y) * 0.25)));
      if (!best || c.far > best.far) best = c;
    }
    heap.push(best);
  }
  heap.sort((a, b) => a.y - b.y);
  function pile(ctx) {
    const [py, deep, wide] = S.pile;
    const s = (S.gift === 'rose' ? 84 : 60) * L.k;
    const count = openAt >= 0 ? need : shown;
    for (const o of heap) if (o.n * 2 < count) gift(ctx, L.cx + o.x * wide * L.u, L.y(py + o.y * 2 * deep) - s * 0.2, s, o.r, o.n);
  }

  function chest(ctx, dt, t) {
    const c = L.chest;
    thud = Math.max(0, thud - dt * 5);
    if (openAt >= 0) {
      openAt += dt;
      const glow = clamp01(openAt / 0.4);
      ctx.save(); ctx.globalAlpha = glow;
      rays(ctx, c.x, c.y - c.h * 0.5, Math.max(g.w, 420) * 0.75, still ? 0 : t, 'rgba(255,238,160,.34)', 14);
      ctx.restore();
    }
    ctx.fillStyle = 'rgba(60,30,10,.25)';
    ctx.beginPath(); ctx.ellipse(c.x, c.y - c.h * 0.02, c.w * 0.4, c.h * 0.035, 0, 0, TAU); ctx.fill();
    ctx.save();
    ctx.translate(c.x, c.y);
    if (!still) {
      if (shake > 0) ctx.rotate(Math.sin(t * 48) * 0.03);
      const jump = openAt >= 0 ? Math.sin(clamp01(openAt / OPEN) * Math.PI) * 0.09 : 0;
      const sq = Math.sin(thud * Math.PI) * 0.035;
      ctx.scale(1 + sq - jump * 0.5, 1 - sq + jump);
    }
    whole(ctx, openAt >= 0 ? 'chest-open' : 'chest-closed', 0, 0, c.h);
    if (openAt >= 0) { // light out of the chest
      const my = -c.h * 0.6, r = c.w * 0.42;
      ctx.globalCompositeOperation = 'lighter';
      ctx.translate(0, my); ctx.scale(1, 0.55);
      const f = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
      f.addColorStop(0, 'rgba(255,225,120,.95)'); f.addColorStop(0.5, 'rgba(255,190,60,.45)'); f.addColorStop(1, 'rgba(255,170,40,0)');
      ctx.fillStyle = f; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
    }
    ctx.restore();
    if (openAt >= 0 && !still && Math.random() < dt * 14) burst(fx, c.x + (Math.random() - 0.5) * c.w * 0.5, c.y - c.h * 0.55, { n: 2, colors: ['#ffe070', '#fff'], speed: 160, size: 5, kind: 'star', life: 0.9 });
  }

  // The kitten's lamp shines on the chest.
  function beam(ctx, t) {
    if (!S.lamp) return;
    const [, px, py, ph] = S.who[0];
    const h = ph * L.k, x = L.x(px) + h * 0.27, y = L.y(py) - h * 0.5, c = L.chest;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = still ? 0.8 : 0.72 + 0.12 * Math.sin(t * 2);
    const spotlight = (cx, cy, r, sy, a) => {
      ctx.save();
      ctx.translate(cx, cy); ctx.scale(1, sy);
      const f = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
      f.addColorStop(0, `rgba(255,232,150,${a})`); f.addColorStop(1, 'rgba(255,220,130,0)');
      ctx.fillStyle = f; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
      ctx.restore();
    };
    spotlight(x, y, h * 0.3, 1, 0.7);
    spotlight(c.x, c.y - c.h * 0.32, c.w * 0.42, 0.8, 0.42);
    ctx.restore();
  }

  function animals(ctx, t) {
    const up = cheer > 0;
    S.who.forEach(([name, px, py, ph], n) => {
      const h = ph * L.k, x = L.x(px), y = L.y(py);
      const hop = still || !up ? 0 : Math.abs(Math.sin(t * 6.5 + n * 0.9)) * h * 0.045;
      ctx.fillStyle = 'rgba(60,30,10,.25)';
      ctx.beginPath(); ctx.ellipse(x, y - h * 0.015, h * 0.24, h * 0.03, 0, 0, TAU); ctx.fill();
      ctx.save();
      ctx.translate(x, y - hop);
      if (!still && !up) ctx.scale(1, 1 + Math.sin(t * 2.2 + n) * 0.009);
      whole(ctx, `${name}-${up ? 'cheer' : 'work'}`, 0, 0, h);
      ctx.restore();
    });
  }

  function flying(ctx, dt) {
    for (let k = gifts.length - 1; k >= 0; k--) {
      const o = gifts[k];
      o.age += dt;
      if (o.age < 0) continue;
      const p = clamp01(o.age / FLY);
      const x = lerp(o.x, o.tx, p), y = lerp(o.y, o.ty, p) - Math.sin(p * Math.PI) * L.chest.h * 0.35;
      gift(ctx, x, y, lerp(S.gift === 'rose' ? 62 : 44, 30, p), still ? 0 : o.spin * p, k);
      if (p >= 1) { gifts.splice(k, 1); giftLands(o); }
    }
    for (let k = petals.length - 1; k >= 0; k--) {
      const o = petals[k];
      o.y += o.vy * dt; o.a += dt * 2;
      if (o.y > g.h + 20) { petals.splice(k, 1); continue; }
      const [ax, ay, aw, ah] = AT.petal;
      ctx.save(); ctx.translate(o.x + Math.sin(o.a) * 18, o.y); ctx.rotate(Math.sin(o.a) * 0.8);
      ctx.drawImage(pics.sheet, ax, ay, aw, ah, -o.s / 2, (-o.s * ah) / aw / 2, o.s, (o.s * ah) / aw);
      ctx.restore();
    }
  }

  // The count, on an ivory card under the sign: five medals on the way.
  function goal(ctx, dt) {
    bump = Math.max(0, bump - dt * 5);
    const w = L.goalW, x = L.cx - w / 2, y = L.goal;
    panel(ctx, x, y, w, L.goalH, 18, LOOK.card);
    const have = wins.step(dt);
    if (pics.ok()) gift(ctx, x + 28, y + 24, 32 * (1 + 0.25 * Math.sin(bump * Math.PI)), S.gift === 'rose' ? 0.35 : 0);
    fitText(ctx, `${num(shown)} of ${num(need)} wins`, x + 50, y + 24, 21, w * 0.36, LOOK.words, LOOK.edge, 'left');
    prizeTag(ctx, v.game.reward, x + w - 12, y + 23, 17, false, 2, x + w - 12);
    const x0 = x + 18, bw = w - 46;
    bar(ctx, x0, y + 47, bw, 12, have / need, LOOK.fill);
    for (let i = 1; i <= 5; i++) {
      const at = (need * i) / 5, on = shown >= at, mx = x0 + (bw * i) / 5, r = i === 5 ? 13 : 10.5, my = y + 53;
      ctx.fillStyle = LOOK.rim; ctx.beginPath(); ctx.arc(mx, my, r + 1.6, 0, TAU); ctx.fill();
      const c = on ? LOOK.medalOn : LOOK.medal;
      const f = ctx.createLinearGradient(0, my - r, 0, my + r);
      f.addColorStop(0, c[0]); f.addColorStop(1, c[1]);
      ctx.fillStyle = f; ctx.beginPath(); ctx.arc(mx, my, r, 0, TAU); ctx.fill();
      if (on && pics.ok()) gift(ctx, mx, my, r * 1.45, 0);
      else bigText(ctx, num(at), mx, my + 0.5, r * 1.15, LOOK.words, LOOK.edge);
    }
  }

  function drawSign(ctx) {
    if (!sign.ok()) return;
    const b = signBox(SIGN_ART, L.cx, L.signY, L.signW);
    signPiece(ctx, 'sign', L.cx, L.signY, L.signW);
    const left = need - shown;
    fitText(ctx, v.title, L.cx, b.y + b.h * 0.27, b.h * 0.36, b.w - 10, PAINT.words);
    fitText(ctx, left > 0 ? `${num(left)} to go` : 'Open!', L.cx, b.y + b.h * 0.71, b.h * 0.46, b.w - 10, PAINT.words);
    if (v.endsAt) clockText(ctx, v.endsAt, L.cx, L.signY + L.signH / 2 + 10, 14);
  }

  g.draw = (ctx, dt, t) => {
    ctx.fillStyle = LOOK.behind;
    ctx.fillRect(0, 0, g.w, g.h);
    cheer = Math.max(0, cheer - dt);
    if (pics.ok()) {
      backdrop(ctx);
      chest(ctx, dt, t);
      beam(ctx, t);
      pile(ctx);
      animals(ctx, t);
      flying(ctx, dt);
    }
    goal(ctx, dt);
    drawSign(ctx);
    sparks(ctx, fx, dt);
    floaters(ctx, words, dt);
  };
  return g;
}
