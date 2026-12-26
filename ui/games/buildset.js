// BUILD THE SET: its own screen (a ladder with `build: true`; rules in
// meta/events/ladder.js). Beavers in hard hats build a pirate ship on the
// stage. Each step is one more part of it (PARTS), each plank won since the
// last look is nailed on with a tap, and the part grows as it is nailed. The
// parts still to come show as a pale ghost. Pictures: tools/art/pack_buildset.py.
import { addPicture } from '../eventicons.js';
import { openGame, panel, burst, sparks, floaters, rays, ease, clamp01, lerp, TAU } from './kit.js';
import { num, clockText, seenNote, footer, prizeTag } from './showkit.js';
import { PAINT, loadPics, pieces, signBox, fitText } from './painted.js';
import { BALLOON_ART as SIGN_ART } from '../../art/balloon.js'; // (the carved sign is on that sheet)
import { BUILDSET as AT } from '../../art/buildset.js';

// ---- Look (tunable) ----
const LOOK = {
  behind: '#e9b45c', words: PAINT.words, edge: 'rgba(0,0,0,0)',
  card: ['#fffdf6', '#fdf1da'], well: '#ead7b2', rim: '#d9a441',
  done: ['#7ee58a', '#1f9a3e'], fill: ['#ffe066', '#f09a10'],
  ghost: 0.26, // how strongly the parts still to come show
};
// The eight parts, in turn. `grow` = which way the new part appears, from ->
// to in the ship's picture (1000 x 1100); `at` = where the nails go across
// that way; `crew` = what the left and the right beaver do meanwhile;
// `bring` = what flies over: a plank, a roll of sail, a lantern, paint.
const PARTS = [
  { name: 'The ribs', grow: 'right', from: 130, to: 895, at: [760, 860], crew: ['plank', 'hammer'], bring: 'plank' },
  { name: 'The planks', grow: 'up', from: 1000, to: 790, at: [300, 700], crew: ['hammer', 'saw'], bring: 'plank' },
  { name: 'The hull', grow: 'up', from: 870, to: 640, at: [250, 760], crew: ['saw', 'hammer'], bring: 'plank' },
  { name: 'The deck', grow: 'right', from: 70, to: 900, at: [650, 740], crew: ['hammer', 'plank'], bring: 'plank' },
  { name: 'The mast', grow: 'up', from: 720, to: 5, at: [492, 492], crew: ['plank', 'hammer'], bring: 'plank' },
  { name: 'The sail', grow: 'down', from: 190, to: 600, at: [380, 620], crew: ['hammer', 'saw'], bring: 'cloth' },
  { name: 'The lanterns', grow: 'right', from: 60, to: 870, at: [560, 680], crew: ['saw', 'hammer'], bring: 'lantern' },
  { name: 'The paint', grow: 'right', from: 70, to: 940, at: [800, 900], crew: ['hammer', 'plank'], bring: 'paint' },
];
// In the measure of the painting (1080 x 2340): middle across, bottom, height
// of the whole picture (the right beaver is turned around).
const SHIP = [540, 1730, 1040];
const CREW = [[196, 2080, 560], [884, 2080, 560]];
const TOP = 690, BOTTOM = 2095; // the part that has to fit between the card and the button
const SHIP_FRAME = [1000, 1100], CREW_FRAME = [1000, 1200];
const PAGE_MAX = 480;   // the scene is never wider than this
const FLY = 0.32;       // seconds a plank is in the air
const MOST_TAPS = 10;   // no more taps than this in one go (each nails more)
const NEXT_TAP = 1100;  // ms before the next plank is nailed without a tap
const CHIPS = ['#e8b060', '#c8803a', '#ffe0a0'];
const PARTY = ['#ff5a78', '#ffd23a', '#3ad0ff', '#7ee58a', '#fff'];

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
let pics = null, sign = null;
function loadArt() {
  if (!pics) pics = loadPics({ bg: 'buildset-bg', sheet: 'buildset' });
  if (!sign) sign = loadPics({ sheet: 'balloon' });
}

// Home's badge, when the painted sheet does not have it.
addPicture('buildset', {
  ids: ['buildset'], colors: ['#1f9cf0', '#0a4c94'], badge: ['#bfe6ff', '#5aa8e0'],
  paint(ctx) {
    ctx.fillStyle = '#d0283c'; ctx.beginPath(); ctx.moveTo(18, 56); ctx.lineTo(82, 56); ctx.quadraticCurveTo(76, 80, 58, 80); ctx.lineTo(42, 80); ctx.quadraticCurveTo(24, 80, 18, 56); ctx.fill();
    ctx.fillStyle = '#8a4a1a'; ctx.fillRect(48, 16, 4, 40);
    ctx.fillStyle = '#fff3d6'; ctx.beginPath(); ctx.moveTo(30, 24); ctx.lineTo(70, 24); ctx.quadraticCurveTo(78, 38, 70, 50); ctx.lineTo(30, 50); ctx.quadraticCurveTo(38, 38, 30, 24); ctx.fill();
  },
});

export function openBuildSet(api) {
  loadArt();
  const v = api.view();
  if (!v || !v.game) return null;
  const needs = v.steps.map((s) => s.need);
  const before = (step) => needs.slice(0, step).reduce((a, b) => a + b, 0); // planks in the first `step` parts
  const all = before(needs.length);
  const total = Math.min(all, before(v.game.step) + v.game.have);
  // (never looked at: everything won since it began is still to be nailed on)
  const seen = seenNote(api, v);
  const note = seen.get();
  let nailed = Math.min(total, note && Number.isFinite(note.planks) ? note.planks : 0);
  const gained = total - nailed;
  if (gained || !note) seen.set({ planks: total });

  const g = openGame({ title: v.title, top: LOOK.behind, bottom: LOOK.behind, onClose: () => api.changed() });
  g.root.classList.add('mg-painted', 'mg-pale'); // the picture fills the screen (ui/games/games.css)
  const signPiece = pieces(sign, SIGN_ART);
  const still = reduced();
  const fx = [], words = [], fly = [];
  const L = {};
  let shown = nailed;             // planks on the ship, as drawn (it glides)
  let hit = 0, cheer = 0, thud = 0; // seconds of the hammer blow, of cheering; the ship is hit
  let glory = -1;                 // seconds since a part was finished (-1 = none)
  let taps = 0;                   // nails left in this go, for the note

  const partOf = (n) => { let i = 0; while (i < needs.length && n >= before(i + 1) - 1e-6) i++; return i; };
  const pt = v.game.perTier || [1, 1, 1, 1];
  footer(g, api);
  const tell = () => g.note(nailed >= all ? 'The ship is ready for the show!' : `Each win brings ${pt[0]} to ${pt[3]} planks.`);
  tell();
  // (the auto-show may not move on by itself while planks are being nailed)
  let over = false;
  const moveOn = g.showDone;
  g.showDone = () => { if (over) moveOn(); };

  function layout() {
    const root = g.root.getBoundingClientRect();
    const head = g.head.getBoundingClientRect();
    const seq = g.root.querySelector('.mg-seq');
    L.cx = g.w / 2;
    L.signW = Math.min(g.w - 2 * 58, 330);
    L.signH = (L.signW * SIGN_ART.sign[3]) / SIGN_ART.sign[2];
    L.signY = head.top - root.top + Math.max(6, (head.height - L.signH) / 2) + L.signH / 2;
    L.goal = Math.max(L.signY + L.signH / 2 + 22, seq ? seq.getBoundingClientRect().bottom - root.top : 0) + 4;
    L.goalH = 68;
    L.goalW = Math.min(g.w - 24, 400);
    L.foot = g.foot.getBoundingClientRect().top - root.top;
    const from = L.goal + L.goalH + 6, to = L.foot - 2;
    L.u = Math.min(g.w, PAGE_MAX) / 1080;
    L.vs = Math.min(1, (to - from) / ((BOTTOM - TOP) * L.u)); // squeezed on a short phone
    L.k = L.u * L.vs;
    L.y = (py) => to - (BOTTOM - py) * L.k;
    L.x = (px) => L.cx + (px - 540) * L.u;
    const [sx, sy, sh] = SHIP;
    L.s = (sh * L.k) / SHIP_FRAME[1];
    L.ship = { x: L.x(sx) - (SHIP_FRAME[0] * L.s) / 2, y: L.y(sy) - sh * L.k };
  }
  g.onResize = layout;
  layout();
  window.dispatchEvent(new Event('resize')); // (the painted style makes the canvas taller)
  const shipAt = (x, y) => [L.ship.x + x * L.s, L.ship.y + y * L.s];

  // Where the plank number n + 1 is nailed on.
  function spot(n) {
    const i = Math.min(needs.length - 1, partOf(n)), P = PARTS[i % PARTS.length];
    const k = clamp01((n + 0.5 - before(i)) / needs[i]);
    const along = lerp(P.from, P.to, k);
    const across = lerp(P.at[0], P.at[1], ((n * 0.618) % 1));
    return P.grow === 'right' ? shipAt(along, across) : shipAt(across, along);
  }

  // One tap's worth of planks fly over and are nailed on.
  function nail(by) {
    return Promise.race([pause(FLY * 1000 + 700), new Promise((done) => {
      const i = Math.min(needs.length - 1, partOf(nailed)), P = PARTS[i % PARTS.length];
      const [tx, ty] = spot(nailed);
      const from = P.crew[0] === 'hammer' ? 1 : 0; // the one who is not hammering throws
      const [px, py, ph] = CREW[from];
      fly.push({ x: L.x(px), y: L.y(py) - ph * L.k * 0.75, tx, ty, age: 0, what: P.bring, spin: from ? -7 : 7, done: () => {
        nailed = Math.min(total, nailed + by);
        hit = 0.24; thud = 1;
        burst(fx, tx, ty, { n: 14, colors: P.bring === 'paint' ? ['#e0283f', '#ff7a8a', '#ffd23a'] : CHIPS, speed: 210, size: 6, kind: 'chip', life: 0.7 });
        burst(fx, tx, ty, { n: 6, colors: ['#fff', '#ffe070'], speed: 150, size: 5, kind: 'star', gravity: 0, life: 0.4 });
        done();
      } });
    })]);
  }

  async function finishPart(i) {
    if (i < needs.length - 1) shown = nailed;
    await pause(350);
    if (g.closed) return;
    glory = 0; cheer = 2.6;
    const [x, y] = shipAt(500, i >= 4 ? 450 : 800);
    burst(fx, x, y, { n: 60, colors: PARTY, speed: 420, size: 7, kind: 'star', life: 1.3 });
    words.push({ text: `${PARTS[i % PARTS.length].name}: done!`, x: L.cx, y: L.goal + L.goalH + 50, age: 0, size: 38, color: '#fff', stroke: PAINT.dark, life: 1.8 });
    await pause(still ? 700 : 1500);
    if (g.closed) return;
    await g.prize(v.steps[i].reward, `${PARTS[i % PARTS.length].name}: done!`, `Part ${i + 1} of ${needs.length} of the ship.`);
    glory = -1;
    if (g.closed || i < needs.length - 1) return;
    cheer = 1e9;
    tell();
    party();
    await pause(600);
    if (!g.closed) await g.prize(v.game.grand, 'The ship is ready!', 'The grand prize, for the whole set.');
  }
  function party() {
    if (still) return;
    for (let k = 0; k < 5; k++) setTimeout(() => { if (!g.closed) burst(fx, g.w * (0.15 + 0.7 * Math.random()), L.y(900 + Math.random() * 300), { n: 26, colors: PARTY, speed: 300, size: 7, kind: 'chip', gravity: 260, life: 1.8 }); }, k * 260);
  }

  async function intro() {
    if (total >= all && !gained) cheer = 1e9;
    await pause(350);
    if (g.closed) return;
    if (gained) {
      for (let k = 0; k < 60 && !pics.ok() && !g.closed; k++) await pause(50);
      if (g.closed) return;
      words.push({ text: `+${num(gained)} plank${gained === 1 ? '' : 's'}`, x: L.cx, y: L.goal + L.goalH + 40, age: -0.1, size: 32, color: '#fff', stroke: PAINT.dark, life: 1.6 });
      const per = Math.ceil(gained / MOST_TAPS);
      for (let first = true; nailed < total && !g.closed; first = false) {
        const i = partOf(nailed), by = Math.min(per, before(i + 1) - nailed, total - nailed);
        taps = total - nailed;
        const [x, y] = spot(nailed);
        await g.waitTap(x, y, first ? 'Tap to nail it on!' : '', first ? undefined : NEXT_TAP);
        if (g.closed) return;
        const was = nailed;
        await nail(by);
        nailed = was + by; // (a phone that falls asleep stops the drawing)
        if (g.closed) return;
        if (partOf(nailed) > i) await finishPart(i);
      }
      taps = 0;
      await pause(700);
    }
    over = true;
    if (!g.closed) g.showDone();
  }

  g.onTap = (x, y) => {
    burst(fx, x, y, { n: 8, colors: ['#fff', '#ffe070'], speed: 120, size: 3, gravity: 0, life: 0.4 });
    if (taps) return;
    for (const [px, py, ph] of CREW) {
      if (Math.abs(x - L.x(px)) < ph * L.k * 0.36 && y < L.y(py) && y > L.y(py) - ph * L.k * 0.9) { cheer = Math.max(cheer, 1.6); return; }
    }
    const i = partOf(nailed);
    if (y < L.goal || y > L.y(SHIP[1])) return;
    thud = 1;
    const left = i < needs.length ? before(i + 1) - nailed : 0;
    g.toast(left > 0 ? `${num(left)} more plank${left === 1 ? '' : 's'} for ${PARTS[i % PARTS.length].name.toLowerCase()}.` : 'The ship is ready for the show!', 2200);
  };
  intro();

  // ---- drawing ----
  // A picture placed as its whole painted frame, (0, 0) at its top left.
  function whole(ctx, n, k) {
    const [ax, ay, aw, ah, ox, oy, keep] = AT[n];
    ctx.drawImage(pics.sheet, ax, ay, aw, ah, ox * k, oy * k, (aw / keep) * k, (ah / keep) * k);
  }
  function backdrop(ctx) {
    const { naturalWidth: w, naturalHeight: h } = pics.bg;
    const k = Math.max(g.w / w, g.h / h);
    const y = Math.min(0, Math.max(g.h - h * k, L.y(SHIP[1]) - (SHIP[1] / 2340) * h * k)); // its floor under the ship
    ctx.drawImage(pics.bg, (g.w - w * k) / 2, y, w * k, h * k);
  }

  function ship(ctx, dt, t) {
    thud = Math.max(0, thud - dt * 6);
    shown = Math.min(nailed, shown + Math.max(dt * 5, (nailed - shown) * dt * 9));
    const { x, y } = L.ship, s = L.s, W = SHIP_FRAME[0], H = SHIP_FRAME[1];
    if (glory >= 0) {
      glory += dt;
      ctx.save(); ctx.globalAlpha = clamp01(glory / 0.3) * 0.9;
      rays(ctx, x + W * s / 2, y + H * s * 0.6, Math.max(g.w, 420) * 0.8, still ? 0 : t, 'rgba(255,244,180,.4)', 14);
      ctx.restore();
    }
    ctx.fillStyle = 'rgba(80,40,10,.22)';
    ctx.beginPath(); ctx.ellipse(x + W * s * 0.5, y + H * s * 0.975, W * s * 0.4, H * s * 0.03, 0, 0, TAU); ctx.fill();
    const i = partOf(shown + 1e-6);
    ctx.save();
    ctx.translate(x + (W * s) / 2, y + H * s);
    if (!still) {
      const sq = Math.sin(thud * Math.PI) * 0.012;
      const jump = glory >= 0 ? Math.sin(clamp01(glory / 0.45) * Math.PI) * 0.035 : 0;
      ctx.scale(1 + sq - jump * 0.4, 1 - sq + jump);
    }
    ctx.translate((-W * s) / 2, -H * s);
    if (i >= needs.length) { whole(ctx, `ship-${PARTS.length}`, s); ctx.restore(); return; }
    const P = PARTS[i % PARTS.length];
    const k = clamp01((shown - before(i)) / needs[i]);
    const edge = lerp(P.from, P.to, k) * s;
    // the side of the edge that has the new part, and the side that waits
    const has = P.grow === 'right' ? [-W * s, -H * s, W * s + edge, 3 * H * s] : P.grow === 'up' ? [-W * s, edge, 3 * W * s, 2 * H * s] : [-W * s, -H * s, 3 * W * s, H * s + edge];
    const not = P.grow === 'right' ? [edge, -H * s, 2 * W * s, 3 * H * s] : P.grow === 'up' ? [-W * s, -H * s, 3 * W * s, H * s + edge] : [-W * s, edge, 3 * W * s, 2 * H * s];
    const inside = (box, draw) => { ctx.save(); ctx.beginPath(); ctx.rect(...box); ctx.clip(); draw(); ctx.restore(); };
    const ghost = () => { ctx.globalAlpha *= LOOK.ghost * (still ? 1 : 0.9 + 0.1 * Math.sin(t * 2.4)); whole(ctx, `ship-${i + 1}`, s); };
    if (k > 0) inside(has, () => whole(ctx, `ship-${i + 1}`, s));
    inside(not, () => { ghost(); });
    inside(not, () => whole(ctx, `ship-${i}`, s));
    ctx.restore();
  }

  function crew(ctx, t) {
    const i = Math.min(needs.length - 1, partOf(Math.max(0, nailed - (hit > 0 ? 1e-3 : 0))));
    const jobs = PARTS[i % PARTS.length].crew;
    const busy = taps > 0;
    CREW.forEach(([px, py, ph], n) => {
      const h = ph * L.k, k = h / CREW_FRAME[1], x = L.x(px), y = L.y(py);
      const up = cheer > 0, job = jobs[n];
      let pose = 'cheer', hop = 0, lean = 0;
      if (up) hop = still ? 0 : Math.abs(Math.sin(t * 6.5 + n * 0.9)) * h * 0.05;
      else if (job === 'hammer') pose = hit > 0 || (!busy && !still && (t * 0.8 + n) % 1 > 0.72) ? 'hammer-2' : 'hammer-1';
      else if (job === 'saw') pose = !still && (t * (busy ? 3 : 1.6)) % 1 > 0.5 ? 'saw-2' : 'saw-1';
      else { // carrying: he marches on the spot
        const m = t * (busy ? 2.4 : 1.5);
        pose = !still && m % 1 > 0.5 ? 'plank-2' : 'plank-1';
        if (!still) { hop = Math.abs(Math.sin(m * TAU)) * h * 0.02; lean = Math.sin(m * TAU) * 0.025; }
      }
      ctx.fillStyle = 'rgba(80,40,10,.25)';
      ctx.beginPath(); ctx.ellipse(x, y - h * 0.01, h * 0.25, h * 0.03, 0, 0, TAU); ctx.fill();
      ctx.save();
      ctx.translate(x, y - hop); ctx.rotate(lean);
      if (n) ctx.scale(-1, 1);
      if (!still && !up) ctx.scale(1, 1 + Math.sin(t * 2.2 + n) * 0.008);
      ctx.translate((-CREW_FRAME[0] * k) / 2, -h);
      whole(ctx, pose, k);
      ctx.restore();
    });
  }

  // What flies over to be nailed on, `s` across.
  function thing(ctx, what, x, y, s, turn) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(turn); ctx.scale(s / 60, s / 60);
    const box = (a, b, w, h, r, c0, c1) => {
      const f = ctx.createLinearGradient(0, b, 0, b + h); f.addColorStop(0, c0); f.addColorStop(1, c1);
      ctx.fillStyle = f; ctx.beginPath(); ctx.roundRect(a, b, w, h, r); ctx.fill();
    };
    if (what === 'plank') {
      box(-30, -7, 60, 15, 3, '#8a4a18', '#8a4a18'); box(-29, -7, 58, 12, 3, '#ffd88e', '#dd9a48');
      ctx.strokeStyle = 'rgba(140,80,30,.5)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(-24, -3); ctx.quadraticCurveTo(0, -6, 24, -2); ctx.moveTo(-20, 1); ctx.lineTo(18, 2); ctx.stroke();
      ctx.fillStyle = '#7a5a4a'; for (const a of [-24, 24]) { ctx.beginPath(); ctx.arc(a, -1, 1.8, 0, TAU); ctx.fill(); }
    } else if (what === 'cloth') {
      for (let k = 0; k < 6; k++) box(-30 + k * 10, -9, 10, 18, 2, k % 2 ? '#8fe6f4' : '#fffaf0', k % 2 ? '#38b4d4' : '#e8dcc0');
      ctx.fillStyle = '#b0662a'; ctx.beginPath(); ctx.ellipse(31, 0, 4, 9, 0, 0, TAU); ctx.fill();
    } else if (what === 'lantern') {
      box(-11, -18, 22, 6, 2, '#ffd873', '#b07818'); box(-10, -12, 20, 24, 3, '#fff6b0', '#ffb020'); box(-12, 12, 24, 6, 2, '#ffd873', '#b07818');
      ctx.fillStyle = '#b07818'; ctx.fillRect(-1.2, -12, 2.4, 24);
    } else {
      const f = ctx.createRadialGradient(-5, -6, 2, 0, 0, 18); f.addColorStop(0, '#ff9aa4'); f.addColorStop(0.4, '#e0283f'); f.addColorStop(1, '#a01028');
      ctx.fillStyle = f;
      for (const [a, b, r] of [[0, 0, 15], [14, 9, 6], [-14, 8, 5], [9, -14, 5]]) { ctx.beginPath(); ctx.arc(a, b, r, 0, TAU); ctx.fill(); }
    }
    ctx.restore();
  }
  function flying(ctx, dt) {
    for (let k = fly.length - 1; k >= 0; k--) {
      const o = fly[k];
      o.age += dt;
      const p = clamp01(o.age / FLY);
      thing(ctx, o.what, lerp(o.x, o.tx, p), lerp(o.y, o.ty, p) - Math.sin(p * Math.PI) * 60 * L.vs, 62 * Math.max(0.7, L.vs), still ? 0 : o.spin * (1 - ease.out(p)));
      if (p >= 1) { fly.splice(k, 1); o.done(); }
    }
  }

  // The card under the sign: this part, its planks, its prize, all eight parts.
  function goal(ctx) {
    const w = L.goalW, x = L.cx - w / 2, y = L.goal;
    panel(ctx, x, y, w, L.goalH, 18, LOOK.card);
    const i = partOf(nailed), over = i >= needs.length;
    const reward = over ? v.game.grand : v.steps[i].reward;
    const words1 = over ? 'All eight parts done!' : `${PARTS[i % PARTS.length].name}: ${num(nailed - before(i))} of ${num(needs[i])}`;
    fitText(ctx, words1, x + 16, y + 24, 21, w * 0.55, LOOK.words, LOOK.edge, 'left');
    prizeTag(ctx, reward, x + w - 12, y + 23, 17, false, 2, x + w - 12);
    const n = needs.length, gap = 4, x0 = x + 14, sw = (w - 28 - gap * (n - 1)) / n, sy = y + 45, sh = 13;
    for (let k = 0; k < n; k++) {
      const part = clamp01((shown - before(k)) / needs[k]), sx = x0 + k * (sw + gap);
      ctx.fillStyle = LOOK.rim; ctx.beginPath(); ctx.roundRect(sx - 1.5, sy - 1.5, sw + 3, sh + 3, 6); ctx.fill();
      ctx.save();
      ctx.beginPath(); ctx.roundRect(sx, sy, sw, sh, 5); ctx.clip();
      ctx.fillStyle = LOOK.well; ctx.fillRect(sx, sy, sw, sh);
      const c = part >= 1 ? LOOK.done : LOOK.fill, f = ctx.createLinearGradient(0, sy, 0, sy + sh);
      f.addColorStop(0, c[0]); f.addColorStop(1, c[1]);
      ctx.fillStyle = f; ctx.fillRect(sx, sy, sw * part, sh);
      ctx.fillStyle = 'rgba(255,255,255,.4)'; ctx.fillRect(sx, sy + 2, sw * part, 3);
      ctx.restore();
    }
  }

  function drawSign(ctx) {
    if (!sign.ok()) return;
    const b = signBox(SIGN_ART, L.cx, L.signY, L.signW), i = partOf(nailed);
    signPiece(ctx, 'sign', L.cx, L.signY, L.signW);
    fitText(ctx, v.title, L.cx, b.y + b.h * 0.27, b.h * 0.36, b.w - 10, PAINT.words);
    fitText(ctx, i >= needs.length ? 'Ready!' : `Part ${i + 1} of ${needs.length}`, L.cx, b.y + b.h * 0.71, b.h * 0.46, b.w - 10, PAINT.words);
    if (v.endsAt && !g.root.querySelector('.mg-seq')) clockText(ctx, v.endsAt, L.cx, L.signY + L.signH / 2 + 10, 14);
  }

  g.draw = (ctx, dt, t) => {
    ctx.fillStyle = LOOK.behind;
    ctx.fillRect(0, 0, g.w, g.h);
    cheer = Math.max(0, cheer - dt);
    hit = Math.max(0, hit - dt);
    if (pics.ok()) {
      backdrop(ctx);
      ship(ctx, dt, t);
      crew(ctx, t);
      flying(ctx, dt);
    }
    goal(ctx);
    drawSign(ctx);
    sparks(ctx, fx, dt);
    floaters(ctx, words, dt);
  };
  return g;
}
