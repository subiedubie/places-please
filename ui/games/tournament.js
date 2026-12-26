// THE COMPANY TOURNAMENT: the whole company's wins on one giant counter
// (rules in meta/events/tournament.js). A painted place fills the screen, a
// new one each week (a theater, a castle, a stadium), with the big cup and
// four castmates in the team's color; tap one and it cheers. Below them, on
// an ivory sheet that you drag up: the counter, which rolls up from what you
// last saw; the bar toward three milestone chests (2,000, 5,000, 8,000) that
// burst as it passes them; what you have put in and still need to collect;
// and the top contributors.
// When the company has won levels since the last look, a "Tap to count!"
// ring waits on the counter first; the player's tap (or a moment) rolls it.
// Pictures: tools/art/pack_tournament.py.
import {
  openGame, panel, bigText, burst, sparks, floaters, rays, rr, ease, clamp01, lerp, TAU,
} from './kit.js';
import { addPicture } from '../eventicons.js';
import { emoji, fmt, roller, bar } from './teamkit.js';
import { youFace, token, ordinal, prizeTag, clockText, scroller, footer } from './showkit.js';
import { PAINT, loadPics, pieces, signBox, fitText } from './painted.js';
import { BALLOON_ART as SIGN_ART } from '../../art/balloon.js'; // (the carved sign and a chest are on that sheet)
import { TOURNAMENT } from '../../art/tournament.js';

addPicture('tournament', {
  types: ['tournament'],
  colors: ['#2a7aff', '#0a2a7a'],
  badge: ['#e0ecff', '#7aa0f0'],
  paint(ctx) {
    // a big trophy cup with three stars
    ctx.fillStyle = '#ffc21a';
    ctx.strokeStyle = '#7a4000';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(30, 22); ctx.lineTo(70, 22); ctx.quadraticCurveTo(70, 58, 50, 62); ctx.quadraticCurveTo(30, 58, 30, 22);
    ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(30, 36, 9, Math.PI * 0.5, Math.PI * 1.5); ctx.stroke();
    ctx.beginPath(); ctx.arc(70, 36, 9, -Math.PI * 0.5, Math.PI * 0.5); ctx.stroke();
    ctx.fillRect(45, 62, 10, 10);
    ctx.fillRect(36, 72, 28, 8);
    ctx.strokeRect(36, 72, 28, 8);
    ctx.fillStyle = '#fff';
    for (const [x, y] of [[40, 34], [50, 30], [60, 34]]) { ctx.beginPath(); ctx.arc(x, y, 3, 0, TAU); ctx.fill(); }
  },
});

const MAX_W = 520; // the team and the sheet are never wider than this
const ROW_H = 46;
const REFRESH = 5; // seconds between looks at the company's total

// ---- Look (tunable) ----
const LOOK = {
  behind: '#f3dcae',                           // before the picture is here
  words: PAINT.words, quiet: '#8a5a4a', you: '#1f7a35', edge: 'rgba(0,0,0,0)',
  sheet: ['#fffdf6', '#fdf1da'],
  row: 'rgba(240,215,170,.38)', rowYou: 'rgba(110,220,130,.4)', rowYouEdge: '#2fb24a',
  card: ['#fff6e6', '#fbe3bd'], cardReady: ['#f1fbe9', '#cfeec6'], // your card; once the next chest is yours to collect
  fill: ['#ffe066', '#f09a10'],                // the bar
  post: '#c08a2e',                             // the milestone posts on it
  medals: [['#ffe27a', '#e09a10'], ['#f4f6fb', '#a9b3c8'], ['#f3b98a', '#b8672c']],
  stand: [['#d8435a', '#8e1426'], ['#fff3d6', '#efd09a']], // the cup's two steps
};
// Each place: how far down its picture the feet stand, and the air's colors.
const PLACES = {
  theater: { base: 0.505, air: ['#ffe9a8', '#fff', '#ffd76a'] },
  castle: { base: 0.475, air: ['#ff9ac0', '#fff', '#ffd76a'] },
  stadium: { base: 0.455, air: ['#ff5a7a', '#ffd23a', '#3aa8ff', '#5ad46a', '#c86aff'] },
};
const ORDER = ['theater', 'castle', 'stadium'];
const WEEK = 7 * 864e5;
export const placeFor = (endsAt) => ORDER[Math.floor((endsAt || 0) / WEEK) % ORDER.length];
// Where the four stand (shares of the team's width from the middle, how far
// up from the front line) and how tall they are.
const SPOTS = [[-0.385, 0.045], [-0.2, 0], [0.2, 0], [0.385, 0.045]];
const TALL = 0.37;
const WAIT_PX = 405; // that height on the sheet
const CUP = { w: 0.5, up: 0.16 };

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const art = {}; // place -> its pictures
let sign = null;
let cup = null;
function loadArt(place) {
  if (!art[place]) art[place] = loadPics({ bg: `tournament-bg-${place}`, sheet: `tournament-${place}` });
  if (!sign) sign = loadPics({ sheet: 'balloon' });
  if (!cup) cup = loadPics({ cup: 'tournament-cup' });
  return art[place];
}

export function openTournament(api) {
  let v = api.view();
  if (!v || !v.game) return null;
  const place = placeFor(v.game.endsAt);
  const pics = loadArt(place);
  const A = TOURNAMENT[place], P = PLACES[place];
  const piece = pieces(sign, SIGN_ART);
  const g = openGame({ title: v.title, top: LOOK.behind, bottom: LOOK.behind });
  g.root.classList.add('mg-painted', 'mg-pale'); // the picture fills the screen (ui/games/games.css)
  const still = reduced();
  const fx = [];
  const words = [];
  const L = {};
  const sc = scroller();
  const count = roller(v.game.seen);
  // Chests already open when the screen opened stay open; the others open
  // as the rolling counter passes them.
  const popped = v.game.milestones.map((m) => m.at <= v.game.seen);
  const jump = v.game.milestones.map(() => 0); // a chest hops as it is reached
  const cheers = [0, 0, 0, 0]; // seconds of cheering left
  let intro = still ? 1 : 0;   // the team hops on, 0..1
  let since = 0;
  let busy = false;
  let reported = v.game.seen;

  function layout() {
    const root = g.root.getBoundingClientRect();
    const head = g.head.getBoundingClientRect();
    const seq = g.root.querySelector('.mg-seq');
    L.w = Math.min(g.w, MAX_W);
    L.x = Math.round((g.w - L.w) / 2);
    L.cx = g.w / 2;
    L.signW = Math.min(L.w - 2 * 58, 330);
    L.signH = (L.signW * SIGN_ART.sign[3]) / SIGN_ART.sign[2];
    L.signY = head.top - root.top + Math.max(6, (head.height - L.signH) / 2) + L.signH / 2;
    L.top = Math.max(L.signY + L.signH / 2 + 20, seq ? seq.getBoundingClientRect().bottom - root.top : 0) + 2;
    L.foot = g.foot.getBoundingClientRect().top - root.top - 6;
    const room = Math.max(140, (L.foot - L.top) * 0.4); // for the cup and the team
    L.s = Math.min(L.w * 0.98, room / 0.61);
    L.base = L.top + L.s * 0.61;
    L.sheet0 = L.base + 14; // the top of the sheet before it is dragged
  }
  g.onResize = layout;
  layout();

  function refresh() {
    v = api.view();
    if (!v || !v.game) { g.close(); return; }
    count.set(v.game.total);
    g.chip(fmt(v.game.mine), (c, cx, cy, s) => emoji(c, '🏆', cx, cy, s * 0.8));
  }
  refresh();
  if (!v || !v.game) return g;
  footer(g, api);

  // The roll waits for the player's tap when there is something new; until
  // then the counter shows what it showed last time.
  let started = !(v.game.total > v.game.seen);
  let asked = false; // the "Tap to count!" ring has been put up
  let told = false;  // g.showDone has been called

  g.onDrag = { start(x, y) { sc.start(y); }, move(x, y) { sc.move(y); }, end() { sc.end(); }, cancel() { sc.end(); } };

  const xAt = (n) => {
    const goal = v.game.milestones[v.game.milestones.length - 1].at;
    return lerp(L.x + 30, L.x + L.w - 30, clamp01(n / goal));
  };
  const chestX = (i) => xAt(v.game.milestones[i].at) - (i === v.game.milestones.length - 1 ? 14 : 0);

  g.onTap = (x, y) => {
    if (busy) return;
    const G = v.game;
    burst(fx, x, y, { n: 8, colors: ['#fff', '#ffe070'], speed: 120, size: 3, gravity: 0, life: 0.4 });
    if (y < L.sheetY) { // a tap on the team: whoever is nearest cheers; the cup: everybody
      if (y < L.top) return;
      const dx = (x - L.cx) / L.s;
      if (Math.abs(dx) < 0.09 || y < L.base - TALL * L.s) cheers.fill(1.8);
      else cheers[SPOTS.reduce((best, p, i) => (Math.abs(p[0] - dx) < Math.abs(SPOTS[best][0] - dx) ? i : best), 0)] = 1.8;
      return;
    }
    G.milestones.forEach((m, i) => {
      if (Math.abs(x - chestX(i)) < 34 && Math.abs(y - (L.chestY - sc.y)) < 40) {
        jump[i] = 1;
        g.toast(m.paid ? 'Opened: the prize is in your tray.' : m.locked ? `Reached! Win ${m.mustWin - G.mine} more level${m.mustWin - G.mine === 1 ? '' : 's'} to collect.` : `${fmt(m.at - G.total)} more wins by the company. You need ${m.mustWin} of your own.`, 2400);
      }
    });
  };

  async function payout(i) {
    busy = true;
    const m = v.game.milestones[i];
    await new Promise((r) => setTimeout(r, 900));
    if (g.closed) return;
    await g.prize(m.reward, `${fmt(m.at)} wins!`, i === v.game.milestones.length - 1 ? 'The whole company did it!' : 'Every power-up free, and unlimited lives.');
    busy = false;
  }

  // ---- drawing ----
  function backdrop(ctx, t) {
    ctx.fillStyle = LOOK.behind;
    ctx.fillRect(0, 0, g.w, g.h);
    if (!pics.ok()) return;
    const { naturalWidth: w, naturalHeight: h } = pics.bg;
    const at = P.base * h;
    const k = Math.max(g.w / w, L.base / at, (g.h - L.base) / (h - at));
    ctx.drawImage(pics.bg, (g.w - w * k) / 2, L.base - at * k, w * k, h * k);
    if (still) return;
    for (let i = 0; i < 14; i++) { // confetti, petals or golden dust in the air
      const fall = (t * (0.035 + (i % 5) * 0.008) + i * 0.137) % 1;
      ctx.save();
      ctx.translate(((i * 0.618) % 1) * g.w + Math.sin(t * 0.8 + i * 2) * 14, fall * (L.base + 20));
      ctx.rotate(t * (0.6 + (i % 3) * 0.5) + i);
      ctx.globalAlpha = 0.85 * Math.min(1, fall * 8, (1 - fall) * 5);
      ctx.fillStyle = P.air[i % P.air.length];
      const turn = Math.abs(Math.cos(t * 2 + i));
      if (place === 'stadium') ctx.fillRect(-4, -2.5 * turn, 8, 5 * turn + 0.5);
      else { ctx.beginPath(); ctx.ellipse(0, 0, place === 'castle' ? 5 : 2.5, place === 'castle' ? 3 : 2.5, 0, 0, TAU); ctx.fill(); }
      ctx.restore();
    }
  }

  function team(ctx, dt, t, rolling) {
    const s = L.s;
    if (!pics.ok() || !cup.ok()) return;
    intro = Math.min(1, intro + dt * 1.1);
    // the cup on its two steps
    const y0 = L.base - 0.03 * s;
    const step = (w, y, h, c) => {
      ctx.fillStyle = '#8a5a14'; rr(ctx, L.cx - w / 2, y - h + 3, w, h, 8); ctx.fill();
      ctx.fillStyle = '#f0c05a'; rr(ctx, L.cx - w / 2, y - h, w, h, 8); ctx.fill();
      const f = ctx.createLinearGradient(0, y - h, 0, y);
      f.addColorStop(0, c[0]); f.addColorStop(1, c[1]);
      ctx.fillStyle = f; rr(ctx, L.cx - w / 2 + 3, y - h + 3, w - 6, h - 6, 6); ctx.fill();
    };
    ctx.fillStyle = 'rgba(60,30,20,.25)';
    ctx.beginPath(); ctx.ellipse(L.cx, y0 + 3, s * 0.24, s * 0.03, 0, 0, TAU); ctx.fill();
    step(s * 0.42, y0, s * 0.075, LOOK.stand[0]);
    step(s * 0.32, y0 - s * 0.07, s * 0.065, LOOK.stand[1]);
    const cw = CUP.w * s, ch = (cw * cup.cup.naturalHeight) / cup.cup.naturalWidth;
    const cy = L.base - CUP.up * s;
    rays(ctx, L.cx, cy - ch * 0.6, cw * (rolling ? 0.95 : 0.78), still ? 0 : t, `rgba(255,248,205,${rolling ? 0.6 : 0.4})`, 14);
    const wob = rolling && !still ? Math.sin(t * 22) * 0.02 : 0;
    ctx.save();
    ctx.translate(L.cx, cy);
    ctx.rotate(wob);
    ctx.drawImage(cup.cup, -cw / 2, -ch, cw, ch);
    ctx.restore();
    // a glint now and then
    const gl = still ? 0 : Math.max(0, Math.sin(t * 1.4) - 0.8) * 5;
    if (gl > 0) {
      ctx.fillStyle = '#fff';
      const gx = L.cx + cw * 0.2, gy = cy - ch * 0.78, r = s * 0.045 * gl;
      ctx.beginPath();
      for (let k = 0; k < 8; k++) { const q = k % 2 ? r * 0.22 : r; ctx.lineTo(gx + Math.cos((k * TAU) / 8) * q, gy + Math.sin((k * TAU) / 8) * q); }
      ctx.fill();
    }
    for (const i of [0, 3, 1, 2]) {
      cheers[i] = Math.max(0, cheers[i] - dt);
      const cheer = cheers[i] > 0 || rolling || (!still && (t + i * 1.6) % 6.4 < 1.7);
      const inK = still ? 1 : ease.outBack(clamp01(intro * 2.2 - i * 0.25));
      if (inK <= 0) continue;
      const tall = s * TALL * inK;
      const n = `${i}${cheer ? 'cheer' : 'wait'}`;
      const [ax, ay, aw, ah] = A.at[n];
      const k = tall / WAIT_PX;
      const x = L.cx + SPOTS[i][0] * s, y = L.base - SPOTS[i][1] * s;
      ctx.fillStyle = 'rgba(60,30,20,.24)';
      ctx.beginPath(); ctx.ellipse(x, y - 1, tall * 0.27, tall * 0.035, 0, 0, TAU); ctx.fill();
      const hop = !still && cheer ? Math.abs(Math.sin(t * 6.5 + i)) * tall * 0.06 : 0;
      const breathe = still || cheer ? 0 : Math.sin(t * 2.4 + i * 1.7) * 0.012;
      const w = aw * k * (1 - breathe), h = ah * k * (1 + breathe);
      ctx.drawImage(pics.sheet, ax, ay, aw, ah, x - A.feet[n] * k, y - hop - h, w, h);
    }
  }

  function medal(ctx, x, y, r, n) {
    ctx.fillStyle = '#8a5a14'; ctx.beginPath(); ctx.arc(x, y + 1.2, r + 1.4, 0, TAU); ctx.fill();
    const f = ctx.createLinearGradient(0, y - r, 0, y + r);
    f.addColorStop(0, LOOK.medals[n - 1][0]); f.addColorStop(1, LOOK.medals[n - 1][1]);
    ctx.fillStyle = f; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    bigText(ctx, String(n), x, y + 0.8, r * 1.45, PAINT.dark, LOOK.edge);
  }

  function counterRow(ctx, t, y, rolling) {
    const G = v.game;
    const pulse = rolling && !still ? 1 + 0.03 * Math.sin(t * 30) : 1;
    fitText(ctx, fmt(count.shown), L.cx, y + 28, 48 * pulse, L.w - 60, LOOK.words);
    fitText(ctx, `levels won by ${G.team}`, L.cx, y + 58, 17, L.w - 60, LOOK.quiet);
    L.tapAt = { x: L.cx, y: y + 30 - sc.y };
    return y + 74;
  }

  // The bar with the three chests on it.
  function track(ctx, dt, t, y) {
    const G = v.game;
    const ty = y + 54; // the bar
    L.chestY = ty - 24;
    const x0 = xAt(0), goal = G.milestones[G.milestones.length - 1].at;
    bar(ctx, x0, ty, xAt(goal) - x0, 16, clamp01(count.shown / goal), LOOK.fill, still ? 0 : t);
    G.milestones.forEach((m, i) => {
      const last = i === G.milestones.length - 1;
      const x = chestX(i);
      // passing a milestone: its chest bursts and everybody cheers
      if (!popped[i] && count.shown >= m.at) {
        popped[i] = true;
        jump[i] = 1;
        cheers.fill(3);
        burst(fx, x, ty - 30 - sc.y, { n: 40, colors: ['#ffe070', '#fff', '#ff9ac0'], speed: 360, size: 6, kind: 'star', life: 1.2 });
        words.push({ text: m.paid ? 'Unlocked!' : 'Reached!', x: L.cx, y: L.base - L.s * 0.36, age: 0, size: 40, life: 1.5, color: '#fff', stroke: PAINT.dark });
        if (m.paid) payout(i);
      }
      jump[i] = Math.max(0, jump[i] - dt * 1.6);
      const cw = last ? 62 : 52;
      const open = popped[i] && m.paid;
      if (open) rays(ctx, x, ty - 22, cw * 0.72, still ? 0 : t, 'rgba(255,205,90,.4)', 10);
      ctx.fillStyle = LOOK.post;
      ctx.fillRect(x - 1.5, ty - 4, 3, 26);
      ctx.save();
      ctx.translate(x, ty - 4 - Math.sin(jump[i] * Math.PI) * 14);
      if (m.locked && !still) ctx.rotate(Math.sin(t * 8) * 0.05);
      piece(ctx, 'chest', 0, (-cw * SIGN_ART.chest[3]) / SIGN_ART.chest[2] / 2, cw);
      ctx.restore();
      if (open) { // collected
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x + cw * 0.42, ty - 38, 11, 0, TAU); ctx.fill();
        ctx.fillStyle = '#2f9e45'; ctx.beginPath(); ctx.arc(x + cw * 0.42, ty - 38, 9, 0, TAU); ctx.fill();
        bigText(ctx, '✓', x + cw * 0.42, ty - 37.5, 14, '#fff', LOOK.edge);
      } else if (m.locked) emoji(ctx, '🔒', x + cw * 0.42, ty - 38, 19);
      bigText(ctx, fmt(m.at), x, ty + 31, 18, m.reached ? LOOK.you : LOOK.words, LOOK.edge);
      prizeTag(ctx, m.reward, x, ty + 55, L.w < 350 ? 13 : 15, open, 2, L.x + L.w - 12);
    });
    return ty + 76;
  }

  function youCard(ctx, y) {
    const G = v.game;
    const h = 62, x = L.x + 14, w = L.w - 28;
    const next = G.milestones[G.next];
    const need = next ? Math.max(0, next.mustWin - G.mine) : 0;
    panel(ctx, x, y, w, h, 18, need > 0 ? LOOK.card : LOOK.cardReady);
    token(ctx, youFace((G.top.find((r) => r.you) || {}).avatar), x + 34, y + h / 2, 22, true);
    const room = w - 66 - 74;
    fitText(ctx, `You: ${fmt(G.mine)} win${G.mine === 1 ? '' : 's'}`, x + 66, y + 21, 22, room, LOOK.words, LOOK.edge, 'left');
    const line = G.done ? 'All three chests are yours!'
      : need > 0 ? `${need} more for your share of chest ${G.next + 1}`
        : next && next.locked === false ? `You have earned your share of chest ${G.next + 1}` : 'Ready to collect!';
    fitText(ctx, line, x + 66, y + 44, 16, room, need > 0 ? LOOK.quiet : LOOK.you, LOOK.edge, 'left');
    bigText(ctx, ordinal(G.place), x + w - 18, y + 24, 24, LOOK.words, LOOK.edge, 'right');
    bigText(ctx, `of ${G.size}`, x + w - 18, y + 45, 15, LOOK.quiet, LOOK.edge, 'right');
    return y + h + 16;
  }

  function list(ctx, y) {
    bigText(ctx, 'Top contributors', L.cx, y + 10, 20, LOOK.words, LOOK.edge);
    y += 28;
    v.game.top.forEach((r, i) => {
      const ry = y + i * ROW_H;
      if (ry - sc.y > g.h || ry - sc.y < -ROW_H) return; // off screen
      if (r.you || i % 2 === 0) { ctx.fillStyle = r.you ? LOOK.rowYou : LOOK.row; rr(ctx, L.x + 12, ry, L.w - 24, ROW_H - 4, 14); ctx.fill(); }
      if (r.you) { ctx.strokeStyle = LOOK.rowYouEdge; ctx.lineWidth = 2; rr(ctx, L.x + 12, ry, L.w - 24, ROW_H - 4, 14); ctx.stroke(); }
      const mid = ry + (ROW_H - 4) / 2;
      const color = r.you ? LOOK.you : LOOK.words;
      if (r.place <= 3) medal(ctx, L.x + 36, mid, 13, r.place);
      else bigText(ctx, String(r.place), L.x + 36, mid, 18, LOOK.quiet, LOOK.edge);
      token(ctx, youFace(r.avatar), L.x + 76, mid, 17, r.you);
      bigText(ctx, fmt(r.score), L.x + L.w - 26, mid, 20, color, LOOK.edge, 'right');
      fitText(ctx, r.you ? 'You' : r.name, L.x + 102, mid, 18, L.w - 102 - 90, color, LOOK.edge, 'left');
    });
    return y + v.game.top.length * ROW_H + 10;
  }

  // The carved sign: the event's name on two lines, and the time left under it.
  function drawSign(ctx) {
    if (!sign.ok()) return;
    const b = signBox(SIGN_ART, L.cx, L.signY, L.signW);
    piece(ctx, 'sign', L.cx, L.signY, L.signW);
    const cutAt = v.title.lastIndexOf(' ');
    if (cutAt > 0) {
      fitText(ctx, v.title.slice(0, cutAt), L.cx, b.y + b.h * 0.27, b.h * 0.36, b.w - 10, PAINT.words);
      fitText(ctx, v.title.slice(cutAt + 1), L.cx, b.y + b.h * 0.71, b.h * 0.46, b.w - 10, PAINT.words);
    } else fitText(ctx, v.title, L.cx, b.y + b.h * 0.52, b.h * 0.6, b.w - 10, PAINT.words);
    if (v.endsAt) clockText(ctx, v.endsAt, L.cx, L.signY + L.signH / 2 + 10, 14);
  }

  g.draw = (ctx, dt, t) => {
    since += dt;
    if (since > REFRESH && !busy) { since = 0; refresh(); if (!v || !v.game) return; }
    const rolling = started ? count.step(dt) : false;
    if (!rolling && Math.round(count.shown) > reported) { reported = Math.round(count.shown); api.act({ seen: reported }); }
    sc.step(dt);
    backdrop(ctx, t);
    team(ctx, dt, t, rolling);
    // the sheet: it slides up to just under the sign, then what is on it moves
    const topY = Math.max(L.top + 4, L.sheet0 - sc.y);
    L.sheetY = topY;
    ctx.fillStyle = 'rgba(60,30,10,.25)'; rr(ctx, L.x + 3, topY - 3, L.w - 6, g.h, 24); ctx.fill();
    ctx.fillStyle = '#d7a944'; rr(ctx, L.x + 4, topY, L.w - 8, g.h, 24); ctx.fill();
    const f = ctx.createLinearGradient(0, topY, 0, g.h);
    f.addColorStop(0, LOOK.sheet[0]); f.addColorStop(1, LOOK.sheet[1]);
    ctx.fillStyle = f; rr(ctx, L.x + 7, topY + 3, L.w - 14, g.h, 21); ctx.fill();
    ctx.save();
    ctx.beginPath(); ctx.rect(0, topY + 4, g.w, g.h); ctx.clip();
    ctx.translate(0, -sc.y);
    let y = counterRow(ctx, t, L.sheet0 + 6, rolling);
    y = track(ctx, dt, t, y);
    y = youCard(ctx, y + 8);
    const bottom = list(ctx, y);
    ctx.restore();
    // the rows fade out above the button
    const fade = ctx.createLinearGradient(0, L.foot - 22, 0, L.foot);
    fade.addColorStop(0, 'rgba(253,241,218,0)'); fade.addColorStop(1, LOOK.sheet[1]);
    ctx.fillStyle = fade;
    ctx.fillRect(L.x + 7, L.foot - 22, L.w - 14, g.h - L.foot + 22);
    drawSign(ctx);
    sparks(ctx, fx, dt);
    floaters(ctx, words, dt);
    sc.max = Math.max(0, bottom - L.foot + 14);
    sc.clamp();
    if (!started && !asked) {
      asked = true;
      g.waitTap(L.tapAt.x, L.tapAt.y, 'Tap to count!').then(() => { started = true; });
    }
    // the roll is over (its chests popped) and any prize card closed:
    // moment over
    if (!told && started && !rolling && !busy) { told = true; g.showDone(); }
  };
  return g;
}
