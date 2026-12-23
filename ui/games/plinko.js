// DRAGON PARADE: the ball-drop game's own play screen (rules and ball
// physics in meta/events/parade.js). A great dragon coils behind the board.
// It starts as pale paper and takes colour from the head down to the tail
// as the team fills its three stages; then the next dragon comes, in its own
// setting. Slide the launcher along the top and let go to drop a ball; drop
// more while the first is still falling. The pictures are made by
// tools/art/pack_parade.py.
//
// Every ball runs the rules file's own physics step, so the path on screen
// is the path the rules would compute. When a ball lands the screen reports
// { ball, points, mult }; the rules cap it.
import {
  openGame, bigText, burst, sparks, floaters, rays, rr,
  ease, clamp01, lerp, TAU, HOUSE,
} from './kit.js';
import { addPicture } from '../eventicons.js';
import { PAINT, loadPics, pieces, signBox, fitText, plaque, signBar, prizeWords } from './painted.js';
import { PARADE_ART as A, CLAWS_AT } from '../../art/parade.js';
import { TABLE, tableOf, newBall, stepBall } from '../../meta/events/parade.js';

// ---- Look (all tunable here) ----
const RATIO = 1664 / 768; // the shape of the settings and of the dragons' canvas
const BOARD = { x: 0.17, w: 0.66, y: 0.33 }; // where the board stands on that canvas
const HEAD = 0.36;        // the head's room above the board, in canvas widths
// The dragons in the order of config/events.js: `mouth` is where the flame
// starts on the canvas (shares), `face` 1 = looks right, -1 = left.
const DRAGONS = [
  { art: 'red', mouth: [0.672, 0.292], face: 1 },
  { art: 'green', mouth: [0.278, 0.258], face: -1, claws: true },
  { art: 'blue', mouth: [0.69, 0.289], face: 1 },
  { art: 'gold', mouth: [0.672, 0.292], face: 1 },
];
const DRAGON_TOP = 0.13;   // the colour runs down from here ...
const DRAGON_FOOT = 0.84;  // ... to here, in shares of the canvas's height
const FLAME = { size: 0.3, seconds: 0.9 }; // its length in canvas widths
const PAPER_DRAGON = { color: '#fff4dc', part: 0.55 }; // how pale the uncoloured part is
const SLOT_COLORS = { 1: ['#7a5ad8', '#3a1a8a'], 2: ['#3aa0ff', '#0a4a9a'], 5: ['#ff5aa8', '#9a0a4a'], 10: ['#ffe070', '#c07000'] };
const LOOK = {
  before: '#f8e2c0',                          // while the pictures load
  table: ['#fffaf0', '#fbe6c8'],              // the board's face: pale paper
  frame: ['#d63a50', '#7a1226'], gold: ['#ffe9a0', '#d9992c', '#8a5a14'], // its lacquered frame
  pattern: 'rgba(214,160,80,.16)',            // the clouds printed on it
  shadow: 'rgba(50,10,10,.35)', drum: 'rgba(110,50,20,.3)',
  guide: 'rgba(122,24,48,.45)',
  mate: ['#fffaf0', '#f6dfb4'], you: ['#b8283f', '#7a1226'], // the team's cards
  outline: PAINT.dark, sunny: '#ffe070', veil: 'rgba(255,248,238,.7)', rays: 'rgba(255,230,140,.4)',
};
const MAX_FALLING = 10; // balls on the table at once
const DROP_GAP = 0.22; // seconds between two drops
const WINDUP = 0.16; // the launcher's little wind-up before a ball pops out
const REFRESH_SECONDS = 4; // how often the teammates' gifts are looked up again

// The badge on Home: a red paper-dragon head on a lantern-gold disc.
addPicture('parade', {
  types: ['parade'],
  colors: ['#e0283a', '#6a0012'],
  badge: ['#fff0c8', '#e0a030'],
  paint(ctx) {
    dragonHead(ctx, 44, 56, 58, ['#ff3a4a', '#8a0a1a', '#ffd23a']);
  },
});

const fmt = (n) => {
  n = Math.max(0, Math.round(n));
  if (n >= 100000) return Math.round(n / 1000) + 'k';
  if (n >= 10000) return (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
  return n.toLocaleString('en-US');
};

// The badge's dragon head, facing right, centred at (x, y), `s` across.
function dragonHead(ctx, x, y, s, [main, dark, acc]) {
  ctx.save();
  ctx.translate(x, y);
  const k = s / 100;
  ctx.scale(k, k);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const line = '#3a0a10';
  // mane spikes behind
  ctx.fillStyle = acc;
  ctx.strokeStyle = line;
  ctx.lineWidth = 3;
  for (let i = 0; i < 5; i++) {
    const a = -2.2 + i * 0.42;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 26 - 10, Math.sin(a) * 26);
    ctx.lineTo(Math.cos(a - 0.15) * 50 - 14, Math.sin(a - 0.15) * 50);
    ctx.lineTo(Math.cos(a + 0.2) * 28 - 10, Math.sin(a + 0.2) * 28);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  // horns
  ctx.fillStyle = '#ffe9a0';
  for (const [hx, hy, a] of [[-6, -26, -0.9], [8, -28, -0.6]]) {
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(a);
    ctx.beginPath();
    ctx.moveTo(-5, 0);
    ctx.quadraticCurveTo(-4, -26, -14, -36);
    ctx.quadraticCurveTo(4, -24, 5, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  // the skull and snout
  const g = ctx.createLinearGradient(0, -30, 0, 30);
  g.addColorStop(0, main);
  g.addColorStop(1, dark);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-30, -6);
  ctx.quadraticCurveTo(-28, -32, 4, -30);
  ctx.quadraticCurveTo(30, -28, 44, -14);
  ctx.quadraticCurveTo(52, -8, 50, 0);
  ctx.lineTo(20, 2);
  ctx.lineTo(48, 10);
  ctx.quadraticCurveTo(40, 26, 10, 26);
  ctx.quadraticCurveTo(-26, 26, -30, -6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // mouth (open a little, with a tongue of flame-red)
  ctx.fillStyle = '#7a0010';
  ctx.beginPath();
  ctx.moveTo(20, 2);
  ctx.lineTo(50, 0);
  ctx.lineTo(48, 9);
  ctx.closePath();
  ctx.fill();
  // brow ridge stripes
  ctx.strokeStyle = acc;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-14, -20);
  ctx.quadraticCurveTo(4, -28, 22, -20);
  ctx.stroke();
  // eye
  ctx.fillStyle = '#fff';
  ctx.strokeStyle = line;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.ellipse(10, -12, 9, 7, -0.2, 0, TAU);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#1a0a20';
  ctx.beginPath();
  ctx.arc(12, -12, 3.6, 0, TAU);
  ctx.fill();
  // nostril
  ctx.fillStyle = line;
  ctx.beginPath();
  ctx.arc(42, -10, 2.4, 0, TAU);
  ctx.fill();
  // whiskers
  {
    ctx.strokeStyle = acc;
    ctx.lineWidth = 3;
    for (const sgn of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(40, sgn < 0 ? -6 : 8);
      ctx.bezierCurveTo(60, sgn * 10 - 4, 66, sgn * 22, 80, sgn * 18);
      ctx.stroke();
    }
  }
  ctx.restore();
}

let art = null;
let piece = () => {};
const scenes = {}; // dragon number -> { bg, body, paper }, fetched when needed
function loadArt() {
  if (art || typeof Image === 'undefined') return;
  art = loadPics({ sheet: 'parade' });
  piece = pieces(art, A);
}
function scene(i) {
  if (scenes[i] || !DRAGONS[i] || typeof Image === 'undefined') return scenes[i];
  scenes[i] = loadPics({ bg: `parade-bg-${DRAGONS[i].art}`, body: `parade-dragon-${DRAGONS[i].art}` });
  return scenes[i];
}
// A picture (or a part of it) as pale paper.
function paper(img, sx, sy, w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d');
  x.drawImage(img, sx, sy, w, h, 0, 0, w, h);
  x.globalCompositeOperation = 'source-atop';
  x.globalAlpha = PAPER_DRAGON.part;
  x.fillStyle = PAPER_DRAGON.color;
  x.fillRect(0, 0, w, h);
  return c;
}
let paperClaws = null;
const paperOf = (sc) => sc.paper || (sc.paper = paper(sc.body, 0, 0, sc.body.naturalWidth, sc.body.naturalHeight));

const paintBallChip = (c, cx, cy, s) => {
  const go = () => piece(c, 'ball', cx, cy, s * 0.8);
  if (!art) return;
  if (art.sheet.complete && art.sheet.naturalWidth) go();
  else art.sheet.addEventListener('load', go, { once: true });
};

export function openPlinko(api) {
  loadArt();
  let v = api.view();
  if (!v || !v.game) return null;
  const g = openGame({ title: v.title, top: HOUSE.pageTop, bottom: HOUSE.pageBottom, onClose: () => settleAll() });
  g.root.classList.add('mg-painted', 'mg-pale'); // the picture fills the screen (ui/games/games.css)
  scene(v.game.dragon);
  const table = tableOf({ slots: v.game.slots, slotWidths: v.game.slotWidths, points: v.game.points });
  const fx = [];
  const words = [];
  const falling = []; // { b, ball, delay, trail: [[x,y]...] }
  const lit = new Map(); // obstacle id -> glow 0..1
  const slotFlash = new Array(table.slots.length).fill(0);
  const orbs = []; // tokens flying up to the stage bar: { x, y, age }
  const pops = []; // big "x10!" pops: { text, x, y, age, color, big }
  let launcherX = 180;
  let aiming = false;
  let windup = 0;
  let lastDrop = -1;
  let shownHave = v.game.have;
  let barBump = 0;
  let celebrate = null; // { age, done: [...], allDone }
  let fade = 1; // a new dragon comes in: 0..1
  let flame = 0; // seconds of fire left
  let refreshT = 0;
  let mateBump = {};
  let lastGave = {};
  let jiggle = 0;
  let closing = false;
  let staticLayer = null;
  let net = 1; // how much of the spring net shows: 0..1
  let netHit = 0; // a ball has just bounced on it: 1..0
  let netX = TABLE.w / 2; // and where

  const L = {};
  // The sign on top, the dragon's head, the board, the team, then the note
  // and the button. The dragon's canvas is placed by the board.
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
    L.teamH = 42;
    L.teamY = foot.top - root.top - L.teamH - 4;
    const room = L.teamY - 14 - under;
    L.dw = Math.min(L.w * 1.06, room / (HEAD + (BOARD.w * TABLE.h) / TABLE.w)); // the dragon's canvas
    L.s = (L.dw * BOARD.w) / TABLE.w;
    L.tw = TABLE.w * L.s;
    L.th = TABLE.h * L.s;
    L.tx = L.cx - L.tw / 2;
    L.ty = L.teamY - 14 - L.th;
    if (room > L.th + L.dw * 0.44) L.ty -= (room - L.th - L.dw * 0.44) * 0.5; // room to spare: half of it goes under
    L.dh = L.dw * RATIO;
    L.dx = L.tx - BOARD.x * L.dw;
    L.dy = L.ty - BOARD.y * L.dh;
    // the setting covers the screen
    L.bgH = Math.max(g.h, L.w * RATIO);
    staticLayer = null;
  }
  g.onResize = () => layout();
  layout();
  const tx = (x) => L.tx + x * L.s;
  const ty = (y) => L.ty + y * L.s;

  // The board, its rails and slots never move: drawn once.
  function buildStatic() {
    const c = document.createElement('canvas');
    const d = g.dpr;
    c.width = Math.ceil(g.w * d);
    c.height = Math.ceil(g.h * d);
    const x = c.getContext('2d');
    x.setTransform(d, 0, 0, d, 0, 0);
    const box = (o, fill) => { x.fillStyle = fill; x.beginPath(); x.roundRect(L.tx - o, L.ty - o, L.tw + 2 * o, L.th + 2 * o, 12 + o); x.fill(); };
    const down = (list) => { const f = x.createLinearGradient(0, L.ty - 8, 0, L.ty + L.th + 8); list.forEach((q, i) => f.addColorStop(i / (list.length - 1), q)); return f; };
    x.save();
    x.shadowColor = LOOK.shadow; x.shadowBlur = 14 * d; x.shadowOffsetY = 6 * d;
    box(9, LOOK.gold[2]);
    x.restore();
    box(9, down(LOOK.gold));
    box(7, down(LOOK.frame));
    box(1.5, down([...LOOK.gold].reverse()));
    box(0, down(LOOK.table));
    x.save();
    x.beginPath(); x.roundRect(L.tx, L.ty, L.tw, L.th, 12); x.clip();
    // clouds printed on the paper
    x.strokeStyle = LOOK.pattern;
    x.lineWidth = 2;
    for (let r = 0; r * 26 * L.s < L.th; r++) {
      for (let q = -1; q < 8; q++) {
        for (const k of [1, 0.66, 0.33]) {
          x.beginPath();
          x.arc(tx((q + (r % 2 ? 0.5 : 0)) * 52 + 26), ty(r * 26 + 26), 26 * L.s * k, Math.PI, TAU);
          x.stroke();
        }
      }
    }
    // slot floors, coloured by multiplier
    for (let i = 0; i < table.slots.length; i++) {
      const [a] = SLOT_COLORS[table.slots[i]] || SLOT_COLORS[1];
      const y0 = ty(TABLE.slotTop + 2);
      const gr = x.createLinearGradient(0, y0, 0, ty(TABLE.h));
      gr.addColorStop(0, a + '00'); // (fades from the clear slot colour, not clear black)
      gr.addColorStop(0.6, a);
      x.fillStyle = gr;
      x.fillRect(tx(table.edges[i]), y0, tx(table.edges[i + 1]) - tx(table.edges[i]), ty(TABLE.h) - y0);
    }
    for (const sg of table.segs) {
      if (sg.kind === 'kicker') continue; // drawn live (they flash)
      if (sg.ay === 0 && sg.by === 0) continue; // the ceiling is the frame
      if (sg.ax === sg.bx && (sg.ax === 0 || sg.ax === TABLE.w)) continue; // side walls are the frame
      x.lineCap = 'round';
      for (const [w, q] of [[6, LOOK.gold[2]], [3.6, LOOK.gold[0]]]) {
        x.strokeStyle = q;
        x.lineWidth = Math.max(w / 2.5, w * L.s);
        x.beginPath();
        x.moveTo(tx(sg.ax), ty(sg.ay));
        x.lineTo(tx(sg.bx), ty(sg.by));
        x.stroke();
      }
    }
    x.restore();
    staticLayer = c;
  }

  // The dragon breathes fire (a x10, or a stage filled).
  const breathe = () => { flame = FLAME.seconds; };

  function refresh() {
    const nv = api.view();
    if (!nv || !nv.game) { closing = true; g.close(); return; }
    // teammates who just gave more get a little bump
    for (const m of nv.game.teammates) {
      if (lastGave[m.name] !== undefined && m.gave > lastGave[m.name]) mateBump[m.name] = 1;
      lastGave[m.name] = m.gave;
    }
    v = nv;
    g.chip(String(v.game.balls), paintBallChip);
    const per = v.game.ballsPerWin;
    let text;
    if (v.game.over) text = 'Every dragon is dancing!';
    else if (v.game.balls < 1) text = `Win a level for ${per[0]} or more balls.`;
    else if (v.game.waiting && v.game.yourPart > 0) text = `The team is waiting: ${fmt(v.game.yourPart)} to go!`;
    else if (!v.game.mine) text = 'Slide, then let go to drop a ball.';
    else text = `Next prize: ${prizeWords(v.game.reward)}`;
    if (text !== noteText) {
      noteText = text;
      g.note(text);
      // The footer may have grown or shrunk: fit the canvas to what is left.
      // (The kit refits on a window resize.)
      requestAnimationFrame(() => { if (!g.closed) window.dispatchEvent(new Event('resize')); });
    }
  }
  let noteText = '';
  g.buttons([{ text: 'Play a level', cls: 'primary', onClick: () => { g.close(); api.play(); } }]);
  for (const m of v.game.teammates) lastGave[m.name] = m.gave;
  refresh();
  window.dispatchEvent(new Event('resize')); // measure the full screen: the picture, the note and the button are in place

  // Balls dropped before (the screen was closed while they fell) run again
  // from the top: the same ball from the same spot takes the same path.
  for (const p of v.game.pending) {
    falling.push({ b: newBall(p.x, p.ball, v.game.seed), ball: p.ball, delay: 0.3 + falling.length * 0.25, trail: [] });
  }

  function inTable(x, y) { return x >= L.tx - 10 && x <= L.tx + L.tw + 10 && y >= L.ty - 30 && y <= L.ty + L.th; }
  const toTableX = (x) => Math.max(TABLE.dropMin, Math.min(TABLE.dropMax, (x - L.tx) / L.s));

  g.onDrag = {
    start(x, y) {
      if (!inTable(x, y) || celebrate) return;
      aiming = true;
      launcherX = toTableX(x);
    },
    move(x) { if (aiming) launcherX = toTableX(x); },
    end(x) {
      if (!aiming) return;
      aiming = false;
      launcherX = toTableX(x);
      tryDrop();
    },
    cancel() { aiming = false; },
  };

  function tryDrop() {
    if (v.game.over) return;
    if (v.game.balls < 1) {
      g.toast('No balls left. Win levels to earn more.');
      jiggle = 0.35;
      return;
    }
    if (g.t - lastDrop < DROP_GAP || falling.length >= MAX_FALLING) return;
    const out = api.act({ drop: launcherX });
    if (!out || !out.ok) { refresh(); return; }
    lastDrop = g.t;
    windup = WINDUP;
    v.game.balls = out.balls;
    g.chip(String(out.balls), paintBallChip);
    falling.push({ b: newBall(out.x, out.ball, out.seed), ball: out.ball, delay: WINDUP, trail: [] });
    burst(fx, tx(out.x), ty(TABLE.dropY) - 8, { n: 8, colors: ['#ffe070', '#fff'], speed: 90, size: 3, gravity: 0, life: 0.35 });
  }

  // A ball has landed: bank it and make a fuss.
  function landed(f) {
    const b = f.b;
    const points = Math.max(v.game.minPoints || 0, b.points);
    const mult = table.slots[b.slot];
    const out = api.act({ land: { ball: f.ball, points, mult } });
    if (closing) return out;
    const sx = tx((table.edges[b.slot] + table.edges[b.slot + 1]) / 2);
    const sy = ty(TABLE.slotTop + 30);
    slotFlash[b.slot] = 1;
    const big = mult >= 10;
    pops.push({ text: `×${mult}${big ? '!' : ''}`, x: sx, y: sy - 18, age: 0, color: (SLOT_COLORS[mult] || SLOT_COLORS[1])[0], big });
    burst(fx, sx, sy, { n: big ? 46 : 14 + mult * 2, colors: big ? ['#ffe070', '#fff', '#ff7ab0', '#7ad8ff'] : ['#fff3a0', (SLOT_COLORS[mult] || SLOT_COLORS[1])[0]], speed: big ? 420 : 200, size: big ? 6 : 4, kind: 'star', life: big ? 1.3 : 0.8 });
    if (big) breathe();
    if (!out || !out.ok) return out;
    v.game.mine = out.mine; // your card counts up at once
    words.push({ text: `+${fmt(out.tokens)}`, x: sx, y: sy - 46, age: 0, size: big ? 34 : 24, color: '#ffd23a', stroke: LOOK.outline, life: 1.4 });
    // tokens fly up to the stage bar
    const n = Math.min(10, 3 + Math.round(Math.log2(1 + out.tokens / 40)));
    for (let i = 0; i < n; i++) orbs.push({ x: sx + (Math.random() - 0.5) * 30, y: sy - 10, age: -i * 0.05 });
    if (out.finished && out.finished.length) {
      // (a second stage filling during the celebration joins the queue)
      if (celebrate) { celebrate.done.push(...out.finished); celebrate.allDone = celebrate.allDone || out.allDone; }
      else celebrate = { age: 0, done: out.finished.slice(), allDone: out.allDone, shown: false };
    } else {
      // keep the bar honest with the rules (teammates may have given too)
      setTimeout(() => { if (!celebrate && !g.closed) refresh(); }, 650);
    }
    api.changed();
    return out;
  }

  // Leaving with balls still falling: finish them at once.
  function settleAll() {
    closing = true;
    for (const f of falling) {
      while (!f.b.done) stepBall(f.b, table);
      landed(f);
    }
    falling.length = 0;
    api.changed();
  }

  // After a stage fills: the dragon glows, then the prize card(s).
  async function runCelebration() {
    const c = celebrate;
    await new Promise((r) => setTimeout(r, 900));
    for (const st of c.done) {
      if (g.closed) return;
      const dr = v.game.dragons[st.dragon];
      const last = st.stage === 2;
      await g.prize(st.reward, last ? `${dr.name} is finished!` : `${dr.name}: stage ${st.stage + 1}!`,
        last ? 'It joins the parade.' : 'More color for the dragon.');
    }
    if (c.allDone && !g.closed) {
      await g.prize(v.game.grand, 'The parade is complete!', 'All four dragons are dancing.');
    }
    celebrate = null;
    if (g.closed) return;
    const old = v.game.dragon;
    refresh();
    shownHave = v.game.have;
    if (v.game.dragon !== old) { fade = 0; scene(v.game.dragon); }
    if (c.allDone) { api.changed(); }
  }

  g.draw = (ctx, dt, t) => {
    const G = v.game;
    ctx.fillStyle = LOOK.before;
    ctx.fillRect(0, 0, g.w, g.h);
    const no = Math.min(G.dragon, DRAGONS.length - 1);
    const look = DRAGONS[no];
    const sc = scene(no);
    if (!art || !art.ok() || !sc || !sc.ok()) return;
    let jx = 0;
    if (jiggle > 0) { jiggle -= dt; jx = Math.sin(t * 60) * 3 * clamp01(jiggle / 0.25); }
    if (fade < 1) fade = Math.min(1, fade + dt * 1.6);

    // live teammates
    refreshT += dt;
    if (refreshT > REFRESH_SECONDS && !celebrate) { refreshT = 0; refresh(); }

    // ---- the setting ----
    if (L.x > 1) { // a tablet or a computer: plain curtain at both sides
      ctx.fillStyle = PAINT.side[0]; ctx.fillRect(0, 0, g.w, g.h);
      ctx.fillStyle = PAINT.side[1];
      for (let x = 8; x < g.w; x += 34) ctx.fillRect(x, 0, 12, g.h);
    }
    ctx.save();
    ctx.beginPath(); ctx.rect(L.x, 0, L.w, g.h); ctx.clip();
    ctx.drawImage(sc.bg, L.cx - L.bgH / RATIO / 2, (g.h - L.bgH) / 2, L.bgH / RATIO, L.bgH);

    // ---- the dragon: pale paper, in colour from the head down ----
    const dr = G.dragons[no];
    const target = celebrate ? G.need : G.have;
    shownHave = lerp(shownHave, target, clamp01(dt * 5));
    if (Math.abs(shownHave - target) < 1) shownHave = target;
    const fill = G.over ? 1 : clamp01(shownHave / Math.max(1, G.need));
    const part = G.over ? 1 : (G.stage + fill) / 3;
    const line = lerp(DRAGON_TOP, DRAGON_FOOT, part); // how far down the colour is
    const breath = Math.sin(t * 1.6) * 1.5; // it breathes a little
    const fire = flame > 0 ? Math.sin(Math.min(1, (FLAME.seconds - flame) / 0.25) * Math.PI / 2) * Math.min(1, flame / 0.25) : 0;
    if (celebrate || G.over) rays(ctx, L.cx, L.ty, L.dw * 0.7, t, LOOK.rays, 14);
    ctx.save();
    ctx.translate(0, breath);
    if (part < 1) ctx.drawImage(paperOf(sc), L.dx, L.dy, L.dw, L.dh);
    if (part > 0) {
      const ih = sc.body.naturalHeight;
      ctx.drawImage(sc.body, 0, 0, sc.body.naturalWidth, line * ih, L.dx, L.dy, L.dw, line * L.dh);
    }
    if (flame > 0) {
      flame = Math.max(0, flame - dt);
      const len = L.dw * FLAME.size * fire * (1 + 0.06 * Math.sin(t * 40));
      const fh = (len * A.flame[3]) / A.flame[2];
      ctx.translate(L.dx + look.mouth[0] * L.dw, L.dy + look.mouth[1] * L.dh);
      ctx.scale(look.face, 1);
      if (len > 2) ctx.drawImage(art.sheet, ...A.flame, 0, -fh / 2, len, fh);
    }
    ctx.restore();
    ctx.restore();

    // ---- the table ----
    ctx.save();
    ctx.translate(jx, 0);
    if (!staticLayer) buildStatic();
    ctx.drawImage(staticLayer, 0, 0, g.w, g.h);
    if (look.claws) { // it holds the board's edge; these take colour with the rest
      const [x, y, w, h] = A.claws;
      const at = [L.dx + CLAWS_AT[0] * L.dw, L.dy + CLAWS_AT[1] * L.dh, CLAWS_AT[2] * L.dw, CLAWS_AT[3] * L.dh];
      const k = clamp01((line - CLAWS_AT[1]) / CLAWS_AT[3]);
      if (k < 1) {
        if (!paperClaws) paperClaws = paper(art.sheet, x, y, w, h);
        ctx.drawImage(paperClaws, ...at);
      }
      if (k > 0) ctx.drawImage(art.sheet, x, y, w, h * k, at[0], at[1], at[2], at[3] * k);
    }
    // kickers
    for (const sg of table.segs) {
      if (sg.kind !== 'kicker') continue;
      const l = lit.get(sg.id) || 0;
      ctx.lineCap = 'round';
      for (const [w, q] of [[10, LOOK.gold[2]], [6.5, l > 0.4 ? '#ffffff' : LOOK.frame[0]]]) {
        ctx.strokeStyle = q;
        ctx.lineWidth = (w + l * 3) * L.s;
        ctx.beginPath();
        ctx.moveTo(tx(sg.ax), ty(sg.ay));
        ctx.lineTo(tx(sg.bx), ty(sg.by));
        ctx.stroke();
      }
    }
    // the spring net over the slots, while a ball that falls would bounce
    const wantNet = falling.length ? (falling.some((f) => f.b.count < f.b.quota) ? 1 : 0) : 1;
    net += (wantNet - net) * Math.min(1, dt * 8);
    netHit = Math.max(0, netHit - dt * 3);
    if (net > 0.02) {
      const y = ty(TABLE.net.y);
      const sag = Math.sin(netHit * Math.PI * 3) * netHit * 12 * L.s;
      ctx.globalAlpha = net;
      ctx.lineCap = 'round';
      for (const [w, q] of [[7, LOOK.gold[2]], [4, LOOK.gold[0]]]) {
        ctx.strokeStyle = q;
        ctx.lineWidth = w * L.s;
        ctx.beginPath();
        ctx.moveTo(tx(5), y);
        ctx.quadraticCurveTo(tx(netX), y + sag * 2, tx(TABLE.w - 5), y);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    // bumpers
    for (const c of table.circles) {
      if (c.kind !== 'bumper') continue;
      const l = lit.get(c.id) || 0;
      const r = c.r * L.s * (1 + 0.18 * ease.out(l));
      const x = tx(c.x);
      const y = ty(c.y);
      if (l > 0) {
        const gl = ctx.createRadialGradient(x, y, 0, x, y, r * 2.2);
        gl.addColorStop(0, `rgba(255,220,110,${0.8 * l})`);
        gl.addColorStop(1, 'rgba(255,220,110,0)');
        ctx.fillStyle = gl;
        ctx.beginPath(); ctx.arc(x, y, r * 2.2, 0, TAU); ctx.fill();
      }
      ctx.fillStyle = LOOK.drum;
      ctx.beginPath(); ctx.arc(x, y + 3 * L.s, r * 1.04, 0, TAU); ctx.fill();
      piece(ctx, 'drum', x, y, r * 2.08);
      bigText(ctx, String(c.points), x, y + 1, Math.max(10, r * 0.95), PAINT.words, PAINT.cream);
    }
    for (const [id, l] of lit) { const n = l - dt * 2.5; if (n <= 0) lit.delete(id); else lit.set(id, n); }
    // slot labels and flashes
    for (let i = 0; i < table.slots.length; i++) {
      const m = table.slots[i];
      const x0 = tx(table.edges[i]);
      const x1 = tx(table.edges[i + 1]);
      const cx = (x0 + x1) / 2;
      const fl = slotFlash[i];
      if (fl > 0) {
        slotFlash[i] = Math.max(0, fl - dt * 1.6);
        ctx.fillStyle = `rgba(255,250,200,${0.55 * fl})`;
        ctx.fillRect(x0 + 1, ty(TABLE.slotTop), x1 - x0 - 2, ty(TABLE.h) - ty(TABLE.slotTop) - 2);
        if (m >= 10) rays(ctx, cx, ty(TABLE.h - 30), 90 * fl, t, `rgba(255,230,140,${0.35 * fl})`, 12);
      }
      const glowTen = m >= 10 ? 0.5 + 0.5 * Math.sin(t * 4) : 0;
      // (every multiplier the same size; the x10 is sized to fit its slot)
      const size = Math.min(24, (x1 - x0) * 0.52) * (1 + fl * 0.35 + glowTen * 0.06);
      bigText(ctx, `×${m}`, cx, ty(TABLE.h - 26), size, '#fff', (SLOT_COLORS[m] || SLOT_COLORS[1])[1]);
    }

    // ---- the launcher ----
    const lx = tx(launcherX);
    const lw = 46 * L.s;
    const lh = (lw * A.launcher[3]) / A.launcher[2];
    const ly = L.ty + 12 * L.s - lh / 2; // its mouth, just inside the board
    if (windup > 0) windup = Math.max(0, windup - dt);
    const squash = windup > 0 ? Math.sin((1 - windup / WINDUP) * Math.PI) : 0;
    const noBalls = G.balls < 1 || G.over;
    ctx.save();
    ctx.translate(lx, ly);
    ctx.scale(1 + squash * 0.25, 1 - squash * 0.3);
    ctx.globalAlpha = noBalls ? 0.45 : 1;
    if (!noBalls) piece(ctx, 'ball', 0, lh / 2 + TABLE.ball * L.s * 0.6, TABLE.ball * L.s * 2);
    piece(ctx, 'launcher', 0, 0, lw);
    ctx.restore();
    if (aiming) {
      // a dotted guide straight down from it
      ctx.strokeStyle = LOOK.guide;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([3, 6]);
      ctx.beginPath();
      ctx.moveTo(lx, L.ty + 30 * L.s);
      ctx.lineTo(lx, ty(118));
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (!noBalls && !aiming && falling.length === 0 && g.t - lastDrop > 1.5) {
      // a hint: the hand sliding back and forth
      const hx = lx + Math.sin(t * 2) * 14;
      for (const q of [-1, 1]) { // two little arrows
        ctx.fillStyle = PAINT.words;
        ctx.beginPath();
        ctx.moveTo(hx + q * 24, ty(48));
        ctx.lineTo(hx + q * 13, ty(48) - 8);
        ctx.lineTo(hx + q * 13, ty(48) + 8);
        ctx.fill();
      }
    }

    // ---- falling balls ----
    for (let i = falling.length - 1; i >= 0; i--) {
      const f = falling[i];
      if (f.delay > 0) { f.delay -= dt; continue; }
      f.acc = (f.acc || 0) + Math.min(dt, 0.05);
      while (f.acc >= TABLE.step && !f.b.done) {
        f.acc -= TABLE.step;
        for (const h of stepBall(f.b, table)) {
          if (h.kind === 'net') {
            netHit = 1; netX = h.x;
            burst(fx, tx(h.x), ty(h.y), { n: 10, colors: ['#ffe070', '#fff'], speed: 140, size: 3, life: 0.4 });
            continue;
          }
          lit.set(h.id, 1);
          if (h.kind !== 'peg') {
            words.push({ text: `+${h.points}`, x: tx(h.x), y: ty(h.y) - 8, age: 0, size: h.points >= 50 ? 24 : h.points >= 25 ? 20 : 16, color: h.points >= 50 ? '#ffd23a' : '#fff', stroke: LOOK.outline, life: 0.9 });
            burst(fx, tx(h.x), ty(h.y), { n: h.points >= 25 ? 10 : 6, colors: ['#ffe070', '#ff6a4a', '#fff'], speed: 160, size: 3, gravity: 200, life: 0.45, kind: 'star' });
          } else if (Math.random() < 0.5) {
            burst(fx, tx(h.x), ty(h.y), { n: 2, colors: ['#fff3a0'], speed: 60, size: 2, gravity: 0, life: 0.25 });
          }
        }
      }
      // it has had its hits: it shines while it drops into a slot
      if (f.b.count >= f.b.quota) {
        const r = TABLE.ball * L.s * 3;
        const gl = ctx.createRadialGradient(tx(f.b.x), ty(f.b.y), 0, tx(f.b.x), ty(f.b.y), r);
        gl.addColorStop(0, 'rgba(255,215,80,.9)');
        gl.addColorStop(1, 'rgba(255,215,80,0)');
        ctx.fillStyle = gl;
        ctx.beginPath(); ctx.arc(tx(f.b.x), ty(f.b.y), r, 0, TAU); ctx.fill();
      }
      f.trail.push([tx(f.b.x), ty(f.b.y)]);
      if (f.trail.length > 6) f.trail.shift();
      f.trail.forEach(([x, y], k) => {
        ctx.fillStyle = `rgba(255,160,90,${(k / f.trail.length) * 0.35})`;
        ctx.beginPath();
        ctx.arc(x, y, TABLE.ball * L.s * (0.4 + 0.5 * k / f.trail.length), 0, TAU);
        ctx.fill();
      });
      piece(ctx, 'ball', tx(f.b.x), ty(f.b.y), TABLE.ball * L.s * 2.1);
      // a running score above the ball
      if (f.b.points > 0) bigText(ctx, String(f.b.points), tx(f.b.x), ty(f.b.y) - TABLE.ball * L.s - 9, 13, '#fff', LOOK.outline);
      if (f.b.done) { falling.splice(i, 1); landed(f); }
    }
    ctx.restore();

    // ---- big pops ("x10!") ----
    for (let i = pops.length - 1; i >= 0; i--) {
      const p = pops[i];
      p.age += dt;
      const life = p.big ? 1.6 : 1.0;
      if (p.age > life) { pops.splice(i, 1); continue; }
      const k = p.age / life;
      const s = (p.big ? 54 : 30) * ease.outBack(clamp01(p.age / 0.25)) * (1 - 0.2 * k);
      ctx.globalAlpha = 1 - k * k;
      if (p.big) rays(ctx, p.x, p.y - 40 * k, s * 1.6, t, 'rgba(255,230,140,.3)', 12);
      bigText(ctx, p.text, p.x, p.y - 60 * ease.out(k), s, p.color, LOOK.outline);
      ctx.globalAlpha = 1;
    }

    // ---- token orbs flying to the bar ----
    const sign = signBox(A, L.cx, L.signY, L.signW);
    const bh = sign.h * 0.4;
    const bar = { x: sign.x + 2, y: sign.y + sign.h * 0.55, w: sign.w - 4 - bh * 1.1 };
    // the sign: this dragon and its stage
    if (barBump > 0) barBump = Math.max(0, barBump - dt * 3);
    piece(ctx, 'sign', L.cx, L.signY, L.signW);
    fitText(ctx, dr.name, L.cx, sign.y + sign.h * 0.29, sign.h * 0.42, sign.w - 10, PAINT.words);
    signBar(ctx, bar.x, bar.y, bar.w, bh, fill, G.over ? 'All done!' : `Stage ${G.stage + 1}: ${fmt(shownHave)} of ${fmt(G.need)}`);
    if (!G.over) piece(ctx, 'chest', sign.x + sign.w - bh * 0.5, bar.y + bh * 0.35, bh * (1.7 + 0.3 * barBump));

    // the team: what each has given
    const team = [{ name: 'You', gave: G.mine, you: true }, ...G.teammates];
    const span = Math.min(L.w - 16, 400);
    const cw = (span - 6 * 3) / 4;
    team.forEach((m, i) => {
      const x = L.cx - span / 2 + i * (cw + 6);
      const bump = mateBump[m.name] || 0;
      if (bump > 0) mateBump[m.name] = Math.max(0, bump - dt * 2);
      const y = L.teamY - bump * 4 - (m.you && G.waiting ? Math.abs(Math.sin(t * 4)) * 3 : 0);
      if (m.you) plaque(ctx, x, y, cw, L.teamH, 12);
      else {
        ctx.fillStyle = LOOK.gold[2]; rr(ctx, x, y + 3, cw, L.teamH, 12); ctx.fill();
        ctx.fillStyle = '#f0c05a'; rr(ctx, x, y, cw, L.teamH, 12); ctx.fill();
        const f = ctx.createLinearGradient(0, y, 0, y + L.teamH);
        f.addColorStop(0, LOOK.mate[0]); f.addColorStop(1, LOOK.mate[1]);
        ctx.fillStyle = f; rr(ctx, x + 3, y + 3, cw - 6, L.teamH - 6, 9); ctx.fill();
      }
      const ink = m.you ? PAINT.cream : PAINT.words;
      fitText(ctx, m.name, x + cw / 2, y + 14, 15, cw - 14, ink);
      fitText(ctx, fmt(m.gave), x + cw / 2, y + 30, 18, cw - 14, m.you ? LOOK.sunny : ink);
    });

    const ax = bar.x + bar.w * Math.max(0.06, fill);
    const ay = bar.y + bh / 2;
    for (let i = orbs.length - 1; i >= 0; i--) {
      const o = orbs[i];
      o.age += dt;
      if (o.age < 0) continue;
      const k = ease.inOut(clamp01(o.age / 0.75));
      const x = lerp(o.x, ax, k) + Math.sin(k * Math.PI) * 40 * (i % 2 ? 1 : -1);
      const y = lerp(o.y, ay, k) - Math.sin(k * Math.PI) * 50;
      piece(ctx, 'ball', x, y, 15);
      if (o.age >= 0.75) {
        orbs.splice(i, 1);
        barBump = 1;
        burst(fx, ax, ay, { n: 4, colors: ['#fff3a0', dr.colors[0]], speed: 90, size: 3, gravity: 0, life: 0.35, kind: 'star' });
      }
    }

    // ---- a stage filling: the band glows, then the prizes ----
    if (celebrate) {
      celebrate.age += dt;
      if (!celebrate.shown) {
        celebrate.shown = true;
        breathe();
        burst(fx, L.cx, L.ty, { n: 60, colors: ['#ffe070', '#fff', dr.colors[0], dr.colors[2]], speed: 380, size: 6, kind: 'star', life: 1.4 });
        words.push({ text: 'Stage complete!', x: g.w / 2, y: L.ty + L.th * 0.3, age: 0, size: 34, color: '#ffd23a', stroke: LOOK.outline, life: 1.6 });
        runCelebration();
      }
    }

    sparks(ctx, fx, dt);
    floaters(ctx, words, dt);

    // ---- nothing to drop ----
    if (G.balls < 1 && !G.over && falling.length === 0 && !celebrate) {
      const w = Math.min(L.tw - 10, 300);
      const y = L.ty + L.th * 0.36 + Math.sin(t * 3) * 3;
      ctx.fillStyle = LOOK.veil;
      rr(ctx, L.tx, L.ty, L.tw, L.th, 12);
      ctx.fill();
      plaque(ctx, L.cx - w / 2, y, w, 84, 20);
      fitText(ctx, 'No balls left!', L.cx, y + 28, 30, w - 24, PAINT.cream, PAINT.dark);
      fitText(ctx, `Win a level for ${G.ballsPerWin[0]} or more`, L.cx, y + 60, 20, w - 24, LOOK.sunny, PAINT.dark);
    }
    if (fade < 1) { ctx.globalAlpha = 1 - fade; ctx.fillStyle = LOOK.before; ctx.fillRect(0, 0, g.w, g.h); ctx.globalAlpha = 1; }
  };
  return g;
}
