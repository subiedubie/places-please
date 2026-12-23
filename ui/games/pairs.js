// COSTUME PAIRS: the wardrobe memory game's own play screen (rules in
// meta/events/pairs.js). A painted dressing room that fills the screen; the
// rooms take turns, a new one for every board. Tap two cards to turn them
// over (one ticket a turn). A match stays up and its costume flies to the
// rail; a miss turns back after a short look. Cards you have turned before
// carry a small chalk tick, never the picture.
// The pictures are made by tools/art/pack_pairs.py.
import { addPicture } from '../eventicons.js';
import { openGame, bigText, burst, sparks, floaters, rays, rr, ease, clamp01, lerp, TAU, SHOW_FONT, HOUSE } from './kit.js';
import { PAINT, loadPics, pieces, signBox, fitText, plaque, signBar } from './painted.js';
import { PAIRS_ART as A } from '../../art/pairs.js';

// ---- The rooms, in turn: the picture, the card's back, who watches ----
const ROOMS = [
  { bg: 'wardrobe', back: 'backwardrobe', left: 'tomato', right: 'tomato' },
  { bg: 'mirror', back: 'backmirror', left: 'trunk', right: 'tomato' },
  { bg: 'trunk', back: 'backtrunk', left: 'tomato', right: 'trunk' },
].filter((r) => A[r.back]);
const RATIO = 1664 / 768;  // the rooms' shape
const TABLE = 0.284;       // where the empty table starts in them, from the top
const LOOK = {
  before: '#f3dcc0',                    // until the pictures load
  rod: ['#fff0a8', '#e0a83a', '#8a5a14'],
  star: '#ffd84a', starOff: 'rgba(60,8,20,.45)',
  shadow: 'rgba(70,30,20,.28)', matched: 'rgba(255,246,226,.16)', glow: '255,214,70',
  veil: 'rgba(255,246,226,.55)', lights: 'rgba(60,20,40,.35)', rays: 'rgba(255,214,90,.5)',
  gold: '#ffe070', green: ['#9affb0', '#0a4a1c'],
};

let art = null;
let piece = () => {};
function loadArt() {
  if (art || typeof Image === 'undefined') return;
  art = loadPics({ sheet: 'pairs', ...Object.fromEntries(ROOMS.map((r) => [r.bg, `pairs-${r.bg}`])) });
  piece = pieces(art, A);
}
// A picture that fits in a box of side s.
function fitPiece(ctx, name, cx, cy, s, sx = 1) {
  const b = A[name];
  if (b) piece(ctx, name, cx, cy, s * Math.min(1, b[2] / b[3]), sx);
}
function paintTicketChip(c, cx, cy, s) {
  const go = () => fitPiece(c, 'ticket', cx, cy, s * 1.1);
  if (!art) return;
  if (art.sheet.complete && art.sheet.naturalWidth) go();
  else art.sheet.addEventListener('load', go, { once: true });
}

// A chalk tick, a little rough.
function chalk(ctx, x, y, s) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const [col, w] of [['rgba(70,20,20,.45)', 0.11], ['#fff', 0.065]]) {
    ctx.strokeStyle = col;
    ctx.lineWidth = Math.max(2, s * w);
    ctx.beginPath();
    ctx.moveTo(x, y + s * 0.12); ctx.lineTo(x + s * 0.08, y + s * 0.2); ctx.lineTo(x + s * 0.24, y);
    ctx.stroke();
  }
  ctx.restore();
}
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

// A prize in a few words for the ribbon: "500 coins + pack".
function prizeWords(r) {
  if (!r) return '';
  const out = [];
  if (r.gold) out.push('gold pack');
  if (r.coins) out.push(`${r.coins} coins`);
  if (r.packs) out.push(r.packs === 1 ? 'pack' : `${r.packs} packs`);
  if (r.boosters) { const n = Object.values(r.boosters).reduce((a, b) => a + b, 0); out.push(n === 1 ? 'booster' : `${n} boosters`); }
  if (r.boost) out.push(`${r.boost.minutes}-min boost`);
  return out.slice(0, 2).join(' + ');
}

// id: the event's id. api: { view(), act(action), play(), changed() }
export function openPairs(api) {
  loadArt();
  let v = api.view();
  if (!v || !v.game) return null;
  const g = openGame({ title: v.title, top: HOUSE.pageTop, bottom: HOUSE.pageBottom });
  g.root.classList.add('mg-painted', 'mg-pale'); // the picture fills the screen (ui/games/games.css)
  const fx = [];
  const words = [];
  let cards = []; // local copy of the board: { face, up, t, matched, seen, spot, glow, wob, pop }
  let G = v.game;
  let busy = false; // waiting for an animation; taps are held
  let look = null; // a miss being looked at: { a, b, age }
  let reveal = null; // spotlight: { age, cells, phase }
  let flying = []; // costumes flying to the rail: { face, from, slot, age }
  let railShown = []; // faces hanging on the rail (drawn)
  let dealIn = 0; // 0..1, cards dropping in for a new board
  let finale = null; // board done: { age, chest }
  let lastNoTicket = -10;
  let cheer = 0; // the watchers jump
  const L = {};
  const room = () => ROOMS[G.step % ROOMS.length];

  // The sign on top, the rail in front of the room, the cards on the table,
  // the prize under them, then the note and the button.
  function layout() {
    const root = g.root.getBoundingClientRect();
    const head = g.head.getBoundingClientRect();
    const seq = g.root.querySelector('.mg-seq');
    const foot = g.foot.getBoundingClientRect();
    L.w = Math.min(g.w, g.h * 0.72);
    L.x = (g.w - L.w) / 2;
    L.signW = Math.min(L.w - 2 * 58, 330);
    L.signH = (L.signW * A.sign[3]) / A.sign[2];
    L.signY = head.top - root.top + Math.max(6, (head.height - L.signH) / 2) + L.signH / 2;
    const under = Math.max(L.signY + L.signH / 2, seq ? seq.getBoundingClientRect().bottom - root.top : 0);
    L.footY = foot.top - root.top;
    L.prizeH = 34;
    L.prizeY = L.footY - L.prizeH - 2;
    const n = G.pairs;
    const room4 = L.prizeY - 8 - under; // for the rail and the cards
    const gap = Math.max(5, Math.min(9, L.w * 0.02));
    const wide = (L.w - 24 - gap * (G.cols - 1)) / G.cols;
    const railMin = 58;
    const high = (room4 - railMin - 12 - gap * (G.rows - 1)) / G.rows;
    const s = Math.floor(Math.min(wide, high));
    L.cw = s; L.ch = s; L.gap = gap;
    L.bw = s * G.cols + gap * (G.cols - 1);
    L.bh = s * G.rows + gap * (G.rows - 1);
    const spare = room4 - railMin - 12 - L.bh;
    L.railH = railMin + Math.min(44, spare * 0.45);
    L.railY = under + 6 + Math.max(0, spare - (L.railH - railMin)) * 0.25; // the rod
    L.bx = Math.round((g.w - L.bw) / 2);
    const top = L.railY + L.railH + 4;
    L.by = Math.round(top + Math.max(0, L.prizeY - 8 - top - L.bh) / 2);
    L.railX0 = L.x + 18;
    L.railX1 = L.x + L.w - 18;
    L.slotW = (L.railX1 - L.railX0) / n;
    L.zig = n > 8 ? L.railH * 0.13 : 0; // many costumes hang high and low by turns
    L.slotS = Math.min(L.slotW * (n > 8 ? 1.6 : 1.08), L.railH * (n > 8 ? 0.76 : 0.84));
    // The table's top edge sits just above the cards, whatever the phone.
    const edge = L.by - 9;
    L.bgH = Math.max(L.w * RATIO, (g.h - edge) / (1 - TABLE), edge / TABLE);
    L.bgY = edge - TABLE * L.bgH;
  }
  g.onResize = () => layout();

  function cellRect(c) {
    const x = L.bx + (c % G.cols) * (L.cw + L.gap);
    const y = L.by + Math.floor(c / G.cols) * (L.ch + L.gap);
    return { x, y, w: L.cw, h: L.ch };
  }
  function slotAt(i) {
    return { x: L.railX0 + L.slotW * (i + 0.5), y: L.railY + 6 + L.railH * 0.46 + (i % 2 ? L.zig : -L.zig) };
  }

  // Take the board from the rules' view (after any move, or a new board).
  function fromView(keepAnim = true) {
    G = v.game;
    layout();
    const old = cards;
    cards = G.cards.map((k, i) => {
      const o = keepAnim && old.length === G.cards.length ? old[i] : null;
      return {
        face: k.face || (o && o.face && k.matched ? o.face : null),
        up: !!(k.matched || k.open),
        t: o ? o.t : (k.matched || k.open ? 1 : 0),
        matched: k.matched,
        seen: k.seen,
        spot: k.spot,
        glow: o ? o.glow : 0,
        wob: o ? o.wob : 0,
        pop: o ? o.pop : 0,
      };
    });
    railShown = G.rail.slice();
  }

  function note() {
    const per = G.ticketsPerWin;
    if (G.over) { g.note('Every rail is full. Bravo!'); return; }
    if (G.tickets < 1 && G.open < 0) g.note(`Win a level for ${per[0]} or more tickets.`);
    else if (G.open >= 0) g.note('Now find its partner.');
    else g.note(G.hasSpot && !G.cards.some((k) => k.spot && k.matched) ? 'One pair lights up every card!' : 'Find two that match.');
  }

  function refresh(keepAnim = true) {
    v = api.view();
    if (!v || !v.game) { g.close(); return false; }
    fromView(keepAnim);
    g.chip(String(G.tickets), paintTicketChip);
    note();
    return true;
  }
  g.buttons([{ text: 'Play a level', cls: 'primary', onClick: () => { g.close(); api.play(); } }]);
  fromView(false);
  g.chip(String(G.tickets), paintTicketChip);
  note();
  function cellAt(x, y) {
    for (let c = 0; c < cards.length; c++) {
      const r = cellRect(c);
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return c;
    }
    return -1;
  }

  const wait = (ms) => new Promise((res) => setTimeout(res, ms));

  g.onTap = (x, y) => {
    if (finale || reveal || dealIn < 1) return;
    if (look) { endLook(); return; } // a tap hurries the look along
    if (busy || G.over) return;
    const c = cellAt(x, y);
    if (c < 0) return;
    const k = cards[c];
    if (k.matched || k.up) { k.wob = 0.25; return; }
    if (G.tickets < 1 && G.open < 0) {
      g.chip(String(G.tickets), paintTicketChip); // the chip bumps
      k.wob = 0.35;
      if (g.t - lastNoTicket > 1.2) { g.toast('Out of tickets. Win a level for more!'); lastNoTicket = g.t; }
      return;
    }
    const out = api.act({ flip: c });
    if (!out || !out.ok) {
      if (out && out.reason === 'tickets') g.toast('Out of tickets. Win a level for more!');
      refresh();
      return;
    }
    k.face = out.face;
    k.up = true;
    k.spot = out.spot;
    k.seen = true;
    k.pop = 1;
    const r = cellRect(c);
    if (out.first) {
      G.tickets = out.tickets;
      G.open = c;
      g.chip(String(out.tickets), paintTicketChip);
      words.push({ text: '-1 ticket', x: r.x + r.w / 2, y: r.y + r.h * 0.1, age: 0, size: 20, color: '#fff', stroke: PAINT.dark, life: 0.9 });
      burst(fx, r.x + r.w / 2, r.y + r.h / 2, { n: 8, colors: ['#fff3a0', '#ffc21a'], speed: 120, size: 3, gravity: 0, life: 0.4 });
      if (out.spot) words.push({ text: 'Spotlight card!', x: r.x + r.w / 2, y: r.y, age: 0, size: 24, color: LOOK.gold, stroke: PAINT.dark });
      note();
      api.changed();
      return;
    }
    // the second card of the turn
    G.open = -1;
    busy = true;
    g.note(out.match ? 'A match!' : 'Not a pair. Remember them!');
    const o = cards[out.other];
    o.face = out.otherFace;
    api.changed();
    if (out.match) setTimeout(() => matched(out), 330);
    else {
      setTimeout(() => {
        look = { a: out.other, b: c, age: 0, ms: G.missMs };
        cards[out.other].wob = 0.4;
        cards[c].wob = 0.4;
      }, 300);
    }
  };

  function endLook() {
    if (!look) return;
    const { a, b } = look;
    look = null;
    cards[a].up = false;
    cards[b].up = false;
    setTimeout(() => { busy = false; refresh(); }, 230);
  }

  async function matched(out) {
    const a = cards[out.other];
    const b = cards[out.cell];
    a.matched = b.matched = true;
    a.glow = b.glow = 1;
    const ra = cellRect(out.other);
    const rb = cellRect(out.cell);
    for (const r of [ra, rb]) {
      burst(fx, r.x + r.w / 2, r.y + r.h / 2, { n: 18, colors: ['#fff', '#ffe070', '#ff7ab0', '#7ad8ff'], speed: 240, size: 5, kind: 'star', life: 0.9 });
    }
    const mid = { x: (ra.x + rb.x + ra.w) / 2, y: (ra.y + rb.y) / 2 };
    words.push({ text: out.streak >= 2 ? `Match! x${out.streak}` : 'Match!', x: Math.max(96, Math.min(g.w - 96, mid.x)), y: mid.y, age: 0, size: 34, color: '#fff', stroke: PAINT.dark });
    cheer = 1;
    // the costume flies to the rail
    const slot = railShown.length;
    flying.push({ face: out.face, from: { x: rb.x + rb.w / 2, y: rb.y + rb.h / 2, s: Math.min(rb.w, rb.h) * 0.8 }, slot, age: 0 });
    if (out.quick) {
      setTimeout(() => {
        words.push({ text: `Free ticket! +${out.quick}`, x: g.w / 2, y: L.by + L.bh * 0.45, age: 0, size: 32, color: LOOK.green[0], stroke: LOOK.green[1], life: 1.5 });
        burst(fx, g.w - 40, L.signY, { n: 16, colors: ['#ff8aa8', '#ffe070', '#fff'], speed: 180, size: 5, kind: 'star', life: 0.8 });
        g.chip(String(out.tickets), paintTicketChip);
      }, 350);
    } else g.chip(String(out.tickets), paintTicketChip);
    G.tickets = out.tickets;
    await wait(750);

    if (out.reveal && out.reveal.length) {
      // Spotlight: a short wind-up, then every face for a moment.
      words.push({ text: 'SPOTLIGHT!', x: g.w / 2, y: L.by + L.bh / 2, age: 0, size: 42, color: LOOK.gold, stroke: PAINT.dark, life: 0.55 });
      reveal = { age: 0, cells: out.reveal, phase: 0, ms: G.spotlightMs };
      for (const x of out.reveal) cards[x.cell].face = x.face;
      return; // the frame loop finishes the reveal and calls back
    }
    if (out.stepDone) { await boardDone(out); return; }
    busy = false;
    refresh();
  }

  async function boardDone(out) {
    finale = { age: 0, chest: out.chest };
    burst(fx, g.w / 2, L.railY + 20, { n: 40, colors: ['#ffe070', '#fff', '#ff7ab0', '#7ad8ff'], speed: 380, size: 6, kind: 'star', life: 1.3 });
    await wait(out.chest ? 1500 : 900);
    const head = out.chest ? 'Wardrobe chest!' : `Rail ${out.board + 1} full!`;
    await g.prize(out.reward, head, out.allDone ? 'Every rail is full.' : 'A fresh rack is on its way.');
    if (out.allDone) {
      await g.prize(out.grand, 'Grand prize!', 'The whole wardrobe, matched. Bravo!');
      finale = null;
      api.changed();
      g.close();
      return;
    }
    finale = null;
    flying = [];
    busy = false;
    if (!refresh(false)) return;
    dealIn = 0;
    api.changed();
  }

  function endReveal() {
    const cells = reveal.cells;
    reveal = null;
    for (const x of cells) { const k = cards[x.cell]; if (!k.matched) { k.face = null; k.seen = true; } }
    busy = false;
    refresh();
  }

  function stage(ctx) {
    ctx.fillStyle = LOOK.before;
    ctx.fillRect(0, 0, g.w, g.h);
    if (!art || !art.ok()) return false;
    if (L.x > 1) { // a tablet or a computer: plain curtain at both sides
      ctx.fillStyle = PAINT.side[0];
      ctx.fillRect(0, 0, g.w, g.h);
      ctx.fillStyle = PAINT.side[1];
      for (let x = 8; x < g.w; x += 34) ctx.fillRect(x, 0, 12, g.h);
    }
    ctx.save();
    ctx.beginPath(); ctx.rect(L.x, 0, L.w, g.h); ctx.clip();
    const bw = L.bgH / RATIO;
    ctx.drawImage(art[room().bg], g.w / 2 - bw / 2, L.bgY, bw, L.bgH);
    ctx.restore();
    return true;
  }

  function rail(ctx, t) {
    const x0 = L.railX0 - 8;
    const f = ctx.createLinearGradient(0, L.railY - 4, 0, L.railY + 4);
    LOOK.rod.forEach((c, i) => f.addColorStop(i / 2, c));
    for (let i = 0; i < G.pairs; i++) {
      if (railShown[i] && !flying.some((q) => q.slot === i)) continue;
      const p = slotAt(i);
      const k = 6; // an empty hook
      for (const [w, col] of [[5.5, LOOK.rod[2]], [3, LOOK.rod[0]]]) {
        ctx.lineCap = 'round'; ctx.lineWidth = w; ctx.strokeStyle = col;
        ctx.beginPath(); ctx.moveTo(p.x, L.railY + 2); ctx.lineTo(p.x, L.railY + 13);
        ctx.arc(p.x - k, L.railY + 13, k, 0, Math.PI * 0.85); ctx.stroke();
      }
    }
    ctx.fillStyle = LOOK.shadow; rr(ctx, x0, L.railY, L.railX1 - x0 + 8, 8, 4); ctx.fill();
    ctx.fillStyle = f; rr(ctx, x0, L.railY - 4, L.railX1 - x0 + 8, 8, 4); ctx.fill();
    for (let i = 0; i < G.pairs; i++) {
      const face = railShown[i];
      if (!face || flying.some((q) => q.slot === i)) continue;
      const p = slotAt(i);
      ctx.save();
      ctx.strokeStyle = LOOK.rod[1]; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(p.x, L.railY); ctx.lineTo(p.x, p.y - L.slotS * 0.3); ctx.stroke();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.sin(t * 2 + i) * 0.05);
      fitPiece(ctx, face, 0, 0, L.slotS);
      ctx.restore();
    }
  }

  g.draw = (ctx, dt, t) => {
    const ready = stage(ctx);
    if (!ready) return;
    rail(ctx, t);

    // ---- the watchers, either side of the button ----
    cheer = Math.max(0, cheer - dt * 0.9);
    const side = Math.min(84, (L.w - 216) / 2 - 4);
    for (const [who, d] of [[room().left, -1], [room().right, 1]]) {
      const hop = Math.abs(Math.sin(cheer * Math.PI * 3)) * 16 * Math.min(1, cheer * 2);
      const breathe = Math.sin(t * 2.2 + d) * 1.2;
      const y = g.h - 10 - side * 0.5 - hop + breathe;
      ctx.fillStyle = LOOK.shadow;
      ctx.beginPath(); ctx.ellipse(g.w / 2 + d * (L.w / 2 - side / 2 - 5), g.h - 12, side * 0.34, 6, 0, 0, TAU); ctx.fill();
      fitPiece(ctx, who, g.w / 2 + d * (L.w / 2 - side / 2 - 5), y, side);
    }

    // ---- the cards ----
    if (dealIn < 1) dealIn = Math.min(1, dealIn + dt * 1.5);
    const spotOn = reveal && reveal.phase === 1;
    for (let c = 0; c < cards.length; c++) {
      const k = cards[c];
      const r = cellRect(c);
      let { x, y } = r;
      const target = k.up || k.matched || (spotOn && k.face) ? 1 : 0;
      k.t += Math.sign(target - k.t) * Math.min(Math.abs(target - k.t), dt / 0.2);
      if (dealIn < 1) {
        const lag = clamp01((dealIn - (c / cards.length) * 0.5) / 0.5);
        y = lerp(-r.h * 1.5, y, ease.outBack(lag));
        x = lerp(g.w / 2 - r.w / 2, x, ease.out(lag));
      }
      let wobX = 0;
      if (k.wob > 0) { k.wob = Math.max(0, k.wob - dt); wobX = Math.sin(k.wob * 50) * 4 * (k.wob / 0.4); }
      if (k.pop > 0) k.pop = Math.max(0, k.pop - dt * 4);
      const sx = Math.max(0.02, Math.abs(Math.cos(k.t * Math.PI)));
      const showFace = k.t > 0.5 && k.face;
      const lift = Math.sin(k.t * Math.PI) * 8 + k.pop * 3;
      const big = 1 + k.pop * 0.06;
      ctx.save();
      ctx.translate(x + r.w / 2 + wobX, y + r.h / 2 - lift);
      ctx.scale(sx * big, big);
      ctx.fillStyle = LOOK.shadow;
      rr(ctx, -r.w / 2 + 2, -r.h / 2 + 5 + lift, r.w - 2, r.h, r.w * 0.14); ctx.fill();
      if (showFace) {
        piece(ctx, 'front', 0, 0, r.w);
        if (k.spot) rays(ctx, 0, 0, r.w * 0.44, t, LOOK.rays, 10);
        fitPiece(ctx, k.face, 0, 0, r.w * 0.8);
        if (k.spot) star(ctx, r.w * 0.34, -r.h * 0.34, r.w * 0.11, '#f0a010');
        if (k.matched) { ctx.fillStyle = LOOK.matched; rr(ctx, -r.w / 2, -r.h / 2, r.w, r.h, r.w * 0.14); ctx.fill(); }
      } else {
        piece(ctx, room().back, 0, 0, r.w);
        if (k.seen && !k.matched) chalk(ctx, -r.w * 0.38, -r.h * 0.38, r.w * 0.9);
      }
      if (k.glow > 0) k.glow = Math.max(0, k.glow - dt * 1.2);
      const open = c === G.open && !busy ? 0.6 + 0.4 * Math.sin(t * 6) : 0; // half a turn done
      const glow = Math.max(k.glow, open);
      if (glow > 0) {
        ctx.strokeStyle = `rgba(${LOOK.glow},${glow})`;
        ctx.lineWidth = 5;
        rr(ctx, -r.w / 2 - 2, -r.h / 2 - 2, r.w + 4, r.h + 4, r.w * 0.15); ctx.stroke();
      }
      ctx.restore();
    }

    // ---- this board's prize, under the cards; three stars = a free ticket ----
    if (G.reward && !G.over) {
      const pw = Math.min(L.w - 20, 372);
      const px = (g.w - pw) / 2;
      const mid = L.prizeY + L.prizeH / 2;
      const qe = G.quickEvery;
      plaque(ctx, px, L.prizeY, pw, L.prizeH, 14);
      const stars = qe > 0 ? qe * 20 + 42 : 0;
      fitText(ctx, `Prize: ${prizeWords(G.reward)}`, px + 14, mid + 1, 19, pw - stars - 34, PAINT.cream, PAINT.dark, 'left');
      for (let i = 0; i < qe; i++) star(ctx, px + pw - 54 - (qe - 1 - i) * 20, mid, 9.5, i < G.streak % qe ? LOOK.star : LOOK.starOff);
      if (qe > 0) fitPiece(ctx, 'ticket', px + pw - 22, mid, 28);
    }

    // ---- the sign ----
    const cx = g.w / 2;
    piece(ctx, 'sign', cx, L.signY, L.signW);
    const box = signBox(A, cx, L.signY, L.signW);
    fitText(ctx, v.title, cx, box.y + box.h * 0.29, box.h * 0.42, box.w - 10, PAINT.words);
    const bh = box.h * 0.4;
    signBar(ctx, box.x + 2, box.y + box.h * 0.55, box.w - 4 - (G.chest ? bh * 1.1 : 0), bh, G.over ? 1 : railShown.filter(Boolean).length / G.pairs,
      G.over ? 'All done!' : `Board ${G.step + 1} of ${G.steps}`);
    if (G.chest && !G.over) piece(ctx, 'chest', box.x + box.w - bh * 0.5, box.y + box.h * 0.55 + bh * 0.35, bh * 1.7);

    // ---- the miss: a short look, then back over ----
    if (look) {
      look.age += dt;
      if (look.age * 1000 >= look.ms) endLook();
    }

    // ---- the spotlight: the room dims, the board lights, then back ----
    if (reveal) {
      reveal.age += dt;
      const wind = 0.55;
      const hold = reveal.ms / 1000;
      if (reveal.phase === 0 && reveal.age >= wind) reveal.phase = 1;
      if (reveal.phase === 1 && reveal.age >= wind + hold) reveal.phase = 2;
      const k = reveal.phase === 0 ? reveal.age / wind : reveal.phase === 1 ? 1 : clamp01(1 - (reveal.age - wind - hold) / 0.25);
      const y1 = L.by + L.bh + 14;
      ctx.save();
      ctx.globalAlpha = k;
      ctx.fillStyle = LOOK.lights;
      ctx.beginPath(); ctx.rect(0, 0, g.w, g.h);
      ctx.moveTo(cx - 16, 0); ctx.lineTo(L.bx - 12, L.by - 12); ctx.lineTo(L.bx - 12, y1); ctx.lineTo(L.bx + L.bw + 12, y1); ctx.lineTo(L.bx + L.bw + 12, L.by - 12); ctx.lineTo(cx + 16, 0);
      ctx.closePath(); ctx.fill('evenodd');
      ctx.restore();
      if (reveal.phase === 1) { // the time left of the look
        const left = clamp01(1 - (reveal.age - wind) / hold);
        ctx.fillStyle = PAINT.barWell; rr(ctx, L.bx, L.by - 12, L.bw, 8, 4); ctx.fill();
        ctx.fillStyle = LOOK.star; rr(ctx, L.bx, L.by - 12, Math.max(8, L.bw * left), 8, 4); ctx.fill();
      }
      if (reveal.phase === 2 && reveal.age >= wind + hold + 0.25) endReveal();
    }

    // ---- costumes flying to the rail ----
    for (let i = flying.length - 1; i >= 0; i--) {
      const f = flying[i];
      f.age += dt;
      const p = slotAt(f.slot);
      const k = ease.inOut(clamp01((f.age - 0.15) / 0.55));
      const s = lerp(f.from.s, L.slotS, k) * (1 + 0.35 * Math.sin(k * Math.PI));
      ctx.save();
      ctx.translate(lerp(f.from.x, p.x, k), lerp(f.from.y, p.y, k) - Math.sin(k * Math.PI) * 40);
      ctx.rotate(Math.sin(k * Math.PI) * 0.4);
      fitPiece(ctx, f.face, 0, 0, s);
      ctx.restore();
      if (f.age > 0.7) {
        burst(fx, p.x, p.y, { n: 12, colors: ['#fff', '#ffe070'], speed: 140, size: 4, kind: 'star', gravity: 0, life: 0.5 });
        if (!railShown[f.slot]) railShown[f.slot] = f.face;
        flying.splice(i, 1);
      }
    }

    // ---- out of tickets ----
    if (!busy && !finale && G.tickets < 1 && G.open < 0 && !G.over && dealIn >= 1) {
      const w = Math.min(L.w - 60, 300);
      const y = L.by + L.bh / 2 - 42 + Math.sin(t * 3) * 3;
      plaque(ctx, (g.w - w) / 2, y, w, 84, 20);
      fitText(ctx, 'Out of tickets!', cx, y + 28, 30, w - 24, PAINT.cream, PAINT.dark);
      fitText(ctx, `Win a level for ${G.ticketsPerWin[0]} or more`, cx, y + 60, 20, w - 24, LOOK.gold, PAINT.dark);
    }

    // ---- a full rail; the chest bursts on chest boards ----
    if (finale) {
      finale.age += dt;
      cheer = Math.max(cheer, 0.6);
      if (finale.chest) {
        ctx.globalAlpha = Math.min(1, finale.age / 0.5);
        ctx.fillStyle = LOOK.veil;
        ctx.fillRect(0, 0, g.w, g.h);
        ctx.globalAlpha = 1;
        const k = ease.outBack(clamp01(finale.age / 0.45));
        rays(ctx, cx, g.h * 0.46, 220 * k, t, LOOK.rays, 16);
        const beat = finale.age > 0.45 ? 1 + 0.07 * Math.abs(Math.sin(finale.age * 9)) : 1;
        piece(ctx, 'chest', cx, g.h * 0.46, 190 * k * beat);
        if (finale.age > 0.95 && !finale.burst) {
          finale.burst = true;
          burst(fx, cx, g.h * 0.43, { n: 60, colors: ['#ffe070', '#fff', '#ff7ab0', '#7ad8ff'], speed: 440, size: 6, kind: 'star', life: 1.4 });
        }
      }
    }

    sparks(ctx, fx, dt);
    floaters(ctx, words, dt);
  };
  return g;
}

// ---- The round badge on Home: a velvet card behind a crowned one (drawn,
// so it needs no picture) ----
function grad(ctx, y0, y1, stops) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
  return g;
}
function line(ctx, w, color) { ctx.lineWidth = w; ctx.strokeStyle = color; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; }
function badgeCrown(ctx, s) {
  const w = s * 0.78; const h = s * 0.52; const x = -w / 2; const y = -h * 0.45;
  ctx.beginPath();
  ctx.moveTo(x, y + h);
  ctx.lineTo(x, y + h * 0.15);
  ctx.lineTo(x + w * 0.25, y + h * 0.55);
  ctx.lineTo(0, y - h * 0.12);
  ctx.lineTo(x + w * 0.75, y + h * 0.55);
  ctx.lineTo(x + w, y + h * 0.15);
  ctx.lineTo(x + w, y + h);
  ctx.closePath();
  ctx.fillStyle = grad(ctx, y, y + h, ['#fff6b0', '#ffc21a', '#c07000']);
  ctx.fill();
  line(ctx, s * 0.035, '#6a3a00');
  ctx.stroke();
  ctx.fillStyle = '#c0103c';
  rr(ctx, x, y + h * 0.78, w, h * 0.22, s * 0.02); ctx.fill(); ctx.stroke();
  for (const [gx, gy, c] of [[x, y + h * 0.15, '#ff3a5a'], [0, y - h * 0.12, '#3a7bff'], [x + w, y + h * 0.15, '#ff3a5a']]) {
    ctx.fillStyle = c; ctx.beginPath(); ctx.arc(gx, gy, s * 0.06, 0, TAU); ctx.fill(); ctx.stroke();
  }
  ctx.fillStyle = '#18c060';
  ctx.beginPath(); ctx.arc(0, y + h * 0.6, s * 0.065, 0, TAU); ctx.fill(); ctx.stroke();
}
function paintBack(ctx, w, h) {
  const r = Math.min(w, h) * 0.12;
  // gold rim
  ctx.fillStyle = '#4a2000';
  rr(ctx, 0, 0, w, h, r); ctx.fill();
  ctx.fillStyle = grad(ctx, 0, h, ['#fff0a8', '#ffc21a', '#b06400']);
  rr(ctx, 1.5, 1.5, w - 3, h - 3, r - 1); ctx.fill();
  // red velvet
  const v = ctx.createRadialGradient(w * 0.4, h * 0.3, 0, w / 2, h / 2, Math.max(w, h) * 0.75);
  v.addColorStop(0, '#e8264a');
  v.addColorStop(0.55, '#a00a2a');
  v.addColorStop(1, '#4e0012');
  ctx.fillStyle = v;
  const i = Math.max(3, w * 0.07);
  rr(ctx, i, i, w - 2 * i, h - 2 * i, r * 0.7); ctx.fill();
  // the velvet's pile: fine diagonal lines
  ctx.save();
  rr(ctx, i, i, w - 2 * i, h - 2 * i, r * 0.7); ctx.clip();
  ctx.strokeStyle = 'rgba(255,255,255,.05)';
  ctx.lineWidth = 1;
  for (let d = -h; d < w; d += 4) { ctx.beginPath(); ctx.moveTo(d, h); ctx.lineTo(d + h, 0); ctx.stroke(); }
  // a soft sheen
  ctx.fillStyle = 'rgba(255,200,220,.12)';
  ctx.beginPath(); ctx.ellipse(w * 0.35, h * 0.22, w * 0.45, h * 0.16, -0.5, 0, TAU); ctx.fill();
  ctx.restore();
  // thin gold inner line
  ctx.strokeStyle = 'rgba(255,214,90,.75)';
  ctx.lineWidth = 1.2;
  rr(ctx, i + 3, i + 3, w - 2 * i - 6, h - 2 * i - 6, r * 0.5); ctx.stroke();
  // the crest: a gold medallion with PP
  const cr = Math.min(w, h) * 0.27;
  ctx.fillStyle = '#5a2a00';
  ctx.beginPath(); ctx.arc(w / 2, h / 2 + 1.5, cr + 2, 0, TAU); ctx.fill();
  ctx.fillStyle = grad(ctx, h / 2 - cr, h / 2 + cr, ['#fff6c0', '#ffc21a', '#b06400']);
  ctx.beginPath(); ctx.arc(w / 2, h / 2, cr, 0, TAU); ctx.fill();
  ctx.fillStyle = '#8a0a2a';
  ctx.beginPath(); ctx.arc(w / 2, h / 2, cr * 0.78, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffd84a';
  ctx.font = `${Math.round(cr * 0.95)}px ${SHOW_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PP', w / 2, h / 2 + cr * 0.06);
  // little laurel dots round the medallion
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * TAU;
    ctx.fillStyle = '#ffe070';
    ctx.beginPath(); ctx.arc(w / 2 + Math.cos(a) * cr * 1.25, h / 2 + Math.sin(a) * cr * 1.25, Math.max(1, cr * 0.07), 0, TAU); ctx.fill();
  }
}

function crownCard(ctx, w, h) {
  const r = Math.min(w, h) * 0.12;
  const i = Math.max(3, w * 0.07);
  ctx.fillStyle = '#4a2000'; rr(ctx, 0, 0, w, h, r); ctx.fill();
  ctx.fillStyle = grad(ctx, 0, h, ['#fff0a8', '#ffc21a', '#b06400']); rr(ctx, 1.5, 1.5, w - 3, h - 3, r - 1); ctx.fill();
  ctx.fillStyle = '#fff6da'; rr(ctx, i, i, w - 2 * i, h - 2 * i, r * 0.7); ctx.fill();
  ctx.save();
  ctx.translate(w / 2, h / 2);
  badgeCrown(ctx, Math.min(w, h) * 0.8);
  ctx.restore();
}
addPicture('pairs', {
  types: ['pairs'],
  colors: ['#c0103c', '#4e0012'],
  badge: ['#ffe4ec', '#e07090'],
  paint(ctx) {
    ctx.save();
    ctx.translate(20, 40);
    ctx.rotate(-0.22);
    paintBack(ctx, 34, 46);
    ctx.restore();
    ctx.save();
    ctx.translate(48, 14);
    ctx.rotate(0.18);
    crownCard(ctx, 34, 46);
    ctx.restore();
  },
});
