// THE PROP ROOM: three painted rooms, one for each collection event (rules in
// meta/events/ladder.js). Roses has a mouse, Lanterns a red panda, Ninja
// Stars a raccoon. The room's prop keeper stands in front of a tall set of
// shelves, one shelf per step, and tosses up what you collected since the
// last look: the props line up on the shelf you are filling, and when it is
// full its present pops open. The gold chest on the highest shelf is the
// grand prize. Drag to look up and down; tap a present to see what it asks.
// When something was gained, a "Tap to stock!" ring waits on the keeper first.
// Pictures: tools/art/pack_proproom.py.
import {
  openGame, panel, bigText, burst, sparks, floaters, rays, rr, ease, clamp01, lerp, TAU,
} from './kit.js';
import {
  num, clockText, counter, seenNote, scroller, footer, bar, powerIcon, pieceIcon, prizeTag,
} from './showkit.js';
import { PAINT, loadPics, pieces, signBox, fitText } from './painted.js';
import { BALLOON_ART as SIGN_ART } from '../../art/balloon.js'; // (the carved sign is on that sheet)
import { PROPROOM } from '../../art/proproom.js';

// ---- Look (tunable) ----
const LOOK = {
  behind: '#f7e6c8',                       // before the picture is here
  words: PAINT.words, quiet: '#8a5a4a', done: '#1f7a35', edge: 'rgba(0,0,0,0)',
  card: ['#fffdf6', '#fdf1da'],
  fill: ['#ffe066', '#f09a10'],            // the bar
  glow: 'rgba(255,240,170,.5)',            // behind the shelf you are filling
  shade: 'rgba(60,25,5,.22)',              // on the shelves still to come
  need: '#6a3208',                         // the numbers on the planks
};
// Each room: how far down its picture the floor starts, its prop keeper, and
// where its feet (across) and the prop in its paw ([wait, cheer]) are in the
// painted picture, 1000 wide.
const ROOMS = {
  roses: { floor: 0.78, who: 'mouse', feet: 425, paw: [[150, 420], [160, 300]], word: 'Roses' },
  lanterns: { floor: 0.815, who: 'redpanda', feet: 385, paw: [[150, 390], [110, 380]], word: 'Lanterns' },
  stars: { floor: 0.776, who: 'raccoon', feet: 430, paw: [[185, 400], [190, 345]], word: 'Ninja Stars', holds: 0.3 },
};
export const roomFor = (collect) => (collect && collect.made !== undefined ? 'stars' : collect && collect.color === 3 ? 'lanterns' : 'roses');

const GIFTS = ['gift-blue', 'gift-pink', 'gift-green', 'gift-red', 'chest-silver']; // in turn, from the lowest shelf
const SHELF = { w: 0.82, max: 370, ratio: 0.34, plank: 0.83 }; // width of the screen; height by width; where the plank's top is
const BOX_TALL = 0.58;    // a closed present, by shelf height
const SPOTS = [-0.33, -0.25, -0.17, 0.17, 0.25, 0.33]; // where the props line up on a shelf
const TOSS = 0.75;        // seconds a prop is in the air

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const art = {};
let sign = null;
function loadArt(room) {
  if (!art[room]) art[room] = loadPics({ bg: `proproom-bg-${room}`, sheet: 'proproom' });
  if (!sign) sign = loadPics({ sheet: 'balloon' });
  return art[room];
}

export function openPropRoom(api) {
  let v = api.view();
  if (!v || !v.game) return null;
  const room = roomFor(v.game.collect);
  const R = ROOMS[room];
  const pics = loadArt(room);
  const piece = pieces(sign, SIGN_ART);
  const g = openGame({ title: v.title, top: LOOK.behind, bottom: LOOK.behind, onClose: () => api.changed() });
  g.root.classList.add('mg-painted', 'mg-pale'); // the picture fills the screen (ui/games/games.css)
  const still = reduced();
  const fx = [], words = [], air = [];
  const L = {};
  const sc = scroller(); // sc.y = how far up we have looked from the lowest shelf
  const seen = seenNote(api, v);
  const before = seen.get();
  const have = counter(0);
  const popAt = new Map(); // shelf -> seconds since its present opened
  let placed = false;
  let follow = true;       // the view stays with the shelf being filled, until you drag
  let cheer = 0;           // seconds of cheering left
  let toss = 0;            // the keeper's little jump as a prop leaves its paw

  function refresh() {
    v = api.view();
    if (!v || !v.game) { g.close(); return; }
    footer(g, api);
    g.note(room === 'stars' ? 'Make Ninja Stars in levels you win.' : `Clear ${R.word} in levels you win.`);
  }
  refresh();
  if (!v || !v.game) return g;

  // ---- since the last look ----
  const sizes = v.steps.map((s) => s.need);
  const count = sizes.length;
  const G0 = v.game;
  const totalOf = (step, n) => sizes.slice(0, step).reduce((a, b) => a + b, 0) + n;
  const nowTotal = totalOf(G0.step, G0.have);
  const thenTotal = before && Number.isFinite(before.total) ? Math.min(before.total, nowTotal) : nowTotal;
  const gained = nowTotal - thenTotal;
  let shown = 0; // the shelf being filled on screen
  let rest = thenTotal;
  while (shown < count && rest >= sizes[shown]) rest -= sizes[shown++];
  have.v = have.to = rest;
  seen.set({ total: nowTotal, step: G0.step, have: G0.have });

  function layout() {
    const root = g.root.getBoundingClientRect();
    const head = g.head.getBoundingClientRect();
    const seq = g.root.querySelector('.mg-seq');
    L.cx = g.w / 2;
    L.sw = Math.min(g.w * SHELF.w, SHELF.max);
    L.sh = L.sw * SHELF.ratio;
    L.signW = Math.min(g.w - 2 * 58, 330);
    L.signH = (L.signW * SIGN_ART.sign[3]) / SIGN_ART.sign[2];
    L.signY = head.top - root.top + Math.max(6, (head.height - L.signH) / 2) + L.signH / 2;
    L.card = Math.max(L.signY + L.signH / 2 + 22, seq ? seq.getBoundingClientRect().bottom - root.top : 0) + 4;
    L.cardH = 62;
    L.top = L.card + L.cardH / 2; // the shelves pass behind the card
    L.foot = g.foot.getBoundingClientRect().top - root.top;
    L.base = L.foot - Math.max(26, Math.min(56, g.h * 0.06)); // where the shelves stand on the floor
    L.tall = Math.min(L.sh * 1.5, (L.base - L.card - L.cardH) * 0.42); // the keeper
    const topH = (L.sw * PROPROOM.at['shelf-top'][3]) / PROPROOM.at['shelf-top'][2];
    const view = L.base - (L.card + L.cardH + 6);
    sc.min = 0;
    sc.max = Math.max(0, (count + 1) * L.sh + topH - view);
    sc.clamp();
  }
  g.onResize = layout;
  layout();

  const plankY = (k) => L.base + sc.y - k * L.sh - L.sh * (1 - SHELF.plank); // the top of shelf k's plank
  // Where to look for shelf k: a little above the middle, clear of the keeper.
  const lookAt = (k) => {
    const mid = L.card + L.cardH + (L.base - L.card - L.cardH) * 0.42;
    return Math.max(sc.min, Math.min(sc.max, k * L.sh + L.sh / 2 - (L.base - mid)));
  };
  const keeperAt = () => {
    const p = PROPROOM.at[`${R.who}-wait`];
    return { x: Math.min(g.w - p[2] * 0.5 * (L.tall / p[3]) - 2, L.cx + L.sw * 0.36), y: L.base + (L.foot - L.base) * 0.55 };
  };
  const pawAt = (up) => {
    const at = keeperAt();
    const k = L.tall / PROPROOM.at[`${R.who}-wait`][3];
    const [px, py] = R.paw[up ? 1 : 0];
    return { x: at.x + (px - 500) * PROPROOM.animal * k, y: at.y + (py - 1188) * PROPROOM.animal * k };
  };

  // One prop: the collected gem, or the Ninja Star.
  const prop = (ctx, x, y, s) => (room === 'stars' ? powerIcon(ctx, v.game.collect.made, x, y, s) : pieceIcon(ctx, v.game.collect.color, x, y, s));

  // ---- the gain: props fly from the keeper's paw to the shelf ----
  function openShelf(k) {
    popAt.set(k, 0);
    cheer = 2.2;
    const y = plankY(k) - L.sh * 0.35;
    burst(fx, L.cx, y, { n: 34, colors: ['#ffe070', '#fff', '#ff9ac0'], speed: 300, size: 5, kind: 'star', life: 1 });
    words.push({ text: k === count - 1 ? 'The last shelf!' : 'Shelf full!', x: L.cx, y: y - 6, age: 0, size: 30, color: '#fff', stroke: PAINT.dark, life: 1.3 });
  }
  function advance(amount) {
    have.to += amount;
    while (shown < v.game.step && have.to >= sizes[shown] - 0.001) {
      have.to -= sizes[shown];
      have.v = 0;
      openShelf(shown);
      shown++;
    }
  }
  function settle() { // exactly what the rules say, whatever the rounding
    while (shown < v.game.step) { openShelf(shown); shown++; }
    have.to = v.game.have;
    if (shown >= count) have.v = have.to = 0;
  }
  const pause = (ms) => new Promise((r) => setTimeout(r, ms));
  let landed = false;
  let left = 0; // props still to toss
  let wait = 0;
  let share = 0;
  async function intro() {
    await pause(250);
    if (g.closed) return;
    if (gained <= 0) { landed = true; g.showDone(); return; }
    const at = keeperAt();
    await g.waitTap(at.x, at.y - L.tall * 0.5, 'Tap to stock!');
    if (g.closed) return;
    follow = true;
    left = Math.min(22, Math.max(3, Math.round(gained)));
    share = gained / left;
    words.push({ text: `+${num(gained)}`, x: at.x, y: at.y - L.tall - 8, age: 0, size: 32, color: '#fff', stroke: PAINT.dark, life: 1.5 });
    for (let k = 0; k < 150 && !g.closed && !landed; k++) await pause(100);
    if (g.closed) return;
    if (!landed) { left = 0; air.length = 0; landed = true; settle(); } // (the screen was asleep)
    if (popAt.size) await pause(900);
    if (g.closed) return;
    if (v.game.step >= count && G0.grand && thenTotal < nowTotal) await g.prize(G0.grand, 'Grand prize!', 'Every shelf is full. Bravo!');
    if (!g.closed) g.showDone();
  }

  g.onDrag = {
    start(x, y) { sc.start(-y); },
    move(x, y) { sc.move(-y); if (sc.moved > 6) follow = false; },
    end() { sc.end(); }, cancel() { sc.end(); },
  };
  g.onTap = (x, y) => {
    burst(fx, x, y, { n: 8, colors: ['#fff', '#ffe070'], speed: 120, size: 3, gravity: 0, life: 0.4 });
    const at = keeperAt();
    if (Math.abs(x - at.x) < L.tall * 0.42 && y > at.y - L.tall && y < at.y + 8) { cheer = 1.8; return; }
    if (y < L.card + L.cardH || y > L.base || Math.abs(x - L.cx) > L.sw / 2) return;
    const k = Math.floor((L.base + sc.y - y) / L.sh);
    if (k < 0 || k > count) return;
    if (k === count) g.toast(shown >= count ? 'The grand prize is yours!' : 'The grand prize: fill every shelf to open it.', 2200);
    else if (k < shown) g.toast(`Shelf ${k + 1} is full. Its prize is in your tray.`, 2200);
    else if (k === shown) g.toast(`Shelf ${k + 1}: ${num(Math.max(0, sizes[k] - have.to))} more ${R.word} to open it.`, 2200);
    else g.toast(`Shelf ${k + 1} asks for ${num(sizes[k])} ${R.word}.`, 2200);
  };
  intro();

  // ---- drawing ----
  const pic = (ctx, n, x, y, k) => { // a picture standing on (x, y)
    const [ax, ay, aw, ah] = PROPROOM.at[n];
    ctx.drawImage(pics.sheet, ax, ay, aw, ah, x - PROPROOM.mid[n] * k, y - ah * k, aw * k, ah * k);
  };

  function backdrop(ctx) {
    const { naturalWidth: w, naturalHeight: h } = pics.bg;
    const line = L.base - 8, at = R.floor * h;
    const k = Math.max(g.w / w, line / at, (g.h - line) / (h - at));
    // stretched sideways a little less than it grows, so the sides stay in sight
    const kw = Math.max(g.w / w, Math.min(k, (g.w / w) * 1.12));
    ctx.drawImage(pics.bg, (g.w - w * kw) / 2, line - at * k, w * kw, h * k);
    return () => { // the floor again, in front of the shelves that sink behind it
      ctx.save();
      ctx.beginPath(); ctx.rect(0, L.base, g.w, g.h - L.base); ctx.clip();
      ctx.drawImage(pics.bg, (g.w - w * kw) / 2, line - at * k, w * kw, h * k);
      const f = ctx.createLinearGradient(0, L.base, 0, L.base + 16);
      f.addColorStop(0, 'rgba(70,35,10,.45)'); f.addColorStop(1, 'rgba(70,35,10,0)');
      ctx.fillStyle = f;
      ctx.fillRect(L.cx - L.sw / 2 + 2, L.base, L.sw - 4, 16);
      ctx.restore();
    };
  }

  function check(ctx, x, y, r) {
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, r + 2, 0, TAU); ctx.fill();
    ctx.fillStyle = '#2f9e45'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    bigText(ctx, '✓', x, y + 0.5, r * 1.5, '#fff', LOOK.edge);
  }

  function shelf(ctx, k, dt, t) {
    const y = plankY(k);
    const top = L.base + sc.y - (k + 1) * L.sh;
    if (top > L.base || top + L.sh < L.top) return;
    const x0 = L.cx - L.sw / 2;
    const [ax, ay, aw, ah] = PROPROOM.at.shelf;
    ctx.drawImage(pics.sheet, ax, ay, aw, ah, x0, top, L.sw, L.sh + 0.6);
    const grand = k === count;
    const done = k < shown || (grand && shown >= count);
    const cur = k === shown && !grand;
    if (!done && !cur && !grand) { // still to come: a little shade behind its present
      ctx.fillStyle = LOOK.shade;
      ctx.fillRect(x0 + L.sw * 0.11, top + L.sh * 0.03, L.sw * 0.78, L.sh * (SHELF.plank - 0.03));
    }
    if (cur) { // the light is on over the shelf you are filling
      const f = ctx.createRadialGradient(L.cx, y - L.sh * 0.3, 4, L.cx, y - L.sh * 0.3, L.sw * 0.42);
      f.addColorStop(0, LOOK.glow); f.addColorStop(1, 'rgba(255,240,170,0)');
      ctx.save();
      ctx.beginPath(); ctx.rect(x0 + L.sw * 0.11, top + L.sh * 0.03, L.sw * 0.78, L.sh * (SHELF.plank - 0.03)); ctx.clip();
      ctx.globalAlpha = still ? 1 : 0.85 + 0.15 * Math.sin(t * 3);
      ctx.fillStyle = f; ctx.fillRect(x0, top, L.sw, L.sh);
      ctx.restore();
    }
    // the props in a row, more of them as the shelf fills
    const s = L.sh * 0.3;
    const part = done && !grand ? 1 : cur ? clamp01(have.v / sizes[k]) : 0;
    const nProps = Math.floor(part * SPOTS.length + 0.001);
    for (let i = 0; i < nProps; i++) prop(ctx, L.cx + SPOTS[i] * L.sw, y - s * 0.46 + (i % 2 ? 2 : 0), s);
    // the present
    const n = grand ? 'chest-gold' : GIFTS[k % GIFTS.length];
    const scale = (BOX_TALL * L.sh) / (800 * PROPROOM.box) * (grand ? 1.12 : 1);
    let pa = popAt.get(k);
    if (pa !== undefined) { pa += dt; popAt.set(k, pa); }
    if (grand) rays(ctx, L.cx, y - L.sh * 0.3, L.sh * 0.62, still ? 0 : t, 'rgba(255,225,120,.4)', 12);
    if (pa !== undefined && pa < 3) rays(ctx, L.cx, y - L.sh * 0.35, L.sh * 0.7 * ease.out(clamp01(pa / 0.3)), t, LOOK.glow, 12);
    const jump = pa !== undefined && pa < 0.5 && !still ? Math.sin((pa / 0.5) * Math.PI) * L.sh * 0.12 : 0;
    const wig = cur && !still ? Math.sin(t * 9) * 0.05 * Math.max(0, Math.sin(t * 1.1)) : 0;
    ctx.fillStyle = 'rgba(40,15,0,.35)';
    ctx.beginPath(); ctx.ellipse(L.cx, y + 1, L.sh * 0.3, L.sh * 0.035, 0, 0, TAU); ctx.fill();
    ctx.save();
    ctx.translate(L.cx, y + 2 - jump);
    ctx.rotate(wig);
    pic(ctx, `${n}-${done ? 'open' : 'closed'}`, 0, 0, scale);
    ctx.restore();
    // on the plank: what it asks for, and its prize as a price tag
    const py = top + L.sh * 0.925;
    if (grand) fitText(ctx, 'Grand', x0 + L.sw * 0.16, py, L.sh * 0.15, L.sw * 0.16, LOOK.need);
    else if (done) check(ctx, x0 + L.sw * 0.13, py, L.sh * 0.075);
    else {
      prop(ctx, x0 + L.sw * 0.115, py, L.sh * 0.18);
      fitText(ctx, num(sizes[k]), x0 + L.sw * 0.155, py + 0.5, L.sh * 0.155, L.sw * 0.12, LOOK.need, LOOK.edge, 'left');
    }
    prizeTag(ctx, grand ? v.game.grand : v.steps[k].reward, L.cx, py, Math.max(12, L.sh * 0.135), done, 2);
  }

  function unit(ctx, dt, t) {
    ctx.save();
    ctx.beginPath(); ctx.rect(0, L.top, g.w, L.base - L.top); ctx.clip();
    for (let k = 0; k <= count; k++) shelf(ctx, k, dt, t);
    const [ax, ay, aw, ah] = PROPROOM.at['shelf-top'];
    const h = (L.sw * ah) / aw;
    ctx.drawImage(pics.sheet, ax, ay, aw, ah, L.cx - L.sw / 2, L.base + sc.y - (count + 1) * L.sh - h, L.sw, h + 0.6);
    ctx.restore();
  }

  function keeper(ctx, dt, t) {
    cheer = Math.max(0, cheer - dt);
    toss = Math.max(0, toss - dt * 5);
    const up = cheer > 0 || toss > 0.25;
    const at = keeperAt();
    const k = L.tall / PROPROOM.at[`${R.who}-wait`][3];
    const hop = still ? 0 : cheer > 0 ? Math.abs(Math.sin(t * 6.5)) * L.tall * 0.06 : Math.sin(toss * Math.PI) * L.tall * 0.05;
    ctx.fillStyle = 'rgba(60,30,10,.28)';
    ctx.beginPath(); ctx.ellipse(at.x + (R.feet - 500) * PROPROOM.animal * k, at.y - 4, L.tall * 0.3, L.tall * 0.04, 0, 0, TAU); ctx.fill();
    ctx.save();
    ctx.translate(at.x, at.y - hop);
    if (!still && !up) ctx.scale(1 - Math.sin(t * 2.4) * 0.008, 1 + Math.sin(t * 2.4) * 0.012);
    if (R.holds && !(toss > 0.5)) { // the Ninja Star between its claws
      const p = pawAt(up);
      ctx.save();
      ctx.translate(p.x - at.x, p.y - at.y);
      ctx.rotate(still ? 0 : cheer > 0 ? t * 5 : Math.sin(t * 1.6) * 0.15);
      powerIcon(ctx, v.game.collect.made, 0, 0, L.tall * R.holds);
      ctx.restore();
    }
    pic(ctx, `${R.who}-${up ? 'cheer' : 'wait'}`, 0, 0, k);
    ctx.restore();
  }

  function flying(ctx, dt) {
    if (left > 0) {
      wait -= dt;
      if (wait <= 0) {
        left--;
        wait = 0.11;
        toss = 1;
        const p = pawAt(true);
        air.push({ x: p.x, y: p.y, age: 0, spin: Math.random() * 2 + 2, to: SPOTS[air.length % SPOTS.length], last: left === 0 });
      }
    }
    for (let i = air.length - 1; i >= 0; i--) {
      const o = air[i];
      o.age += dt;
      const k = clamp01(o.age / TOSS);
      const tx = L.cx + o.to * L.sw, ty = Math.max(L.card + L.cardH + 10, plankY(Math.min(shown, count - 1)) - L.sh * 0.15);
      const x = lerp(o.x, tx, k), y = lerp(o.y, ty, k) - Math.sin(k * Math.PI) * L.sh * 0.8;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(still ? 0 : o.spin * o.age * 3);
      prop(ctx, 0, 0, L.sh * lerp(0.42, 0.3, k));
      ctx.restore();
      if (k >= 1) {
        air.splice(i, 1);
        advance(share);
        burst(fx, tx, ty, { n: 4, colors: ['#fff', '#ffe070'], speed: 90, size: 3, gravity: 0, life: 0.3 });
        if (o.last) { settle(); landed = true; }
      }
    }
  }

  // What you are filling now, on an ivory card under the sign.
  function goal(ctx, t) {
    const w = Math.min(L.sw + 22, g.w - 20), x = L.cx - w / 2, y = L.card, h = L.cardH;
    panel(ctx, x, y, w, h, 18, LOOK.card);
    const all = shown >= count;
    prop(ctx, x + 34, y + h / 2, still ? 44 : 44 + Math.sin(t * 3) * 1.5);
    const bx = x + 64, bw = w - 64 - 16;
    if (all) {
      fitText(ctx, 'Every shelf is full!', bx, y + h / 2 + 1, 24, bw, LOOK.done, LOOK.edge, 'left');
      return;
    }
    const n = Math.min(Math.round(have.v), sizes[shown]);
    fitText(ctx, `Shelf ${shown + 1} of ${count}`, bx, y + 19, 20, bw * 0.55, LOOK.words, LOOK.edge, 'left');
    fitText(ctx, `${num(n)} / ${num(sizes[shown])}`, bx + bw, y + 19, 20, bw * 0.42, LOOK.words, LOOK.edge, 'right');
    bar(ctx, bx, y + 34, bw, 16, have.v / sizes[shown], LOOK.fill);
  }

  function drawSign(ctx) {
    if (!sign.ok()) return;
    const b = signBox(SIGN_ART, L.cx, L.signY, L.signW);
    piece(ctx, 'sign', L.cx, L.signY, L.signW);
    const [one, two] = v.title.split(': ');
    if (two) {
      fitText(ctx, one, L.cx, b.y + b.h * 0.27, b.h * 0.36, b.w - 10, PAINT.words);
      fitText(ctx, two, L.cx, b.y + b.h * 0.71, b.h * 0.46, b.w - 10, PAINT.words);
    } else fitText(ctx, v.title, L.cx, b.y + b.h * 0.52, b.h * 0.6, b.w - 10, PAINT.words);
    if (v.endsAt) clockText(ctx, v.endsAt, L.cx, L.signY + L.signH / 2 + 10, 14);
  }

  g.draw = (ctx, dt, t) => {
    ctx.fillStyle = LOOK.behind;
    ctx.fillRect(0, 0, g.w, g.h);
    have.step(dt);
    sc.step(dt);
    const want = lookAt(Math.min(shown, count));
    if (!placed) { placed = true; sc.to(want); } else if (follow && !sc.held) sc.to(sc.y + (want - sc.y) * Math.min(1, dt * 4));
    if (pics.ok()) {
      const floor = backdrop(ctx);
      unit(ctx, dt, t);
      floor();
      keeper(ctx, dt, t);
      flying(ctx, dt);
    }
    goal(ctx, t);
    drawSign(ctx);
    sparks(ctx, fx, dt);
    floaters(ctx, words, dt);
  };
  return g;
}
