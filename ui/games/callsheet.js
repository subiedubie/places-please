// THE CALL SHEET: three painted scenes that take turns, one each time it runs
// (rules in meta/events/missions.js). The owl stage manager's clipboard, the backstage
// board with a kitten and a puppy, and the mouse's dressing-room mirror. A
// page is one day: its three calls are three cards. The row of days turns the
// pages (so does a swipe); missed days stay open all week. A call finished
// since the last look waits for its stamp: "Tap to stamp!", the stamp comes
// down, the animals cheer, and a scroll goes up to the week's prizes.
// Pictures: tools/art/pack_callsheet.py.
import {
  openGame, panel, bigText, burst, sparks, floaters, rr, ease, clamp01, lerp, TAU,
} from './kit.js';
import {
  num, clockText, counter, footer, bar, powerIcon, pieceIcon, prizeTag,
} from './showkit.js';
import { PAINT, loadPics, pieces, signBox, fitText } from './painted.js';
import { BALLOON_ART as SIGN_ART } from '../../art/balloon.js'; // (the carved sign is on that sheet)
import { CALLSHEET } from '../../art/callsheet.js';

// ---- Look (tunable) ----
const LOOK = {
  behind: '#f7e6c8',                    // before the picture is here
  words: PAINT.words, ink: '#5a3320', quiet: '#94694a', done: '#1f7a35', edge: 'rgba(0,0,0,0)',
  card: ['#fffdf6', '#fdf1da'],
  fill: ['#ffe066', '#f09a10'],         // the bars
  day: ['#fffaf0', '#f3dcb0'], dayOn: ['#e0485e', '#a01a33'], dayDone: ['#7ee58a', '#1f9a3e'], rim: '#d9a441',
  roll: ['#fff6dc', '#eccf96'], rollEdge: '#a9742a',
};
// Each scene, in the measure of its painting (1080 x 2340, back to front):
//   board   [middle across, bottom, height of the whole picture]
//   cards   where the days and the cards go, as parts of the board's picture
//   who     [animal, middle across, bottom, height of its whole picture, in front?]
//   top, bottom   the part of the painting that has to fit between the prize
//                 card and the button
const SCENES = [
  { name: 'owl', board: [540, 1980, 1200], cards: [0.105, 0.205, 0.79, 0.715], top: 400, bottom: 1985,
    who: [['owl', 540, 900, 560, false]] },
  { name: 'board', board: [540, 1560, 1160], cards: [0.085, 0.07, 0.83, 0.75], top: 390, bottom: 2045,
    who: [['kitten', 240, 2040, 660, true], ['puppy', 850, 2040, 640, true]] },
  { name: 'mirror', board: [540, 1500, 1170], cards: [0.155, 0.12, 0.69, 0.75], top: 330, bottom: 2065,
    who: [['mouse', 540, 2060, 740, true]] },
];

const NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const PAGE_MAX = 480;     // the scene is never wider than this
const CARDS_MIN = 212;    // the days and the three cards are never less tall than this, if it can be helped
const SLAM = 0.28;        // seconds for a stamp to come down
const FLY = 0.7;          // seconds for a scroll to reach the prize card

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const art = {};
let sign = null;
function loadArt(name) {
  if (!art[name]) art[name] = loadPics({ bg: `callsheet-bg-${name}`, sheet: 'callsheet' });
  if (!sign) sign = loadPics({ sheet: 'balloon' });
  return art[name];
}

export function openCallSheet(api) {
  let v = api.view();
  if (!v || !v.game) return null;
  // What was seen at the last look, kept on this phone. A new run of the event
  // has nothing seen yet, and gets the next scene.
  const noteKey = 'pp-callsheet-seen';
  let before = null;
  try { before = JSON.parse(localStorage.getItem(noteKey) || 'null'); } catch { /* none */ }
  if (before && before.week !== v.endsAt) before = { done: [], have: {}, scene: ((before.scene || 0) + 1) % SCENES.length };
  const S = SCENES[(before && before.scene) || 0] || SCENES[0];
  const pics = loadArt(S.name);
  const signPiece = pieces(sign, SIGN_ART);
  const g = openGame({ title: v.title, top: LOOK.behind, bottom: LOOK.behind, onClose: () => api.changed() });
  g.root.classList.add('mg-painted', 'mg-pale'); // the picture fills the screen (ui/games/games.css)
  const still = reduced();
  const fx = [], words = [], rolls = [];
  const L = {};
  const track = v.steps;            // [{ need, reward }], needs are totals of scrolls
  const goalAll = track[track.length - 1].need;

  // ---- the days ----
  let days = [];                    // days[0..6] = that day's calls, or undefined (still to come)
  const keyOf = (d, i) => `${d}:${i}`;
  function readDays() {
    days = [];
    for (const m of v.missions) (days[m.dayNo] = days[m.dayNo] || []).push(m);
  }
  function refresh() {
    v = api.view();
    if (!v || !v.game) { g.close(); return; }
    readDays();
    footer(g, api);
    g.note('Missed days stay open all week.');
  }
  refresh();
  if (!v || !v.game) return g;
  const today = Math.max(0, days.length - 1);
  const first = v.game.firstDay || 0;
  const nameOf = (d) => NAMES[(first + d) % 7];

  // ---- since the last look ----
  const all = days.flatMap((list, d) => (list || []).map((m, i) => ({ m, d, i, key: keyOf(d, i) })));
  const stamped = new Map();        // key -> seconds since the stamp came down
  const fresh = [];
  for (const c of all) {
    if (!c.m.done) continue;
    if (before && !before.done.includes(c.key)) fresh.push(c); else stamped.set(c.key, 9);
  }
  const shownHave = new Map(all.map((c) => {
    const k = counter(before ? Math.min(before.have[c.key] || 0, c.m.have) : c.m.have);
    k.to = c.m.have;
    return [c.key, k];
  }));
  let scrolls = v.game.scrolls - fresh.length;
  const paid = (n) => track.filter((s) => n >= s.need).length;
  try {
    localStorage.setItem(noteKey, JSON.stringify({
      week: v.endsAt, scene: SCENES.indexOf(S), done: all.filter((c) => c.m.done).map((c) => c.key), have: Object.fromEntries(all.map((c) => [c.key, c.m.have])),
    }));
  } catch { /* fine */ }

  let page = fresh.length ? fresh[0].d : today;
  let slide = page;                 // the page on screen, on its way to `page`
  let pull = 0;                     // how far a finger has pulled the page
  let cheer = 0;                    // seconds of cheering left
  let bump = 0;                     // the prize card jumps a little as a scroll lands
  let thud = 0;                     // the board gives a little under the stamp

  function layout() {
    const root = g.root.getBoundingClientRect();
    const head = g.head.getBoundingClientRect();
    const seq = g.root.querySelector('.mg-seq');
    L.cx = g.w / 2;
    L.signW = Math.min(g.w - 2 * 58, 330);
    L.signH = (L.signW * SIGN_ART.sign[3]) / SIGN_ART.sign[2];
    L.signY = head.top - root.top + Math.max(6, (head.height - L.signH) / 2) + L.signH / 2;
    L.goal = Math.max(L.signY + L.signH / 2 + 22, seq ? seq.getBoundingClientRect().bottom - root.top : 0) + 4;
    L.goalH = 66;
    L.goalW = Math.min(g.w - 24, 400);
    L.foot = g.foot.getBoundingClientRect().top - root.top;
    const from = L.goal + L.goalH, to = L.foot - 2;
    const wide = Math.min(g.w, PAGE_MAX) / 1080;
    L.vs = Math.min(1.1, (to - from) / ((S.bottom - S.top) * wide)); // squeezed on a short phone
    L.u = wide;
    L.y = (py) => to - (S.bottom - py) * L.u * L.vs;
    L.x = (px) => L.cx + (px - 540) * L.u;
    const [bx, by, bh] = S.board;
    const b = CALLSHEET.at[`board-${S.name}`];
    const full = CALLSHEET.full[`board-${S.name}`];
    const [ax, ay, aw, ah] = S.cards;
    const w = (bh * full[0]) / full[1] * L.u;
    let h = bh * L.u * L.vs, y = L.y(by) - h;
    // On a short phone the cards stay large enough to read: the board takes the
    // room, and the animals make do with what is left (L.k = how much smaller).
    const want = Math.min(CARDS_MIN / ah, to - from - 4);
    L.k = Math.min(1, L.vs);
    if (h < want) {
      const front = S.who.some((o) => o[4]);
      const peek = front ? 0 : Math.max(0, Math.min((S.board[1] - bh - S.top) * L.u, to - from - want));
      h = want;
      y = front ? from + 2 : Math.max(from + peek, to - h);
      if (front) L.k = Math.min(L.k, Math.max(0, (to - y - h) + h * 0.1) / (S.who[0][3] * L.u));
      if (L.k * S.who[0][3] * L.u < 64) L.k = 0; // no room at all
    }
    L.lift = front0() ? 0 : y - (L.y(by) - bh * L.u * L.vs); // (the owl goes with its clipboard)
    L.board = { x: L.x(bx) - w / 2, y, w, h, b, full };
    L.area = { x: L.board.x + ax * w, y: L.board.y + ay * h, w: aw * w, h: ah * h };
    L.dayR = Math.min(17, L.area.w / 17, L.area.h * 0.06);
    L.dayY = L.area.y + L.dayR + 2;
    const y0 = L.dayY + L.dayR + 7;
    const room = L.area.y + L.area.h - y0;
    L.gap = Math.max(4, room * 0.03);
    L.cardH = Math.min(L.area.w * 0.34, (room - 2 * L.gap) / 3);
    L.cardY = (i) => y0 + i * (L.cardH + L.gap);
  }
  const front0 = () => S.who[0][4];
  g.onResize = layout;
  layout();
  const dayX = (d) => L.area.x + L.area.w * ((d + 0.5) / 7);

  // ---- the stamps ----
  const pause = (ms) => new Promise((r) => setTimeout(r, ms));
  const falling = [];               // stamps on their way down: { key, i, age }
  function land(c) {
    stamped.set(c.key, 0);
    cheer = 1.7;
    thud = 1;
    const x = stampX(), y = L.cardY(c.i) + L.cardH / 2;
    burst(fx, x, y, { n: 22, colors: ['#ffe070', '#fff', '#ff8a9a'], speed: 240, size: 5, kind: 'star', life: 0.8 });
    rolls.push({ x, y, age: 0 });
  }
  function scrollLands() {
    const was = paid(scrolls);
    scrolls++;
    bump = 1;
    burst(fx, L.cx - L.goalW / 2 + 30, L.goal + 24, { n: 10, colors: ['#fff', '#ffe070'], speed: 140, size: 4, gravity: 0, life: 0.45 });
    if (paid(scrolls) > was) {
      const s = track[was];
      const x = trackX(s.need);
      burst(fx, x, L.goal + 48, { n: 40, colors: ['#ffe070', '#fff', '#7affa0', '#ff9ac0'], speed: 320, size: 6, kind: 'star', life: 1.1 });
      words.push({ text: 'Prize won!', x: L.cx, y: L.goal + L.goalH + 24, age: 0, size: 32, color: '#fff', stroke: PAINT.dark, life: 1.6 });
      cheer = 2.4;
    }
  }
  async function intro() {
    await pause(300);
    if (g.closed) return;
    if (!fresh.length) { g.showDone(); return; }
    for (let k = 0; k < 60 && !pics.ok() && !g.closed; k++) await pause(50);
    if (g.closed) return;
    await g.waitTap(stampX(), L.cardY(fresh[0].i) + L.cardH / 2, 'Tap to stamp!');
    for (const c of fresh) {
      if (g.closed) return;
      if (page !== c.d) { page = c.d; await pause(500); }
      falling.push({ c, age: 0 });
      await pause(still ? 500 : 780);
    }
    for (let k = 0; k < 30 && !g.closed && (rolls.length || falling.length); k++) await pause(100);
    if (g.closed) return;
    // (the screen was asleep: show exactly what the rules say)
    for (const c of fresh) if (!stamped.has(c.key)) stamped.set(c.key, 9);
    falling.length = 0; rolls.length = 0;
    const last = paid(v.game.scrolls) >= track.length && paid(v.game.scrolls - fresh.length) < track.length;
    scrolls = v.game.scrolls;
    await pause(700);
    if (g.closed) return;
    if (last) await g.prize(track[track.length - 1].reward, 'The whole week!', 'Every call is done. Bravo!');
    if (!g.closed) g.showDone();
  }

  // ---- hands ----
  const turn = (d) => { if (d >= 0 && d <= today) page = d; };
  let x0 = 0;
  g.onDrag = {
    start(x) { x0 = x; },
    move(x) { pull = Math.max(-80, Math.min(80, x - x0)); if ((page === 0 && pull > 0) || (page === today && pull < 0)) pull *= 0.3; },
    end() { if (pull < -36) turn(page + 1); else if (pull > 36) turn(page - 1); slide -= pull / Math.max(1, L.area.w); pull = 0; },
    cancel() { pull = 0; },
  };
  g.onTap = (x, y) => {
    burst(fx, x, y, { n: 8, colors: ['#fff', '#ffe070'], speed: 120, size: 3, gravity: 0, life: 0.4 });
    if (Math.abs(y - L.dayY) < 22 && x > L.area.x - 6 && x < L.area.x + L.area.w + 6) {
      const d = Math.max(0, Math.min(6, Math.floor(((x - L.area.x) / L.area.w) * 7)));
      if (d > today) g.toast(`${nameOf(d)}'s calls are not posted yet.`, 2000);
      else turn(d);
      return;
    }
    if (y > L.goal && y < L.goal + L.goalH) {
      const next = track[paid(scrolls)];
      g.toast(next ? `${num(next.need - scrolls)} more scroll${next.need - scrolls === 1 ? '' : 's'} for the next prize.` : 'Every prize of the week is yours!', 2200);
      return;
    }
    for (const [name, px, py, ph] of S.who) {
      const s = size(name, ph);
      if (Math.abs(x - L.x(px)) < s.h * 0.36 && y < L.y(py) && y > L.y(py) - s.h * 0.95 && !(x > L.area.x && x < L.area.x + L.area.w && y < L.area.y + L.area.h && y > L.area.y)) { cheer = 1.6; return; }
    }
    const list = days[page] || [];
    for (let i = 0; i < list.length; i++) {
      if (y < L.cardY(i) || y > L.cardY(i) + L.cardH || x < L.area.x || x > L.area.x + L.area.w) continue;
      const m = list[i];
      g.toast(m.done ? 'Done! It earned a scroll.' : `${num(m.need - m.have)} to go. It counts in levels you win.`, 2000);
      return;
    }
  };
  intro();

  // ---- drawing ----
  const stampX = () => L.area.x + L.area.w * 0.035 + L.cardH * 0.42;
  const trackX = (n) => L.cx - L.goalW / 2 + 18 + (L.goalW - 36) * (n / goalAll);
  const size = (name, ph) => { // an animal's whole picture on screen
    const f = CALLSHEET.full[name];
    const h = ph * L.u * L.k;
    return { h, w: (h * f[0]) / f[1] };
  };
  // A picture placed as its whole painted frame: middle across, bottom.
  function whole(ctx, n, full, cx, by, w, h) {
    const [ax, ay, aw, ah, ox, oy] = CALLSHEET.at[n];
    const kx = w / full[0], ky = h / full[1];
    ctx.drawImage(pics.sheet, ax, ay, aw, ah, cx - w / 2 + ox * kx, by - h + oy * ky, (aw / CALLSHEET.keep[n]) * kx, (ah / CALLSHEET.keep[n]) * ky);
  }
  // A picture filling a box.
  function fill(ctx, n, x, y, w, h) {
    const [ax, ay, aw, ah] = CALLSHEET.at[n];
    ctx.drawImage(pics.sheet, ax, ay, aw, ah, x, y, w, h);
  }

  function backdrop(ctx) {
    const { naturalWidth: w, naturalHeight: h } = pics.bg;
    const k = Math.max(g.w / w, g.h / h);
    const line = (S.bottom / 2340) * h;
    const y = Math.min(0, Math.max(g.h - h * k, L.foot - line * k)); // its floor where the animals stand
    ctx.drawImage(pics.bg, (g.w - w * k) / 2, y, w * k, h * k);
  }

  function animals(ctx, t, front) {
    const up = cheer > 0;
    if (!L.k) return;
    S.who.forEach(([name, px, py, ph, inFront], n) => {
      if (inFront !== front) return;
      const s = size(name, ph);
      const hop = still || !up ? 0 : Math.abs(Math.sin(t * 6.5 + n * 0.9)) * s.h * 0.045;
      const x = L.x(px), y = L.y(py) + L.lift;
      if (inFront) {
        ctx.fillStyle = 'rgba(60,30,10,.25)';
        ctx.beginPath(); ctx.ellipse(x, y - 4, s.h * 0.3, s.h * 0.035, 0, 0, TAU); ctx.fill();
      }
      ctx.save();
      ctx.translate(x, y - hop);
      if (!still && !up) ctx.scale(1, 1 + Math.sin(t * 2.2 + n) * 0.009);
      whole(ctx, `${name}-${up ? 'cheer' : 'work'}`, CALLSHEET.full[name], 0, 0, s.w, s.h);
      ctx.restore();
    });
  }

  function token(ctx, x, y, r, text, colors) {
    ctx.fillStyle = PAINT.rim; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    const f = ctx.createLinearGradient(0, y - r, 0, y + r);
    f.addColorStop(0, colors[0]); f.addColorStop(1, colors[1]);
    ctx.fillStyle = f; ctx.beginPath(); ctx.arc(x, y, r * 0.86, 0, TAU); ctx.fill();
    fitText(ctx, text, x, y + 1, r * 1.05, r * 1.45, '#fff', 'rgba(60,10,20,.55)');
  }
  function callPicture(ctx, m, x, y, s) {
    if (m.kind === 'fire') powerIcon(ctx, m.power, x, y, s);
    else if (m.kind === 'clear') pieceIcon(ctx, m.color, x, y, s);
    else if (m.kind === 'movesLeft') token(ctx, x, y, s * 0.46, `+${m.moves}`, ['#5ab4f0', '#1f62b8']);
    else if (m.kind === 'hardFirst') token(ctx, x, y, s * 0.46, '1st', PAINT.token);
    else {
      const b = CALLSHEET.at.trophy, h = s * 0.98;
      fill(ctx, 'trophy', x - (h * b[2]) / b[3] / 2, y - h / 2, (h * b[2]) / b[3], h);
    }
  }

  function roll(ctx, x, y, s) { // a scroll
    ctx.save();
    ctx.translate(x, y); ctx.rotate(-0.12); ctx.scale(s / 40, s / 40);
    const f = ctx.createLinearGradient(0, -18, 0, 18);
    f.addColorStop(0, LOOK.roll[0]); f.addColorStop(1, LOOK.roll[1]);
    ctx.strokeStyle = LOOK.rollEdge; ctx.lineWidth = 2.4; ctx.fillStyle = f;
    rr(ctx, -13, -15, 26, 30, 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = LOOK.rollEdge;
    for (const ly of [-6, 0, 6]) { rr(ctx, -8, ly - 1.2, ly === 6 ? 10 : 16, 2.4, 1.2); ctx.fill(); }
    for (const ry of [-16, 16]) { ctx.fillStyle = LOOK.roll[0]; rr(ctx, -18, ry - 4.5, 36, 9, 4.5); ctx.fill(); ctx.stroke(); }
    ctx.restore();
  }

  // Words on one or two lines, as large as they fit.
  function lines(ctx, text, x, y, size0, maxW, color) {
    ctx.save();
    ctx.font = `${size0}px Signika, system-ui, sans-serif`;
    const wide = ctx.measureText(text).width;
    let out = [text];
    if (wide > maxW * 1.12 && L.cardH > 50) {
      const w = text.split(' ');
      let best = Infinity;
      for (let i = 1; i < w.length; i++) {
        const a = w.slice(0, i).join(' '), b = w.slice(i).join(' ');
        const m = Math.max(ctx.measureText(a).width, ctx.measureText(b).width);
        if (m < best) { best = m; out = [a, b]; }
      }
    }
    ctx.restore();
    const s = out.length === 2 ? Math.min(size0 * 0.86, L.cardH * 0.225) : size0;
    out.forEach((l, i) => fitText(ctx, l, x, y + (i - (out.length - 1) / 2) * s * 1.02, s, maxW, color, LOOK.edge, 'left'));
  }

  function card(ctx, m, key, i, x, dt, t) {
    const y = L.cardY(i), h = L.cardH, w = L.area.w;
    panel(ctx, x, y, w, h, Math.min(16, h * 0.2), LOOK.card);
    const done = stamped.has(key);
    const px = x + w * 0.035 + h * 0.42, s = h * 0.62;
    if (!done) callPicture(ctx, m, px, y + h / 2, s);
    const tx = px + h * 0.42, tw = x + w * 0.955 - tx;
    lines(ctx, m.text, tx, y + h * (done ? 0.36 : 0.35), Math.min(21, Math.max(16, h * 0.25)), tw, LOOK.ink);
    if (done) fitText(ctx, 'Done: 1 scroll', tx, y + h * 0.73, Math.min(17, Math.max(13.5, h * 0.2)), tw, LOOK.done, LOOK.edge, 'left');
    else {
      const have = shownHave.get(key).step(dt);
      const label = `${num(Math.round(have))}/${num(m.need)}`;
      const bh = Math.max(11, h * 0.17), lw = Math.min(tw * 0.36, Math.max(46, h * 0.62));
      bar(ctx, tx, y + h * 0.73 - bh / 2, tw - lw - 6, bh, have / m.need, LOOK.fill);
      fitText(ctx, label, x + w * 0.955, y + h * 0.73 + 0.5, Math.min(17, Math.max(13.5, h * 0.2)), lw, LOOK.words, LOOK.edge, 'right');
    }
    if (done) {
      const age = stamped.get(key) + dt;
      stamped.set(key, age);
      const sz = h * 0.7 * (1 + 0.14 * Math.max(0, 1 - age * 5));
      ctx.save(); ctx.translate(px, y + h / 2); ctx.rotate(-0.16);
      fill(ctx, 'stamp', -sz / 2, -sz / 2, sz, sz);
      ctx.restore();
    }
  }

  function dayRow(ctx, t) {
    const r = L.dayR;
    for (let d = 0; d < 7; d++) {
      const x = dayX(d), y = L.dayY, list = days[d];
      const nDone = list ? list.filter((m, i) => stamped.has(keyOf(d, i))).length : 0;
      const full = list && nDone === list.length, on = d === page;
      const rad = on ? r * 1.12 : r;
      ctx.save();
      if (!list) ctx.globalAlpha = 0.5;
      ctx.fillStyle = on ? '#fff3c4' : LOOK.rim; ctx.beginPath(); ctx.arc(x, y, rad + 2, 0, TAU); ctx.fill();
      const c = on ? LOOK.dayOn : full ? LOOK.dayDone : LOOK.day;
      const f = ctx.createLinearGradient(0, y - rad, 0, y + rad);
      f.addColorStop(0, c[0]); f.addColorStop(1, c[1]);
      ctx.fillStyle = f; ctx.beginPath(); ctx.arc(x, y, rad, 0, TAU); ctx.fill();
      bigText(ctx, full && !on ? '✓' : nameOf(d)[0], x, y + 1, rad * 1.15, on || full ? '#fff' : LOOK.ink, LOOK.edge);
      ctx.restore();
      if (list && !full && !on) { // calls still open that day
        ctx.fillStyle = '#e0283f'; ctx.beginPath(); ctx.arc(x + rad * 0.8, y - rad * 0.75, r * 0.46, 0, TAU); ctx.fill();
        bigText(ctx, String(list.length - nDone), x + rad * 0.8, y - rad * 0.75 + 0.5, r * 0.72, '#fff', LOOK.edge);
      }
    }
  }

  function pages(ctx, dt, t) {
    slide += (page - slide) * Math.min(1, dt * 11);
    if (Math.abs(page - slide) < 0.002) slide = page;
    ctx.save();
    ctx.beginPath(); ctx.rect(L.area.x - 5, L.area.y - 10, L.area.w + 10, L.area.h + 20); ctx.clip();
    for (let d = 0; d <= today; d++) {
      const x = L.area.x + (d - slide) * (L.area.w + 14) + pull;
      if (x > L.area.x + L.area.w + 5 || x + L.area.w < L.area.x - 5) continue;
      (days[d] || []).forEach((m, i) => card(ctx, m, keyOf(d, i), i, x, dt, t));
    }
    ctx.restore();
  }

  function stamps(ctx, dt) {
    for (let k = falling.length - 1; k >= 0; k--) {
      const o = falling[k];
      o.age += dt;
      const p = clamp01(o.age / SLAM), sz = L.cardH * 0.7 * lerp(still ? 1 : 2.6, 1, p * p);
      ctx.save();
      ctx.globalAlpha = clamp01(p * 2.5);
      ctx.translate(stampX(), L.cardY(o.c.i) + L.cardH / 2 - (1 - p * p) * L.cardH * 0.8);
      ctx.rotate(-0.16 - (1 - p) * 0.5);
      fill(ctx, 'stamp', -sz / 2, -sz / 2, sz, sz);
      ctx.restore();
      if (p >= 1) { falling.splice(k, 1); land(o.c); }
    }
    for (let k = rolls.length - 1; k >= 0; k--) {
      const o = rolls[k];
      o.age += dt;
      const p = ease.inOut(clamp01(o.age / FLY));
      roll(ctx, lerp(o.x, L.cx - L.goalW / 2 + 30, p) + Math.sin(p * Math.PI) * 50, lerp(o.y, L.goal + 24, p), lerp(46, 34, p));
      if (o.age >= FLY) { rolls.splice(k, 1); scrollLands(); }
    }
  }

  // The week's prizes, on an ivory card under the sign.
  function goal(ctx, dt) {
    bump = Math.max(0, bump - dt * 3.5);
    const w = L.goalW, x = L.cx - w / 2, y = L.goal, h = L.goalH;
    panel(ctx, x, y, w, h, 18, LOOK.card);
    roll(ctx, x + 30, y + 23, 30 * (1 + 0.3 * Math.sin(bump * Math.PI)));
    const nPaid = paid(scrolls), next = track[nPaid];
    fitText(ctx, `${num(scrolls)} scroll${scrolls === 1 ? '' : 's'}`, x + 54, y + 23, 21, w * 0.27, LOOK.words, LOOK.edge, 'left');
    if (next) {
      const right = x + w - 12;
      prizeTag(ctx, next.reward, right, y + 22, 17, false, 2, right);
      fitText(ctx, `${num(next.need - scrolls)} more for`, right - prizeWide(ctx, next.reward) - 7, y + 23, 15, w * 0.24, LOOK.quiet, LOOK.edge, 'right');
    } else fitText(ctx, 'Every prize won!', x + w - 16, y + 23, 19, w * 0.46, LOOK.done, LOOK.edge, 'right');
    bar(ctx, x + 18, y + 44, w - 36, 11, scrolls / goalAll, LOOK.fill);
    track.forEach((s, i) => {
      const mx = Math.min(trackX(s.need), x + w - 22), got = i < nPaid, r = 9;
      ctx.fillStyle = LOOK.rim; ctx.beginPath(); ctx.arc(mx, y + 49.5, r + 1.6, 0, TAU); ctx.fill();
      ctx.fillStyle = got ? '#2f9e45' : '#fff8e6'; ctx.beginPath(); ctx.arc(mx, y + 49.5, r, 0, TAU); ctx.fill();
      bigText(ctx, got ? '✓' : String(s.need), mx, y + 50, 11.5, got ? '#fff' : LOOK.words, LOOK.edge);
    });
  }
  const wides = new Map();
  function prizeWide(ctx, reward) { // how wide a prize's tag is (measured once)
    if (!wides.has(reward)) {
      ctx.save(); ctx.globalAlpha = 0;
      let lo = 0; const real = ctx.measureText.bind(ctx);
      ctx.font = `${17 * 0.8}px Signika, system-ui, sans-serif`;
      const texts = [reward.coins && num(reward.coins), reward.packs && `x${reward.packs}`, ...Object.values(reward.boosters || {}).map((n) => `x${n}`), reward.boost && `${reward.boost.minutes}m`].filter(Boolean).slice(0, 2);
      texts.forEach((s, i) => { lo += 20 + real(s).width + (i ? 7 : 0); });
      wides.set(reward, lo + 16);
      ctx.restore();
    }
    return wides.get(reward);
  }

  function drawSign(ctx) {
    if (!sign.ok()) return;
    const b = signBox(SIGN_ART, L.cx, L.signY, L.signW);
    signPiece(ctx, 'sign', L.cx, L.signY, L.signW);
    fitText(ctx, v.title, L.cx, b.y + b.h * 0.27, b.h * 0.36, b.w - 10, PAINT.words);
    fitText(ctx, page === today ? 'Today' : nameOf(page), L.cx, b.y + b.h * 0.71, b.h * 0.46, b.w - 10, PAINT.words);
    if (v.endsAt) clockText(ctx, v.endsAt, L.cx, L.signY + L.signH / 2 + 10, 14);
  }

  g.draw = (ctx, dt, t) => {
    ctx.fillStyle = LOOK.behind;
    ctx.fillRect(0, 0, g.w, g.h);
    cheer = Math.max(0, cheer - dt);
    thud = Math.max(0, thud - dt * 6);
    if (pics.ok()) {
      backdrop(ctx);
      animals(ctx, t, false);
      ctx.save();
      if (!still) ctx.translate(0, Math.sin(thud * Math.PI) * 3);
      const B = L.board;
      whole(ctx, `board-${S.name}`, B.full, B.x + B.w / 2, B.y + B.h, B.w, B.h);
      dayRow(ctx, t);
      pages(ctx, dt, t);
      ctx.restore();
      animals(ctx, t, true);
      stamps(ctx, dt);
    }
    goal(ctx, dt);
    drawSign(ctx);
    sparks(ctx, fx, dt);
    floaters(ctx, words, dt);
  };
  return g;
}
