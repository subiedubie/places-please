// UNDER THE STAGE: the dig's own play screen (rules in meta/events/dig.js).
// A wall of blocks with treasures behind it; tap a block to break it with a
// hammer, or slide a finger across several to crush them one after another
// (one hammer each). The treasures to find are shown at the top in their real
// shapes, so once a corner of one shows you can work out where the rest of it
// lies. A mole, two mice and a badger take turns, one for each gate. The
// pictures are made by tools/art/pack_dig.py.
// On opening, the hammers won since the last look fly into the counter, and
// a pulsing ring points at a good block to start on.
import { openGame, burst, sparks, floaters, rays, HOUSE, ease, clamp01, lerp, TAU, drawPrompt } from './kit.js';
import { PAINT, loadPics, pieces, signBox, fitText, plaque, signBar, prizeWords } from './painted.js';
import { seenNote } from './showkit.js';
import { DIG_ART as A } from '../../art/dig.js';

const RATIO = 1664 / 768; // the settings' shape
const PANEL = 0.235;      // where the plain wall begins in them, from the top
// The settings and who digs there; one for each gate, in turn.
const SCENES = [{ art: 'mole', who: ['mole'] }, { art: 'mice', who: ['mouse', 'mouse'] }, { art: 'badger', who: ['badger'] }];
// The kinds of block in each gate's wall, mixed.
const WALLS = [['clay', 'crate'], ['sand', 'clay'], ['stone', 'crate'], ['sand', 'stone'], ['stone', 'clay', 'crate']];
// Which treasure has which shape (blocks across x down, lying flat); two of
// one shape take turns.
const TREASURE = { '1x1': ['ruby', 'goblet'], '2x1': ['key', 'glasses'], '3x1': ['scepter'], '2x2': ['crown'], '3x2': ['mask'], '3x3': ['chest'] };
const LOOK = {
  before: '#f8e2c0', shadow: 'rgba(60,30,10,.3)', edge: ['#8a5a14', '#f0c05a'],
  tray: ['#fffaf0', '#f6dfb4'], slot: 'rgba(190,140,70,.2)', slotEdge: 'rgba(160,110,40,.5)',
  frame: ['#ffe9a0', '#d9992c', '#8a5a14'],
  veil: 'rgba(255,246,226,.6)', rays: 'rgba(255,214,90,.5)', gold: '#ffe070', tick: ['#7ee58a', '#1f9a3e'],
};
const DUST = {
  crate: ['#f0c080', '#c08040', '#8a5424'], clay: ['#f0a070', '#c8643a', '#8a3c20'],
  sand: ['#fff0c0', '#ecc878', '#c09848'], stone: ['#e8ecf4', '#b0b8c8', '#7a8498'],
};
const GLINT = ['#fff', '#ffe070', '#ffc21a'];

// ---- Feel (tunable) ----
const SWING_S = 0.2;      // the hammer's swing, seconds
const CHAIN_GAP_S = 0.06; // a slide: the next swing starts this long after a hit
const CHUNK_LIFE_S = 0.9; // how long the broken pieces tumble

let art = null;
let piece = () => {};
function loadArt() {
  if (art || typeof Image === 'undefined') return;
  art = loadPics({ sheet: 'dig', ...Object.fromEntries(SCENES.map((s) => [s.art, `dig-${s.art}`])) });
  piece = pieces(art, A);
}

// The treasures of a gate, by name, in the order of its gems.
function namesOf(gems, gate) {
  const used = {};
  return gems.map((gm) => {
    const k = `${Math.max(gm.w, gm.h)}x${Math.min(gm.w, gm.h)}`;
    const list = TREASURE[k] || TREASURE['1x1'];
    used[k] = (used[k] ?? gate - 1) + 1;
    return list[used[k] % list.length];
  });
}

// A treasure filling w x h; a long one that lies upright is turned.
function treasure(ctx, name, x, y, w, h) {
  const b = A[name];
  if (!b || !(w > 0 && h > 0)) return;
  const turned = b[2] > b[3] && h > w;
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  if (turned) ctx.rotate(Math.PI / 2);
  piece(ctx, name, 0, 0, Math.min(turned ? h : w, ((turned ? w : h) * b[2]) / b[3]));
  ctx.restore();
}

// One block of the wall. `seed` picks its kind; hurt 0..1 = its cracks.
const kindOf = (seed, gate) => {
  const v = Math.sin(seed * 12.9898 + 155.7) * 43758.5453;
  const wall = WALLS[gate % WALLS.length];
  return wall[Math.floor((v - Math.floor(v)) * wall.length)];
};
function block(ctx, x, y, s, kind, hurt = 0) {
  piece(ctx, `block-${kind}`, x + s / 2, y + s / 2, s * 0.99);
  if (hurt > 0) {
    const a = ctx.globalAlpha;
    ctx.globalAlpha = a * Math.min(1, hurt * 1.4);
    piece(ctx, 'crack', x + s / 2, y + s / 2, s * 0.99);
    ctx.globalAlpha = a;
  }
}

// The hammer, turned about its handle's end at (x, y).
function swingHammer(ctx, x, y, s, a) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  const w = A.hammer[2] >= A.hammer[3] ? s : (s * A.hammer[2]) / A.hammer[3];
  piece(ctx, 'hammer', 0, 0, w);
  ctx.restore();
}
function paintHammerChip(c, cx, cy, s) {
  const go = () => swingHammer(c, cx, cy, s * 1.15, 0);
  if (!art) return;
  if (art.sheet.complete && art.sheet.naturalWidth) go();
  else art.sheet.addEventListener('load', go, { once: true });
}

// id: the event's id. api: { view(), act(action), play(), changed() }
export function openDig(api) {
  let v = api.view();
  if (!v || !v.game) return null;
  loadArt();
  const g = openGame({ title: v.title, top: HOUSE.pageTop, bottom: HOUSE.pageBottom });
  g.root.classList.add('mg-painted', 'mg-pale'); // the picture fills the screen (ui/games/games.css)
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
  let hop = 0;        // the diggers hop for joy: seconds left
  let names = [];     // this gate's treasures
  let dragOn = false; // a finger is sliding across the blocks

  const L = {};
  // The sign on top, the digger with the treasures to find beside it, the
  // wall, then the note and the button.
  function layout() {
    const G = v.game;
    names = namesOf(G.gems, G.gate);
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
    const bottom = foot.top - root.top - 12;
    const room = bottom - under;
    // the strip: tall enough to read the shapes, short enough for the wall
    L.trayH = Math.max(66, Math.min(104, room * 0.2));
    L.s = Math.floor(Math.min((L.w - 26) / G.cols, (room - L.trayH - 26) / G.rows, 84));
    L.gw = L.s * G.cols;
    L.gh = L.s * G.rows;
    const spare = Math.max(0, room - L.trayH - 26 - L.gh);
    L.trayY = under + 6 + spare * 0.25;
    L.gx = Math.round(L.cx - L.gw / 2);
    L.gy = Math.round(L.trayY + L.trayH + 18 + spare * 0.3);
    // the setting covers the screen, its plain wall beginning behind the tray
    L.bgH = Math.max(g.h, L.w * RATIO);
    L.bgY = Math.max(g.h - L.bgH, Math.min(0, L.gy - 10 - PANEL * L.bgH));
    // the tray, the digger on its left
    L.whoW = Math.min(L.w * 0.27, L.trayH * 1.15);
    L.trayX = L.x + L.whoW + 8;
    L.trayW = L.x + L.w - 10 - L.trayX;
    // the shapes: small flat ones stacked in columns, tall ones beside them
    const cols = [];
    const order = G.gems.map((gm, i) => ({ gm, i, h: gm.w === gm.h || Math.max(gm.w, gm.h) === 3 && Math.min(gm.w, gm.h) === 2 ? gm.h : 1 }));
    // (a long treasure is shown lying down here, however it lies in the wall)
    const flat = ({ gm, h }) => (h === 1 ? [Math.max(gm.w, gm.h), 1] : [gm.w, gm.h]);
    const rows = Math.max(2, ...order.map((o) => flat(o)[1]));
    let col = null;
    for (const o of order.slice().sort((a, b) => flat(a)[1] - flat(b)[1])) {
      const [w, h] = flat(o);
      if (h > 1 || !col || col.h + 1 > rows) cols.push(col = { w: 0, h: 0, list: [] });
      col.list.push({ i: o.i, w, h, y: col.h });
      col.w = Math.max(col.w, w);
      col.h += h;
    }
    const wide = cols.reduce((a, c) => a + c.w, 0) + (cols.length - 1) * 0.5;
    L.unit = Math.min((L.trayW - 20) / wide, (L.trayH - 16) / rows, 34);
    L.slots = [];
    let x = L.trayX + (L.trayW - wide * L.unit) / 2;
    for (const c of cols) {
      const top = L.trayY + (L.trayH - c.h * L.unit) / 2;
      for (const q of c.list) L.slots[q.i] = { x: x + ((c.w - q.w) * L.unit) / 2, y: top + q.y * L.unit, w: q.w * L.unit, h: q.h * L.unit, cols: q.w, rows: q.h };
      x += (c.w + 0.5) * L.unit;
    }
  }
  g.onResize = () => layout();

  function refresh() {
    v = api.view();
    if (!v || !v.game) { g.close(); return; }
    layout();
    g.chip(String(v.game.tools), paintHammerChip);
    const per = v.game.toolsPerWin;
    g.note(v.game.tools < 1 ? `Win a level for ${per[0]} or more hammers.`
      : v.game.cells.some((c) => c.dug) ? `Gate prize: ${prizeWords(v.game.reward)}` : 'Tap a block to break it.');
  }
  g.buttons([{ text: 'Play a level', cls: 'primary', onClick: () => { g.close(); api.play(); } }]);
  refresh();
  window.dispatchEvent(new Event('resize')); // measure the full screen: the picture, the note and the button are in place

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
      if (!queue.length && !swing) g.toast('No hammers left. Win a level for more!');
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
    const dust = DUST[kindOf(c + G.gate * 97, G.gate)];
    // the block splits in four and the quarters tumble away
    for (let q = 0; q < 4; q++) {
      const qx = q % 2;
      const qy = q >> 1;
      chunks.push({
        kind: kindOf(c + G.gate * 97, G.gate), qx, qy,
        x: L.gx + (c % G.cols) * L.s, y: L.gy + Math.floor(c / G.cols) * L.s,
        vx: (qx ? 1 : -1) * (60 + Math.random() * 90), vy: -120 - Math.random() * 120 - (1 - qy) * 60,
        spin: (qx ? 1 : -1) * (3 + Math.random() * 5), a: 0, age: 0,
      });
    }
    rings.push({ x, y, age: 0 });
    burst(fx, x, y, { n: 12, colors: dust, speed: 240, size: L.s * 0.08, kind: 'chip', life: 0.7 });
    burst(fx, x, y + L.s * 0.2, { n: 8, colors: dust.slice(0, 2), speed: 70, size: L.s * 0.16, gravity: -40, life: 0.6 });
    if (out.under === 'cache') {
      words.push({ text: `+${out.cache} hammers`, x, y, age: 0, size: 28, color: '#fff', stroke: PAINT.dark });
      burst(fx, x, y, { n: 18, colors: ['#ffe070', '#fff'], speed: 200, size: 6, kind: 'star', life: 1 });
    }
    if (out.under === 'gem' && !out.gemDone) {
      burst(fx, x, y, { n: 10, colors: GLINT, speed: 120, size: 4, gravity: 0, life: 0.6, kind: 'star' });
    }
    if (out.gemDone) {
      // Where the whole treasure lies: from this block or one dug before it.
      const gm = before.game.gems[out.gem];
      const was = before.game.cells.findIndex((q) => q.dug && q.gem === out.gem);
      const at = was < 0 ? { x: c % G.cols, y: Math.floor(c / G.cols) }
        : { x: (was % G.cols) - before.game.cells[was].px, y: Math.floor(was / G.cols) - before.game.cells[was].py };
      const rect = { x: L.gx + at.x * L.s, y: L.gy + at.y * L.s, w: gm.w * L.s, h: gm.h * L.s };
      flying.push({ gem: out.gem, name: names[out.gem], from: rect, age: 0, slot: L.slots[out.gem] });
      burst(fx, rect.x + rect.w / 2, rect.y + rect.h / 2, { n: 30, colors: GLINT, speed: 320, size: 5, kind: 'star', life: 1.1 });
      hop = 1.2;
      words.push({ text: 'Found it!', x: rect.x + rect.w / 2, y: rect.y, age: 0, size: 34, color: LOOK.gold, stroke: PAINT.dark });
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
    ctx.fillStyle = LOOK.before;
    ctx.fillRect(0, 0, g.w, g.h);
    if (!art || !art.ok()) return;
    if (hop > 0) hop = Math.max(0, hop - dt);
    if (L.x > 1) { // a tablet or a computer: plain curtain at both sides
      ctx.fillStyle = PAINT.side[0]; ctx.fillRect(0, 0, g.w, g.h);
      ctx.fillStyle = PAINT.side[1];
      for (let x = 8; x < g.w; x += 34) ctx.fillRect(x, 0, 12, g.h);
    }
    ctx.save();
    ctx.beginPath(); ctx.rect(L.x, 0, L.w, g.h); ctx.clip();
    const sc = SCENES[G.gate % SCENES.length];
    ctx.drawImage(art[sc.art], L.cx - L.bgH / RATIO / 2, L.bgY, L.bgH / RATIO, L.bgH);

    // ---- the digger ----
    {
      const n = sc.who.length;
      const each = n > 1 ? L.whoW * 0.66 : L.whoW;
      sc.who.forEach((who, i) => {
        const b = A[who];
        const w = Math.min(each, (L.trayH * 1.12 * b[2]) / b[3]);
        const h = (w * b[3]) / b[2];
        const x = L.x + 6 + L.whoW / 2 + (n > 1 ? (i - 0.5) * L.whoW * 0.42 : 0);
        const up = hop > 0 ? Math.abs(Math.sin(hop * 8 + i)) * 12 : Math.sin(t * 2.2 + i * 1.7) * 1.2;
        const feet = L.trayY + L.trayH + 3;
        ctx.fillStyle = LOOK.shadow;
        ctx.beginPath(); ctx.ellipse(x, feet - 1, w * 0.36, 4, 0, 0, TAU); ctx.fill();
        ctx.save();
        ctx.translate(x, feet - Math.max(0, up));
        ctx.scale(i % 2 ? -1 : 1, 1 + Math.sin(t * 2.2 + i * 1.7) * 0.012);
        piece(ctx, who, 0, -h / 2, w);
        ctx.restore();
      });
    }

    // ---- the treasures to find ----
    const card = (o, q) => { ctx.fillStyle = q; ctx.beginPath(); ctx.roundRect(L.trayX + o, L.trayY + o, L.trayW - 2 * o, L.trayH - 2 * o, 16 - o); ctx.fill(); };
    ctx.fillStyle = LOOK.edge[0];
    ctx.beginPath(); ctx.roundRect(L.trayX, L.trayY + 3, L.trayW, L.trayH, 16); ctx.fill();
    card(0, LOOK.edge[1]);
    const face = ctx.createLinearGradient(0, L.trayY, 0, L.trayY + L.trayH);
    face.addColorStop(0, LOOK.tray[0]); face.addColorStop(1, LOOK.tray[1]);
    card(3, face);
    G.gems.forEach((gm, i) => {
      const sl = L.slots[i];
      if (!sl) return;
      const there = gm.found && !flying.some((f) => f.gem === i);
      const u = L.unit;
      ctx.fillStyle = LOOK.slot;
      ctx.strokeStyle = LOOK.slotEdge;
      ctx.lineWidth = 1;
      for (let yy = 0; yy < sl.rows; yy++) for (let xx = 0; xx < sl.cols; xx++) {
        ctx.beginPath(); ctx.roundRect(sl.x + xx * u + 0.8, sl.y + yy * u + 0.8, u - 1.6, u - 1.6, 3); ctx.fill(); ctx.stroke();
      }
      ctx.globalAlpha = gm.found ? (there ? 1 : 0) : 0.5;
      treasure(ctx, names[i], sl.x, sl.y, sl.w, sl.h);
      ctx.globalAlpha = 1;
      if (there) { // a green tick
        const x = sl.x + sl.w - 4;
        const y = sl.y + sl.h - 4;
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, 9, 0, TAU); ctx.fill();
        ctx.fillStyle = LOOK.tick[1]; ctx.beginPath(); ctx.arc(x, y, 7.5, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.beginPath(); ctx.moveTo(x - 3.4, y); ctx.lineTo(x - 0.8, y + 2.8); ctx.lineTo(x + 3.8, y - 2.8); ctx.stroke();
      }
    });

    // ---- the wall's gold frame ----
    {
      const o = 7;
      const box = (k, q) => { ctx.fillStyle = q; ctx.beginPath(); ctx.roundRect(L.gx - k, L.gy - k, L.gw + 2 * k, L.gh + 2 * k, 8 + k); ctx.fill(); };
      ctx.fillStyle = LOOK.shadow;
      ctx.beginPath(); ctx.roundRect(L.gx - o, L.gy - o + 5, L.gw + 2 * o, L.gh + 2 * o, 15); ctx.fill();
      box(o, LOOK.frame[2]);
      const f = ctx.createLinearGradient(0, L.gy - o, 0, L.gy + L.gh + o);
      f.addColorStop(0, LOOK.frame[0]); f.addColorStop(1, LOOK.frame[1]);
      box(o - 1.5, f);
      box(1.5, LOOK.frame[2]);
      for (let c = 0; c < G.cols * G.rows; c++) piece(ctx, 'hole', L.gx + ((c % G.cols) + 0.5) * L.s, L.gy + (Math.floor(c / G.cols) + 0.5) * L.s, L.s + 0.6);
    }
    // ---- the treasures, as far as they have been dug out ----
    G.gems.forEach((gm, i) => {
      if (gm.found || flying.some((f) => f.gem === i)) return;
      const mine = [];
      G.cells.forEach((cell, c) => { if (cell.dug && cell.gem === i) mine.push(c); });
      if (!mine.length) return;
      const c0 = mine[0];
      const x = L.gx + ((c0 % G.cols) - G.cells[c0].px) * L.s;
      const y = L.gy + (Math.floor(c0 / G.cols) - G.cells[c0].py) * L.s;
      ctx.save();
      ctx.beginPath();
      for (const c of mine) ctx.rect(L.gx + (c % G.cols) * L.s, L.gy + Math.floor(c / G.cols) * L.s, L.s, L.s);
      ctx.clip();
      treasure(ctx, names[i], x, y, gm.w * L.s, gm.h * L.s);
      ctx.restore();
    });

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
        if (cell.cache) {
          ctx.globalAlpha = 0.45;
          swingHammer(ctx, x + L.s / 2, y + L.s / 2, L.s * 0.7, 0);
          ctx.globalAlpha = 1;
        }
        if (br !== undefined && br < 0.35) {
          // the block crumbling away
          const k = br / 0.35;
          ctx.save();
          ctx.globalAlpha = 1 - k;
          ctx.translate(x + L.s / 2, y + L.s / 2 + k * L.s * 0.3);
          ctx.scale(1 - k * 0.4, 1 - k * 0.6);
          block(ctx, -L.s / 2, -L.s / 2, L.s, kindOf(c + G.gate * 97, G.gate), 1);
          ctx.restore();
          breaking.set(c, br + dt);
        }
      } else {
        const hurt = swing && swing.cell === c ? clamp01(swing.age / 0.22) : 0;
        block(ctx, x, y, L.s, kindOf(c + G.gate * 97, G.gate), hurt);
      }
    }
    // ---- the hammer swinging at a block ----
    if (swing) {
      swing.age += dt;
      const c = swing.cell;
      const x = L.gx + (c % G.cols) * L.s + L.s * 0.75;
      const y = L.gy + Math.floor(c / G.cols) * L.s + L.s * 0.2;
      const k = clamp01(swing.age / SWING_S);
      const a = lerp(-1.6, 0.2, ease.in(k));
      swingHammer(ctx, x, y, L.s * 1.35, a);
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
      block(ctx, -half / 2 - half * p.qx, -half / 2 - half * p.qy, L.s, p.kind, 1);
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
      swingHammer(ctx, x, y, 48 * (1 - k * 0.4), k * TAU);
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
        rays(ctx, f.from.x + f.from.w / 2, f.from.y + f.from.h / 2, Math.max(f.from.w, f.from.h) * 0.9, t, LOOK.rays, 12);
        treasure(ctx, f.name, f.from.x, f.from.y - p * 6, f.from.w, f.from.h);
      } else {
        const k = ease.inOut(clamp01((f.age - hold) / 0.55));
        const sl = f.slot;
        // (one that lay upright turns to lie flat in its slot)
        const turned = f.from.h > f.from.w && sl.w > sl.h;
        const w = lerp(turned ? f.from.h : f.from.w, sl.w, k);
        const h = lerp(turned ? f.from.w : f.from.h, sl.h, k);
        ctx.save();
        ctx.translate(lerp(f.from.x + f.from.w / 2, sl.x + sl.w / 2, k), lerp(f.from.y + f.from.h / 2, sl.y + sl.h / 2, k) - Math.sin(k * Math.PI) * 60);
        if (turned) ctx.rotate((1 - k) * (Math.PI / 2));
        treasure(ctx, f.name, -w / 2, -h / 2, w, h);
        ctx.restore();
        if (f.age - hold > 0.55) {
          burst(fx, sl.x + sl.w / 2, sl.y + sl.h / 2, { n: 16, colors: ['#fff', '#ffe070'], speed: 160, size: 4, kind: 'star', gravity: 0, life: 0.6 });
          flying.splice(i, 1);
        }
      }
    }

    ctx.restore(); // (the clip)

    // ---- the sign: how much of this gate is found ----
    {
      piece(ctx, 'sign', L.cx, L.signY, L.signW);
      const box = signBox(A, L.cx, L.signY, L.signW);
      const bh = box.h * 0.4;
      const have = G.gems.filter((q) => q.found).length;
      fitText(ctx, v.title, L.cx, box.y + box.h * 0.29, box.h * 0.42, box.w - 10, PAINT.words);
      signBar(ctx, box.x + 2, box.y + box.h * 0.55, box.w - 4 - bh * 1.1, bh, have / G.gems.length, `Gate ${G.gate + 1} of ${G.gates}: ${have} of ${G.gems.length}`);
      piece(ctx, 'prize', box.x + box.w - bh * 0.5, box.y + box.h * 0.55 + bh * 0.35, bh * 1.7);
    }

    // ---- nothing left to dig with ----
    if (G.tools < 1 && !swing && !queue.length && !flying.length && gateOpen < 0) {
      const w = Math.min(L.w - 60, 300);
      const py = L.gy + L.gh / 2 - 42 + Math.sin(t * 3) * 3;
      plaque(ctx, L.cx - w / 2, py, w, 84, 20);
      fitText(ctx, 'No hammers left!', L.cx, py + 28, 30, w - 24, PAINT.cream, PAINT.dark);
      fitText(ctx, `Win a level for ${G.toolsPerWin[0]} or more`, L.cx, py + 60, 20, w - 24, LOOK.gold, PAINT.dark);
    }

    // ---- a gate opening: the chest in the middle ----
    if (gateOpen >= 0) {
      gateOpen += dt;
      ctx.globalAlpha = Math.min(1, gateOpen / 0.6);
      ctx.fillStyle = LOOK.veil;
      ctx.fillRect(-10, -10, g.w + 20, g.h + 20);
      ctx.globalAlpha = 1;
      const k = ease.outBack(clamp01(gateOpen / 0.45));
      rays(ctx, g.w / 2, g.h * 0.48, 220 * k, t, LOOK.rays, 16);
      piece(ctx, 'prize', g.w / 2, g.h * 0.48, 190 * k * (gateOpen > 0.45 ? 1 + 0.07 * Math.abs(Math.sin(gateOpen * 9)) : 1));
      if (gateOpen > 0.6 && !g._burstDone) {
        g._burstDone = true;
        burst(fx, g.w / 2, g.h * 0.45, { n: 50, colors: ['#ffe070', '#fff', '#ff7ab0', '#7ad8ff'], speed: 420, size: 6, kind: 'star', life: 1.4 });
      }
    } else g._burstDone = false;

    sparks(ctx, fx, dt);
    floaters(ctx, words, dt);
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
