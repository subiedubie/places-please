// THE TOUR SCREEN for the streaks without rival lanes: The Long Tour
// (stages + reveal grids) and The Scottish Play (one plain streak); rules
// in meta/events/streak.js.
// Every stage is a painted place with one road up to its landmark: a village
// (theater wagon), a railway (steam train) and a coast road (tour bus). Each
// win in a row drives one stop on; a loss drives back to the start of the
// road. At the landmark, reached for the first time, a PRIZE GRID opens:
// twelve closed suitcases; tap them one by one until three coin bags of one
// kind show. That kind's prize is yours, and the next place comes up.
//   api.act({ flip: tile })  opens one suitcase
// When there is a trip to show since the last look, a "Tap to drive!" ring
// waits first; the player's tap (or a moment) sets it rolling.
// Pictures: tools/art/pack_longtour.py.
import { addPicture } from '../eventicons.js';
import {
  openGame, panel, bigText, burst, sparks, floaters, rays, rr, ease, clamp01, lerp, TAU, HOUSE,
} from './kit.js';
import { clockText, drawReward, prizeTag, seenNote, footer, scroller } from './showkit.js';
import { PAINT, loadPics, pieces, signBox, fitText } from './painted.js';
import { BALLOON_ART as SIGN_ART } from '../../art/balloon.js'; // (the carved sign is on that sheet)
import { LONGTOUR } from '../../art/longtour.js';

const MAX_W = 520; // the card and the prize grid are never wider than this

// ---- Look (tunable) ----
const LOOK = {
  behind: '#5fb8ee',                          // the sky before the picture is here
  words: PAINT.words, quiet: '#8a5a4a', edge: 'rgba(0,0,0,0)',
  card: ['#fffdf6', '#fdf1da'],
  stop: ['#fffdf2', '#f3dcae'], stopRim: '#c08a2e',        // a stop still ahead
  passed: ['#ffe680', '#f0a818'], passedRim: '#a8690c',    // a stop you have won
  next: 'rgba(255,240,150,.75)',                           // the glow round the next one
  veil: 'rgba(255,246,226,.86)',                           // behind the prize grid
  row: 'rgba(240,215,170,.38)', rowWon: 'rgba(110,220,130,.4)', rowWonEdge: '#2fb24a',
  dotEmpty: HOUSE.cream, dotEdge: 'rgba(173,127,42,.6)',
  tile: ['#fffdf6', '#f6dfb4'], tileMatch: ['#d9f7d2', '#8fdc8a'],
  town: ['#fff3d6', '#efd9a8'], townNow: ['#d8435a', '#8e1426'], townDone: ['#8fe07a', '#2f9e45'],
};
const BAGS = ['bag-bronze', 'bag-silver', 'bag-gold'];
const TIER_COLORS = ['#d07a48', '#a9bdd6', '#ffc81e'];

// The places, in the order of the stages. road = the middle of the painted
// road, bottom to top, as shares of the picture's width and height.
const R = (w, h, list) => list.map(([x, y]) => [x / w, y / h]);
const PLACES = [
  {
    bg: 'village', ride: 'wagon', to: 'the theater', dust: 'rgba(226,196,140,', road: R(500, 1083, [
      [262, 920], [190, 860], [152, 800], [155, 750], [185, 710], [232, 675], [295, 640], [334, 600], [340, 560],
      [318, 520], [262, 490], [210, 462], [202, 435], [230, 408], [275, 388], [282, 365], [245, 343], [195, 325],
      [192, 308], [222, 290], [280, 272], [296, 250], [280, 228], [254, 212], [250, 194]]),
  },
  {
    bg: 'railway', ride: 'train', to: 'the station', dust: 'rgba(255,255,255,', road: R(500, 1083, [
      [360, 900], [308, 862], [215, 838], [145, 800], [118, 750], [133, 705], [192, 657], [274, 622], [336, 592],
      [350, 555], [318, 520], [250, 496], [183, 475], [158, 445], [175, 416], [230, 398], [303, 380], [350, 350],
      [338, 325], [285, 305], [223, 290], [193, 272], [215, 252], [265, 235], [272, 220], [238, 205], [245, 193]]),
  },
  {
    bg: 'coast', ride: 'bus', to: 'the beach theater', dust: 'rgba(235,235,240,', road: R(500, 1083, [
      [335, 900], [270, 850], [185, 812], [160, 765], [172, 715], [225, 670], [300, 625], [340, 585], [338, 550],
      [305, 520], [240, 495], [200, 470], [195, 442], [230, 412], [280, 390], [290, 365], [250, 345], [200, 328],
      [190, 310], [215, 292], [275, 274], [298, 250], [280, 228], [245, 212], [240, 194]]),
  },
];
const LANDMARK = { top: 0.066, y: 0.135 }; // its top edge and its middle, in every picture
const ROAD_FROM = 0.68;    // at least this much of the picture shows above the card
const FAR = { y: 0.18, ride: 0.15, stop: 0.022 };  // sizes at the far end of the road (shares of the width)...
const NEAR = { y: 0.77, ride: 0.4, stop: 0.046 };  // ...and near the bottom

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
let sheet = null;
let sign = null;
const bgs = {};
function loadArt(i) {
  if (!sheet) sheet = loadPics({ sheet: 'longtour' });
  if (!sign) sign = loadPics({ sheet: 'balloon' });
  if (!bgs[i]) bgs[i] = loadPics({ bg: `longtour-bg-${PLACES[i].bg}` });
}

// The road as many small steps, with how far along each one is. Far away the
// same distance looks shorter, so the stops come closer together up there.
function trace(road, y0) {
  const pts = [];
  const at = (i) => road[Math.max(0, Math.min(road.length - 1, i))];
  for (let i = 0; i < road.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let k = 0; k < 10; k++) {
      const u = k / 10;
      const f = (j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * u + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * u * u + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * u * u * u);
      pts.push({ x: f(0), y: f(1), s: 0 });
    }
  }
  pts.push({ x: at(road.length - 1)[0], y: at(road.length - 1)[1], s: 0 });
  while (pts.length > 40 && pts[0].y > y0) pts.shift(); // (the part under the card)
  pts[0].s = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const near = lerp(FAR.ride, NEAR.ride, (b.y - FAR.y) / (NEAR.y - FAR.y));
    b.s = a.s + Math.hypot((b.x - a.x) * 0.4615, b.y - a.y) / Math.max(0.08, near);
  }
  return pts;
}
function along(pts, part) {
  const s = clamp01(part) * pts[pts.length - 1].s;
  let i = 1;
  while (i < pts.length - 1 && pts[i].s < s) i++;
  const a = pts[i - 1], b = pts[i];
  const u = b.s > a.s ? clamp01((s - a.s) / (b.s - a.s)) : 0;
  return { x: lerp(a.x, b.x, u), y: lerp(a.y, b.y, u), dx: b.x - a.x };
}
const sizeAt = (y, what) => Math.max(FAR[what] * 0.8, lerp(FAR[what], NEAR[what], (y - FAR.y) / (NEAR.y - FAR.y)));

addPicture('longtour', {
  ids: ['longtour'],
  colors: ['#c0502a', '#5a1a08'],
  badge: ['#fff0d9', '#e9bd7e'],
  paint(ctx) { // (the painted badge is in art/homebadges.webp; this is the plain one)
    ctx.strokeStyle = '#c8a070';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(14, 84); ctx.quadraticCurveTo(50, 70, 40, 52); ctx.quadraticCurveTo(30, 36, 70, 28); ctx.stroke();
    ctx.fillStyle = '#c0204c';
    ctx.beginPath(); ctx.moveTo(56, 30); ctx.lineTo(72, 14); ctx.lineTo(88, 30); ctx.closePath(); ctx.fill();
    ctx.fillRect(59, 30, 26, 16);
  },
});

export function openTour(api) {
  let v = api.view();
  if (!v || !v.game) return null;
  const g = openGame({ title: v.title, top: LOOK.behind, bottom: LOOK.behind, onClose: () => api.changed() });
  g.root.classList.add('mg-painted'); // the picture fills the screen (ui/games/games.css)
  const still = reduced();
  const fx = [];
  const words = [];
  const puffs = [];
  const sc = scroller();
  const seen = seenNote(api, v);
  const before = seen.get();
  const L = {};
  // Places on the whole tour: stops counted from the start of stage 1.
  const startOf = (i) => v.game.stages.slice(0, i).reduce((a, b) => a + b, 0);
  const endOf = (i) => startOf(i) + v.game.stages[i];
  const finished = (G) => G.cleared >= G.stages.length;
  const placeOf = (G) => (finished(G) && G.have === 0 ? endOf(G.stages.length - 1) : startOf(G.stage) + G.have);
  const sceneOf = (place) => { let i = 0; while (i < v.game.stages.length - 1 && place >= endOf(i)) i++; return i; };

  let shown = before && Number.isFinite(before.place) ? Math.max(0, Math.min(before.place, endOf(v.game.stages.length - 1))) : placeOf(v.game);
  let scene = sceneOf(shown);  // the stage whose place is on the screen
  if (v.game.grid && shown >= endOf(v.game.grid.stage)) { scene = v.game.grid.stage; shown = endOf(scene); }
  let backTrip = Boolean(before) && v.game.falls !== undefined && v.game.falls > (before.falls || 0);
  let wait = 0.6;
  // The trip waits for the player's tap when there is one to show; until
  // then the ride stands where it was seen last time.
  let started = !(backTrip || shown !== placeOf(v.game)) || (Boolean(v.game.grid) && shown === endOf(scene));
  let asked = false;   // the "Tap to drive!" ring has been put up
  let told = false;    // g.showDone has been called
  let placed = false;  // the picture has been scrolled to the ride
  let follow = false;  // the picture is following the ride
  let moving = 0;      // 1 forward, -1 back, 0 standing
  let side = 1;        // which way the ride faces (-1 = left), eased
  let hop = 0;         // a tap on the ride
  let turn = null;     // { to, age, done }: the next place comes up
  // the grid
  const flips = new Map(); // tile -> { age, tier }
  let won = null;      // { tier, tiles, age, reward }
  let gridBusy = false;
  let gridIn = -1;     // age of the grid sliding in (it waits for the ride)

  const place = () => PLACES[Math.min(scene, PLACES.length - 1)];
  const placeNo = () => Math.min(scene, PLACES.length - 1);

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
    L.top = Math.max(L.signY + L.signH / 2 + (v.endsAt ? 20 : 4), seq ? seq.getBoundingClientRect().bottom - root.top : 0);
    L.foot = Math.min(g.h - 12, g.foot.querySelector('.btn') ? g.foot.getBoundingClientRect().top - root.top - 6 : g.h - 22);
    L.cardH = 74;
    L.cardY = L.foot - L.cardH - 4;
    // the picture: it covers the screen, a little lower so the landmark
    // clears the sign; on short screens it scrolls with the ride
    const k = Math.max(g.w / 900, g.h / 1950);
    L.pw = 900 * k;
    L.ph = 1950 * k;
    L.px = (g.w - L.pw) / 2;
    L.py = Math.max(0, L.top - LANDMARK.top * L.ph);
    sc.max = Math.max(0, L.py + ROAD_FROM * L.ph - L.cardY);
    sc.clamp();
    L.y0 = (L.cardY - 16 + sc.max - L.py) / L.ph; // the road starts just above the card
    L.roads = PLACES.map((p) => trace(p.road, L.y0));
  }
  g.onResize = layout;
  layout();
  const onScreen = (q) => ({ x: L.px + q.x * L.pw, y: L.py + q.y * L.ph - sc.y, dx: q.dx, k: q.y });
  const partOf = (p) => clamp01((p - startOf(scene)) / v.game.stages[scene]);
  const rideAt = () => onScreen(along(L.roads[placeNo()], partOf(shown)));

  function refresh() {
    v = api.view();
    if (!v || !v.game) { g.close(); return; }
    const G = v.game;
    if (G.grid || finished(G)) { g.buttons([]); window.dispatchEvent(new Event('resize')); }
    else footer(g, api);
  }
  refresh();
  if (!v || !v.game) return g;
  window.dispatchEvent(new Event('resize')); // (the painted style makes the canvas taller)
  for (let i = 0; i < Math.min(v.game.stages.length, PLACES.length); i++) if (i === scene || i === v.game.stage) loadArt(i);
  loadArt(placeNo());
  seen.set({ place: placeOf(v.game), falls: v.game.falls || 0 });

  g.onDrag = { start(x, y) { if (gridIn < 0) sc.start(y); }, move(x, y) { sc.move(y); }, end() { sc.end(); }, cancel() { sc.end(); } };
  g.onTap = (x, y) => {
    const G = v.game;
    if (gridIn < 0) {
      const r = rideAt();
      const s = sizeAt(r.k, 'ride') * L.pw;
      if (Math.abs(x - r.x) < s * 0.6 && y < r.y + 20 && y > r.y - s) hop = 1;
      else if (L.prize && Math.hypot(x - L.prize.x, y - L.prize.y) < 44) g.toast(G.mode === 'plain' ? `Win ${G.stages[0]} in a row for this prize.` : scene < G.cleared ? 'You have opened this prize grid.' : `Reach ${place().to} to open the suitcases and win a prize.`, 2400);
      burst(fx, x, y, { n: 8, colors: ['#fff', '#ffe070'], speed: 120, size: 3, gravity: 0, life: 0.4 });
      return;
    }
    if (!G.grid || gridBusy || won || gridIn < 0.35) return;
    const i = tileAt(x, y);
    if (i < 0 || G.grid.tiles[i] !== -1 || flips.has(i)) return;
    const out = api.act({ flip: i });
    if (!out || !out.ok) { refresh(); return; }
    flips.set(i, { age: 0, tier: out.tier });
    if (out.count === 2) words.push({ text: `Two ${G.tiers[out.tier]}!`, x: g.w / 2, y: L.gridY + L.tile, age: 0, size: 32, color: '#fff', stroke: PAINT.dark });
    if (out.won !== null) {
      gridBusy = true;
      setTimeout(() => {
        won = { tier: out.won, tiles: out.tiles, age: 0, reward: out.reward };
        burst(fx, g.w / 2, g.h * 0.45, { n: 60, colors: [TIER_COLORS[Math.min(out.won, 2)], '#fff', '#ffe070'], speed: 420, size: 6, kind: 'star', life: 1.4 });
      }, 450);
      setTimeout(async () => {
        if (g.closed) return;
        await g.prize(out.reward, `${G.tiers[out.won]} prize!`, `Three ${G.tiers[out.won]} bags in the suitcases.`);
        won = null;
        flips.clear();
        gridBusy = false;
        gridIn = -1;
        api.changed();
        if (out.allDone) { g.close(); return; }
        refresh();
      }, 1900);
    }
  };
  function tileAt(x, y) {
    const G = v.game.grid;
    if (!G || !L.tile) return -1;
    const cx = Math.floor((x - L.gridX) / (L.tile + L.gapT));
    const cy = Math.floor((y - L.gridY) / (L.tile + L.gapT));
    if (cx < 0 || cy < 0 || cx >= G.cols || cy >= G.rows) return -1;
    if (x - L.gridX - cx * (L.tile + L.gapT) > L.tile || y - L.gridY - cy * (L.tile + L.gapT) > L.tile) return -1;
    return cy * G.cols + cx;
  }

  // ---- drawing ----
  const piece = pieces({ get sheet() { return sheet && sheet.sheet; } }, LONGTOUR);
  const signPiece = pieces({ get sheet() { return sign && sign.sheet; } }, SIGN_ART);
  const has = () => sheet && sheet.ok();
  // One picture that fits in a box s wide and high.
  function inBox(ctx, name, x, y, s) {
    const b = LONGTOUR[name];
    piece(ctx, name, x, y, (s * b[2]) / Math.max(b[2], b[3]));
  }

  function backdrop(ctx) {
    ctx.fillStyle = LOOK.behind;
    ctx.fillRect(0, 0, g.w, g.h);
    const p = bgs[placeNo()];
    if (!p || !p.ok()) return;
    const y = L.py - sc.y;
    if (y > 0) ctx.drawImage(p.bg, 420, 0, 60, 2, 0, 0, g.w, y + 1); // more sky above
    ctx.drawImage(p.bg, L.px, y, L.pw, L.ph);
  }

  // The stops on the road, the far ones first.
  function stops(ctx, t) {
    const G = v.game;
    const need = G.stages[scene];
    const at = Math.floor(shown - startOf(scene) + 1e-6);
    for (let k = need - 1; k >= 1; k--) {
      const q = onScreen(along(L.roads[placeNo()], k / need));
      const r = Math.max(8, sizeAt(q.k, 'stop') * L.pw);
      const passed = k <= at;
      const next = k === at + 1;
      if (next) {
        ctx.fillStyle = LOOK.next;
        const s = 1.35 + (still ? 0 : 0.15 * Math.sin(t * 4));
        ctx.beginPath(); ctx.ellipse(q.x, q.y, r * 1.25 * s, r * 0.8 * s, 0, 0, TAU); ctx.fill();
      }
      const oval = (dy, grow, fill) => { ctx.fillStyle = fill; ctx.beginPath(); ctx.ellipse(q.x, q.y + dy, r * 1.25 * grow, r * 0.8 * grow, 0, 0, TAU); ctx.fill(); };
      oval(r * 0.3, 1.02, 'rgba(60,30,10,.35)');
      oval(r * 0.18, 1, passed ? LOOK.passedRim : LOOK.stopRim);
      const f = ctx.createLinearGradient(0, q.y - r * 0.8, 0, q.y + r * 0.8);
      const c = passed ? LOOK.passed : LOOK.stop;
      f.addColorStop(0, c[0]); f.addColorStop(1, c[1]);
      oval(0, 1, passed ? LOOK.passedRim : LOOK.stopRim);
      oval(-r * 0.03, 0.86, f);
      bigText(ctx, passed ? '✓' : String(k), q.x, q.y, r * 1.15, passed ? '#fff' : LOOK.words, passed ? LOOK.passedRim : LOOK.edge);
    }
  }

  // What waits at the end of this road: a suitcase (a prize grid) beside the
  // landmark, or the prize itself.
  function prize(ctx, t) {
    const G = v.game;
    const mid = onScreen({ x: 0.5, y: LANDMARK.y });
    if (G.mode === 'plain') {
      L.prize = { x: mid.x, y: mid.y + 6 };
      if (G.reward) prizeTag(ctx, G.reward, mid.x, L.prize.y, 18, false, 3);
      return;
    }
    const x = Math.min(g.w - 40, L.cx + L.pw * 0.4), y = Math.max(mid.y, L.top + 26); // (it stays in sight on short screens)
    L.prize = { x, y };
    if (!has()) return;
    const opened = scene < G.cleared && !G.grid;
    const near = !opened && shown >= endOf(scene) - 0.01;
    rays(ctx, x, y, 52, still ? 0 : t, 'rgba(255,244,180,.5)', 12);
    ctx.save();
    ctx.translate(x, y + (still ? 0 : Math.sin(t * 2.2) * 3));
    if (!still) ctx.rotate(Math.sin(t * (near ? 14 : 1.8)) * (near ? 0.1 : 0.05));
    inBox(ctx, 'suitcase', 0, 0, 58);
    bigText(ctx, opened ? '✓' : '?', 0, 8, 30, '#ffe070', '#4a1280');
    ctx.restore();
  }

  function ride(ctx, dt, t) {
    const q = rideAt();
    const s = sizeAt(q.k, 'ride') * L.pw;
    hop = Math.max(0, hop - dt * 2);
    const want = q.dx < 0 ? -1 : 1;
    side += (want - side) * Math.min(1, dt * 9);
    const go = moving !== 0;
    const name = `${place().ride}-${go ? 'go' : 'front'}`;
    ctx.fillStyle = 'rgba(40,25,10,.28)';
    ctx.beginPath(); ctx.ellipse(q.x, q.y + s * 0.02, s * 0.44, s * 0.13, 0, 0, TAU); ctx.fill();
    if (!has()) return q;
    const b = LONGTOUR[name];
    const w = (s * b[2]) / 480, h = (s * b[3]) / 480;
    let up = Math.sin(hop * Math.PI) * s * 0.22;
    if (!still) up += go ? Math.abs(Math.sin(t * 15)) * s * 0.03 : 0;
    const breathe = still || go ? 0 : Math.sin(t * 2.6) * 0.012;
    // (turning round it gets narrow for a moment; it never quite disappears)
    const sx = go ? Math.sign(side || 1) * Math.max(0.35, Math.abs(side)) : 1;
    ctx.save();
    ctx.translate(q.x, q.y + s * 0.1 - up);
    ctx.scale(sx * (1 - breathe), 1 + breathe);
    if (go && !still) ctx.rotate(Math.sin(t * 11) * 0.015);
    piece(ctx, name, 0, -h / 2, w);
    ctx.restore();
    // steam from the train's chimney, dust behind the others
    if (!still && puffs.length < 40) {
      const train = place().ride === 'train';
      if (Math.random() < dt * (train ? (go ? 14 : 3) : go ? 12 : 0)) {
        const [ox, oy] = train ? (go ? [0.32 * sx, -h / s + 0.1] : [0.29, -0.52]) : [-0.3 * sx, 0];
        puffs.push({ x: q.x + ox * s, y: q.y + oy * s - (train ? up : 0), age: 0, s: s * (train ? 0.07 : 0.06), c: place().dust, up: train ? s * 0.5 : s * 0.12, dx: (Math.random() - 0.5) * s * 0.3 });
      }
    }
    for (let i = puffs.length - 1; i >= 0; i--) {
      const p = puffs[i];
      p.age += dt;
      if (p.age > 0.9) { puffs.splice(i, 1); continue; }
      const u = p.age / 0.9;
      ctx.fillStyle = `${p.c}${(0.8 * (1 - u)).toFixed(2)})`;
      ctx.beginPath(); ctx.arc(p.x + p.dx * u, p.y - p.up * u, p.s * (0.6 + 1.5 * u), 0, TAU); ctx.fill();
    }
    return q;
  }

  // Your line, on the ivory card above the button.
  function card(ctx) {
    const G = v.game;
    const need = G.stages[scene];
    const have = Math.max(0, Math.min(need, Math.floor(shown - startOf(scene) + 1e-6)));
    const x = L.x + 14, w = L.w - 28, y = L.cardY;
    panel(ctx, x, y, w, L.cardH, 20, LOOK.card);
    const many = G.stages.length > 1;
    const room = w - 32 - (many ? G.stages.length * 34 + 8 : 0);
    const left = need - have;
    const all = finished(G) && scene === G.stages.length - 1 && have >= need;
    const line1 = all ? (many ? 'Tour complete!' : 'You did it!') : `${have} of ${need} in a row`;
    const line2 = all ? (G.grid ? 'Open your suitcases!' : 'What a show!')
      : left === 0 ? `You reached ${place().to}!`
        : `${left} more win${left === 1 ? '' : 's'} to ${place().to}`;
    const dy = left > 0 ? 0 : 8;
    fitText(ctx, line1, x + 18, y + 21 + dy, 24, room, LOOK.words, LOOK.edge, 'left');
    fitText(ctx, line2, x + 18, y + 43 + dy, 16, room, LOOK.words, LOOK.edge, 'left');
    if (left > 0) fitText(ctx, G.restart === 'start' ? 'A loss goes back to the start.' : 'A loss starts this road again.', x + 18, y + 61, 14, room, LOOK.quiet, LOOK.edge, 'left');
    if (!many) return;
    for (let i = 0; i < G.stages.length; i++) {
      const cx = x + w - 28 - (G.stages.length - 1 - i) * 34, cy = y + L.cardH / 2;
      const done = i < scene || (i === scene && have >= need);
      const cur = i === scene && !done;
      ctx.fillStyle = '#c08a2e'; ctx.beginPath(); ctx.arc(cx, cy + 1.5, 15.5, 0, TAU); ctx.fill();
      const f = ctx.createLinearGradient(0, cy - 14, 0, cy + 14);
      const c = done ? LOOK.townDone : cur ? LOOK.townNow : LOOK.town;
      f.addColorStop(0, c[0]); f.addColorStop(1, c[1]);
      ctx.fillStyle = f; ctx.beginPath(); ctx.arc(cx, cy, 13.5, 0, TAU); ctx.fill();
      bigText(ctx, done ? '✓' : String(i + 1), cx, cy + 1, 17, done || cur ? '#fff' : LOOK.quiet, LOOK.edge);
    }
  }

  function drawGrid(ctx, dt, t) {
    const G = v.game;
    const grid = G.grid;
    const shownTier = grid.tiles.map((x, i) => (x !== -1 ? x : flips.has(i) && flips.get(i).age > 0.15 ? flips.get(i).tier : -1));
    // what each kind pays and how many are showing
    const X = L.x;
    const W = L.w;
    const top = L.top + 4;
    const rowH = Math.min(38, Math.max(28, g.h * 0.045));
    const ph = 16 + G.tiers.length * rowH;
    panel(ctx, X + 14, top, W - 28, ph, 20, LOOK.card);
    G.tiers.forEach((name, ti) => {
      const y = top + 8 + (ti + 0.5) * rowH;
      const have = shownTier.filter((x) => x === ti).length;
      const hit = won && won.tier === ti;
      if (hit || ti % 2 === 0) { ctx.fillStyle = hit ? LOOK.rowWon : LOOK.row; rr(ctx, X + 22, y - rowH / 2 + 1, W - 44, rowH - 2, 11); ctx.fill(); }
      if (hit) { ctx.strokeStyle = LOOK.rowWonEdge; ctx.lineWidth = 2.5; rr(ctx, X + 22, y - rowH / 2 + 1, W - 44, rowH - 2, 11); ctx.stroke(); }
      inBox(ctx, BAGS[Math.min(ti, 2)], X + 42, y, rowH * 0.86);
      for (let k = 0; k < 3; k++) {
        ctx.fillStyle = k < have ? TIER_COLORS[Math.min(ti, 2)] : LOOK.dotEmpty;
        ctx.strokeStyle = k < have ? PAINT.dark : LOOK.dotEdge;
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(X + 70 + k * 18, y, 6.5, 0, TAU); ctx.fill(); ctx.stroke();
      }
      drawReward(ctx, grid.prizes[ti], X + W - 32, y, W < 350 ? 17 : 20, 'right', W < 350 ? 2 : 3, true);
      void name;
    });
    const ty = top + ph + 26;
    fitText(ctx, G.waiting > 1 ? `Find three alike! (${G.waiting - 1} more after this)` : 'Find three alike!', g.w / 2, ty, 24, W - 40, LOOK.words);
    // the suitcases
    const gy = ty + 20;
    L.gapT = 10;
    L.tile = Math.floor(Math.min((W - 44 - L.gapT * (grid.cols - 1)) / grid.cols, (g.h - gy - 18 - L.gapT * (grid.rows - 1)) / grid.rows));
    const gw = L.tile * grid.cols + L.gapT * (grid.cols - 1);
    const gh = L.tile * grid.rows + L.gapT * (grid.rows - 1);
    L.gridX = Math.round((g.w - gw) / 2);
    L.gridY = Math.round(gy + Math.max(0, (g.h - gy - 18 - gh) / 2));
    if (won) won.age += dt;
    for (let i = 0; i < grid.cols * grid.rows; i++) {
      const cx = L.gridX + (i % grid.cols) * (L.tile + L.gapT) + L.tile / 2;
      const cy = L.gridY + Math.floor(i / grid.cols) * (L.tile + L.gapT) + L.tile / 2;
      const f = flips.get(i);
      const fresh = f && f.age === 0;
      let tier = grid.tiles[i];
      let face = tier !== -1 ? 1 : 0;
      if (f) { f.age += dt; face = clamp01(f.age / 0.3); tier = f.tier; }
      // once the grid is won, the rest open too (dimmed)
      let dim = false;
      if (won && tier === -1) { tier = won.tiles[i]; face = clamp01((won.age - 0.3 - i * 0.03) / 0.25); dim = true; }
      const match = won && won.tier === tier && !dim;
      const pop = match && !still ? 1 + 0.06 * Math.sin(t * 9) : 1;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(Math.max(0.04, Math.abs(Math.cos(face * Math.PI))) * pop, pop);
      if (face > 0.5) {
        if (dim) ctx.globalAlpha = 0.45;
        panel(ctx, -L.tile / 2 + 4, -L.tile / 2 + 4, L.tile - 8, L.tile - 8, 18, match ? LOOK.tileMatch : LOOK.tile);
        inBox(ctx, BAGS[Math.min(tier, 2)], 0, 0, L.tile * 0.74);
      } else {
        ctx.fillStyle = 'rgba(60,30,10,.22)';
        ctx.beginPath(); ctx.ellipse(0, L.tile * 0.47, L.tile * 0.4, L.tile * 0.06, 0, 0, TAU); ctx.fill();
        // now and then one of them shakes
        const shake = still ? 0 : Math.max(0, Math.sin(t * 1.3 + i * 2.4) - 0.93) * 14 * Math.sin(t * 40);
        ctx.rotate(shake * 0.06);
        inBox(ctx, 'suitcase', 0, 0, L.tile);
        bigText(ctx, '?', 0, L.tile * 0.1, L.tile * 0.42, '#ffe070', '#4a1280');
      }
      ctx.restore();
      if (fresh) burst(fx, cx, cy, { n: 12, colors: [TIER_COLORS[Math.min(f.tier, 2)], '#fff'], speed: 170, size: 5, kind: 'star', gravity: 0, life: 0.5 });
    }
  }

  // The carved sign: the event's name, and the time left under it.
  function drawSign(ctx) {
    if (!sign || !sign.ok()) return;
    const b = signBox(SIGN_ART, L.cx, L.signY, L.signW);
    signPiece(ctx, 'sign', L.cx, L.signY, L.signW);
    fitText(ctx, v.title, L.cx, b.y + b.h * 0.52, b.h * 0.6, b.w - 10, PAINT.words);
    if (v.endsAt) clockText(ctx, v.endsAt, L.cx, L.signY + L.signH / 2 + 10, 14);
  }

  // Move the ride along; say which way it went.
  function drive(dt) {
    const G = v.game;
    moving = 0;
    if (!started || turn || gridIn >= 0) return;
    if (wait > 0) { wait -= dt; return; }
    const end = endOf(scene), start = startOf(scene);
    const through = (G.grid && G.grid.stage === scene) || scene < G.stage || finished(G); // this road is won
    let target = through ? end : placeOf(G);
    if (!through && backTrip) target = start;
    const prev = shown;
    if (shown < target) shown = Math.min(target, shown + dt * 2.4);
    else if (shown > target) shown = Math.max(target, shown - dt * 7);
    moving = Math.sign(shown - prev);
    if (moving > 0 && Math.floor(shown + 1e-6) !== Math.floor(prev + 1e-6)) {
      const p = rideAt();
      const last = Math.floor(shown + 1e-6) === end;
      burst(fx, p.x, p.y, { n: last ? 46 : 9, colors: ['#ffe070', '#fff', '#ff9ac0'], speed: last ? 380 : 150, size: last ? 6 : 4, kind: 'star', life: last ? 1.1 : 0.7 });
      if (last) { words.push({ text: `${place().to.replace('the ', '')}!`.replace(/^./, (c) => c.toUpperCase()), x: L.cx, y: g.h * 0.42, age: 0, size: 36, color: '#fff', stroke: PAINT.dark, life: 1.5 }); wait = 1; }
    }
    if (Math.abs(shown - target) > 0.01 || moving || wait > 0) return;
    if (through) {
      if (G.grid) { gridIn = 0; return; }           // open the suitcases
      if (scene < G.stage) { turnTo(scene + 1); return; } // on to the next place
    } else if (scene > G.stage) { turnTo(G.stage); return; }
    else if (backTrip) {
      backTrip = false;
      g.toast(G.restart === 'start' ? 'A loss: back to the start of the tour.' : 'A loss: this road starts again.', 2400);
      wait = 0.5;
      return;
    }
    // the trip is over and no suitcases are waiting: moment over
    if (!told) { told = true; g.showDone(); }
  }
  function turnTo(i) {
    turn = { to: i, age: 0, done: false };
    const was = scene; scene = i; loadArt(placeNo()); scene = was;
  }

  g.draw = (ctx, dt, t) => {
    if (turn) {
      turn.age += dt;
      const p = bgs[Math.min(turn.to, PLACES.length - 1)];
      if (!turn.done && turn.age > 0.45 && (p.ok() || turn.age > 4)) {
        turn.done = true;
        turn.age = 0.45;
        scene = turn.to;
        shown = startOf(scene);
        side = 1;
        puffs.length = 0;
        placed = false;
        wait = 0.7;
      }
      if (turn.done && turn.age > 0.95) turn = null;
    }
    drive(dt);
    // the picture follows the ride on short screens
    const here = rideAt();
    const aim = sc.y + here.y - g.h * 0.55;
    if (!placed) { placed = true; sc.to(aim); }
    if (moving) follow = true;
    if (sc.held) follow = false; // (dragged: the player is looking around)
    if (follow) {
      const y = sc.y;
      sc.to(y + (aim - y) * Math.min(1, dt * 3));
      if (!moving && Math.abs(sc.y - y) < 0.05) follow = false;
    }
    sc.step(dt);
    backdrop(ctx);
    stops(ctx, t);
    prize(ctx, t);
    const q = ride(ctx, dt, t);
    if (gridIn < 0) card(ctx);
    if (!started && !asked) {
      asked = true;
      const s = sizeAt(q.k, 'ride') * L.pw;
      g.waitTap(q.x, q.y - s * 0.35, 'Tap to drive!').then(() => { started = true; wait = 0.15; });
    }
    if (v.game.grid && gridIn >= 0) {
      gridIn += dt;
      ctx.globalAlpha = clamp01(gridIn / 0.25);
      ctx.fillStyle = LOOK.veil;
      ctx.fillRect(0, 0, g.w, g.h);
      const k = still ? 1 : 0.6 + 0.4 * ease.outBack(clamp01(gridIn / 0.35));
      ctx.save();
      ctx.translate(g.w / 2, g.h / 2); ctx.scale(k, k); ctx.translate(-g.w / 2, -g.h / 2);
      if (has()) drawGrid(ctx, dt, t);
      ctx.restore();
      ctx.globalAlpha = 1;
    }
    if (turn) { // a soft cream curtain between two places
      ctx.fillStyle = PAINT.cream;
      ctx.globalAlpha = turn.done ? clamp01((0.95 - turn.age) / 0.5) : clamp01(turn.age / 0.4);
      ctx.fillRect(0, 0, g.w, g.h);
      ctx.globalAlpha = 1;
    }
    drawSign(ctx);
    sparks(ctx, fx, dt);
    floaters(ctx, words, dt);
  };
  return g;
}
