// UNDER THE STAGE: the dig's own play screen (rules in meta/events/dig.js).
// A gate of stone blocks; tap a block to break it with a hammer, or slide a
// finger across several to crush them one after another (one hammer each).
// The gems to find are shown at the top in their real shapes, so once a
// corner of one shows you can work out where the rest of it lies.
// On opening, the hammers won since the last look fly into the counter, and
// a pulsing ring points at a good block to start on.
import { drawArt, hasArt, drawGemArt } from '../art.js';
import {
  openGame, panel, bigText, ribbon, chest, hammer, burst, sparks, floaters, rays, backdrop, rr, HOUSE,
  ease, clamp01, lerp, TAU, drawPrompt,
} from './kit.js';
import { seenNote } from './showkit.js';
import { DIG_FRAMES } from '../../art/dig.js';

// ---- Look (tunable): the light house page, in warm sandstone ----
// The wooden blocks keep their own colour; everything around them is light.
const LOOK = {
  pageTop: '#fcf3e4', pageBottom: '#f0dcc0',     // the page behind the gate
  slotFill: 'rgba(241,226,200,.75)',              // the empty cells in the tray
  slotEdge: 'rgba(173,127,42,.55)',               // and their gold outline
  trayWord: HOUSE.roseDark, trayWordEdge: '#fffaf0', // "Find these"
  gateLine: 'rgba(173,127,42,.55)',               // the line joining the doors
  gateRays: 'rgba(215,169,68,.35)',               // the glow behind this door
  doorDone: ['#3ee07a', '#0a8a3a'], doorNow: ['#ff6a9a', '#b0103c'],
  doorLater: ['#ecd7b2', '#c49a5e'],              // doors still to come: light wood
  blockShadow: 'rgba(130,80,30,.28)',             // soft warm shadow under a block
  holeLift: 'rgba(255,230,192,.5)',               // lightens the dug-out holes
  holeIn: '#c99a68', holeOut: '#9a6a40',          // the flat hole (no art sheet)
  holeLip: 'rgba(110,60,20,.22)',
  veil: 'rgba(255,248,236,.72)',                  // behind the chest when a gate opens
  prizeRays: 'rgba(240,180,60,.35)',
};

// ---- Feel (tunable) ----
const SWING_S = 0.2;      // the hammer's swing, seconds
const CHAIN_GAP_S = 0.06; // a slide: the next swing starts this long after a hit
const CHUNK_LIFE_S = 0.9; // how long the broken pieces tumble

// The blocks and holes are pictures rendered in Blender (tools/art/
// digblocks.py, packed into art/dig.webp). Until the sheet has loaded, or
// if it is missing, the older flat drawing below is used.
let digSheet = null;
let digLoading = null;
function loadDigArt() {
  if (digSheet || digLoading || typeof Image === 'undefined') return;
  digLoading = new Promise((done) => {
    const img = new Image();
    img.onload = () => { digSheet = img; done(true); };
    img.onerror = () => done(false);
    img.src = new URL('../../art/dig.webp', import.meta.url).href;
  });
}
function digPic(ctx, name, x, y, s, alpha = 1) {
  const f = DIG_FRAMES[name];
  if (!digSheet || !f) return false;
  if (alpha <= 0) return true;
  const a = ctx.globalAlpha;
  ctx.globalAlpha = a * alpha;
  ctx.drawImage(digSheet, f[0], f[1], f[2], f[3], x, y, s, s);
  ctx.globalAlpha = a;
  return true;
}

const GEM_TINT = ['#ffb21a', '#ff3a5a', '#3a7bff', '#18c060', '#a64bff'];

function gemPic(ctx, color, cx, cy, w, h) {
  if (drawGemArt(ctx, color, cx, cy, Math.min(w, h) * 1.02)) return;
  if (hasArt('gem' + color) && drawArt(ctx, 'gem' + color, cx, cy, Math.min(w, h) * 1.02 * (w === h ? 1 : 1), Math.min(w, h) * 1.02)) {
    if (w !== h) {
      // A long gem: draw the jewel stretched along a glowing bar.
    }
    return;
  }
  ctx.fillStyle = GEM_TINT[color % 5];
  ctx.beginPath();
  ctx.arc(cx, cy, Math.min(w, h) * 0.42, 0, TAU);
  ctx.fill();
}

// A buried gem of w x h cells: a cut jewel set in a gold mount, as big as
// its shape, so a 3 x 1 one reads as a bar and a 2 x 2 as a big stone.
function bigGem(ctx, color, x, y, w, h, glow = 0) {
  if (!(w > 0 && h > 0)) return; // (a screen with no size yet)
  ctx.save();
  if (glow > 0) {
    const g = ctx.createRadialGradient(x + w / 2, y + h / 2, 0, x + w / 2, y + h / 2, Math.max(w, h));
    g.addColorStop(0, `rgba(255,250,200,${0.7 * glow})`);
    g.addColorStop(1, 'rgba(255,250,200,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - w, y - h, w * 3, h * 3);
  }
  const pad = Math.min(w, h) * 0.08;
  const mount = ctx.createLinearGradient(0, y, 0, y + h);
  mount.addColorStop(0, '#fff0a8');
  mount.addColorStop(0.5, '#ffc21a');
  mount.addColorStop(1, '#a05a00');
  ctx.fillStyle = '#4a2000';
  rr(ctx, x + pad - 2, y + pad - 2, w - 2 * pad + 4, h - 2 * pad + 4, Math.min(w, h) * 0.3);
  ctx.fill();
  ctx.fillStyle = mount;
  rr(ctx, x + pad, y + pad, w - 2 * pad, h - 2 * pad, Math.min(w, h) * 0.28);
  ctx.fill();
  // the jewels along the mount: one per cell-ish, the middle one biggest
  const cells = Math.round(Math.max(w, h) / Math.min(w, h));
  const s = Math.min(w, h);
  const horiz = w >= h;
  for (let i = 0; i < cells; i++) {
    const cx = horiz ? x + s * (i + 0.5) : x + w / 2;
    const cy = horiz ? y + h / 2 : y + s * (i + 0.5);
    gemPic(ctx, color, cx, cy, s * 0.86, s * 0.86);
  }
  ctx.restore();
}

// One stone block. `seed` gives each its own cracks and colour.
function stone(ctx, x, y, s, seed, hurt = 0) {
  const r = (n) => { const v = Math.sin(seed * 12.9898 + n * 78.233) * 43758.5453; return v - Math.floor(v); };
  if (digSheet) {
    const k = Math.floor(r(2) * 4) % 4;
    // a soft shadow under the block, then the block, then its cracks
    ctx.save();
    ctx.fillStyle = LOOK.blockShadow;
    rr(ctx, x + s * 0.06, y + s * 0.1, s * 0.9, s * 0.9, s * 0.16);
    ctx.fill();
    ctx.restore();
    digPic(ctx, `block-${k}`, x, y, s);
    if (hurt > 0) digPic(ctx, `crack-${k}`, x, y, s, Math.min(1, hurt * 1.4));
    return;
  }
  ctx.save();
  const inset = s * 0.04;
  const g = ctx.createLinearGradient(x, y, x, y + s);
  const warm = r(1) * 18;
  g.addColorStop(0, `hsl(${32 + warm}, 46%, 70%)`);
  g.addColorStop(1, `hsl(${24 + warm}, 40%, 42%)`);
  ctx.fillStyle = '#3a2410';
  rr(ctx, x + inset, y + inset + s * 0.04, s - 2 * inset, s - 2 * inset, s * 0.16);
  ctx.fill();
  ctx.fillStyle = g;
  rr(ctx, x + inset, y + inset, s - 2 * inset, s - 2 * inset, s * 0.16);
  ctx.fill();
  // carved inner square and light on the top edge
  ctx.strokeStyle = 'rgba(255,240,210,.55)';
  ctx.lineWidth = Math.max(1, s * 0.035);
  rr(ctx, x + s * 0.16, y + s * 0.14, s * 0.68, s * 0.68, s * 0.1);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(60,30,0,.35)';
  rr(ctx, x + s * 0.18, y + s * 0.18, s * 0.66, s * 0.66, s * 0.1);
  ctx.stroke();
  // a little rune in the middle
  ctx.fillStyle = 'rgba(90,50,10,.35)';
  ctx.beginPath();
  const k = Math.floor(r(2) * 3);
  if (k === 0) { ctx.arc(x + s / 2, y + s / 2, s * 0.09, 0, TAU); }
  else if (k === 1) { ctx.moveTo(x + s / 2, y + s * 0.38); ctx.lineTo(x + s * 0.62, y + s * 0.6); ctx.lineTo(x + s * 0.38, y + s * 0.6); ctx.closePath(); }
  else { ctx.rect(x + s * 0.42, y + s * 0.42, s * 0.16, s * 0.16); }
  ctx.fill();
  // cracks (more when hit)
  ctx.strokeStyle = 'rgba(50,25,0,.55)';
  ctx.lineWidth = Math.max(1, s * 0.025);
  const n = 1 + Math.floor(r(3) * 2) + Math.round(hurt * 4);
  for (let i = 0; i < n; i++) {
    let px = x + s * (0.2 + r(10 + i) * 0.6);
    let py = y + s * (0.2 + r(20 + i) * 0.6);
    ctx.beginPath();
    ctx.moveTo(px, py);
    for (let j = 0; j < 3; j++) {
      px += (r(30 + i * 3 + j) - 0.5) * s * 0.3;
      py += (r(40 + i * 3 + j) - 0.5) * s * 0.3;
      ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  ctx.restore();
}

function hole(ctx, x, y, s) {
  if (digPic(ctx, 'hole', x, y, s)) {
    // the rendered hole is dark wood; a warm wash keeps the gate light
    ctx.save();
    ctx.fillStyle = LOOK.holeLift;
    ctx.fillRect(x, y, s, s);
    ctx.restore();
    return;
  }
  ctx.save();
  const g = ctx.createRadialGradient(x + s / 2, y + s * 0.45, s * 0.05, x + s / 2, y + s / 2, s * 0.7);
  g.addColorStop(0, LOOK.holeIn);
  g.addColorStop(1, LOOK.holeOut);
  ctx.fillStyle = g;
  rr(ctx, x + s * 0.03, y + s * 0.03, s * 0.94, s * 0.94, s * 0.12);
  ctx.fill();
  ctx.fillStyle = LOOK.holeLip;
  ctx.fillRect(x + s * 0.06, y + s * 0.05, s * 0.88, s * 0.1);
  ctx.restore();
}

function paintHammerChip(c, cx, cy, s) { hammer(c, cx, cy + s * 0.06, s * 0.95, -0.7); }

// id: the event's id. api: { view(), act(action), play(), changed() }
export function openDig(api) {
  let v = api.view();
  if (!v || !v.game) return null;
  const g = openGame({ title: v.title, top: LOOK.pageTop, bottom: LOOK.pageBottom });
  loadDigArt();
  const fx = [];
  const words = [];
  let swing = null; // { cell, age }
  const breaking = new Map(); // cell -> age of crumble
  let flying = []; // gems flying up to the tray: { gem, from:{x,y,w,h}, age }
  let busy = false;
  let dropIn = 0; // blocks dropping in for a new gate (0..1)
  let gateOpen = -1; // chest animation age
  const chunks = [];  // broken quarters of blocks tumbling away
  const rings = [];   // the white flash where a hammer lands: { x, y, age }
  const queue = [];   // blocks a slide has lined up to crush
  let hint = null;    // the "Tap to crush!" ring on a good block
  let flyIn = [];     // hammers won since the last look, flying to the counter
  let dragOn = false; // a finger is sliding across the blocks

  const L = {};
  function layout() {
    const G = v.game;
    const W = g.w;
    const H = g.h;
    L.trayY = 8;
    L.trayH = Math.min(118, H * 0.18);
    L.gateY = L.trayY + L.trayH + 26;
    const top = L.gateY + 26;
    const bottom = H - 70;
    L.s = Math.floor(Math.min((W - 24) / G.cols, (bottom - top) / G.rows));
    L.gw = L.s * G.cols;
    L.gh = L.s * G.rows;
    L.gx = Math.round((W - L.gw) / 2);
    L.gy = Math.round(top + Math.min(24, (bottom - top - L.gh) / 2));
    L.prizeY = L.gy + L.gh + 34;
    // tray slots: each gem drawn at a scale that fits
    const gems = G.gems;
    const unit = Math.min(36, (W - 40) / gems.reduce((a, gm) => a + gm.w + 0.8, 0), (L.trayH - 30) / Math.max(...gems.map((gm) => gm.h)));
    L.unit = unit;
    let x = (W - gems.reduce((a, gm) => a + gm.w * unit + unit * 0.8, -unit * 0.8)) / 2;
    L.slots = gems.map((gm) => {
      const slot = { x, y: L.trayY + 22 + (L.trayH - 26 - gm.h * unit) / 2, w: gm.w * unit, h: gm.h * unit };
      x += gm.w * unit + unit * 0.8;
      return slot;
    });
  }
  g.onResize = layout;
  layout();

  function refresh() {
    v = api.view();
    if (!v || !v.game) { g.close(); return; }
    layout();
    g.chip(String(v.game.tools), paintHammerChip);
    const per = v.game.toolsPerWin;
    g.note(v.game.tools > 0
      ? 'Tap a block to break it. The shapes at the top are what is buried.'
      : `Out of hammers. Win a level for ${per[0]} (harder levels up to ${per[per.length - 1]}).`);
  }
  g.buttons([{ text: 'Play a level', cls: 'primary', onClick: () => { g.close(); api.play(); } }]);
  refresh();

  function cellAt(x, y) {
    const G = v.game;
    const cx = Math.floor((x - L.gx) / L.s);
    const cy = Math.floor((y - L.gy) / L.s);
    if (cx < 0 || cy < 0 || cx >= G.cols || cy >= G.rows) return -1;
    return cy * G.cols + cx;
  }

  // Line a block up to be crushed (a tap, or a slide passing over it).
  function want(c) {
    if (c < 0 || gateOpen >= 0 || v.game.cells[c].dug) return false;
    if ((swing && swing.cell === c) || queue.includes(c)) return false;
    // never line up more blocks than there are hammers
    if (v.game.tools - queue.length - (swing && !swing.hit ? 1 : 0) < 1) {
      if (!queue.length && !swing) g.toast('No hammers left. Win levels to earn more.');
      return false;
    }
    queue.push(c);
    hint = null;
    g.stay();
    nextSwing();
    return true;
  }
  function nextSwing() {
    if (swing || busy || !queue.length) return;
    busy = true;
    swing = { cell: queue.shift(), age: 0 };
  }

  g.onTap = (x, y) => { if (!dragOn) want(cellAt(x, y)); };
  g.onDrag = {
    start(x, y) { dragOn = false; this.first = cellAt(x, y); this.x = x; this.y = y; },
    move(x, y) {
      const c = cellAt(x, y);
      if (!dragOn && c !== this.first && this.first >= 0) { dragOn = true; want(this.first); }
      if (dragOn) {
        // every block the finger passed over since the last report, in order
        const steps = Math.max(1, Math.ceil(Math.hypot(x - this.x, y - this.y) / (L.s / 4)));
        for (let i = 1; i <= steps; i++) want(cellAt(lerp(this.x, x, i / steps), lerp(this.y, y, i / steps)));
      }
      this.x = x;
      this.y = y;
    },
    end() { setTimeout(() => { dragOn = false; }, 0); },
    cancel() { dragOn = false; },
  };

  // A good block to start on: next to a gem already showing, otherwise the
  // middle of the gate.
  function goodBlock() {
    const G = v.game;
    const open = (c) => c >= 0 && c < G.cells.length && !G.cells[c].dug;
    for (let c = 0; c < G.cells.length; c++) {
      const cell = G.cells[c];
      if (!cell.dug || cell.gem < 0 || G.gems[cell.gem].found) continue;
      const x = c % G.cols;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = Math.floor(c / G.cols) + dy;
        if (nx >= 0 && nx < G.cols && ny >= 0 && ny < G.rows && open(ny * G.cols + nx)) return ny * G.cols + nx;
      }
    }
    let best = -1;
    let bd = Infinity;
    for (let c = 0; c < G.cells.length; c++) {
      if (!open(c)) continue;
      const d = Math.hypot(c % G.cols - (G.cols - 1) / 2, Math.floor(c / G.cols) - (G.rows - 1) / 2);
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  }
  function showHint() {
    const c = v.game.tools > 0 ? goodBlock() : -1;
    if (c < 0) { hint = null; return; }
    hint = { cell: c, x: L.gx + (c % v.game.cols + 0.5) * L.s, y: L.gy + (Math.floor(c / v.game.cols) + 0.5) * L.s, text: 'Tap to crush!', age: 0 };
  }

  // The hammer lands: ask the rules what was under the block.
  function strike(c) {
    const G = v.game;
    const before = v;
    const out = api.act({ dig: c });
    if (!out || !out.ok) { busy = false; refresh(); return; }
    const x = L.gx + (c % G.cols) * L.s + L.s / 2;
    const y = L.gy + Math.floor(c / G.cols) * L.s + L.s / 2;
    breaking.set(c, 0);
    // the block splits in four and the quarters tumble away
    for (let q = 0; q < 4; q++) {
      const qx = q % 2;
      const qy = q >> 1;
      chunks.push({
        c, seed: c + G.gate * 97, qx, qy,
        x: L.gx + (c % G.cols) * L.s, y: L.gy + Math.floor(c / G.cols) * L.s,
        vx: (qx ? 1 : -1) * (60 + Math.random() * 90), vy: -120 - Math.random() * 120 - (1 - qy) * 60,
        spin: (qx ? 1 : -1) * (3 + Math.random() * 5), a: 0, age: 0,
      });
    }
    rings.push({ x, y, age: 0 });
    burst(fx, x, y, { n: 12, colors: ['#e8c090', '#b07840', '#7a4a20'], speed: 240, size: L.s * 0.08, kind: 'chip', life: 0.7 });
    burst(fx, x, y + L.s * 0.2, { n: 8, colors: ['#d8c0a0', '#b8a080'], speed: 70, size: L.s * 0.16, gravity: -40, life: 0.6 });
    if (out.under === 'cache') {
      words.push({ text: `+${out.cache} hammers`, x, y, age: 0, size: 22 });
      burst(fx, x, y, { n: 18, colors: ['#ffe070', '#fff'], speed: 200, size: 6, kind: 'star', life: 1 });
    }
    if (out.under === 'gem' && !out.gemDone) {
      burst(fx, x, y, { n: 10, colors: [GEM_TINT[before.game.gems[out.gem].color], '#fff'], speed: 120, size: 4, gravity: 0, life: 0.6, kind: 'star' });
    }
    if (out.gemDone) {
      // Where the whole gem lies, from the view after the dig.
      const after = api.view();
      const src = (out.gateDone ? null : after.game.gems[out.gem]);
      const gm = before.game.gems[out.gem];
      let rect;
      if (src && src.x !== undefined) rect = { x: L.gx + src.x * L.s, y: L.gy + src.y * L.s, w: gm.w * L.s, h: gm.h * L.s };
      else rect = { x: x - L.s / 2, y: y - L.s / 2, w: gm.w * L.s, h: gm.h * L.s };
      flying.push({ gem: out.gem, color: gm.color, from: rect, age: 0, slot: L.slots[out.gem] });
      burst(fx, rect.x + rect.w / 2, rect.y + rect.h / 2, { n: 30, colors: [GEM_TINT[gm.color], '#fff', '#ffe070'], speed: 320, size: 5, kind: 'star', life: 1.1 });
      words.push({ text: 'Found!', x: rect.x + rect.w / 2, y: rect.y, age: 0, size: 28 });
    }
    // Hold the old picture until the found gem has flown up, then move on.
    const finish = async () => {
      if (out.gateDone) {
        gateOpen = 0;
        await wait(1100);
        await g.prize(out.reward, out.allDone ? 'All gates open!' : `Gate ${before.game.gate + 1} open!`, out.allDone ? 'The grand prize is yours too.' : 'On to the next gate.');
        gateOpen = -1;
        if (out.allDone) { api.changed(); g.close(); return; }
        dropIn = 0.0001;
      }
      breaking.clear();
      refresh();
      api.changed();
      busy = false;
      if (v.game.tools < 1) g.nudgeNext();
    };
    if (out.gemDone || out.gateDone) { queue.length = 0; setTimeout(finish, 750); }
    else {
      busy = false; // (a slide's next block swings at once)
      if (queue.length) setTimeout(nextSwing, CHAIN_GAP_S * 1000);
      else setTimeout(() => { if (!busy) { refresh(); api.changed(); } }, 260);
    }
    // show the hole at once for plain blocks
    v = out.gateDone ? v : api.view();
    if (!out.gateDone) g.chip(String(v.game.tools), paintHammerChip);
    else g.chip(String(out.tools), paintHammerChip);
  }
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  g.draw = (ctx, dt, t) => {
    const G = v.game;
    backdrop(ctx, g.w, g.h, LOOK.pageTop, LOOK.pageBottom);
    ctx.save();

    // ---- the tray of gems to find ----
    panel(ctx, 12, L.trayY, g.w - 24, L.trayH, 16); // ivory face, gold rim
    bigText(ctx, 'Find these', g.w / 2, L.trayY + 12, 15, LOOK.trayWord, LOOK.trayWordEdge);
    G.gems.forEach((gm, i) => {
      const sl = L.slots[i];
      const isFlying = flying.some((f) => f.gem === i);
      // the outline cells
      ctx.save();
      for (let yy = 0; yy < gm.h; yy++) for (let xx = 0; xx < gm.w; xx++) {
        ctx.fillStyle = LOOK.slotFill;
        ctx.strokeStyle = LOOK.slotEdge;
        ctx.lineWidth = 1.2;
        rr(ctx, sl.x + xx * L.unit + 1, sl.y + yy * L.unit + 1, L.unit - 2, L.unit - 2, 4);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
      if (gm.found && !isFlying) {
        bigGem(ctx, gm.color, sl.x, sl.y, sl.w, sl.h, 0.3 + 0.2 * Math.sin(t * 3 + i));
      } else if (!gm.found) {
        ctx.globalAlpha = 0.3;
        bigGem(ctx, gm.color, sl.x, sl.y, sl.w, sl.h);
        ctx.globalAlpha = 1;
      }
    });

    // ---- the gate's progress: five doors ----
    const n = G.gates;
    const dw = Math.min(34, (g.w - 60) / n - 8);
    const total = n * dw + (n - 1) * 10;
    let dx = (g.w - total) / 2;
    ctx.save();
    ctx.strokeStyle = LOOK.gateLine;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(dx + dw / 2, L.gateY);
    ctx.lineTo(dx + total - dw / 2, L.gateY);
    ctx.stroke();
    ctx.restore();
    for (let i = 0; i < n; i++) {
      const cur = i === G.gate;
      const done = i < G.gate;
      const s = cur ? dw * 1.15 : dw;
      const cx = dx + dw / 2;
      if (cur) rays(ctx, cx, L.gateY, s * 1.1, t, LOOK.gateRays, 10);
      panel(ctx, cx - s / 2, L.gateY - s / 2, s, s, s * 0.3, done ? LOOK.doorDone : cur ? LOOK.doorNow : LOOK.doorLater, true);
      bigText(ctx, done ? '✓' : String(i + 1), cx, L.gateY + 1, s * 0.55);
      dx += dw + 10;
    }

    // ---- the blocks ----
    if (dropIn > 0) dropIn = Math.min(1, dropIn + dt * 1.6);
    for (let c = 0; c < G.cols * G.rows; c++) {
      const cx = c % G.cols;
      const cy = Math.floor(c / G.cols);
      const x = L.gx + cx * L.s;
      let y = L.gy + cy * L.s;
      const cell = G.cells[c];
      const br = breaking.get(c);
      if (dropIn > 0 && dropIn < 1) {
        const lag = clamp01((dropIn - (G.rows - cy) * 0.06) / 0.5);
        y = lerp(-L.s * 2, y, ease.outBack(lag));
      }
      if (cell.dug || br !== undefined) {
        hole(ctx, x, y, L.s);
        if (cell.gem >= 0) {
          const gm = G.gems[cell.gem];
          if (!gm.found) gemPic(ctx, gm.color, x + L.s / 2, y + L.s / 2, L.s * 0.66, L.s * 0.66);
        }
        if (cell.cache) {
          ctx.globalAlpha = 0.5;
          hammer(ctx, x + L.s / 2, y + L.s / 2, L.s * 0.6, -0.7);
          ctx.globalAlpha = 1;
        }
        if (br !== undefined && br < 0.35) {
          // the block crumbling away
          const k = br / 0.35;
          ctx.save();
          ctx.globalAlpha = 1 - k;
          ctx.translate(x + L.s / 2, y + L.s / 2 + k * L.s * 0.3);
          ctx.scale(1 - k * 0.4, 1 - k * 0.6);
          stone(ctx, -L.s / 2, -L.s / 2, L.s, c + G.gate * 97, 1);
          ctx.restore();
          breaking.set(c, br + dt);
        }
      } else {
        const hurt = swing && swing.cell === c ? clamp01(swing.age / 0.22) : 0;
        stone(ctx, x, y, L.s, c + G.gate * 97, hurt);
      }
    }
    // found gems lying in place on the board (still in their holes)
    G.gems.forEach((gm, i) => {
      if (gm.found && gm.x !== undefined && !flying.some((f) => f.gem === i)) {
        // (it has already gone up to the tray)
      }
    });

    // ---- the hammer swinging at a block ----
    if (swing) {
      swing.age += dt;
      const c = swing.cell;
      const x = L.gx + (c % G.cols) * L.s + L.s * 0.75;
      const y = L.gy + Math.floor(c / G.cols) * L.s + L.s * 0.2;
      const k = clamp01(swing.age / SWING_S);
      const a = lerp(-1.6, 0.2, ease.in(k));
      hammer(ctx, x, y, L.s * 1.1, a);
      if (swing.age >= SWING_S && !swing.hit) { swing.hit = true; strike(c); }
      if (swing.age >= SWING_S + 0.14 || (swing.hit && queue.length && !busy)) {
        swing = null;
        nextSwing();
      }
    }

    // ---- the broken quarters tumbling off, and the flash of each hit ----
    for (let i = chunks.length - 1; i >= 0; i--) {
      const p = chunks[i];
      p.age += dt;
      if (p.age > CHUNK_LIFE_S) { chunks.splice(i, 1); continue; }
      p.vy += 900 * dt;
      p.a += p.spin * dt;
      p.ox = (p.ox || 0) + p.vx * dt;
      p.oy = (p.oy || 0) + p.vy * dt;
      const ox = p.ox;
      const oy = p.oy;
      const half = L.s / 2;
      ctx.save();
      ctx.globalAlpha = 1 - clamp01((p.age - CHUNK_LIFE_S * 0.6) / (CHUNK_LIFE_S * 0.4));
      const cx = p.x + half * p.qx + half / 2 + ox;
      const cy = p.y + half * p.qy + half / 2 + oy;
      ctx.translate(cx, cy);
      ctx.rotate(p.a);
      ctx.scale(1 - p.age * 0.3, 1 - p.age * 0.3);
      ctx.beginPath();
      ctx.rect(-half / 2, -half / 2, half, half);
      ctx.clip();
      stone(ctx, -half / 2 - half * p.qx, -half / 2 - half * p.qy, L.s, p.seed, 1);
      ctx.restore();
    }
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i];
      r.age += dt;
      if (r.age > 0.3) { rings.splice(i, 1); continue; }
      const k = r.age / 0.3;
      ctx.strokeStyle = `rgba(255,250,220,${1 - k})`;
      ctx.lineWidth = 6 * (1 - k) + 1;
      ctx.beginPath();
      ctx.arc(r.x, r.y, L.s * (0.2 + k * 0.6), 0, TAU);
      ctx.stroke();
    }

    // ---- hammers won since the last look, flying to the counter ----
    for (let i = flyIn.length - 1; i >= 0; i--) {
      const f = flyIn[i];
      f.age += dt;
      const k = clamp01((f.age - f.delay) / 0.6);
      if (k <= 0) continue;
      const e = ease.inOut(k);
      const x = lerp(f.x0, f.x1, e);
      const y = lerp(f.y0, f.y1, e) - Math.sin(k * Math.PI) * 80;
      hammer(ctx, x, y, 34 * (1 - k * 0.4), -0.7 + k * 6);
      if (k >= 1) {
        flyIn.splice(i, 1);
        f.onArrive();
      }
    }

    // ---- where to start ----
    if (hint && !swing && !queue.length && gateOpen < 0) drawPrompt(ctx, hint, dt);

    // ---- gems flying up to their slot ----
    for (let i = flying.length - 1; i >= 0; i--) {
      const f = flying[i];
      f.age += dt;
      const hold = 0.35;
      if (f.age < hold) {
        const p = f.age / hold;
        bigGem(ctx, f.color, f.from.x, f.from.y - p * 6, f.from.w, f.from.h, 1);
      } else {
        const k = ease.inOut(clamp01((f.age - hold) / 0.55));
        const sl = f.slot;
        const x = lerp(f.from.x, sl.x, k);
        const y = lerp(f.from.y, sl.y, k) - Math.sin(k * Math.PI) * 60;
        const w = lerp(f.from.w, sl.w, k);
        const h = lerp(f.from.h, sl.h, k);
        bigGem(ctx, f.color, x, y, w, h, 1 - k * 0.6);
        if (f.age - hold > 0.55) {
          burst(fx, sl.x + sl.w / 2, sl.y + sl.h / 2, { n: 16, colors: ['#fff', '#ffe070'], speed: 160, size: 4, kind: 'star', gravity: 0, life: 0.6 });
          flying.splice(i, 1);
        }
      }
    }

    // ---- the gate's prize under the board ----
    if (v.game.reward) {
      const cy = Math.min(g.h - 30, L.prizeY);
      ribbon(ctx, `Gate ${G.gate + 1} prize`, g.w / 2 - 30, cy, 170, 30);
      chest(ctx, g.w / 2 + 92, cy - 4, 42, 0);
    }

    // ---- a gate opening: the chest in the middle ----
    if (gateOpen >= 0) {
      gateOpen += dt;
      ctx.globalAlpha = Math.min(1, gateOpen / 0.6);
      ctx.fillStyle = LOOK.veil;
      ctx.fillRect(-10, -10, g.w + 20, g.h + 20);
      ctx.globalAlpha = 1;
      const k = ease.outBack(clamp01(gateOpen / 0.45));
      rays(ctx, g.w / 2, g.h * 0.48, 220 * k, t, LOOK.prizeRays, 16);
      chest(ctx, g.w / 2, g.h * 0.48, 140 * k, clamp01((gateOpen - 0.5) / 0.4));
      if (gateOpen > 0.6 && !g._burstDone) {
        g._burstDone = true;
        burst(fx, g.w / 2, g.h * 0.45, { n: 50, colors: ['#ffe070', '#fff', '#ff7ab0', '#7ad8ff'], speed: 420, size: 6, kind: 'star', life: 1.4 });
      }
    } else g._burstDone = false;

    sparks(ctx, fx, dt);
    floaters(ctx, words, dt);
    ctx.restore();
  };
  // ---- Opening: the hammers won since the last look fly in ----
  {
    const seen = seenNote(api, { id: v.id, game: null });
    const was = seen.get();
    const before = was && Number.isFinite(was.tools) ? was.tools : v.game.tools;
    const earned = Math.max(0, v.game.tools - before);
    seen.set({ tools: v.game.tools });
    if (earned > 0) {
      let shownTools = before;
      g.chip(String(shownTools), paintHammerChip);
      const n = Math.min(earned, 8);
      const chip = g.head.querySelector('.mg-chip');
      const cr = chip ? chip.getBoundingClientRect() : null;
      const br = g.canvas.getBoundingClientRect();
      const x1 = cr ? cr.left + cr.width * 0.3 - br.left : g.w - 40;
      const y1 = cr ? cr.top + cr.height / 2 - br.top : -20;
      for (let i = 0; i < n; i++) {
        flyIn.push({
          x0: g.w / 2 + (i - (n - 1) / 2) * 26, y0: g.h * 0.62, x1, y1, age: 0, delay: 0.35 + i * 0.12,
          onArrive: () => {
            shownTools = i === n - 1 ? v.game.tools : shownTools + 1;
            g.chip(String(shownTools), paintHammerChip);
            if (i === n - 1) showHint();
          },
        });
      }
      words.push({ text: `+${earned} ${earned === 1 ? 'hammer' : 'hammers'}!`, x: g.w / 2, y: g.h * 0.55, age: 0, size: 34, life: 1.6 });
    } else showHint();
    if (v.game.tools < 1) g.nudgeNext();
  }
  // Every dig and every hammer count is kept for the next look.
  const keepSeen = () => { try { seenNote(api, { id: v.id, game: null }).set({ tools: (api.view() || v).game.tools }); } catch { /* fine */ } };
  const closeWas = g.close;
  g.close = (reason) => { keepSeen(); closeWas(reason); };
  return g;
}
