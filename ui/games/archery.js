// THE BULLSEYE FAIR: the archery contest's own play screen (rules in
// meta/events/archery.js). A painted fairground stage (v69) that fills the
// whole screen: balloons drifting up, spinning bullseyes on posts, a duck
// parade on the water and, now and then, a big gold bullseye crossing the
// sky. Drag to aim from the bow (a dashed line shows where the arrow goes),
// let go to shoot; a quick tap shoots straight at the tap. Arrows fly
// straight and go through everything in their path, so one good line pops
// several targets.
//
// The targets and arrows themselves are makeRange() from the rules file;
// this file only draws them and passes each arrow's result to the rules:
//   api.act({ shoot: true })               spend an arrow (returns its number)
//   api.act({ score: { arrow, points } })  bank what it hit
import { addPicture } from '../eventicons.js';
import { openGame, bigText, burst, sparks, floaters, rays, rr, ease, clamp01, TAU, HOUSE } from './kit.js';
import { PAINT, loadPics, pieces, signBox, fitText, plaque, signBar } from './painted.js';
import { makeRange } from '../../meta/events/archery.js';
import { ARCHERY_ART as A } from '../../art/archery.js';

// The six balloon colors of the rules, on the four painted balloons.
const BALLOONS = ['red', 'purple', 'green', 'yellow', 'purple', 'red'];
const CHIPS = { red: ['#f0202a', '#a8000c'], yellow: ['#ffbf28', '#c97800'], green: ['#2fae30', '#0c6a18'], purple: ['#8436cc', '#40108c'] };
const LOOK = {
  aim: 'rgba(255,248,225,.95)', aimEdge: 'rgba(70,20,10,.45)',
  string: 'rgba(255,248,230,.8)', bowString: '#fff3dc',
  water: ['#7fd8ee', '#1f7fb8'], waterBack: '#1b6fa4', rail: ['#ffe9a0', '#d9a436', '#8a5a14'],
  post: ['#5a2a0c', '#c98442', '#4a1f08'],
  pierce: ['#fff3a0', '#7a1830'],                // "PIERCE x3" words: fill, outline
  up: ['#9affb0', '#0a4a1c'],                    // "Up to 5th!"
  before: '#8fd6e6',                             // shown until the pictures load
};
const BG_COUNTER = 0.832; // where the counter's top edge is in the background
const RATIO = 2534 / 1170; // the background's shape

let art = null; // { bg, sheet, ok() }
let piece = () => {};
function loadArt() {
  if (art || typeof Image === 'undefined') return;
  art = loadPics({ sheet: 'archery', bg: 'archery-bg' });
  piece = pieces(art, A);
}

// ---- Drawing pieces ----

// An arrow pointing along `angle`, its tip at (x, y).
function drawArrow(ctx, x, y, angle, len, glow = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  if (glow > 0) {
    ctx.strokeStyle = `rgba(255,240,160,${0.35 * glow})`;
    ctx.lineWidth = len * 0.22;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-len * 1.4, 0); ctx.lineTo(0, 0); ctx.stroke();
  }
  piece(ctx, 'arrow', -len * 0.56, 0, len * 1.12);
  ctx.restore();
}

function balloonPic(ctx, o, t) {
  const { x, y, r } = o;
  ctx.strokeStyle = LOOK.string;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x, y + r * 1.25);
  for (let k = 1; k <= 4; k++) ctx.lineTo(x + Math.sin(t * 3 + o.phase + k) * 3, y + r * 1.25 + k * r * 0.35);
  ctx.stroke();
  piece(ctx, BALLOONS[o.color], x, y + r * 0.08, r * 1.95);
}

// The bow, turned toward `angle`; pull = 0 (rest) ... 1 (fully drawn).
function bowPic(ctx, x, y, s, angle, pull, nocked) {
  const w = s * 3.4;
  const h = (w * A.bow[3]) / A.bow[2];
  const ty = s * 0.25;
  const back = s * 0.45 * pull;
  const half = w * 0.485;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle + Math.PI / 2);
  ctx.strokeStyle = LOOK.bowString;
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-half, ty); ctx.lineTo(0, ty + back); ctx.lineTo(half, ty); ctx.stroke();
  piece(ctx, 'bow', 0, ty - h * 0.45, w);
  ctx.restore();
  if (nocked) {
    const len = s * 1.75;
    const d = len - ty - back;
    drawArrow(ctx, x + Math.cos(angle) * d, y + Math.sin(angle) * d, angle, len, pull);
  }
}

function paintArrowChip(c, cx, cy, s) {
  const go = () => drawArrow(c, cx + s * 0.4, cy - s * 0.4, -Math.PI / 4, s);
  if (!art) return;
  if (art.sheet.complete && art.sheet.naturalWidth) go();
  else art.sheet.addEventListener('load', go, { once: true });
}

// (The badge's own arrow and bullseye: drawn, so they need no picture.)
function badgeArrow(ctx, x, y, angle, len, glow = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  if (glow > 0) {
    ctx.strokeStyle = `rgba(255,240,160,${0.35 * glow})`;
    ctx.lineWidth = len * 0.22;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-len * 1.4, 0); ctx.lineTo(0, 0); ctx.stroke();
  }
  // shaft
  ctx.strokeStyle = '#6a3a10';
  ctx.lineWidth = Math.max(2, len * 0.075);
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-len, 0); ctx.lineTo(-len * 0.1, 0); ctx.stroke();
  ctx.strokeStyle = '#e8b070';
  ctx.lineWidth = Math.max(1, len * 0.035);
  ctx.beginPath(); ctx.moveTo(-len, -0.5); ctx.lineTo(-len * 0.1, -0.5); ctx.stroke();
  // head
  ctx.fillStyle = '#dfe4f4';
  ctx.strokeStyle = '#4a5070';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(-len * 0.2, -len * 0.1); ctx.lineTo(-len * 0.15, 0); ctx.lineTo(-len * 0.2, len * 0.1); ctx.closePath();
  ctx.fill(); ctx.stroke();
  // fletching
  ctx.fillStyle = '#ff3a5a';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(-len * 0.78, 0); ctx.lineTo(-len * 1.02, s * len * 0.13); ctx.lineTo(-len * 1.08, s * len * 0.11); ctx.lineTo(-len * 0.95, 0); ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

// A bullseye face: rings from the outside in. sx squeezes it (a spinning board).
function bullseye(ctx, x, y, r, sx = 1, rings = ['#fff', '#e8183c', '#fff', '#e8183c', '#ffc21a']) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(Math.max(0.04, sx), 1);
  ctx.fillStyle = '#3a1000';
  ctx.beginPath(); ctx.arc(0, 0, r * 1.06, 0, TAU); ctx.fill();
  rings.forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.beginPath(); ctx.arc(0, 0, r * (1 - i / rings.length), 0, TAU); ctx.fill();
  });
  ctx.fillStyle = 'rgba(255,255,255,.35)';
  ctx.beginPath(); ctx.ellipse(-r * 0.3, -r * 0.4, r * 0.35, r * 0.18, -0.5, 0, TAU); ctx.fill();
  ctx.restore();
}

// ---- Badge for Home (drawn out of 100) ----
addPicture('archery', {
  types: ['archery'],
  colors: ['#e8183c', '#5a0018'],
  badge: ['#fff0d0', '#e8a040'],
  paint(ctx) {
    bullseye(ctx, 46, 54, 34);
    badgeArrow(ctx, 50, 50, -2.45 + Math.PI, 46);
    ctx.fillStyle = '#ffd21a';
    for (const [x, y] of [[78, 22], [20, 24], [84, 66]]) {
      ctx.beginPath();
      for (let k = 0; k < 8; k++) { const r = k % 2 ? 2.5 : 7; ctx.lineTo(x + Math.cos((k * TAU) / 8) * r, y + Math.sin((k * TAU) / 8) * r); }
      ctx.fill();
    }
  },
});

// ---- The screen ----
// api: { view(), act(action), play(), changed() }
export function openArchery(api) {
  loadArt();
  let v = api.view();
  if (!v || !v.game) return null;
  let R = null; // the range (targets + arrows)
  const fx = [];
  const words = [];
  let aim = null; // { x, y, age } while a finger is down
  let restAngle = -Math.PI / 2;
  let recoil = 0;
  let nudge = 0; // the "no arrows" sign, tapped
  let shownScore = v.game.score;
  let multBump = v.game.mult > 1 ? 1 : 0; // (it grew while the screen was closed)
  let chestPop = -1; // age of the step chest bursting open
  let board = false; // the standings are up
  let lastPlace = v.game.place;
  let changedTimer = 0;
  const L = {};

  const g = openGame({
    title: v.title,
    top: HOUSE.pageTop,
    bottom: HOUSE.pageBottom,
    onClose() {
      // Bank what any arrow still in flight has hit so far.
      if (R) for (const a of R.arrows) if (!a.done && a.tag !== undefined) api.act({ score: { arrow: a.tag, points: a.points } });
      clearTimeout(changedTimer);
      api.changed();
    },
  });
  g.root.classList.add('mg-painted'); // the picture fills the screen (ui/games/games.css)

  // Places on the screen: the sign on top, the range from under it to the
  // counter, the note and buttons over the counter's front.
  function layout() {
    const root = g.root.getBoundingClientRect();
    const head = g.head.getBoundingClientRect();
    const seq = g.root.querySelector('.mg-seq');
    const foot = g.foot.getBoundingClientRect();
    L.w = Math.min(g.w, g.h * 0.72);
    L.x = (g.w - L.w) / 2;
    L.signW = Math.min(L.w - 2 * 58, 330); // room for Back and the arrows
    L.signH = (L.signW * A.sign[3]) / A.sign[2];
    L.signY = head.top - root.top + Math.max(6, (head.height - L.signH) / 2) + L.signH / 2;
    L.under = L.signY + L.signH / 2; // the sign's lower edge
    L.sideY = Math.max(L.under + 2, seq ? seq.getBoundingClientRect().bottom - root.top - 14 : 0);
    const ry = Math.max(0, L.sideY - 14);
    const rh = Math.max(200, foot.top - root.top - ry + 2);
    L.bgH = Math.max(L.w * RATIO, g.h);
    const old = R;
    if (old && Math.abs(old.w - L.w) < 2 && Math.abs(old.h - rh) < 2) { L.ry = ry; place(); return; }
    L.ry = ry;
    R = makeRange({ w: L.w, h: rh, targets: v.game.targets, range: v.game.range });
    place();
    // Anything in flight when the screen changed size is banked as it stands.
    if (old) for (const a of old.arrows) if (!a.done && a.tag !== undefined) bank(a.tag, a.points, null);
  }
  // The picture behind: its counter under the bow, and no gap at either end.
  function place() {
    L.counter = L.ry + R.bow.y + 8;
    const need = Math.max(L.counter / BG_COUNTER, (g.h - L.counter) / (1 - BG_COUNTER));
    L.bgH = Math.max(L.w * RATIO, Math.min(need, L.w * RATIO * 1.12), g.h);
    L.bgW = Math.max(L.w, L.bgH / RATIO);
    L.bgY = Math.min(0, Math.max(g.h - L.bgH, L.counter - BG_COUNTER * L.bgH));
  }
  g.onResize = layout;

  function soon() {
    clearTimeout(changedTimer);
    changedTimer = setTimeout(() => api.changed(), 900);
  }

  function refresh() {
    v = api.view();
    if (!v || !v.game) { g.close(); return; }
    const G = v.game;
    g.chip(String(G.arrows), paintArrowChip);
    const left = Math.max(0, (G.dayEndsAt || 0) - Date.now());
    const hrs = Math.floor(left / 3600e3);
    const mins = Math.floor((left % 3600e3) / 60e3);
    g.note(`${G.day}'s contest ends in ${hrs > 0 ? `${hrs}h ` : ''}${mins}m`);
    if (R && G.place < lastPlace && shownScore > 0) {
      words.push({ text: `Up to ${ordinalOf(G.place)}!`, x: L.x + L.w - 70, y: L.sideY + 84, age: 0, size: 24, color: LOOK.up[0], stroke: LOOK.up[1] });
    }
    lastPlace = G.place;
  }
  g.buttons([
    { text: 'Play a level', cls: 'primary', onClick: () => { g.close(); api.play(); } },
    { text: 'Standings', onClick: () => { board = !board; aim = null; } },
  ]);
  refresh();
  layout();
  if (v.game.results.length) {
    const r = v.game.results[v.game.results.length - 1];
    if (v.game.shots === 0 || v.game.score === 0) g.toast(`${r.day}: you finished ${ordinalOf(r.place)} with ${r.score}`, 2600);
  }

  // Where the bow is, in screen pixels.
  const bowX = () => L.x + R.bow.x;
  const bowY = () => L.ry + R.bow.y;
  function angleTo(x, y) {
    const dx = x - bowX();
    const dy = y - bowY();
    // A finger below the bow pulls back (like a slingshot); above, it points.
    const a = dy < -6 ? Math.atan2(dy, dx) : Math.atan2(-dy, -dx);
    return Math.max(-Math.PI + 0.18, Math.min(-0.18, a));
  }

  g.onDrag = {
    start(x, y) {
      if (board) { board = false; return; }
      aim = { x, y, age: 0 };
    },
    move(x, y) { if (aim) { aim.x = x; aim.y = y; } },
    end(x, y) {
      if (!aim) return;
      const a = angleTo(x, y);
      aim = null;
      shoot(a);
    },
    cancel() { aim = null; },
  };

  function shoot(angle) {
    restAngle = angle;
    const out = api.act({ shoot: true });
    if (!out || !out.ok) {
      nudge = 1;
      if (!out || out.reason !== 'arrows') g.toast('The contest is closed.');
      return;
    }
    v.game.arrows = out.arrows;
    v.game.shots++;
    g.chip(String(out.arrows), paintArrowChip);
    R.fire(angle, out.arrow);
    recoil = 1;
    burst(fx, bowX() + Math.cos(angle) * 30, bowY() + Math.sin(angle) * 30, { n: 5, colors: ['#fff6d0'], speed: 120, size: 2.5, gravity: 0, life: 0.25 });
  }

  // An arrow has left the range: give its points to the rules.
  function bank(arrow, points, at) {
    const res = api.act({ score: { arrow, points } });
    if (!res || !res.ok) return;
    if (at && points > 0 && at.hits > 1) {
      words.push({ text: `${at.hits >= 5 ? 'MEGA ' : ''}PIERCE x${at.hits}  +${points}`, x: at.x, y: at.y, age: 0, size: 24 + Math.min(10, at.hits * 2), color: LOOK.pierce[0], stroke: LOOK.pierce[1], life: 1.4 });
    }
    for (const s of res.steps || []) {
      chestPop = 0;
      if (s.last) {
        setTimeout(() => g.prize(s.reward, 'Ladder complete!', `All ${v.game.stepCount} step prizes for today. Keep shooting for the top ten.`), 700);
      } else g.toast(`Step ${s.step} prize: it is in your rewards tray`);
    }
    refresh();
    soon();
  }

  function ordinalOf(n) {
    const t = n % 100;
    if (t >= 11 && t <= 13) return `${n}th`;
    return `${n}${['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`;
  }

  // ---- frame ----
  function stage(ctx) {
    if (!art || !art.ok()) {
      ctx.fillStyle = LOOK.before;
      ctx.fillRect(0, 0, g.w, g.h);
      return;
    }
    if (L.x > 1) { // a tablet or a computer: plain curtain at both sides
      ctx.fillStyle = PAINT.side[0];
      ctx.fillRect(0, 0, g.w, g.h);
      ctx.fillStyle = PAINT.side[1];
      for (let x = 8; x < g.w; x += 34) ctx.fillRect(x, 0, 12, g.h);
    }
    ctx.save();
    ctx.beginPath(); ctx.rect(L.x, 0, L.w, g.h); ctx.clip();
    ctx.drawImage(art.bg, g.w / 2 - L.bgW / 2, L.bgY, L.bgW, L.bgH);
    ctx.restore();
  }

  function water(ctx, y, w, t) {
    const wave = (dy, amp, k, speed) => {
      ctx.beginPath();
      ctx.moveTo(0, y + 32);
      for (let x = 0; x <= w + 5; x += 5) ctx.lineTo(x, y + dy + Math.sin(x * k + t * speed) * amp);
      ctx.lineTo(w, y + 32);
      ctx.fill();
    };
    ctx.fillStyle = LOOK.waterBack; wave(10, 3, 0.14, -3);
    const f = ctx.createLinearGradient(0, y + 12, 0, y + 32);
    f.addColorStop(0, LOOK.water[0]); f.addColorStop(1, LOOK.water[1]);
    ctx.fillStyle = f; wave(16, 2.5, 0.16, 3);
    const r = ctx.createLinearGradient(0, y + 29, 0, y + 39);
    LOOK.rail.forEach((c, i) => r.addColorStop(i / 2, c));
    ctx.fillStyle = r; ctx.fillRect(0, y + 29, w, 10);
  }

  g.draw = (ctx, dt, t) => {
    const G = v.game;
    stage(ctx);

    // Move the range on and react to what happened.
    for (const e of R.step(dt)) {
      if (e.type === 'hit') {
        const o = e.item;
        const x = L.x + o.x;
        const y = L.ry + o.y;
        const big = o.kind === 'gold';
        if (o.kind === 'balloon') burst(fx, x, y, { n: 16, colors: [...CHIPS[BALLOONS[o.color]], '#fff'], speed: 240, size: 5, life: 0.6, kind: 'chip' });
        else burst(fx, x, y, { n: big ? 46 : 16, colors: big ? ['#fff3a0', '#ffc21a', '#fff', '#ff7ab0'] : ['#fff3a0', '#ffc21a', '#fff'], speed: big ? 380 : 220, size: big ? 6 : 4, life: big ? 1.2 : 0.7, kind: 'star' });
        words.push({ text: `+${e.points}`, x, y: y - o.r * 0.5, age: 0, size: big ? 44 : o.kind === 'balloon' ? 26 : 31, color: big ? '#ffe070' : '#fff', stroke: PAINT.dark, life: big ? 1.6 : 1 });
      } else if (e.type === 'done') {
        const a = e.arrow;
        bank(a.tag, e.points, { x: L.x + Math.max(120, Math.min(R.w - 120, a.x)), y: L.ry + R.h * 0.32, hits: e.hits });
        if (!v || !v.game) return;
      }
    }

    // ---- the range ----
    ctx.save();
    ctx.beginPath(); ctx.rect(L.x, 0, L.w, g.h); ctx.clip();
    ctx.translate(L.x, L.ry);
    const rw = R.w;
    const rh = R.h;
    const railY = rh * 0.2;
    for (const o of R.items) if (o.kind === 'board') { // the posts, down to the counter
      const f = ctx.createLinearGradient(o.x - 4.5, 0, o.x + 4.5, 0);
      LOOK.post.forEach((c, i) => f.addColorStop(i / 2, c));
      ctx.fillStyle = f;
      ctx.fillRect(o.x - 4.5, o.y, 9, R.bow.y + 6 - o.y);
      rr(ctx, o.x - 13, R.bow.y, 26, 9, 4); ctx.fill();
    }
    for (const o of R.items) if (o.kind === 'balloon' && o.alive) balloonPic(ctx, o, t);
    for (const o of R.items) if (o.kind === 'board') {
      const d = o.r * 2.3;
      if (o.down > 0) { // knocked back: lying flat, then swinging up again
        const k = clamp01(o.down / 0.5);
        ctx.save();
        ctx.translate(o.x, o.y + o.r);
        ctx.scale(1, 1 - k * 0.85);
        ctx.globalAlpha = 0.75;
        piece(ctx, 'target', 0, -o.r, d);
        ctx.restore();
      } else piece(ctx, 'target', o.x, o.y, d, Math.max(0.06, Math.abs(Math.cos(o.angle))));
    }
    for (const o of R.items) if (o.kind === 'duck') {
      const down = o.alive ? 0 : clamp01((R.t - o.hitAt) * 2);
      ctx.save();
      ctx.translate(o.x, o.y + Math.sin(t * 3 + o.id) * 1.5);
      if (down > 0) { ctx.rotate(down * 1.4); ctx.globalAlpha = 1 - down; }
      piece(ctx, 'duck', 0, -o.r * 0.25, o.r * 2.25);
      ctx.restore();
    }
    water(ctx, railY, rw, t);
    for (const o of R.items) {
      if (o.kind !== 'gold' || !o.alive) continue;
      rays(ctx, o.x, o.y, o.r * 2.2, t * 2, 'rgba(255,236,160,.4)', 12);
      piece(ctx, 'gold', o.x, o.y, o.r * 2.4);
      bigText(ctx, String(o.points), o.x, o.y + 1, o.r * 0.8, '#fff', '#8a4a00');
    }
    if (R.goldWarning > 0) {
      const k = 1 + 0.05 * Math.sin(t * 16);
      fitText(ctx, 'Gold bullseye!', rw / 2, rh * 0.36, 36 * k, rw - 40, '#ffe070', PAINT.dark);
    }

    // ---- the aim line ----
    const pull = aim ? ease.out(clamp01((aim.age += dt) / 0.16)) : 0;
    const angle = aim ? angleTo(aim.x, aim.y) : restAngle;
    if (aim && G.arrows > 0) {
      const far = Math.hypot(rw, rh) * 1.2;
      ctx.save();
      ctx.setLineDash([10, 9]);
      ctx.lineDashOffset = -t * 60;
      for (const [col, lw] of [[LOOK.aimEdge, 6], [LOOK.aim, 3.5]]) {
        ctx.strokeStyle = col;
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.moveTo(R.bow.x, R.bow.y);
        ctx.lineTo(R.bow.x + Math.cos(angle) * far, R.bow.y + Math.sin(angle) * far);
        ctx.stroke();
      }
      ctx.restore();
    }
    for (const a of R.arrows) if (!a.done) drawArrow(ctx, a.x, a.y, a.angle, 46 * R.u, 0.6);
    recoil = Math.max(0, recoil - dt * 5);
    bowPic(ctx, R.bow.x, R.bow.y + recoil * 6, 30 * R.u, angle, pull, G.arrows > 0 && recoil < 0.3);
    if (G.shots === 0 && G.arrows > 0 && !aim) fitText(ctx, 'Drag to aim, let go to shoot!', rw / 2, R.bow.y - 74 * R.u, 22, rw - 30, PAINT.cream, PAINT.dark);
    ctx.restore();

    // ---- the sign, the streak, the place ----
    const cx = g.w / 2;
    piece(ctx, 'sign', cx, L.signY, L.signW);
    const box = signBox(A, cx, L.signY, L.signW);
    fitText(ctx, v.title, cx, box.y + box.h * 0.29, box.h * 0.42, box.w - 10, PAINT.words);
    shownScore = shownScore < G.score ? Math.min(G.score, shownScore + Math.max(1, (G.score - shownScore) * dt * 8)) : G.score;
    const part = G.stepNeed ? clamp01((shownScore - G.stepFrom) / (G.stepNeed - G.stepFrom)) : 1;
    const bh = box.h * 0.4;
    signBar(ctx, box.x + 2, box.y + box.h * 0.55, box.w - 4 - bh * 1.1, bh, part,
      G.stepNeed ? `Step ${G.step + 1} · ${Math.floor(shownScore)}/${G.stepNeed}` : `${Math.floor(shownScore)} points`);
    const chestX = box.x + box.w - bh * 0.7;
    const chestY = box.y + box.h * 0.76;
    ctx.save();
    ctx.translate(chestX, chestY);
    if (chestPop >= 0) {
      if (chestPop === 0) burst(fx, chestX, chestY, { n: 26, colors: ['#ffe070', '#fff', '#7affa0'], speed: 260, size: 5, kind: 'star', life: 1 });
      chestPop += dt;
      rays(ctx, 0, 0, 40 * ease.out(clamp01(chestPop / 0.3)), t, 'rgba(255,230,140,.5)', 10);
      piece(ctx, 'chest', 0, 0, bh * 1.75 * (1 + 0.4 * Math.sin(clamp01(chestPop / 0.4) * Math.PI)));
      if (chestPop > 1.1) chestPop = -1;
    } else {
      if (G.stepNeed && part > 0.8) ctx.rotate(Math.sin(t * 30) * 0.06); // nearly there
      piece(ctx, 'chest', 0, 0, bh * 1.75);
    }
    ctx.restore();

    multBump = Math.max(0, multBump - dt * 3);
    const mw = 66 * (1 + 0.2 * multBump);
    piece(ctx, 'medallion', L.x + 40, L.sideY + 34, mw);
    fitText(ctx, `x${G.mult}`, L.x + 40, L.sideY + 31, 26, 40, PAINT.cream, PAINT.dark);
    const px = L.x + L.w - 80;
    plaque(ctx, px, L.sideY + 7, 72, 52, 16);
    fitText(ctx, ordinalOf(G.place), px + 36, L.sideY + 26, 25, 60, PAINT.cream, PAINT.dark);
    fitText(ctx, `of ${G.players}`, px + 36, L.sideY + 47, 16, 60, PAINT.cream, PAINT.dark);

    // ---- out of arrows ----
    if (G.arrows < 1 && !board && !R.arrows.some((a) => !a.done)) {
      nudge = Math.max(0, nudge - dt * 2);
      const w = Math.min(L.w - 24, 340);
      const y = L.ry + rh * 0.62;
      ctx.save();
      ctx.translate(cx, y);
      ctx.rotate(Math.sin(nudge * 18) * 0.04 * nudge);
      piece(ctx, 'sign', 0, 0, w);
      const b = signBox(A, 0, 0, w);
      fitText(ctx, G.shots > 0 ? 'Out of arrows!' : 'No arrows yet', 0, b.y + b.h * 0.34, b.h * 0.42, b.w - 8, PAINT.words);
      fitText(ctx, `Win a level: +${G.nextWin} arrows`, 0, b.y + b.h * 0.76, b.h * 0.32, b.w - 8, PAINT.words);
      ctx.restore();
    }

    if (board) drawBoard(ctx);
    sparks(ctx, fx, dt);
    floaters(ctx, words, dt);
  };

  // The standings: a crimson card, cream rows.
  function drawBoard(ctx) {
    const G = v.game;
    const w = Math.min(g.w - 20, 370);
    const x = (g.w - w) / 2;
    const you = G.near.find((r) => r.you);
    const extra = you && you.place > 10 ? G.near.filter((r) => r.place > 10) : [];
    const n = G.top.length + extra.length;
    const foot = g.foot.getBoundingClientRect().top - g.root.getBoundingClientRect().top;
    const top = L.under + 6;
    const gap = extra.length ? 8 : 0;
    const row = Math.min(31, (foot - top - 82 - gap) / n);
    const h = 82 + gap + n * row;
    ctx.fillStyle = 'rgba(255,246,226,.5)';
    ctx.fillRect(0, 0, g.w, g.h);
    piece(ctx, 'sign', g.w / 2, L.signY, L.signW);
    const b = signBox(A, g.w / 2, L.signY, L.signW);
    fitText(ctx, `${G.day}'s standings`, g.w / 2, b.y + b.h * 0.5, b.h * 0.5, b.w - 6, PAINT.words);
    plaque(ctx, x, top, w, h, 24);
    fitText(ctx, 'The top ten are paid at midnight', g.w / 2, top + 26, 19, w - 30, PAINT.cream);
    let y = top + 46;
    const line = (r) => {
      ctx.fillStyle = r.you ? '#8fe39a' : '#fff3d6';
      rr(ctx, x + 12, y + 1, w - 24, row - 2, 9); ctx.fill();
      const s = Math.min(19, row * 0.66);
      const m = y + row / 2 + 1;
      fitText(ctx, ordinalOf(r.place), x + 22, m, s, 46, PAINT.words, undefined, 'left');
      fitText(ctx, r.you ? 'You' : r.name, x + 74, m, s, w - 160, '#4a2418', undefined, 'left');
      fitText(ctx, String(r.score), x + w - 24, m, s, 60, PAINT.words, undefined, 'right');
      y += row;
    };
    G.top.forEach(line);
    y += gap;
    extra.forEach(line);
    fitText(ctx, 'Tap to close', g.w / 2, y + 17, 17, w - 30, PAINT.cream);
  }

  return g;
}
