// ANIMAL TOWER: the circus game's own play screen (rules in
// meta/events/tower.js). An animal swings on a trapeze; a tap anywhere lets
// it go and it drops onto the tower. The more the tower wobbles, the further
// it sways, and the harder the next one is to land. Each show is a new tower
// in the next setting. The pictures are made by tools/art/pack_tower.py.
import { addPicture } from '../eventicons.js';
import { openGame, burst, sparks, floaters, rays, rr, ease, clamp01, lerp, TAU, HOUSE } from './kit.js';
import { PAINT, loadPics, pieces, signBox, fitText, plaque, signBar, prizeWords } from './painted.js';
import { TOWER_ART as A, TOWER_SCENES } from '../../art/tower.js';

const RATIO = 1664 / 768;  // the settings' shape
const FLOOR = 0.75;        // where the pedestal stands in them, from the top
const UNIT = 262;          // one animal width, in the sheet's own pixels
const SIT = 0.87;          // how much of an animal's height shows under the next
const FALL = 0.4;          // seconds from the trapeze to the tower
const LOOK = {
  before: '#f8e2c0', shadow: 'rgba(70,30,20,.28)', veil: 'rgba(255,246,226,.55)', rays: 'rgba(255,214,90,.5)',
  gold: '#ffe070', star: '#ffd84a', starOff: 'rgba(60,8,20,.45)', green: ['#9affb0', '#0a4a1c'],
  rope: ['#8a5a2a', '#f3d9a0'], bar: ['#7a4212', '#f0b860'],
};
const CONFETTI = ['#fff', '#ffe070', '#ff7ab0', '#7ad8ff', '#9af0a0'];
const SAYS = { good: 'Nice!', sloppy: 'Wobbly!', miss: 'Whoops!' };

let art = null;
let piece = () => {};
function loadArt() {
  if (art || typeof Image === 'undefined') return;
  art = loadPics({ sheet: 'tower', ...Object.fromEntries(TOWER_SCENES.map((s) => [s, `tower-${s}`])) });
  piece = pieces(art, A);
}
const pic = (name) => (A[name] ? name : 'bear');

function star(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let k = 0; k < 10; k++) {
    const q = k % 2 ? r * 0.48 : r;
    ctx.lineTo(x + Math.cos(-Math.PI / 2 + (k * TAU) / 10) * q, y + Math.sin(-Math.PI / 2 + (k * TAU) / 10) * q);
  }
  ctx.closePath();
  ctx.fill();
}

// api: { view(), act(action), play(), changed() }
export function openTower(api) {
  loadArt();
  let v = api.view();
  if (!v || !v.game) return null;
  const g = openGame({ title: v.title, top: HOUSE.pageTop, bottom: HOUSE.pageBottom });
  g.root.classList.add('mg-painted', 'mg-pale'); // the picture fills the screen (ui/games/games.css)
  const fx = [];
  const words = [];
  const L = {};
  let G = v.game;
  let stack = []; // what is drawn: { a, x (widths), sq (squash, 1 to 0) }
  let loose = []; // animals on their way down to the net: { a, x, y, vx, vy, spin, turn }
  let fall = null; // the one dropping now: { a, x, y0, age, out, sway }
  let swing = { t: 0, side: 1, in: 0 }; // the trapeze; in: 0..1, coming down
  let cam = 0; // how far the view has gone up, in pixels
  let lean = 0; // the drawn wobble (follows G.wobble)
  let clock = 0; // the sway's own time
  let finale = null; // a show done: { age, chest }
  let fade = 1; // a new show comes in: 0..1
  let lastNo = -10;

  // The sign on top with the trapeze behind it, the tower in the middle, the
  // prize under it, then the note and the button.
  function layout() {
    const root = g.root.getBoundingClientRect();
    const head = g.head.getBoundingClientRect();
    const seq = g.root.querySelector('.mg-seq');
    const foot = g.foot.getBoundingClientRect();
    L.w = Math.min(g.w, g.h * 0.72);
    L.x = (g.w - L.w) / 2;
    L.cx = g.w / 2;
    L.signW = Math.min(L.w - 2 * 58, 330);
    L.signH = (L.signW * A.sign[3]) / A.sign[2];
    L.signY = head.top - root.top + Math.max(6, (head.height - L.signH) / 2) + L.signH / 2;
    const under = Math.max(L.signY + L.signH / 2, seq ? seq.getBoundingClientRect().bottom - root.top : 0);
    L.footY = foot.top - root.top;
    L.prizeH = 34;
    L.prizeY = L.footY - L.prizeH - 2;
    const room = L.prizeY - under;
    // one animal's width: the swing must stay on the screen
    L.u = Math.min(L.w / (2 * G.swing.reach + 1.35), room / 5.6);
    L.k = L.u / UNIT; // sheet pixels to screen pixels
    L.trapY = under + 20; // the bar; the animal hangs under it
    L.floor = L.prizeY - 14; // the pedestal's feet
    L.pedH = L.u * 0.34;
    L.base = L.floor - L.pedH; // the pedestal's top
    L.high = L.trapY + L.u * 1.2 + Math.max(L.u * 0.55, room * 0.14); // the tower's top never goes above this
    L.spare = Math.min(90, g.h * 0.11); // how far the picture slides as the tower grows
    L.bgH = Math.max((L.floor + L.spare) / FLOOR, g.h + L.spare, L.w * RATIO);
  }
  g.onResize = () => layout();

  const tall = (a) => A[pic(a)][3] * L.k;
  const swayAt = (c) => Math.sin((c * TAU) / 2.1) * lean * 0.34 * Math.min(1, stack.length / 5);
  // How much of the sway the animal at place i feels (the top one all of it).
  const feels = (i) => Math.pow((i + 1) / Math.max(1, stack.length), 1.4);
  const heightOf = (n) => { let y = 0; for (let i = 0; i < n; i++) y += tall(stack[i].a) * SIT; return y; };
  const camFor = () => Math.max(0, L.high - (L.base - heightOf(stack.length)));
  const swingX = () => swing.side * Math.cos((swing.t * TAU) / G.swing.seconds) * G.swing.reach;

  function note() {
    if (G.over) g.note('What a circus. Bravo!');
    else if (G.drops < 1) g.note(`Win a level for ${G.dropsPerWin[0]} or more animals.`);
    else if (G.wobble >= 0.6) g.note('Careful, it is about to tumble!');
    else if (!G.tower.length) g.note('Tap to drop!');
    else g.note('Land it in the middle.');
  }
  const paintNext = (c, x, y, s) => {
    const go = () => { const b = A[pic(G.next)]; piece(c, pic(G.next), x, y, s * 1.12 * Math.min(1, b[2] / b[3])); };
    if (!art) return;
    if (art.sheet.complete && art.sheet.naturalWidth) go();
    else art.sheet.addEventListener('load', go, { once: true });
  };
  function refresh() {
    v = api.view();
    if (!v || !v.game) { g.close(); return false; }
    G = v.game;
    g.chip(String(G.drops), paintNext);
    note();
    return true;
  }
  g.buttons([{ text: 'Play a level', cls: 'primary', onClick: () => { g.close(); api.play(); } }]);
  g.chip(String(G.drops), paintNext);
  note();
  layout();
  stack = G.tower.map((k) => ({ ...k, sq: 0 }));
  lean = G.wobble;
  cam = camFor();

  // The tap (when the finger comes down, so the timing is the player's own).
  g.onDrag = {
    start() {
      if (finale || fall || fade < 1 || G.over || swing.in < 1) return;
      g.stay();
      if (G.drops < 1) {
        g.chip(String(G.drops), paintNext); // the chip bumps
        if (g.t - lastNo > 1.2) { g.toast('No animals left. Win a level for more!'); lastNo = g.t; }
        return;
      }
      const x = swingX();
      // Where the top of the tower will be when it gets there.
      const sway = stack.length ? swayAt(clock + FALL) : 0;
      const top = (stack.length ? stack[stack.length - 1].x : 0) + sway;
      const out = api.act({ off: x - top });
      if (!out || !out.ok) { refresh(); return; }
      fall = { a: out.animal, x, to: out.how === 'perfect' ? top : x, y0: L.trapY + 4, age: 0, out };
      G.drops = out.drops - out.free;
      api.changed();
    },
  };

  const wait = (ms) => new Promise((res) => setTimeout(res, ms));

  // Off it goes, into the net under the stage.
  function tumble(a, x, y, dir) {
    loose.push({ a, x, y, vx: dir * (110 + Math.random() * 90), vy: -300 - Math.random() * 120, spin: dir * (3 + Math.random() * 3), turn: 0 });
  }

  function landed() {
    const { out, a, to } = fall;
    fall = null;
    const y = L.base + cam - heightOf(stack.length);
    const px = L.cx + to * L.u;
    const say = (text, size, color, stroke = PAINT.dark) => words.push({ text, x: Math.max(100, Math.min(g.w - 100, px)), y: y - L.u * 0.2, age: 0, size, color, stroke });
    if (out.how === 'miss') {
      const top = stack.length ? stack[stack.length - 1].x + swayAt(clock) : 0;
      tumble(a, px, y - tall(a) / 2, to >= top ? 1 : -1);
      say(SAYS.miss, 32, '#fff');
    } else {
      stack.push({ a, x: out.x, sq: 1 });
      for (let i = 1; i <= 3 && stack[stack.length - 1 - i]; i++) stack[stack.length - 1 - i].sq = 0.5 / i;
      if (out.how === 'perfect') {
        say(out.streak > 1 ? `Perfect! x${out.streak}` : 'Perfect!', 38, LOOK.gold);
        burst(fx, px, y, { n: 26, colors: ['#fff', '#ffe070', '#ffc21a'], speed: 280, size: 6, kind: 'star', life: 0.9 });
      } else {
        say(SAYS[out.how], out.how === 'good' ? 32 : 30, '#fff');
        burst(fx, px, y, { n: 10, colors: ['#fff', '#f3dcb0'], speed: 130, size: 5, gravity: 80, life: 0.5 });
      }
    }
    if (out.free) {
      setTimeout(() => {
        words.push({ text: `Extra animal! +${out.free}`, x: g.w / 2, y: L.high + L.u, age: 0, size: 32, color: LOOK.green[0], stroke: LOOK.green[1], life: 1.5 });
        burst(fx, g.w - 40, L.signY, { n: 16, colors: CONFETTI, speed: 180, size: 5, kind: 'star', life: 0.8 });
      }, 400);
    }
    if (out.showDone) { done(out); return; }
    if (out.tumbled) {
      setTimeout(() => {
        const n = stack.length;
        for (let i = n - out.tumbled; i < n; i++) {
          const k = stack[i];
          tumble(k.a, L.cx + k.x * L.u, L.base + cam - heightOf(i) - tall(k.a) / 2, i % 2 ? 1 : -1);
        }
        stack.length = Math.max(0, n - out.tumbled);
        words.push({ text: 'Tumble!', x: g.w / 2, y: L.high + L.u, age: 0, size: 42, color: '#fff', stroke: PAINT.dark, life: 1.4 });
        burst(fx, g.w / 2, L.high + L.u, { n: 24, colors: CONFETTI, speed: 260, size: 5, kind: 'star', life: 1 });
        next();
      }, 450);
      return;
    }
    next();
  }
  function next() {
    swing = { t: 0, side: -swing.side, in: 0 };
    refresh();
  }

  async function done(out) {
    finale = { age: 0, chest: out.chest };
    burst(fx, g.w / 2, L.high, { n: 50, colors: CONFETTI, speed: 420, size: 6, kind: 'star', life: 1.4 });
    await wait(out.chest ? 1900 : 1300);
    if (g.closed) return;
    await g.prize(out.reward, out.chest ? 'Circus chest!' : `Tower ${out.show + 1} done!`, out.allDone ? 'Every tower stands.' : 'On to the next show.');
    if (out.allDone) {
      await g.prize(out.grand, 'Grand prize!', 'The greatest tower on earth. Bravo!');
      api.changed();
      g.close();
      return;
    }
    finale = null;
    stack = [];
    loose = [];
    lean = 0;
    cam = 0;
    fade = 0;
    api.changed();
    next();
    layout();
  }

  function drawAnimal(ctx, a, x, feet, sq = 0, turn = 0) {
    const n = pic(a);
    const w = A[n][2] * L.k;
    const h = A[n][3] * L.k;
    const s = Math.sin(sq * Math.PI) * 0.16 * sq;
    ctx.save();
    ctx.translate(x, feet);
    if (turn) ctx.rotate(turn);
    ctx.scale(1 + s, 1 - s);
    piece(ctx, n, 0, -h / 2, w);
    ctx.restore();
  }

  function pedestal(ctx, y) {
    const w = L.u * 1.5;
    ctx.fillStyle = LOOK.shadow;
    ctx.beginPath(); ctx.ellipse(L.cx, y + L.pedH, w * 0.58, L.u * 0.09, 0, 0, TAU); ctx.fill();
    if (A.pedestal) { // its top edge a little behind the first animal's feet
      const h = (w * A.pedestal[3]) / A.pedestal[2];
      piece(ctx, 'pedestal', L.cx, y - L.pedH * 0.12 + h / 2, w);
      return;
    }
    plaque(ctx, L.cx - w / 2, y, w, L.pedH, 10);
  }

  function trapeze(ctx, x, y) {
    const w = L.u * 0.62;
    for (const d of [-1, 1]) {
      for (const [lw, c] of [[5, LOOK.rope[0]], [2.5, LOOK.rope[1]]]) {
        ctx.lineWidth = lw; ctx.strokeStyle = c;
        ctx.beginPath(); ctx.moveTo(L.cx + d * w * 0.5 + (x - L.cx) * 0.3, -10); ctx.lineTo(x + d * w * 0.42, y); ctx.stroke();
      }
    }
    if (A.trapeze) { piece(ctx, 'trapeze', x, y, w * 1.15); return; }
    for (const [h, c] of [[11, LOOK.bar[0]], [6, LOOK.bar[1]]]) { ctx.fillStyle = c; rr(ctx, x - w * 0.55, y - h / 2, w * 1.1, h, h / 2); ctx.fill(); }
  }

  g.draw = (ctx, dt, t) => {
    ctx.fillStyle = LOOK.before;
    ctx.fillRect(0, 0, g.w, g.h);
    if (!art || !art.ok()) return;
    clock += dt;
    const up = camFor();
    cam += (up - cam) * Math.min(1, dt * 5);
    lean += (G.wobble - lean) * Math.min(1, dt * 3);
    if (fade < 1) fade = Math.min(1, fade + dt * 1.6);

    // ---- the setting: it slides a little as the tower grows ----
    if (L.x > 1) { // a tablet or a computer: plain curtain at both sides
      ctx.fillStyle = PAINT.side[0]; ctx.fillRect(0, 0, g.w, g.h);
      ctx.fillStyle = PAINT.side[1];
      for (let x = 8; x < g.w; x += 34) ctx.fillRect(x, 0, 12, g.h);
    }
    ctx.save();
    ctx.beginPath(); ctx.rect(L.x, 0, L.w, g.h); ctx.clip();
    const bw = L.bgH / RATIO;
    const scene = art[G.scene] ? G.scene : TOWER_SCENES[G.show % TOWER_SCENES.length];
    const slide = L.spare * Math.min(1, cam / (L.u * 12));
    ctx.drawImage(art[scene], L.cx - bw / 2, L.floor - FLOOR * L.bgH + slide, bw, L.bgH);

    // ---- the tower (it goes down behind the prize) ----
    ctx.beginPath(); ctx.rect(0, 0, g.w, L.prizeY + L.prizeH / 2); ctx.clip();
    const base = L.base + cam;
    if (base < g.h + L.u) pedestal(ctx, base);
    const sway = swayAt(clock);
    let y = base;
    for (let i = 0; i < stack.length; i++) {
      const k = stack[i];
      if (k.sq > 0) k.sq = Math.max(0, k.sq - dt * 3.2);
      const f = sway * feels(i);
      const hop = finale ? Math.abs(Math.sin(finale.age * 6 - i * 0.5)) * 10 * Math.min(1, finale.age * 3) : 0;
      if (y - tall(k.a) < L.footY) drawAnimal(ctx, k.a, L.cx + (k.x + f) * L.u, y - hop, k.sq, f * 0.28);
      y -= tall(k.a) * SIT;
    }

    // ---- the trapeze and who is on it ----
    if (!finale && !G.over) {
      if (swing.in < 1 && !fall && fade >= 1) swing.in = Math.min(1, swing.in + dt * 3);
      if (!fall) swing.t += dt;
      const sx = fall ? fall.x * (1 - 0.2 * Math.min(1, fall.age * 2)) : swingX();
      const arc = Math.pow(sx / G.swing.reach, 2) * L.u * 0.16;
      const bx = L.cx + sx * L.u;
      const by = L.trapY - arc - (1 - ease.out(swing.in)) * L.u * 2;
      trapeze(ctx, bx, by);
      if (!fall && G.drops > 0) drawAnimal(ctx, G.next, bx, by + 2 + tall(G.next), 0, (-sx / G.swing.reach) * 0.1);
    }

    // ---- the one coming down ----
    if (fall) {
      fall.age += dt;
      const k = clamp01(fall.age / FALL);
      const y0 = fall.y0 + tall(fall.a);
      const y1 = base - heightOf(stack.length);
      drawAnimal(ctx, fall.a, L.cx + lerp(fall.x, fall.to, k) * L.u, lerp(y0, y1, ease.in(k)));
      if (k >= 1) landed();
    }

    // ---- into the net ----
    for (let i = loose.length - 1; i >= 0; i--) {
      const q = loose[i];
      q.vy += 1300 * dt;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.turn += q.spin * dt;
      ctx.save();
      ctx.translate(q.x, q.y);
      ctx.rotate(q.turn);
      drawAnimal(ctx, q.a, 0, tall(q.a) / 2);
      ctx.restore();
      if (q.y > g.h + L.u) loose.splice(i, 1);
    }
    ctx.restore();

    // ---- this tower's prize; three stars = an animal won back ----
    if (G.reward && !G.over) {
      const pw = Math.min(L.w - 20, 372);
      const px = (g.w - pw) / 2;
      const mid = L.prizeY + L.prizeH / 2;
      const n = G.freeEvery;
      plaque(ctx, px, L.prizeY, pw, L.prizeH, 14);
      const stars = n > 0 ? n * 20 + 42 : 0;
      fitText(ctx, `Prize: ${prizeWords(G.reward)}`, px + 14, mid + 1, 19, pw - stars - 34, PAINT.cream, PAINT.dark, 'left');
      for (let i = 0; i < n; i++) star(ctx, px + pw - 54 - (n - 1 - i) * 20, mid, 9.5, i < G.streak % n ? LOOK.star : LOOK.starOff);
      if (n > 0) piece(ctx, 'bear', px + pw - 22, mid, 25);
    }

    // ---- the sign ----
    piece(ctx, 'sign', L.cx, L.signY, L.signW);
    const box = signBox(A, L.cx, L.signY, L.signW);
    fitText(ctx, v.title, L.cx, box.y + box.h * 0.29, box.h * 0.42, box.w - 10, PAINT.words);
    const bh = box.h * 0.4;
    signBar(ctx, box.x + 2, box.y + box.h * 0.55, box.w - 4 - (G.chest ? bh * 1.1 : 0), bh, G.over ? 1 : stack.length / G.height,
      G.over ? 'All done!' : `Height ${Math.min(stack.length, G.height)} of ${G.height}`);
    if (G.chest && !G.over) piece(ctx, 'chest', box.x + box.w - bh * 0.5, box.y + box.h * 0.55 + bh * 0.35, bh * 1.7);

    // ---- nothing left to drop ----
    if (!fall && !finale && G.drops < 1 && !G.over) {
      const w = Math.min(L.w - 60, 300);
      const py = L.trapY + 34 + Math.sin(t * 3) * 3;
      plaque(ctx, (g.w - w) / 2, py, w, 84, 20);
      fitText(ctx, 'No animals left!', L.cx, py + 28, 30, w - 24, PAINT.cream, PAINT.dark);
      fitText(ctx, `Win a level for ${G.dropsPerWin[0]} or more`, L.cx, py + 60, 20, w - 24, LOOK.gold, PAINT.dark);
    }

    // ---- a tower done; the chest bursts on chest shows ----
    if (finale) {
      finale.age += dt;
      if (finale.chest && finale.age > 0.7) {
        const a = finale.age - 0.7;
        ctx.globalAlpha = Math.min(1, a / 0.4);
        ctx.fillStyle = LOOK.veil; ctx.fillRect(0, 0, g.w, g.h);
        ctx.globalAlpha = 1;
        const k = ease.outBack(clamp01(a / 0.45));
        rays(ctx, L.cx, g.h * 0.46, 220 * k, t, LOOK.rays, 16);
        piece(ctx, 'chest', L.cx, g.h * 0.46, 190 * k * (a > 0.45 ? 1 + 0.07 * Math.abs(Math.sin(a * 9)) : 1));
      } else {
        fitText(ctx, 'Ta-da!', L.cx, L.trapY + L.u * 0.7, 54 * ease.outBack(clamp01(finale.age / 0.4)), L.w - 40, LOOK.gold, PAINT.dark);
      }
      if (!finale.more && finale.age > 0.8) {
        finale.more = true;
        burst(fx, L.cx, g.h * 0.43, { n: 60, colors: CONFETTI, speed: 440, size: 6, kind: 'star', life: 1.4 });
      }
    }
    sparks(ctx, fx, dt);
    floaters(ctx, words, dt);
    if (fade < 1) { ctx.globalAlpha = 1 - fade; ctx.fillStyle = LOOK.before; ctx.fillRect(0, 0, g.w, g.h); ctx.globalAlpha = 1; }
  };
  return g;
}

// ---- The round badge on Home: three bears in a tower (drawn, so it needs
// no picture) ----
addPicture('tower', {
  types: ['tower'],
  colors: ['#e0483a', '#7a1226'],
  badge: ['#fff0cc', '#efbd55'],
  paint(ctx) {
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#4a2010';
    const dot = (x, y, r, c, edge = true) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); if (edge) ctx.stroke(); };
    for (const [x, y, c] of [[50, 72, '#a8683a'], [53, 50, '#f0a030'], [48, 28, '#8fa4c4']]) {
      dot(x - 11, y - 9, 5, c); dot(x + 11, y - 9, 5, c); dot(x, y, 14, c);
      dot(x - 5, y - 2, 2, '#2a1008', false); dot(x + 5, y - 2, 2, '#2a1008', false);
      ctx.beginPath(); ctx.arc(x, y + 3, 4, 0.2, Math.PI - 0.2); ctx.stroke();
    }
  },
});
