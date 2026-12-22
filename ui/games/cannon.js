// THE PIRATE MATINEE: the cannon game's own play screen (rules and physics
// in meta/events/voyage.js). A pirate show, painted (v67): carved sea
// creatures hang on ropes over a stage sea, by day in the odd rounds and by
// night in the even ones (the whale always comes by day). The ship's bow
// sits at the bottom with a big brass
// cannon. The picture fills the whole screen. Drag anywhere to aim (the dashed
// line shows the path to the first bounce), let go to fire: one shot is
// three cannonballs. Balls ricochet off the proscenium, the top and the
// props; every bounce off a prop takes one point. Fire again while balls
// are still flying.
//
// The screen does the flying and reports each volley's hits when its last
// ball has fallen (and any still in the air when the screen is closed).
import { addPicture } from '../eventicons.js';
import {
  openGame, bigText, burst, sparks, floaters, rays,
  ease, clamp01, lerp, TAU, HOUSE,
} from './kit.js';
import { stepBall, launch, aimAt, aimPath } from '../../meta/events/voyage.js';
import { PIRATE_ART as A } from '../../art/pirate.js';

// ---- Pictures (tools/art/pack_pirate.py) -----------------------------------

const LOOK = {
  aim: '#fff6d8', aimEdge: 'rgba(70,20,10,.55)', // the aiming dots and the bounce ring
  smear: 'rgba(60,40,30,.28)',      // the short smear behind a flying ball
  tap: ['#ffd45e', '#ff9ab0'],      // sparks where a ball touches something
  rope: '#c08a4a', ropeEdge: '#6a4018',
  words: '#7a1830',                 // dark crimson words on cream
  cream: '#fff3d6', dark: '#5a1020', // cream words with a dark crimson edge
  barWell: '#d9bf94', barFill: ['#7ee58a', '#1f9a3e'],
  token: ['#d63a50', '#8e1426'], tokenRim: '#ffd873', // the points left on a creature
  side: ['#8e1f33', '#b8354a'],     // plain curtain beside the stage on wide screens
  veil: '255,248,236',              // the light veil behind the big chest (r,g,b)
  chestRays: 'rgba(240,170,60,.42)',
  before: '#8fd6e6',                // shown for a moment until the pictures load
};
// The picture for each kind of creature in the rules, and how much bigger
// than its hit circle it is drawn.
const PIC = { octopus: 'octopus', crab: 'crab', coil: 'puffer', jelly: 'shark', whale: 'whale' };
const GROW = 2.75;
// Where things are in the pictures, as parts of their height.
const BARREL_PIN = 0.47;  // the barrel's side pins: it turns about them
const BOW_PIN = 0.29;     // the gap in the carriage they sit in
const BG_BOW = 0.553;     // where the ship's rail belongs in the background
// At night: this much of a dark blue over the shared pieces.
const NIGHT = 'rgba(20,40,110,.18)';

let art = null; // { sheet, dark, day, night }
function loadArt() {
  if (art || typeof Image === 'undefined') return;
  art = {};
  for (const [k, f] of [['sheet', 'pirate'], ['day', 'pirate-day'], ['night', 'pirate-night']]) {
    art[k] = new Image();
    art[k].src = new URL(`../../art/${f}.webp`, import.meta.url).href;
  }
}
const ready = (img) => !!img && img.complete && img.naturalWidth > 0;
const painted = () => !!art && ready(art.sheet) && ready(art.day) && ready(art.night);
// The pieces once more, tinted for the night.
function darkSheet() {
  if (art.dark) return art.dark;
  const c = document.createElement('canvas');
  c.width = art.sheet.naturalWidth;
  c.height = art.sheet.naturalHeight;
  const x = c.getContext('2d');
  x.drawImage(art.sheet, 0, 0);
  x.globalCompositeOperation = 'source-atop';
  x.fillStyle = NIGHT;
  x.fillRect(0, 0, c.width, c.height);
  art.dark = c;
  return c;
}
// One piece, its top left at (x, y), w by h. `night` 0..1 fades to the tinted one.
function piece(ctx, name, x, y, w, h, night = 0) {
  const b = A[name];
  if (!ready(art && art.sheet)) return;
  ctx.drawImage(art.sheet, b[0], b[1], b[2], b[3], x, y, w, h);
  if (night > 0) {
    const a = ctx.globalAlpha;
    ctx.globalAlpha = a * night;
    ctx.drawImage(darkSheet(), b[0], b[1], b[2], b[3], x, y, w, h);
    ctx.globalAlpha = a;
  }
}
// The painted sign, w wide, its middle at (cx, cy). Returns the cream part.
const SIGN = { l: 0.165, r: 0.835, t: 0.245, b: 0.75 };
function sign(ctx, cx, cy, w) {
  const h = (w * A.sign[3]) / A.sign[2];
  const x = cx - w / 2;
  const y = cy - h / 2;
  piece(ctx, 'sign', x, y, w, h);
  return { x: x + w * SIGN.l, y: y + h * SIGN.t, w: w * (SIGN.r - SIGN.l), h: h * (SIGN.b - SIGN.t), top: y, bottom: y + h };
}
// Words that shrink to fit `max` wide.
function fitText(ctx, text, x, y, size, max, color, edge = 'rgba(0,0,0,0)', align = 'center') {
  ctx.save();
  ctx.font = `${size}px Signika, system-ui, sans-serif`;
  const w = ctx.measureText(text).width;
  ctx.restore();
  bigText(ctx, text, x, y, w > max ? (size * max) / w : size, color, edge, align);
}

function paintBallChip(c, cx, cy, s) {
  const go = () => piece(c, 'ball', cx - s * 0.42, cy - s * 0.42, s * 0.84, s * 0.84);
  if (ready(art && art.sheet)) go();
  else if (art && art.sheet) art.sheet.addEventListener('load', go, { once: true });
}

// ---- The screen ------------------------------------------------------------

// api: { view(), act(action), play(), changed() }
export function openCannon(api) {
  loadArt();
  let v = api.view();
  if (!v || !v.game) return null;
  let G = v.game;
  let P = { field: G.field, physics: G.physics };

  const volleys = []; // { id, hits: [], left, t, angle, live }
  const balls = []; // { x, y, vx, vy, age, hits, vol }
  const fx = [];
  const words = [];
  let crit = []; // the screen's copy of the creatures (hp falls as balls hit)
  let aim = 0; // radians from straight up
  let aiming = false;
  let path = null;
  let pathKey = '';
  let recoil = 0;
  let windup = 0;
  let acc = 0; // physics time not yet stepped
  let phase = 'play'; // 'play' | 'clearing' | 'celebrate'
  let pending = null; // the rules' answer that finished the round
  let banner = null; // { text, sub, age }
  let chestAnim = -1;
  let signWobble = 0;
  let night = 0; // 0 = day, 1 = night (fades between rounds)
  let shots = G.shots;

  const g = openGame({ title: v.title, top: HOUSE.pageTop, bottom: HOUSE.pageBottom, onClose: flushAll });
  g.root.classList.add('mg-painted'); // the picture fills the screen (ui/games/games.css)

  const L = {};
  // Places on the screen. The stage is a column in the middle: the sign on
  // top, the play field under it (100 by 150 field units, L.s px each), the
  // cannon's pins at the field's cannonY, the button over the ship's deck.
  function layout() {
    const F = G.field;
    const root = g.root.getBoundingClientRect();
    const head = g.head.getBoundingClientRect();
    const seq = g.root.querySelector('.mg-seq');
    const foot = g.foot.getBoundingClientRect();
    L.w = Math.min(g.w, g.h * 0.72); // the stage's width
    L.x = (g.w - L.w) / 2;
    const signW = Math.min(L.w - 2 * 58, 330); // room for Back and the shots
    L.signW = signW;
    L.signH = (signW * A.sign[3]) / A.sign[2];
    L.signY = head.top - root.top + Math.max(6, (head.height - L.signH) / 2) + L.signH / 2;
    const top = Math.max(L.signY + L.signH / 2 - 4, seq ? seq.getBoundingClientRect().bottom - root.top : 0);
    const pin = foot.top - root.top - 34;
    L.s = Math.min((L.w - 8) / F.w, (pin - top) / F.cannonY);
    L.fw = F.w * L.s;
    L.fh = F.h * L.s;
    L.ox = (g.w - L.fw) / 2;
    L.oy = pin - F.cannonY * L.s;
    // the pictures behind: as wide as the stage, the bow's rail in its place
    const bowH = (L.w * A.bow[3]) / A.bow[2];
    L.bowY = pin - BOW_PIN * bowH;
    L.bowH = bowH;
    const ratio = 1664 / 768;
    const need = Math.max(L.bowY / BG_BOW, (g.h - L.bowY) / (1 - BG_BOW)) / ratio; // cover top and bottom
    L.bgW = Math.max(L.w, Math.min(need, L.w * 1.12));
    L.bgH = Math.max(L.bgW * ratio, g.h);
    L.bgY = Math.min(0, Math.max(g.h - L.bgH, L.bowY - BG_BOW * L.bgH));
  }
  g.onResize = layout;
  layout();
  const X = (x) => L.ox + x * L.s;
  const Y = (y) => L.oy + y * L.s;

  function fromView(drop) {
    v = api.view();
    if (!v || !v.game) { g.close(); return; }
    G = v.game;
    P = { field: G.field, physics: G.physics };
    shots = G.shots;
    crit = G.creatures.map((c, i) => ({ ...c, flash: 0, pop: c.hp > 0 ? -1 : 9, bob: i * 1.7, drop: drop ? -0.08 * i : 1 }));
    pathKey = '';
    layout();
    g.chip(String(shots), paintBallChip);
    noteText();
    layout();
  }
  function noteText() {
    const per = G.shotsPerWin;
    if (G.over) g.note('The show is over. Bravo!');
    else if (shots > 0) g.note('Drag to aim, let go to fire!');
    else g.note(`Win a level for ${per[0]} to ${per[per.length - 1]} more shots.`);
  }
  // Odd rounds by day, even rounds by night, but the whale always by day.
  function nightNow() { return G.round % 2 && !crit.some((c) => c.kind === 'whale') ? 1 : 0; }
  function roundWords() {
    if (crit.some((c) => c.kind === 'whale')) return 'The whale takes the stage!';
    const next = G.chestRounds.find((n) => n >= G.round + 1);
    if (next === G.round + 1) return 'Win a treasure chest!';
    if (next) return next - G.round - 1 === 1 ? 'One more round to a chest' : `${next - G.round - 1} more rounds to a chest`;
    return 'Sink them all!';
  }
  g.buttons([{ text: 'Play a level', cls: 'primary', onClick: () => { g.close(); api.play(); } }]);
  fromView(true);
  night = nightNow(); // no fade when it opens
  if (!G.over) banner = { text: `Round ${G.round + 1}`, sub: roundWords(), age: 0 };

  // ---- aiming and firing ----
  const toField = (x, y) => [(x - L.ox) / L.s, (y - L.oy) / L.s];
  const canFire = () => phase === 'play' && !G.over && crit.some((c) => c.hp > 0);
  g.onDrag = {
    start(x, y) {
      if (!canFire()) return;
      aiming = true;
      aim = aimAt(P, ...toField(x, y));
    },
    move(x, y) { if (aiming) aim = aimAt(P, ...toField(x, y)); },
    end(x, y) {
      if (!aiming) return;
      aiming = false;
      aim = aimAt(P, ...toField(x, y));
      fire();
    },
    cancel() { aiming = false; },
  };

  function fire() {
    if (!canFire()) return;
    if (shots < 1) {
      g.toast('No shots left. Win levels to load the cannon.');
      signWobble = 0.6;
      return;
    }
    const out = api.act({ fire: true });
    if (!out || !out.ok) { if (!volleys.length) fromView(false); return; }
    shots = out.shots;
    g.chip(String(shots), paintBallChip);
    noteText();
    // a short wind-up before the first ball
    windup = 0.14;
    volleys.push({ id: out.volley, hits: [], left: G.physics.ballsPerShot, t: -0.14, angle: aim, live: 0 });
  }

  // A volley's last ball has fallen: tell the rules.
  function report(vol) {
    const i = volleys.indexOf(vol);
    if (i >= 0) volleys.splice(i, 1);
    const out = api.act({ volley: vol.id, hits: vol.hits });
    if (vol.hits.length >= 8 && phase !== 'celebrate') {
      words.push({ text: `${vol.hits.length} hits!`, x: g.w / 2, y: Y(G.field.bottom) + 10, age: 0, size: 30, color: '#fff3a0' });
    }
    if (out && out.roundDone) pending = out;
    api.changed();
  }

  // Leaving with balls still in the air: count what they hit so far.
  function flushAll() {
    for (const vol of volleys.slice()) report(vol);
    balls.length = 0;
    api.changed();
  }

  function onHit(i, b) {
    const c = crit[i];
    c.flash = 1;
    const x = X(b.x);
    const y = Y(b.y);
    if (fx.length < 500) burst(fx, x, y, { n: 5, colors: LOOK.tap, speed: 140, size: 3, gravity: 0, life: 0.28 });
    if (c.hp === 0) pop(c);
    if (phase === 'play' && crit.every((k) => k.hp <= 0)) phase = 'clearing';
  }

  function pop(c) {
    c.pop = 0;
    const x = X(c.x);
    const y = Y(c.y);
    const R = c.r * L.s;
    burst(fx, x, y, { n: 26, colors: ['#bfefff', '#5ac8ff', '#ffffff', '#2a8ad8'], speed: 300, size: R * 0.14, gravity: 700, life: 1 });
    burst(fx, x, y, { n: 22, colors: ['#ff4f7a', '#ffe070', '#5aff9a', '#a64bff', '#ff9a3a'], speed: 260, size: R * 0.13, gravity: 300, life: 1.3, kind: 'chip' });
    burst(fx, x, y, { n: 10, colors: ['#fff3a0'], speed: 160, size: 6, gravity: 0, life: 0.6, kind: 'star' });
    words.push({ text: c.kind === 'whale' ? 'WHALE DOWN!' : 'POP!', x, y: y - R * 0.3, age: 0, size: c.kind === 'whale' ? 34 : 26 });
  }

  // The round is over: banner, chest, prize, then the next wave flies in.
  async function celebrate(out) {
    phase = 'celebrate';
    const n = out.round + 1;
    banner = { text: out.allDone ? 'Final curtain!' : `Round ${n} cleared!`, sub: out.chest ? 'A treasure chest!' : '', age: 0 };
    burst(fx, g.w / 2, g.h * 0.35, { n: 40, colors: ['#ffe070', '#fff', '#ff7ab0', '#7ad8ff'], speed: 380, size: 6, kind: 'star', life: 1.4 });
    await wait(1100);
    if (out.chest || out.allDone) {
      chestAnim = 0;
      await wait(1500);
      await g.prize(out.reward, out.allDone ? 'The grand prize!' : `Round ${n} chest!`, out.allDone ? 'All twelve rounds sunk. Take a bow.' : 'Three more rounds to the next chest.');
      chestAnim = -1;
    }
    if (out.allDone) { api.changed(); g.close(); return; }
    fromView(true);
    banner = { text: `Round ${G.round + 1}`, sub: roundWords(), age: 0 };
    pending = null;
    phase = 'play';
    api.changed();
  }
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  // ---- the physics, in fixed small steps ----
  function physics(dt) {
    const Ph = G.physics;
    acc = Math.min(acc + dt, 0.05);
    while (acc >= Ph.step) {
      acc -= Ph.step;
      for (const vol of volleys) {
        if (vol.left <= 0) continue;
        vol.t += Ph.step;
        const due = Ph.ballsPerShot - vol.left;
        if (vol.t >= due * Ph.gap) {
          const b = launch(P, vol.angle);
          b.vol = vol;
          balls.push(b);
          vol.left--;
          vol.live++;
          recoil = 1;
          const mx = X(G.field.w / 2 + Math.sin(vol.angle) * (G.field.muzzle + 1));
          const my = Y(G.field.cannonY - Math.cos(vol.angle) * (G.field.muzzle + 1));
          if (fx.length < 500) {
            burst(fx, mx, my, { n: 8, colors: ['#fff3a0', '#ffb21a', '#ff6a2a'], speed: 180, size: 4, gravity: 0, life: 0.25 });
            burst(fx, mx, my, { n: 4, colors: ['rgba(220,220,240,.7)', 'rgba(170,170,200,.6)'], speed: 50, size: 9, gravity: -60, life: 0.8 });
          }
        }
      }
      for (let i = balls.length - 1; i >= 0; i--) {
        const b = balls[i];
        const h = stepBall(b, crit, P, Ph.step);
        if (h >= 0) { b.vol.hits.push(h); onHit(h, b); }
        else if (h === -4) {
          balls.splice(i, 1);
          b.vol.live--;
          if (b.vol.left <= 0 && b.vol.live <= 0) report(b.vol);
        }
      }
    }
    // Everything has landed after the last prop went: the round is done.
    if (phase === 'clearing' && volleys.length === 0) {
      if (pending) celebrate(pending);
      else { phase = 'play'; fromView(false); } // out of step with the rules: start again from them
    }
  }

  // ---- drawing ----
  function stage(ctx) {
    if (!painted()) {
      ctx.fillStyle = LOOK.before;
      ctx.fillRect(0, 0, g.w, g.h);
      return;
    }
    if (L.x > 1) { // a tablet or a computer: plain curtain at both sides
      ctx.fillStyle = LOOK.side[0];
      ctx.fillRect(0, 0, g.w, g.h);
      ctx.fillStyle = LOOK.side[1];
      for (let x = 8; x < g.w; x += 34) ctx.fillRect(x, 0, 12, g.h);
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(L.x, 0, L.w, g.h);
    ctx.clip();
    const x = g.w / 2 - L.bgW / 2;
    if (night < 1) ctx.drawImage(art.day, x, L.bgY, L.bgW, L.bgH);
    if (night > 0) {
      ctx.globalAlpha = night;
      ctx.drawImage(art.night, x, L.bgY, L.bgW, L.bgH);
      ctx.globalAlpha = 1;
    }
    piece(ctx, 'bow', L.x, L.bowY, L.w, L.bowH, night);
    ctx.restore();
  }

  // Where a creature is this moment, then its rope: every rope is drawn before
  // any creature, so that none crosses a face.
  function prop(ctx, c, t, dt) {
    c.at = null;
    if (c.pop > 1) return;
    const R = c.r * L.s;
    let x = X(c.x);
    let y = Y(c.y) + Math.sin(t * 1.6 + c.bob) * 0.7 * L.s;
    let sc = 1;
    let rot = Math.sin(t * 1.1 + c.bob) * 0.04;
    let alpha = 1;
    if (c.drop < 1) {
      c.drop = Math.min(1, c.drop + dt * 1.8);
      const k = ease.outBack(clamp01(c.drop));
      y = lerp(L.oy - R - 30, y, k);
    }
    if (c.pop >= 0) {
      // popped: a squash, then it is yanked up into the flies, spinning
      c.pop += dt * 1.6;
      const k = c.pop;
      if (k < 0.15) sc = 1 + k * 2;
      else { sc = 1.3 - (k - 0.15); y -= ease.in((k - 0.15) / 0.85) * (y - L.oy + R * 2); rot += k * 6; alpha = 1 - k * 0.6; }
    }
    if (c.flash > 0) {
      c.flash = Math.max(0, c.flash - dt * 5);
      sc *= 1 + 0.12 * c.flash;
      rot += Math.sin(c.flash * 20) * 0.08 * c.flash;
    }
    c.at = { x, y, sc, rot, alpha };
    for (const [col, lw] of [[LOOK.ropeEdge, 3.4], [LOOK.rope, 2]]) {
      ctx.strokeStyle = col;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, y - R * 0.5);
      ctx.stroke();
    }
  }
  function creature(ctx, c, token) {
    if (!c.at) return;
    const { x, y, sc, rot, alpha } = c.at;
    const R = c.r * L.s;
    const name = PIC[c.kind] || 'octopus';
    const b = A[name];
    const k = (R * GROW) / Math.sqrt(b[2] * b[3]);
    const w = b[2] * k;
    const h = b[3] * k;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(sc, sc);
    if (!token) piece(ctx, name, -w / 2, -h / 2, w, h, night);
    if (c.flash > 0 && !token) { // struck: it lights up for a moment
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha * c.flash * 0.55;
      piece(ctx, name, -w / 2, -h / 2, w, h);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = alpha;
    }
    // the points left, on a red and gold token
    if (token && c.pop < 0) {
      const big = c.kind === 'whale';
      const br = Math.max(11, R * (big ? 0.27 : 0.4));
      const by = big ? R * 0.78 : R * 1.12;
      ctx.fillStyle = 'rgba(40,10,10,.35)';
      ctx.beginPath();
      ctx.arc(0, by + 2.5, br + 1.5, 0, TAU);
      ctx.fill();
      ctx.fillStyle = LOOK.tokenRim;
      ctx.beginPath();
      ctx.arc(0, by, br + 1.5, 0, TAU);
      ctx.fill();
      const tg = ctx.createLinearGradient(0, by - br, 0, by + br);
      tg.addColorStop(0, LOOK.token[0]);
      tg.addColorStop(1, LOOK.token[1]);
      ctx.fillStyle = tg;
      ctx.beginPath();
      ctx.arc(0, by, br - 1, 0, TAU);
      ctx.fill();
      bigText(ctx, String(c.hp), 0, by + 1, br * (c.hp >= 10 ? 1.2 : 1.45), LOOK.cream, LOOK.dark);
    }
    ctx.restore();
  }

  function aimLine(ctx, t) {
    if (!canFire() || shots < 1) return;
    const key = aim.toFixed(4) + '|' + crit.map((c) => (c.hp > 0 ? 1 : 0)).join('');
    if (key !== pathKey) { pathKey = key; path = aimPath(P, crit, aim); }
    if (!path) return;
    const pts = path.points;
    ctx.save();
    ctx.globalAlpha = aiming ? 1 : 0.6;
    ctx.fillStyle = LOOK.aim;
    ctx.strokeStyle = LOOK.aimEdge;
    ctx.lineWidth = 1.5;
    // dots every few units, marching outward
    let carry = (t * 30) % 5;
    let lastX = pts[0][0];
    let lastY = pts[0][1];
    for (let i = 1; i < pts.length; i++) {
      const [x, y] = pts[i];
      const seg = Math.hypot(x - lastX, y - lastY);
      let d = 5 - carry;
      while (d <= seg) {
        const k = d / seg;
        const px = lerp(lastX, x, k);
        const py = lerp(lastY, y, k);
        const tail = i > path.after && path.bounce ? 1 - (i - path.after) / (pts.length - path.after) : 1;
        ctx.globalAlpha = (aiming ? 1 : 0.6) * tail;
        ctx.beginPath();
        ctx.arc(X(px), Y(py), Math.max(2.2, 0.8 * L.s), 0, TAU);
        ctx.fill();
        ctx.stroke();
        d += 5;
      }
      carry = seg - (d - 5);
      lastX = x;
      lastY = y;
    }
    if (path.bounce) {
      ctx.globalAlpha = aiming ? 1 : 0.5;
      ctx.strokeStyle = LOOK.aim;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(X(path.bounce[0]), Y(path.bounce[1]), (2.4 + Math.sin(t * 8) * 0.5) * L.s, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  }

  // The big brass barrel, turning on its pins. (The bow is part of stage().)
  function cannon(ctx, dt) {
    const F = G.field;
    const s = L.s;
    if (windup > 0) windup = Math.max(0, windup - dt);
    recoil = Math.max(0, recoil - dt * 6);
    const back = recoil * 3 * s + (windup > 0 ? (1 - windup / 0.14) * 1.6 * s : 0);
    const squash = windup > 0 ? 1 + 0.06 * (1 - windup / 0.14) : 1 + recoil * 0.05;
    const h = (F.muzzle * s) / BARREL_PIN;
    const w = (h * A.barrel[2]) / A.barrel[3];
    ctx.save();
    ctx.translate(X(F.w / 2), Y(F.cannonY));
    ctx.rotate(aim);
    ctx.translate(0, back);
    ctx.scale(squash, 1 / squash);
    piece(ctx, 'barrel', -w / 2, -h * BARREL_PIN, w, h, night);
    ctx.restore();
  }

  // The painted sign: the show's name over the bar of what is left to sink.
  function hud(ctx) {
    const c = sign(ctx, g.w / 2, L.signY, L.signW);
    const mid = c.x + c.w / 2;
    fitText(ctx, v.title, mid, c.y + c.h * 0.31, c.h * 0.42, c.w - 16, LOOK.words);
    const left = crit.reduce((a, k) => a + Math.max(0, k.hp), 0);
    const total = Math.max(1, G.total);
    const chestNow = G.chestRounds.includes(G.round + 1) && !G.over;
    const bh = c.h * 0.36;
    const bx = c.x;
    const bw = c.w - (chestNow ? bh * 0.9 : 0);
    const by = c.y + c.h * 0.56;
    ctx.fillStyle = LOOK.barWell;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, bh / 2);
    ctx.fill();
    const k = clamp01(1 - left / total);
    if (k > 0) {
      const pg = ctx.createLinearGradient(0, by, 0, by + bh);
      pg.addColorStop(0, LOOK.barFill[0]);
      pg.addColorStop(1, LOOK.barFill[1]);
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.roundRect(bx + 1.5, by + 1.5, Math.max(bh - 3, (bw - 3) * k), bh - 3, (bh - 3) / 2);
      ctx.fill();
    }
    fitText(ctx, `Round ${Math.min(G.round + 1, G.rounds)} · ${left} left`, bx + bw / 2, by + bh / 2 + 0.5, bh * 0.88, bw - 14, LOOK.cream, LOOK.dark);
    if (chestNow) { // this round pays a chest: it sits at the end of the bar
      const w = bh * 2.1;
      const h = (w * A.chest[3]) / A.chest[2];
      piece(ctx, 'chest', bx + bw - w * 0.38, by + bh * 0.62 - h * 0.5, w, h);
    }
  }

  function outOfShots(ctx, dt) {
    if (shots > 0 || volleys.length || phase !== 'play' || G.over || banner) return;
    signWobble = Math.max(0, signWobble - dt);
    const y = Y(G.field.bottom * 0.62);
    ctx.save();
    ctx.translate(g.w / 2, y);
    ctx.rotate(Math.sin(signWobble * 30) * 0.06 * signWobble);
    const c = sign(ctx, 0, 0, Math.min(330, L.w - 24));
    fitText(ctx, 'Out of shots!', 0, c.y + c.h * 0.34, c.h * 0.5, c.w - 16, LOOK.words);
    fitText(ctx, 'Win levels to load the cannon', 0, c.y + c.h * 0.76, c.h * 0.3, c.w - 16, LOOK.words);
    ctx.restore();
  }

  g.draw = (ctx, dt, t) => {
    physics(dt);
    const want = nightNow();
    if (night !== want) night = want > night ? Math.min(1, night + dt / 1.4) : Math.max(0, night - dt / 1.4);
    stage(ctx);
    if (!painted()) return;
    for (const c of crit) prop(ctx, c, t, dt);
    for (const c of crit) creature(ctx, c, false);
    aimLine(ctx, t);
    for (const c of crit) creature(ctx, c, true); // the numbers, on top of every creature
    // balls, with a short smear behind them
    const br = G.physics.radius * L.s;
    for (const b of balls) {
      const x = X(b.x);
      const y = Y(b.y);
      ctx.strokeStyle = LOOK.smear;
      ctx.lineWidth = br * 1.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x - b.vx * 0.025 * L.s, y - b.vy * 0.025 * L.s);
      ctx.lineTo(x, y);
      ctx.stroke();
      piece(ctx, 'ball', x - br * 1.15, y - br * 1.15, br * 2.3, br * 2.3, night);
    }
    cannon(ctx, dt);
    sparks(ctx, fx, dt);
    floaters(ctx, words, dt);
    outOfShots(ctx, dt);
    hud(ctx);

    if (banner) {
      banner.age += dt;
      const a = banner.age;
      if (a > 2) banner = null;
      else {
        const k = ease.outBack(clamp01(a / 0.35));
        const fade = a > 1.7 ? 1 - (a - 1.7) / 0.3 : 1;
        ctx.globalAlpha = fade;
        const cy = Y(G.field.bottom * 0.45);
        ctx.save();
        ctx.translate(g.w / 2, cy);
        ctx.scale(k, k);
        const c = sign(ctx, 0, 0, Math.min(340, L.w - 20));
        fitText(ctx, banner.text, 0, c.y + c.h * (banner.sub ? 0.34 : 0.52), c.h * 0.52, c.w - 16, LOOK.words);
        if (banner.sub) fitText(ctx, banner.sub, 0, c.y + c.h * 0.77, c.h * 0.31, c.w - 16, LOOK.words);
        ctx.restore();
        ctx.globalAlpha = 1;
      }
    }

    if (chestAnim >= 0) {
      chestAnim += dt;
      ctx.fillStyle = `rgba(${LOOK.veil},${Math.min(0.75, chestAnim * 1.25)})`; // a light veil, not a dark one
      ctx.fillRect(0, 0, g.w, g.h);
      const cx = g.w / 2;
      const cy = g.h * 0.48;
      const k = ease.outBack(clamp01(chestAnim / 0.4));
      // anticipation: the chest rattles before it bursts open
      const shake = chestAnim > 0.4 && chestAnim < 1.0 ? Math.sin(chestAnim * 60) * 4 * (chestAnim - 0.4) : 0;
      const open = clamp01((chestAnim - 1.0) / 0.3);
      if (open > 0) rays(ctx, cx, cy, 230, t, LOOK.chestRays, 16);
      const cw = 210 * k * (1 + 0.12 * open);
      const ch = (cw * A.chest[3]) / A.chest[2];
      piece(ctx, 'chest', cx + shake - cw / 2, cy - ch / 2, cw, ch);
      if (open > 0 && !g._burst) {
        g._burst = true;
        burst(fx, cx, cy - 40, { n: 60, colors: ['#ffe070', '#fff', '#ff7ab0', '#7ad8ff', '#5aff9a'], speed: 460, size: 7, kind: 'star', life: 1.5 });
        for (let i = 0; i < 8; i++) {
          words.push({ text: '●', x: cx + (Math.random() - 0.5) * 120, y: cy - 30, age: 0, size: 18, color: '#ffc21a', life: 1 });
        }
      }
    } else g._burst = false;
  };
  return g;
}

// A small drawn cannonball, for the badge.
function ball(ctx, x, y, r) {
  const b = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  b.addColorStop(0, '#9aa0b4');
  b.addColorStop(0.4, '#3a3d4c');
  b.addColorStop(1, '#14151c');
  ctx.fillStyle = b;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

// ---- The badge on Home ----
addPicture('cannon', {
  types: ['voyage'],
  colors: ['#2a7ac0', '#0a2a5a'],
  badge: ['#dff2ff', '#5aa0d8'],
  paint(ctx) {
    // a wave, a cannon pointing up-right, a ball in flight
    ctx.fillStyle = '#3aa8d8';
    ctx.beginPath();
    ctx.moveTo(10, 90);
    ctx.lineTo(10, 74);
    for (let x = 10; x < 90; x += 20) ctx.quadraticCurveTo(x + 10, 62, x + 20, 74);
    ctx.lineTo(90, 90);
    ctx.closePath();
    ctx.fill();
    ctx.save();
    ctx.translate(40, 70);
    ctx.rotate(0.6);
    ctx.fillStyle = '#2a2c3a';
    ctx.strokeStyle = '#05060a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-11, 0);
    ctx.lineTo(-8, -40);
    ctx.lineTo(8, -40);
    ctx.lineTo(11, 0);
    ctx.arc(0, 0, 11, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffc21a';
    ctx.fillRect(-10, -42, 20, 6);
    ctx.restore();
    ball(ctx, 76, 22, 9);
    ctx.fillStyle = '#fff3a0';
    for (const [x, y] of [[64, 34], [58, 42]]) { ctx.beginPath(); ctx.arc(x, y, 3, 0, TAU); ctx.fill(); }
  },
});
