// FOLLOW THE LIGHT: the mirror game's own play screen (rules and floors:
// meta/events/light.js). A badger works the lamp; tap a mirror to turn it and
// send the light around the stage to every performer who waits for it. The
// light itself is drawn here. Pictures: tools/art/pack_light.py.
import { addPicture } from '../eventicons.js';
import { openGame, burst, sparks, floaters, rays, ease, clamp01, lerp, TAU } from './kit.js';
import { num, clockText, prizeTag } from './showkit.js';
import { PAINT, loadPics, pieces, signBox, fitText, signBar, plaque } from './painted.js';
import { COLS, ROWS, trace, waiting, starsFor } from '../../meta/events/light.js';
import { BALLOON_ART as SIGN_ART } from '../../art/balloon.js'; // (the carved sign is on that sheet)
import { LIGHT as AT } from '../../art/light.js';

// ---- Look (tunable) ----
const LOOK = {
  behind: '#f3c877', gold: '#ffe070',
  floor: ['rgba(255,246,214,.55)', 'rgba(196,112,30,.16)'], groove: 'rgba(130,66,10,.38)', // light and dark cells
  disc: ['#e2465c', '#a3162e'], rim: ['#ffe58a', '#b87a14'],
  star: ['#fff2a0', '#ffb81a'], starEdge: '#8a4a00', gone: 'rgba(60,10,20,.45)',
  // the light: widths in cells, from the glow outside to the middle
  beam: [[0.42, 'rgba(255,170,20,.28)'], [0.28, 'rgba(255,205,40,.6)'], [0.17, '#ffee78'], [0.08, '#ffffff']],
};
const FLOOR_Y = 0.372;     // where the floor starts, down the stage picture
const LENS = [0.86, 0.285]; // the middle of the lamp's glass, in the badger's picture
const PAGE_MAX = 620, CELL_MAX = 92;
const BEAM_SPEED = 17;     // cells a second
const TURN_TIME = 0.24;    // seconds for a mirror to turn
const WHO = { r: 'rabbit', p: 'poodle', f: 'frog' };
const TALL = { r: 1.55, p: 1.2, f: 1.42 }; // how tall their whole pictures are drawn, in cells
const CHEERS = { r: 'Ta-da!', p: 'Twirl!', f: 'La la la!' };
const BRAVO = ['', 'Good show!', 'Great show!', 'Perfect!'];
const IDLE = '.'.repeat(10) + 'r.p.f' + '.'.repeat(5) + 'xx...xx...'; // the cast, while there is no show
const CONFETTI = ['#fff', '#ffe070', '#ff7ab0', '#7ad8ff', '#9af0a0'];

const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const isMirror = (ch) => ch === '/' || ch === '\\';
let pics = null, sign = null;
function loadArt() {
  if (!pics) pics = loadPics({ bg: 'light-bg', sheet: 'light' });
  if (!sign) sign = loadPics({ sheet: 'balloon' });
}

function star(ctx, x, y, r, on, turn = 0) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(turn);
  ctx.beginPath();
  for (let k = 0; k < 10; k++) { const q = k % 2 ? r * 0.5 : r, a = -TAU / 4 + (k * TAU) / 10; ctx.lineTo(Math.cos(a) * q, Math.sin(a) * q); }
  ctx.closePath();
  ctx.lineJoin = 'round';
  if (on) {
    ctx.strokeStyle = LOOK.starEdge; ctx.lineWidth = r * 0.42; ctx.stroke();
    const f = ctx.createLinearGradient(0, -r, 0, r); f.addColorStop(0, LOOK.star[0]); f.addColorStop(1, LOOK.star[1]);
    ctx.fillStyle = f; ctx.strokeStyle = f; ctx.lineWidth = r * 0.16; ctx.stroke(); ctx.fill();
  } else { ctx.fillStyle = LOOK.gone; ctx.strokeStyle = LOOK.gone; ctx.lineWidth = r * 0.16; ctx.stroke(); ctx.fill(); }
  ctx.restore();
}

// Home's badge, when the painted sheet does not have it.
addPicture('light', {
  ids: ['followlight'], types: ['light'], colors: ['#f0a81a', '#a05a00'], badge: ['#ffe9b0', '#f0b84a'],
  paint(ctx) {
    ctx.fillStyle = 'rgba(255,240,140,.9)'; ctx.beginPath(); ctx.moveTo(44, 40); ctx.lineTo(94, 12); ctx.lineTo(94, 76); ctx.fill();
    ctx.fillStyle = '#a86a20'; ctx.beginPath(); ctx.roundRect(14, 28, 36, 30, 8); ctx.fill();
    ctx.fillRect(28, 56, 7, 34);
    ctx.fillStyle = '#fff6c0'; ctx.beginPath(); ctx.ellipse(50, 43, 6, 15, 0, 0, TAU); ctx.fill();
  },
});

// api: { view(), act(action), play(), changed() }
export function openLight(api) {
  loadArt();
  let v = api.view();
  if (!v || !v.game) return null;
  let G = v.game;
  let mode = 'idle';      // 'idle' (no show left, or all done), 'play', 'end' (everybody is lit)
  const g = openGame({ title: v.title, top: LOOK.behind, bottom: LOOK.behind, onClose: () => api.changed() });
  g.root.classList.add('mg-painted', 'mg-pale'); // the picture fills the screen (ui/games/games.css)
  const signPiece = pieces(sign, SIGN_ART);
  const fx = [], words = [], flying = []; // flying: stars on their way to the sign
  const L = {};
  let floor = IDLE, par = 0, turns = 0, shown = 0; // shown: seconds this floor has been up
  let way = null, lit = 0;     // the light's way in cells of length, and how much of it shines
  const turned = new Map();    // mirrors turning now: cell -> age
  const glad = new Map();      // performers in the light: cell -> age
  let count = G.have, wipe = 0, result = null, endAge = 0, tapped = false;

  // ---- where things are ----
  function layout() {
    const root = g.root.getBoundingClientRect(), head = g.head.getBoundingClientRect();
    const seq = g.root.querySelector('.mg-seq');
    L.w = Math.min(g.w, PAGE_MAX);
    L.cx = g.w / 2;
    L.signW = Math.min(L.w - 2 * 58, 330);
    L.signH = (L.signW * SIGN_ART.sign[3]) / SIGN_ART.sign[2];
    L.signY = head.top - root.top + Math.max(6, (head.height - L.signH) / 2) + L.signH / 2;
    const under = Math.max(L.signY + L.signH / 2 + (v.endsAt && !seq ? 26 : 4), seq ? seq.getBoundingClientRect().bottom - root.top + 4 : 0);
    const foot = g.foot.getBoundingClientRect().top - root.top;
    L.barH = 44;
    const room = foot - under - L.barH - 6;
    L.s = Math.min((L.w - 22) / COLS, room / (ROWS + 0.62), CELL_MAX);
    // (spare height goes above and below the floor)
    const spare = Math.max(0, room - L.s * (ROWS + 0.62));
    L.barY = under + spare * 0.3;
    L.x = L.cx - (L.s * COLS) / 2;
    L.y = L.barY + L.barH + 4 + spare * 0.3 + L.s * 0.5;
    L.barW = Math.min(L.w - 20, Math.max(L.s * COLS, 300));
  }
  g.onResize = layout;
  const xOf = (c) => L.x + (c + 0.5) * L.s, yOf = (r) => L.y + (r + 0.5) * L.s;
  const at = (i) => [xOf(i % COLS), yOf(Math.floor(i / COLS))];

  // The light's way as points in cells, and how far along each cell is.
  function walk() {
    const t = trace(floor);
    const pts = [[1.55, 4]], reach = new Map();
    let len = 0;
    const add = (c, r) => { const q = pts[pts.length - 1]; len += Math.hypot(c - q[0], r - q[1]); pts.push([c, r]); };
    for (const i of t.cells) { add(i % COLS, Math.floor(i / COLS)); if (!reach.has(i)) reach.set(i, len); }
    const q = pts[pts.length - 1], far = t.blocked ? 0.62 : 0.56;
    add(lerp(q[0], t.end.c, far), lerp(q[1], t.end.r, far));
    return { pts, len, reach, lit: t.lit };
  }
  // The new way shines from where it leaves the old one.
  function relight() {
    const old = way;
    way = walk();
    if (!old) { lit = 0; return; }
    let same = 0;
    for (let k = 1; k < Math.min(old.pts.length, way.pts.length); k++) {
      const [a, b] = [old.pts[k], way.pts[k]];
      if (a[0] !== b[0] || a[1] !== b[1]) break;
      same += Math.hypot(a[0] - way.pts[k - 1][0], a[1] - way.pts[k - 1][1]);
    }
    lit = Math.min(lit, same);
    for (const i of [...glad.keys()]) if (!way.reach.has(i) || way.reach.get(i) > lit) glad.delete(i);
  }

  // ---- the show ----
  const paintChip = (c, cx, cy, s) => {
    const b = AT['badger-1'], k = (s * 1.12) / (b[2] * 0.5);
    const go = () => c.drawImage(pics.sheet, b[0] + b[2] * 0.52, b[1] + b[3] * 0.05, b[2] * 0.48, b[3] * 0.36, cx - s * 0.54, cy - (b[3] * 0.36 * k) / 2, b[2] * 0.48 * k, b[3] * 0.36 * k); // (the lamp)
    if (pics.sheet.complete && pics.sheet.naturalWidth) go(); else pics.sheet.addEventListener('load', go, { once: true });
  };
  function note() {
    const n = G.showsPerWin[0];
    g.note(G.over ? 'Every star had the light. Bravo!' : mode === 'idle' ? `Win a level for ${n === 1 ? 'a show' : `${n} shows`} or more.` : 'Tap a mirror to turn it.');
  }
  function refresh() {
    v = api.view();
    if (!v || !v.game) { g.close(); return false; }
    G = v.game;
    count = G.have;
    return true;
  }
  // Bring on the next show (or the one that was left).
  function next() {
    if (!G.show && G.shows > 0 && !G.over) { api.act({ open: true }); if (!refresh()) return; }
    turned.clear(); glad.clear();
    way = null; lit = 0; shown = 0; result = null; tapped = false;
    if (G.show) { mode = 'play'; floor = G.show.floor; par = G.show.par; turns = G.show.turns; relight(); }
    else { mode = 'idle'; floor = IDLE; if (g.show) g.nudgeNext(); }
    g.chip(String(G.shows), paintChip);
    note();
  }

  function tap(x, y) {
    if (mode === 'idle' && !G.over) { g.toast('No shows left. Win a level for more!'); return; }
    if (mode !== 'play' || shown < 0.35) return;
    // the nearest mirror to the finger, within a cell
    let best = null, near = L.s * 0.8;
    for (let i = 0; i < floor.length; i++) {
      if (!isMirror(floor[i])) continue;
      const [mx, my] = at(i), q = Math.hypot(mx - x, my - y);
      if (q < near) { near = q; best = i; }
    }
    if (best === null) return;
    const out = api.act({ turn: best });
    if (!out || !out.ok) return;
    g.stay();
    tapped = true;
    floor = out.floor; turns = out.turns;
    turned.set(best, 0);
    relight();
    if (out.solved) { mode = 'end'; result = out; endAge = -1; note(); api.changed(); }
  }
  g.onTap = tap;

  // Everybody is in the light.
  async function bravo() {
    const out = result, y = yOf(1.7);
    burst(fx, L.cx, y, { n: 60, colors: CONFETTI, speed: 430, size: 7, kind: 'star', life: 1.4 });
    await pause(1150);
    if (g.closed) return;
    for (let k = 0; k < out.stars; k++) flying.push({ k, age: -k * 0.16 });
    await pause(1100);
    if (g.closed) return;
    for (const q of out.done) {
      await g.prize(q.reward, `Prize ${q.step + 1}!`, `The light found everybody in ${num(out.turns)} turn${out.turns === 1 ? '' : 's'}.`);
      if (g.closed) return;
    }
    if (out.allDone) { await g.prize(out.grand, 'Grand prize!', 'The best lamp crew in show business.'); if (g.closed) return; }
    api.changed();
    if (!refresh()) return;
    wipe = 1;
    next();
  }

  g.buttons([{ text: 'Play a level', cls: 'primary', onClick: () => { g.close(); api.play(); } }]);
  g.chip(String(G.shows), paintChip);
  note();
  layout();
  window.dispatchEvent(new Event('resize')); // (the painted style makes the canvas taller)
  next();

  // ---- drawing ----
  // A picture standing on (cx, by), its whole painted frame `h` tall.
  function stand(ctx, n, cx, by, h, sx = 1, sy = 1, turn = 0) {
    const [ax, ay, aw, ah, ox, oy, keep, fw, fh] = AT[n], k = h / fh;
    ctx.save(); ctx.translate(cx, by); if (turn) ctx.rotate(turn); ctx.scale(sx, sy);
    ctx.drawImage(pics.sheet, ax, ay, aw, ah, (-fw * k) / 2 + ox * k, -h + oy * k, (aw / keep) * k, (ah / keep) * k);
    ctx.restore();
  }
  function shade(ctx, cx, cy, w) { ctx.fillStyle = 'rgba(110,50,0,.28)'; ctx.beginPath(); ctx.ellipse(cx, cy, w, w * 0.26, 0, 0, TAU); ctx.fill(); }

  function stage(ctx) {
    const img = pics.bg, top = L.y - L.s * 0.32; // the back wall ends just above the floor's cells
    const k = Math.max(g.w / img.naturalWidth, top / (img.naturalHeight * FLOOR_Y), (g.h - top) / (img.naturalHeight * (1 - FLOOR_Y)));
    ctx.drawImage(img, g.w / 2 - (img.naturalWidth * k) / 2, top - img.naturalHeight * FLOOR_Y * k, img.naturalWidth * k, img.naturalHeight * k);
  }
  function cells(ctx) {
    const s = L.s, b = AT.tile;
    for (let i = 0; i < COLS * ROWS; i++) {
      if (floor[i] === 'x') continue;
      const c = i % COLS, r = Math.floor(i / COLS), x = L.x + c * s, y = L.y + r * s;
      ctx.fillStyle = LOOK.groove; ctx.beginPath(); ctx.roundRect(x + 0.5, y + 1.5, s - 1, s - 0.5, s * 0.1); ctx.fill();
      ctx.drawImage(pics.sheet, b[0], b[1], b[2], b[3], x + 1.5, y + 1.5, s - 3, s - 3);
      ctx.fillStyle = LOOK.floor[(c + r) % 2]; ctx.beginPath(); ctx.roundRect(x + 1.5, y + 1.5, s - 3, s - 3, s * 0.08); ctx.fill();
    }
  }
  function disc(ctx, x, y, t, i) { // what a mirror turns on
    const r = L.s * 0.42;
    ctx.fillStyle = 'rgba(110,50,0,.3)'; ctx.beginPath(); ctx.arc(x, y + r * 0.12, r * 1.04, 0, TAU); ctx.fill();
    const ring = ctx.createLinearGradient(0, y - r, 0, y + r); ring.addColorStop(0, LOOK.rim[0]); ring.addColorStop(1, LOOK.rim[1]);
    ctx.fillStyle = ring; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    const f = ctx.createLinearGradient(0, y - r, 0, y + r); f.addColorStop(0, LOOK.disc[0]); f.addColorStop(1, LOOK.disc[1]);
    ctx.fillStyle = f; ctx.beginPath(); ctx.arc(x, y, r * 0.85, 0, TAU); ctx.fill();
    if (mode === 'play' && !tapped && G.played <= 2) { // (the first shows: these can be tapped)
      const k = (t * 0.7 + i * 0.13) % 1;
      ctx.strokeStyle = `rgba(255,255,255,${0.75 * (1 - k)})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, r * (1 + k * 0.35), 0, TAU); ctx.stroke();
    }
  }
  function mirror(ctx, i, x, y, dt) {
    let k = 1;
    if (turned.has(i)) { const a = turned.get(i) + dt; if (a >= TURN_TIME) turned.delete(i); else { turned.set(i, a); k = ease.outBack(a / TURN_TIME); } }
    const to = floor[i] === '/' ? TAU / 8 : -TAU / 8; // (the glass stands upright in its picture)
    const a = lerp(to - TAU / 4, to, k), b = AT.mirror, h = L.s * 1.06, w = (h * b[2]) / b[3];
    ctx.save(); ctx.translate(x + 1, y + 3); ctx.rotate(a);
    ctx.fillStyle = 'rgba(60,0,10,.35)'; ctx.beginPath(); ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, TAU); ctx.fill();
    ctx.restore();
    ctx.save(); ctx.translate(x, y); ctx.rotate(a);
    ctx.drawImage(pics.sheet, b[0], b[1], b[2], b[3], -w / 2, -h / 2, w, h);
    ctx.restore();
    const on = way && way.reach.has(i) && way.reach.get(i) <= lit;
    if (on) { // a flash where the light turns
      const f = ctx.createRadialGradient(x, y, 0, x, y, L.s * 0.3);
      f.addColorStop(0, 'rgba(255,255,255,.95)'); f.addColorStop(0.4, 'rgba(255,240,140,.7)'); f.addColorStop(1, 'rgba(255,220,80,0)');
      ctx.fillStyle = f; ctx.beginPath(); ctx.arc(x, y, L.s * 0.3, 0, TAU); ctx.fill();
    }
  }
  function beam(ctx, t) {
    if (!way) return;
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const [wide, color] of LOOK.beam) {
      ctx.strokeStyle = color; ctx.lineWidth = L.s * wide * (1 + 0.05 * Math.sin(t * 6 + wide * 9));
      ctx.beginPath(); ctx.moveTo(xOf(way.pts[0][0]), yOf(way.pts[0][1]));
      let left = lit;
      for (let k = 1; k < way.pts.length && left > 0; k++) {
        const [a, b] = [way.pts[k - 1], way.pts[k]], len = Math.hypot(b[0] - a[0], b[1] - a[1]), q = Math.min(1, left / len);
        ctx.lineTo(xOf(lerp(a[0], b[0], q)), yOf(lerp(a[1], b[1], q)));
        left -= len;
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function performer(ctx, i, x, y, dt, t) {
    const ch = floor[i], who = WHO[ch], h = TALL[ch] * L.s, foot = y + L.s * 0.44;
    const shine = glad.has(i) || G.over;
    let sy = 1 + Math.sin(t * 2.2 + i) * 0.012, sx = 2 - sy, hop = 0;
    if (shine) {
      const a = (glad.get(i) ?? 1) + dt;
      if (glad.has(i)) glad.set(i, a);
      const k = clamp01(a / 0.35);
      sx = sy = lerp(0.8, 1.1, ease.outBack(k));
      hop = Math.abs(Math.sin(a * 5)) * L.s * (mode === 'end' ? 0.12 : 0.05);
    }
    shade(ctx, x, foot - 2, L.s * 0.3);
    stand(ctx, `${who}-${shine ? 'shine' : 'wait'}`, x, foot - hop, h, sx, sy, shine ? Math.sin(t * 4 + i) * 0.04 : 0);
  }
  function badger(ctx, t) {
    const s = L.s, h = 2.34 * s, tired = mode === 'idle' && !G.over || (mode === 'end' && endAge > 0.2);
    const w = (h * 1000) / 1200, lensX = xOf(1) + s * 0.4, cx = lensX - (LENS[0] - 0.5) * w, by = yOf(4) + (1 - LENS[1]) * h;
    shade(ctx, cx, by - 4, w * 0.36);
    stand(ctx, tired ? 'badger-2' : 'badger-1', cx, by, h, 1, 1 + Math.sin(t * 2) * 0.006);
  }

  function things(ctx, dt, t) {
    for (let i = 0; i < floor.length; i++) if (isMirror(floor[i])) disc(ctx, ...at(i), t, i);
    // the pool of light under a performer who has it
    for (const [i, a] of glad) {
      const [x, y] = at(i);
      rays(ctx, x, y, L.s * 0.95 * Math.max(0, ease.outBack(clamp01(a / 0.4))), t, 'rgba(255,250,190,.6)', 12);
      ctx.fillStyle = 'rgba(255,248,170,.75)'; ctx.beginPath(); ctx.ellipse(x, y + L.s * 0.28, L.s * 0.5, L.s * 0.22, 0, 0, TAU); ctx.fill();
    }
    beam(ctx, t);
    for (let i = 0; i < floor.length; i++) {
      const [x, y] = at(i), ch = floor[i];
      const pop = ease.outBack(clamp01((shown - (i % COLS) * 0.03 - Math.floor(i / COLS) * 0.03) / 0.3));
      if (ch === '.' || ch === 'x' || pop <= 0) { if (i === 20) badger(ctx, t); continue; }
      ctx.save(); ctx.translate(x, y); ctx.scale(pop, pop); ctx.translate(-x, -y);
      if (isMirror(ch)) mirror(ctx, i, x, y, dt);
      else if (ch === 'b') { shade(ctx, x, y + L.s * 0.32, L.s * 0.42); stand(ctx, 'trunk', x, y + L.s * 0.46, L.s * 0.8); }
      else if (ch === 'l') { shade(ctx, x, y + L.s * 0.42, L.s * 0.34); stand(ctx, 'ladder', x, y + L.s * 0.47, L.s * 1.04); }
      else performer(ctx, i, x, y, dt, t);
      ctx.restore();
    }
  }

  // The bar over the floor: turns, the stars this show is worth now, the prize.
  function bar(ctx, t) {
    const x = L.cx - L.barW / 2, y = L.barY, h = L.barH, mid = y + h / 2;
    if (G.over) return;
    plaque(ctx, x, y, L.barW, h - 5, 16);
    const my = mid - 2;
    if (mode === 'idle') fitText(ctx, 'Next prize', x + 14, my, 22, L.barW * 0.5, PAINT.cream, PAINT.dark, 'left');
    else {
      const worth = result ? result.stars : starsFor(G, par, Math.max(turns, 0));
      for (let k = 0; k < 3; k++) {
        const gone = flying.some((q) => q.k === k) || (result && result.sent > k);
        star(ctx, x + 24 + k * 25, my, 11, k < worth && !gone, k < worth ? Math.sin(t * 2 + k) * 0.08 : 0);
      }
      fitText(ctx, turns <= par ? `${turns} of ${par} turns` : `${turns} turns`, x + 92, my, 18, L.barW * 0.29, PAINT.cream, PAINT.dark, 'left');
    }
    if (G.reward) prizeTag(ctx, G.reward, x + L.barW - 60, my, 17, false, 2, x + L.barW - 9);
  }
  function board(ctx) {
    if (!sign.ok()) return;
    const b = signBox(SIGN_ART, L.cx, L.signY, L.signW), seq = g.root.querySelector('.mg-seq');
    signPiece(ctx, 'sign', L.cx, L.signY, L.signW);
    fitText(ctx, v.title, L.cx, b.y + b.h * 0.27, b.h * 0.36, b.w - 10, PAINT.words);
    signBar(ctx, b.x + 2, b.y + b.h * 0.52, b.w - 4, b.h * 0.42, G.over ? 1 : count / G.need, G.over ? 'All done!' : `Prize ${G.step + 1}: ${num(count)} of ${num(G.need)}`);
    if (v.endsAt && !seq) clockText(ctx, v.endsAt, L.cx, L.signY + L.signH / 2 + 10, 14);
  }
  function stars(ctx, dt) { // won stars on their way to the sign
    for (let n = flying.length - 1; n >= 0; n--) {
      const q = flying[n];
      q.age += dt;
      const k = clamp01(q.age / 0.55), e = ease.in(k);
      const x0 = L.cx - L.barW / 2 + 24 + q.k * 25, y0 = L.barY + L.barH / 2 - 2;
      star(ctx, lerp(x0, L.cx, e), lerp(y0, L.signY + 8, e), 11 + Math.sin(k * Math.PI) * 14, true, k * 5);
      if (k >= 1) { flying.splice(n, 1); count++; if (result) result.sent = Math.max(result.sent || 0, q.k + 1); burst(fx, L.cx, L.signY + 8, { n: 10, colors: CONFETTI, speed: 150, size: 5, kind: 'star', life: 0.5 }); }
    }
  }

  g.draw = (ctx, dt, t) => {
    ctx.fillStyle = LOOK.behind;
    ctx.fillRect(0, 0, g.w, g.h);
    if (!pics.ok()) return;
    shown += dt;
    if (way && shown > 0.3) {
      lit = Math.min(way.len, lit + dt * BEAM_SPEED);
      for (const i of way.lit) {
        if (glad.has(i) || way.reach.get(i) > lit) continue;
        glad.set(i, 0);
        const [x, y] = at(i);
        burst(fx, x, y - L.s * 0.3, { n: 14, colors: ['#fff', '#ffe070', '#ffc21a'], speed: 200, size: 5, kind: 'star', gravity: 160, life: 0.6 });
        words.push({ text: CHEERS[floor[i]], x: Math.max(60, Math.min(g.w - 60, x)), y: y - L.s * 0.75, age: 0, size: 26, color: LOOK.gold, stroke: PAINT.dark });
      }
      if (mode === 'end') {
        if (endAge < 0 && glad.size === waiting(floor).length) { endAge = 0; bravo(); }
        else if (endAge >= 0) endAge += dt;
      }
    }
    stage(ctx);
    cells(ctx);
    things(ctx, dt, t);
    if (mode === 'end' && endAge > 0.35) {
      const k = ease.outBack(clamp01((endAge - 0.35) / 0.4));
      fitText(ctx, BRAVO[result.stars], L.cx, yOf(2.5), 58 * k, L.w - 40, LOOK.gold, PAINT.dark);
      for (let q = 0; q < 3; q++) star(ctx, L.cx + (q - 1) * 62, yOf(2.5) + 60, 25 * ease.outBack(clamp01((endAge - 0.5 - q * 0.13) / 0.35)) || 0.01, q < result.stars);
    }
    if (mode === 'idle' && !G.over) {
      const w = Math.min(L.w - 60, 300), y = yOf(0.3);
      plaque(ctx, L.cx - w / 2, y, w, 74, 20);
      fitText(ctx, 'No shows left!', L.cx, y + 25, 28, w - 24, PAINT.cream, PAINT.dark);
      fitText(ctx, 'Win a level to light another', L.cx, y + 53, 19, w - 24, LOOK.gold, PAINT.dark);
    }
    if (wipe > 0) { wipe = Math.max(0, wipe - dt * 3); ctx.fillStyle = `rgba(255,248,220,${wipe * 0.8})`; ctx.fillRect(0, 0, g.w, g.h); }
    bar(ctx, t);
    board(ctx);
    stars(ctx, dt);
    sparks(ctx, fx, dt);
    floaters(ctx, words, dt);
  };
  // (for the test page)
  g.pilot = () => ({ mode, floor, par, turns, tap: (i) => tap(...at(i)), at });
  return g;
}
