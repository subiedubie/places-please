// SAVE THE VIOLINIST: the rescue episode's own screen (rules in
// meta/rescue.js, numbers and words in config/rescue.js).
//
// A painted stage is drawn on top: a violinist (the cast in config/rescue.js
// take turns) and the danger creeping closer (the water rising, the curtain
// burning, the sandbag
// rig fraying, a trapdoor opening). Underneath is a small board played with
// the real engine (engine/game.js) and drawn with the real board drawing
// (ui/render.js) and animations (ui/anim.js), so matches, power-ups and chain
// reactions work exactly as on a level.
//
//   maybeOfferRescue({ getSave, persist, onChange })
//       call after a level is won; opens the episode a moment later if one
//       is due (meta/rescue.js rescueDue). Returns true if one is coming.
//   openRescue({ getSave, persist, onChange })
//       opens the episode now.
//   getSave()  the save object (save.rescue and save.coins are changed in it)
//   persist()  writes the save to storage
//   onChange() optional: called after coins were paid (to redraw Home)
//
// Nothing here costs a life or coins. Closing it (Back or Skip) is free.
import { theme } from '../../config/theme.js';
import { RESCUE } from '../../config/rescue.js';
import {
  rescueDue, episodeFor, episodeAt, sceneOf, rescueLevel, startRun, afterMove, tick, left, ropesLeft,
  markOffered, recordResult, castOf,
} from '../../meta/rescue.js';
import { newGame, actSteps } from '../../engine/game.js';
import { cloneBoard, get } from '../../engine/board.js';
import { drawBoard, drawPiece } from '../render.js';
import { playEvents, playSwap } from '../anim.js';
import { gestureToAction, EARLY_COMMIT } from '../input.js';
import { fx } from '../fx.js';
import { loadRescueArt, rescueArtReady, drawViolinist, drawProp, drawStage, drawArch, paintedLayout, drawCurtainFire, emberSpot } from './rescueart.js';
import { PAINT, loadPics, pieces, signBox, fitText } from './painted.js';
import { BALLOON_ART as SIGN_ART } from '../../art/balloon.js';
import {
  openGame, panel, bigText, ribbon, coin, burst, sparks, floaters, rays, backdrop, rr, ease, clamp01, lerp, TAU, GAME_FONT,
} from './kit.js';

// ---- Settings for the look (the rules' numbers are in config/rescue.js) ----
const MAX_CELL = 52;        // board cells never bigger than this
const MIN_SCENE = [92, 145]; // the stage under the sign keeps this much height, on short and tall screens
const MAX_BITS = 140;       // most sparks / drops / confetti at once (phones)
const MAX_FLYERS = 18;      // most gems flying to the bucket at once
const SWAP_MS = 80;
// v58: the light look (as the level screen): change the colors here.
const LOOK = {
  pageTop: '#fbf4ea', pageBottom: '#f3ddd3',
  ivory: ['#fffdf8', '#fffaf2'], gold: '#d7a944', goldDark: '#ad7f2a', cream: '#f1e2c8',
  rose: '#9e3c55', brown: '#8a6a40',
  meter: [['#8fe07a', '#2f9e45'], ['#ffd76a', '#f09a1c'], ['#ff8a7a', '#d8203a']], // the danger on the sign: low, middling, high
  water: ['rgba(90,215,235,.78)', 'rgba(20,130,200,.90)'], waterFar: ['rgba(150,235,245,.62)', 'rgba(40,160,215,.72)'],
};

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
// The board drawn with a see-through background, so the stage shows round it.
const boardTheme = { ...theme, ui: { ...theme.ui, background: 'rgba(0,0,0,0)' } };

// ---- Offering it ----

let offerTimer = 0;
export function maybeOfferRescue(api, cfg = RESCUE) {
  if (!rescueDue(api.getSave(), cfg)) return false;
  clearTimeout(offerTimer);
  let waited = 0;
  // Open once Home is showing with nothing else on top of it.
  const tryOpen = () => {
    const home = document.getElementById('screen-home');
    const busy = document.querySelector('.mg, .ev-back:not([hidden]), .overlay:not([hidden]), .help-card:not([hidden])');
    if (home && !home.hidden && !busy) { openRescue(api, cfg); return; }
    waited += 1000;
    if (waited < 120000 && rescueDue(api.getSave(), cfg)) offerTimer = setTimeout(tryOpen, 1000);
  };
  offerTimer = setTimeout(tryOpen, cfg.offerDelayMs || 0);
  return true;
}

// ---- The screen ----

// The painted sign is the one on the other games' sheets.
let signs = null;
let piece = () => {};
function loadSign() {
  if (signs || typeof Image === 'undefined') return;
  signs = loadPics({ sheet: 'balloon' });
  piece = pieces(signs, SIGN_ART);
}

export function openRescue(api, cfg = RESCUE) {
  loadSign();
  const save0 = api.getSave();
  const T = cfg.text;
  // Mark it offered straight away: skipping it now means it is gone.
  save0.rescue = markOffered(save0.rescue, save0);
  api.persist();

  let ep = episodeFor(save0, cfg);
  const scene = sceneOf(ep, cfg);
  const goal = scene.goal;
  loadRescueArt(castOf(ep, cfg), ep.sceneId);
  const g = openGame({ title: T.title, top: LOOK.pageTop, bottom: LOOK.pageBottom, onClose: () => restoreFx() });
  g.root.classList.add('mg-painted', 'mg-pale'); // the picture fills the screen (ui/games/games.css)

  // ---- State ----
  let game = null;          // the engine's game
  let run = null;           // meta/rescue.js run
  let view = { board: null, overlay: null }; // what the board shows right now
  let busy = false;         // a move is being played
  let phase = 'intro';      // 'intro' | 'play' | 'won' | 'lost'
  let phaseAge = 0;         // seconds in this phase
  let shownHave = 0;        // the bucket count as shown (gems arrive one by one)
  let liveDanger = null;    // the danger shown during a move (null = run.danger)
  let shownDanger = 0;      // eased toward the real danger each frame
  let pressed = null;
  let paid = 0;             // coins paid for this win
  let lastRopes = scene.ropes || 0;
  let bubbleAt = 0;         // when the "Help me!" bubble last showed
  const bits = [];          // sparks, drops, confetti, smoke (kit.sparks)
  const smoke = [];         // soft puffs: { x, y, r, age, life, vx, vy }
  const flyers = [];        // gems flying up to the bucket
  const words = [];         // kit.floaters
  const roses = [];         // thrown flowers: { x0, y0, x1, y1, age, delay, spin }
  let L = null;             // layout

  function newTry(tryNo) {
    ep = episodeAt(ep.index, cfg, tryNo);
    game = newGame(rescueLevel(ep, cfg), ep.seed);
    run = startRun(ep, cfg);
    view = { board: cloneBoard(game.board), overlay: null };
    shownHave = 0;
    liveDanger = null;
    shownDanger = 0;
    lastRopes = scene.ropes || 0;
    flyers.length = 0;
    roses.length = 0;
    smoke.length = 0;
  }
  newTry(0);

  // ---- The engine's animations announce gems popping (ui/fx.js). While this
  // screen is open, they come here instead of the level screen. ----
  const saved = { ...fx };
  for (const k of Object.keys(fx)) fx[k] = null;
  fx.collect = (x, y, cell) => {
    if (!cell || cell.t !== 'piece' || phase !== 'play') return;
    if (goal.color !== undefined && cell.color !== goal.color) return;
    if (!L || flyers.length >= MAX_FLYERS) { bumpHave(); return; }
    const c = L.layout.cell;
    flyers.push({ x0: L.layout.originX + (x + 0.5) * c, y0: L.layout.originY + (y + 0.5) * c, color: cell.color, age: 0, delay: Math.random() * 0.12 });
  };
  fx.burst = (x, y, cell) => {
    if (!L || bits.length > MAX_BITS || !cell || cell.t !== 'piece') return;
    const c = L.layout.cell;
    const tint = (theme.pieces[cell.color] || {}).color || '#fff';
    burst(bits, L.layout.originX + (x + 0.5) * c, L.layout.originY + (y + 0.5) * c, { n: reduced() ? 2 : 5, colors: [tint, '#ffffff'], speed: 150, size: 3.2, life: 0.45, kind: 'chip' });
  };
  function restoreFx() {
    clearTimeout(offerTimer);
    Object.assign(fx, saved);
  }
  function bumpHave() {
    const before = shownHave;
    shownHave = Math.min(run.need, shownHave + 1);
    if (shownHave > before && liveDanger !== null) liveDanger = Math.max(0, liveDanger - scene.pushBack);
  }

  // ---- Layout ----
  function lay() {
    const root = g.root.getBoundingClientRect();
    const head = g.head.getBoundingClientRect();
    const foot = g.foot.getBoundingClientRect();
    const W = g.w, H = foot.top - root.top - 2; // the board ends above the words and buttons
    const signW = Math.min(W - 116, H < 480 ? 220 : 330);
    const signH = (signW * SIGN_ART.sign[3]) / SIGN_ART.sign[2];
    const signY = head.top - root.top + Math.max(6, (head.height - signH) / 2) + signH / 2;
    const clear = signY + signH / 2; // the violinist has the space under the sign
    const { cols, rows } = game.board;
    const cell = Math.max(20, Math.min(MAX_CELL, Math.floor((W - 16) / cols), Math.floor((H - clear - Math.max(MIN_SCENE[0], Math.min(MIN_SCENE[1], H * 0.2)) - 60) / rows)));
    const bw = cell * cols, bh = cell * rows;
    const ox = Math.round((W - bw) / 2);
    const oy = Math.round(H - bh - 8);
    const hudH = 42;
    const hud = { x: Math.max(8, ox - 4), y: oy - hudH - 10, w: Math.min(W - 16, bw + 8), h: hudH };
    const sceneR = { x: 0, y: 0, w: W, h: Math.max(90, hud.y + hudH / 2), clear };
    L = { layout: { originX: ox, originY: oy, cell, cols, rows, canvasW: W, canvasH: g.h }, hud, scene: sceneR, signW, signY };
  }
  g.onResize = () => { if (game) lay(); };
  lay();
  window.dispatchEvent(new Event('resize')); // (the painted style makes the canvas taller)

  // ---- Buttons ----
  function setPhase(p) {
    phase = p;
    phaseAge = 0;
    if (p === 'intro') {
      g.note(T.costsNothing);
      g.buttons([
        { text: T.start, cls: 'primary', onClick: () => setPhase('play') },
        { text: T.skip, onClick: () => g.close() },
      ]);
    } else if (p === 'play') {
      g.note(scene.ask);
      g.buttons([{ text: T.skip, onClick: () => g.close() }]);
    } else if (p === 'won') {
      g.note(scene.won);
      g.buttons([]);
      setTimeout(() => {
        if (g.closed || phase !== 'won') return;
        g.buttons([{ text: paid > 0 ? `${T.collect} ${paid}` : T.collect, cls: 'primary', onClick: () => g.close() }]);
        lay();
      }, 2400);
    } else if (p === 'lost') {
      g.note(scene.lost);
      g.buttons([]);
      setTimeout(() => {
        if (g.closed || phase !== 'lost') return;
        g.buttons([
          { text: T.again, cls: 'primary', onClick: () => { newTry(ep.try + 1); setPhase('play'); } },
          { text: T.skip, onClick: () => g.close() },
        ]);
        lay();
      }, 1600);
    }
    if (L) lay(); // (the words and buttons under the board changed)
  }
  setPhase('intro');
  g.chip(String(cfg.prizeCoins), (c, x, y, s) => coin(c, x, y, s * 0.42));

  // ---- Playing a move ----
  const drawFrame = (board, overlay) => { if (board) view = { board, overlay: overlay || null }; };

  async function doMove(action) {
    if (busy || phase !== 'play' || !action) return;
    const before = cloneBoard(game.board);
    const steps = actSteps(game, action);
    let r = steps.next();
    if (r.done || !r.value.events.length || r.value.events[0].type === 'invalid') {
      // Not a move. It costs nothing: the two gems slide over and back.
      if (action.type === 'swap') {
        const ok = (p) => { const c = get(before, p.x, p.y); return c && (c.t === 'piece' || c.t === 'power'); };
        if (ok(action.a) && ok(action.b)) {
          busy = true;
          try { await playSwap(before, action.a, action.b, drawFrame, SWAP_MS, true); } finally { busy = false; }
          drawFrame(cloneBoard(game.board));
        }
      }
      return;
    }
    busy = true;
    pressed = null;
    liveDanger = clamp01(run.danger + (scene.clock === 'moves' ? 1 / scene.limit : 0));
    try {
      if (action.type === 'swap') await playSwap(before, action.a, action.b, drawFrame, SWAP_MS, false);
      let was = before;
      while (!r.done) {
        await playEvents(r.value.events, drawFrame, theme, 'normal', was);
        was = cloneBoard(game.board);
        r = steps.next();
        if (g.closed) return;
      }
    } catch (err) {
      console.error(err);
    }
    drawFrame(cloneBoard(game.board));
    run = afterMove(run, game.tally.cleared, cfg);
    shownHave = run.have;
    liveDanger = null;
    busy = false;
    if (run.status === 'won') win();
    else if (run.status === 'lost') lose();
  }

  function finish(won) {
    const save = api.getSave();
    const res = recordResult(save.rescue, ep, won, cfg);
    save.rescue = res.state;
    if (res.coins > 0) save.coins = (save.coins || 0) + res.coins;
    api.persist();
    if (res.coins > 0 && api.onChange) { try { api.onChange(); } catch (e) { console.error(e); } }
    return res.coins;
  }
  function win() {
    paid = finish(true);
    setPhase('won');
  }
  function lose() {
    finish(false);
    setPhase('lost');
  }

  // ---- Touch ----
  let start = null;
  g.onDrag = {
    start(x, y) {
      if (busy || phase !== 'play') { start = null; return; }
      start = { px: x, py: y };
      const lo = L.layout;
      const cx = Math.floor((x - lo.originX) / lo.cell), cy = Math.floor((y - lo.originY) / lo.cell);
      pressed = cx >= 0 && cy >= 0 && cx < lo.cols && cy < lo.rows && get(view.board, cx, cy) ? { x: cx, y: cy } : null;
    },
    move(x, y) {
      if (!start) return;
      const reach = Math.max(Math.abs(x - start.px), Math.abs(y - start.py)) / L.layout.cell;
      if (reach < EARLY_COMMIT) return;
      const action = gestureToAction(start, { px: x, py: y }, L.layout, view.board);
      start = null;
      pressed = null;
      doMove(action);
    },
    end(x, y) {
      if (!start) { pressed = null; return; }
      const action = gestureToAction(start, { px: x, py: y }, L.layout, view.board);
      start = null;
      pressed = null;
      doMove(action);
    },
    cancel() { start = null; pressed = null; },
  };

  // ---- Every frame ----
  g.draw = (ctx, dt, t) => {
    if (!L) lay();
    phaseAge += dt;
    if (phase === 'play' && !busy) {
      run = tick(run, dt, cfg);
      if (run.status === 'lost') lose();
    }
    const real = liveDanger !== null ? liveDanger : run.danger;
    const target = phase === 'intro' ? 0.12 : real;
    shownDanger += (target - shownDanger) * Math.min(1, dt * 5);

    backdrop(ctx, g.w, g.h, LOOK.pageTop, LOOK.pageBottom, 'rgba(255,255,255,.5)');
    drawScene(ctx, t, dt);
    drawHud(ctx, t);
    // The board.
    const overlay = { ...(view.overlay || {}) };
    if (pressed) overlay.pressed = pressed;
    drawBoard(ctx, view.board, L.layout, boardTheme, overlay);
    if (phase === 'intro') drawIntroCard(ctx, t);
    sparks(ctx, bits, dt);
    drawFlyers(ctx, dt);
    floaters(ctx, words, dt);
  };

  // ---- The bucket and the danger count ----
  function bucketAt() {
    const h = L.hud;
    return { x: h.x + 26, y: h.y + h.h / 2 };
  }
  function drawHud(ctx, t) {
    const h = L.hud;
    plaque(ctx, h.x, h.y, h.w, h.h, 14);
    const b = bucketAt();
    bucket(ctx, b.x, b.y + 2, 30, goal);
    // The meter.
    const mx = h.x + 48, mw = Math.max(40, h.w * 0.46), my = h.y + h.h / 2 - 7;
    ctx.fillStyle = LOOK.cream;
    rr(ctx, mx, my, mw, 14, 7);
    ctx.fill();
    const p = clamp01(shownHave / run.need);
    if (p > 0) {
      const gr = ctx.createLinearGradient(0, my, 0, my + 14);
      gr.addColorStop(0, '#9af0ff');
      gr.addColorStop(1, '#1a8ad8');
      ctx.fillStyle = gr;
      rr(ctx, mx, my, Math.max(14, mw * p), 14, 7);
      ctx.fill();
    }
    bigText(ctx, `${shownHave}/${run.need}`, mx + mw / 2, my + 7, 15, '#fff', '#5a3a20');
    // Moves or time left.
    const n = phase === 'intro' ? scene.limit : phase === 'lost' ? 0 : left({ ...run, danger: liveDanger !== null ? liveDanger : run.danger }, cfg);
    const timed = scene.clock === 'seconds';
    const label = timed ? T.time : T.moves;
    const val = timed ? `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}` : String(n);
    const low = timed ? n <= 10 : n <= 3;
    const rx = h.x + h.w - 12;
    ctx.save();
    ctx.font = `13px ${GAME_FONT}`;
    ctx.textAlign = 'right';
    ctx.fillStyle = LOOK.brown;
    ctx.fillText(label, rx, h.y + 13);
    ctx.restore();
    const pulse = low && phase === 'play' ? 1 + 0.12 * Math.sin(t * 10) : 1;
    bigText(ctx, val, rx, h.y + h.h / 2 + 7, 21 * pulse, low ? '#d8203a' : PAINT.words, '#fff', 'right');
  }

  function drawFlyers(ctx, dt) {
    const b = bucketAt();
    for (let i = flyers.length - 1; i >= 0; i--) {
      const f = flyers[i];
      f.age += dt;
      const k = clamp01((f.age - f.delay) / 0.45);
      if (k >= 1) { flyers.splice(i, 1); bumpHave(); continue; }
      const e = ease.inOut(k);
      const x = lerp(f.x0, b.x, e);
      const y = lerp(f.y0, b.y, e) - Math.sin(e * Math.PI) * 50;
      const s = lerp(L.layout.cell * 0.7, 18, e);
      drawPiece(ctx, f.color, x, y, s, theme);
    }
  }

  function drawIntroCard(ctx, t) {
    const lo = L.layout;
    const bw = lo.cell * lo.cols, bh = lo.cell * lo.rows;
    ctx.fillStyle = 'rgba(250,240,228,.78)';
    rr(ctx, lo.originX - 4, lo.originY - 4, bw + 8, bh + 8, 14);
    ctx.fill();
    const w = Math.min(bw - 16, 320), h = 156;
    const x = lo.originX + (bw - w) / 2, y = lo.originY + (bh - h) / 2;
    plaque(ctx, x, y, w, h, 20);
    fitText(ctx, scene.title, x + w / 2, y + 28, 23, w - 28, PAINT.words);
    // The goal: the gem (or a bucket of any color) x need.
    const gy = y + 74;
    if (goal.color !== undefined) drawPiece(ctx, goal.color, x + w / 2 - 34, gy, 40, theme);
    else bucket(ctx, x + w / 2 - 34, gy, 40, goal);
    bigText(ctx, '× ' + goal.need, x + w / 2 + 22, gy, 28, PAINT.words, '#fff');
    ctx.save();
    ctx.font = `15px ${GAME_FONT}`;
    ctx.fillStyle = LOOK.brown;
    ctx.textAlign = 'center';
    wrap(ctx, scene.ask, x + w / 2, y + 116, w - 24, 17);
    ctx.restore();
  }

  // ---- The stage ----
  function drawScene(ctx, t, dt) {
    const R = L.scene;
    ctx.save();
    ctx.beginPath();
    ctx.rect(R.x, R.y, R.w, R.h);
    ctx.clip();
    // u: one unit; they are 112 units tall
    const { u, floorY } = paintedLayout(R, ep.sceneId === 'sandbags' ? 12 : ep.sceneId === 'flood' ? 20 : 0);
    const herX = R.x + R.w * 0.5;
    const S = { R, u, floorY, herX, t, dt, d: shownDanger, age: phaseAge, phase };
    if (rescueArtReady()) {
      drawStage(ctx, R, floorY);
      if (ep.sceneId === 'flood') flood(ctx, S);
      else if (ep.sceneId === 'fire') fire(ctx, S);
      else if (ep.sceneId === 'sandbags') sandbags(ctx, S);
      else trapdoor(ctx, S);
      drawSmoke(ctx, dt);
      if (phase === 'won') winExtras(ctx, S);
      if (phase === 'play' && shownDanger > 0.45) {
        if (t - bubbleAt > 5) bubbleAt = t;
        if (t - bubbleAt < 1.8) bubble(ctx, herX + 30 * u, floorY - (S.standY || 0) - 96 * u, u, T.help, t);
      }
    }
    ctx.restore();
    // The gold edge between the picture and the board.
    ctx.fillStyle = LOOK.goldDark;
    ctx.fillRect(R.x, R.y + R.h, R.w, 4);
    ctx.fillStyle = LOOK.gold;
    ctx.fillRect(R.x, R.y + R.h - 1, R.w, 3);
    drawSign(ctx);
  }
  // The painted sign: what is happening, and how close the danger is.
  function drawSign(ctx) {
    if (!signs || !signs.ok()) return;
    const cx = L.scene.w / 2;
    const b = signBox(SIGN_ART, cx, L.signY, L.signW);
    piece(ctx, 'sign', cx, L.signY, L.signW);
    fitText(ctx, phase === 'won' ? T.saved : phase === 'lost' ? T.oops : scene.title, cx, b.y + b.h * 0.29, b.h * 0.4, b.w - 10, PAINT.words);
    const d = phase === 'won' ? 0 : phase === 'lost' ? 1 : clamp01(shownDanger);
    const x = b.x + 2, y = b.y + b.h * 0.56, w = b.w - 4, h = b.h * 0.36;
    ctx.fillStyle = 'rgba(120,70,40,.28)';
    rr(ctx, x, y, w, h, h / 2);
    ctx.fill();
    const q = LOOK.meter[d < 0.35 ? 0 : d < 0.62 ? 1 : 2];
    const f = ctx.createLinearGradient(0, y, 0, y + h);
    f.addColorStop(0, q[0]);
    f.addColorStop(1, q[1]);
    ctx.fillStyle = f;
    rr(ctx, x, y, phase === 'won' ? w : Math.max(h, w * d), h, h / 2);
    ctx.fill();
    bigText(ctx, phase === 'won' ? T.safe : T.danger, cx, y + h / 2 + 0.5, h * 0.8, PAINT.cream, PAINT.dark);
  }

  // Win: flowers thrown on, confetti, and the bow.
  function winExtras(ctx, S) {
    const { R, u, floorY, herX } = S;
    if (S.age > 1 && roses.length === 0) {
      for (let i = 0; i < 7; i++) {
        const side = i % 2 ? 1 : -1;
        roses.push({ x0: herX + side * R.w * 0.6, y0: floorY + 20 * u, x1: herX + side * (16 + i * 7) * u, y1: floorY - (i % 3) * 3 * u, age: 0, delay: i * 0.16, spin: Math.random() * TAU });
      }
      if (bits.length < MAX_BITS) {
        burst(bits, herX - R.w * 0.3, R.y + 30, { n: reduced() ? 8 : 26, colors: ['#ff4f7a', '#ffd23a', '#3aa8ff', '#5ad46a', '#c86aff'], speed: 260, size: 4, gravity: 300, life: 1.8, kind: 'chip' });
        burst(bits, herX + R.w * 0.3, R.y + 30, { n: reduced() ? 8 : 26, colors: ['#ff4f7a', '#ffd23a', '#3aa8ff', '#5ad46a', '#c86aff'], speed: 260, size: 4, gravity: 300, life: 1.8, kind: 'chip' });
      }
    }
    for (const r of roses) {
      r.age += S.dt;
      const k = clamp01((r.age - r.delay) / 0.7);
      if (k <= 0) continue;
      const x = lerp(r.x0, r.x1, k);
      const y = lerp(r.y0, r.y1, k) - Math.sin(k * Math.PI) * 70 * u;
      rose(ctx, x, y, u, r.spin + k * 6);
    }
    if (S.age > 2.2) {
      // The prize.
      const w = 118, h = 44, x = R.x + 10, y = R.y + R.clear + 6;
      ctx.globalAlpha = clamp01((S.age - 2.2) * 3);
      panel(ctx, x, y, w, h, 14, ['#fff6c0', '#ffc21c']);
      if (paid > 0) {
        coin(ctx, x + 26, y + h / 2, 14);
        bigText(ctx, '+' + paid, x + w / 2 + 14, y + h / 2 + 1, 24, '#fff', '#7a3c00');
      } else bigText(ctx, 'Bravo!', x + w / 2, y + h / 2 + 1, 22, '#fff', '#7a3c00');
      ctx.globalAlpha = 1;
    }
  }

  // ---- Soft smoke and steam ----
  function puff(x, y, r, n = 4, color = '200,200,210') {
    for (let i = 0; i < n && smoke.length < 40; i++) {
      smoke.push({ x: x + (Math.random() - 0.5) * r, y: y + (Math.random() - 0.5) * r * 0.6, r: r * (0.4 + Math.random() * 0.4), vx: (Math.random() - 0.5) * 30, vy: -20 - Math.random() * 30, age: 0, life: 0.9 + Math.random() * 0.6, color });
    }
  }
  function drawSmoke(ctx, dt) {
    for (let i = smoke.length - 1; i >= 0; i--) {
      const p = smoke[i];
      p.age += dt;
      if (p.age > p.life) { smoke.splice(i, 1); continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const k = p.age / p.life;
      ctx.fillStyle = `rgba(${p.color},${0.55 * (1 - k)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * (1 + k * 1.2), 0, TAU);
      ctx.fill();
    }
  }

  // The mood from the danger: calm, worried, then panicking.
  const moodOf = (d, worry = 0.35, panic = 0.62) => (d < worry ? 'calm' : d < panic ? 'worried' : 'panic');

  // The common bit of every win: cheering and hopping once the danger is gone.
  function winPose(S) {
    const a = S.age - 0.8;
    if (a < 0) return { face: 'calm' };
    return { face: 'happy', cheer: true, hop: Math.abs(Math.sin(a * 4.2)) * 9 * Math.max(0.25, 1 - a / 5), squash: Math.max(0, 0.06 - a * 0.2) };
  }
  const playPose = (d, worry, panic) => {
    const mood = moodOf(d, worry, panic);
    return mood === 'panic' ? { face: 'scared', shake: 1.2 } : { face: mood };
  };

  // ===== SCENE 1: THE WATER RISING =====
  function flood(ctx, S) {
    const { R, u, floorY, herX, t } = S;
    const base = R.y + R.h + 6;
    const d = S.phase === 'lost' ? 1 : S.d;
    const stand = 21 * u; // they stand on a row of drums
    const high = floorY - stand - 46 * u; // the water ends at their chest
    let k = d;
    let pose;
    if (S.phase === 'lost') {
      k = 1.25 * (1 - ease.out(clamp01((S.age - 0.25) / 0.9))) + 0.12;
      pose = { face: S.age > 0.25 ? 'soggy' : 'scared', still: true };
      if (S.age > 0.4 && S.age < 3 && Math.random() < 0.25 && bits.length < MAX_BITS) {
        bits.push({ x: herX + (Math.random() - 0.5) * 30 * u, y: floorY - 95 * u, vx: 0, vy: 20, g: 400, life: 0.6, age: 0, size: 2.2 * u, color: '#7ac8ff', kind: 'spark', spin: 0 });
      }
    } else if (S.phase === 'won') {
      k = d * (1 - ease.out(clamp01(S.age / 0.9)));
      pose = winPose(S);
    } else pose = playPose(d, 0.28, 0.55);
    const top = lerp(base, high, k);
    const wave = (x, q = 0) => Math.sin(x * 0.045 / u + t * 2.2 + q) * 3 * u + Math.sin(x * 0.11 / u - t * 3.1 + q) * 1.5 * u;
    // The water behind them, a little higher up the picture.
    if (k > 0.02) water(ctx, R, base, top - 9 * u, (x) => wave(x, 2), LOOK.waterFar, u);
    const float = (name, x, tall, q) => {
      const y = top - 5 * u + wave(x, 2);
      drawProp(ctx, name, x, y + tall * u * 0.18, u, tall, { stand: true, angle: Math.sin(t * 1.8 + q) * 0.07 });
    };
    if (k > 0.1) {
      float('swan', herX - R.w * 0.33 + Math.sin(t * 0.4) * 8 * u, 40, 1);
      float('boat', herX + R.w * 0.36 + Math.sin(t * 0.5 + 2) * 8 * u, 36, 2);
    }
    for (const x of [-24, 24]) drawProp(ctx, 'drum', herX + x * u, floorY + 1 * u, u, 27, { stand: true });
    const drums = drawProp(ctx, 'drum', herX, floorY + 5 * u, u, 30, { stand: true });
    S.standY = drums ? stand : 0;
    drawViolinist(ctx, herX, floorY - S.standY, u, t, { ...pose, noShadow: drums });
    if (S.phase === 'lost' && S.age > 0.8) fish(ctx, herX + 2 * u, floorY - S.standY - 116 * u, u, t);
    // The water, in front of everything.
    if (k <= 0.02) return;
    water(ctx, R, base, top, wave, LOOK.water, u, true);
    ctx.fillStyle = 'rgba(235,252,255,.6)';
    for (let i = 0; i < 7; i++) {
      const q = (t * 0.4 + i * 0.37) % 1;
      const bx = R.x + R.w * ((i * 0.173 + 0.1) % 1);
      const by = lerp(base, top + 6 * u, q);
      if (by > top + 4 * u) { ctx.beginPath(); ctx.arc(bx + Math.sin(t * 3 + i) * 3, by, (1.5 + (i % 3)) * u, 0, TAU); ctx.fill(); }
    }
    for (const [name, at, tall, q] of [['duck', 0.24, 19, 0], ['paperboat', -0.2, 17, 3]]) {
      const x = herX + R.w * at + Math.sin(t * 0.7 + q) * 10 * u;
      drawProp(ctx, name, x, top + wave(x) + 4 * u, u, tall, { stand: true, angle: Math.sin(t * 2 + q) * 0.1 });
    }
  }
  function water(ctx, R, base, top, wave, colors, u, front = false) {
    ctx.beginPath();
    ctx.moveTo(R.x, base);
    for (let x = R.x; x <= R.x + R.w + 8; x += 8) ctx.lineTo(x, top + wave(x));
    ctx.lineTo(R.x + R.w + 8, base);
    ctx.closePath();
    const wg = ctx.createLinearGradient(0, top, 0, Math.max(top + 1, base));
    wg.addColorStop(0, colors[0]);
    wg.addColorStop(1, colors[1]);
    ctx.fillStyle = wg;
    ctx.fill();
    // foam along the crest, and a second paler line under it
    for (const [dy, wide, a] of front ? [[0, 3.2, 0.95], [7 * u, 1.6, 0.4]] : [[0, 2, 0.6]]) {
      ctx.strokeStyle = `rgba(245,255,255,${a})`;
      ctx.lineWidth = wide * Math.max(0.8, u);
      ctx.beginPath();
      for (let x = R.x - 8; x <= R.x + R.w + 8; x += 8) ctx.lineTo(x, top + wave(x) + dy);
      ctx.stroke();
    }
  }

  // ===== SCENE 2: THE CURTAIN ON FIRE =====
  function fire(ctx, S) {
    const { R, u, floorY, herX, t } = S;
    drawArch(ctx, R, floorY);
    let d = S.d;
    let scale = 1;
    let pose;
    if (S.phase === 'won') {
      scale = 1 - clamp01(S.age / 0.8);
      if (S.age < 0.8 && Math.random() < 0.5) puff(R.x + Math.random() * R.w * 0.6, R.y + R.clear + 10, 14 * u, 1, '230,240,255');
      if (S.age < 0.6 && bits.length < MAX_BITS && Math.random() < 0.6) burst(bits, R.x + Math.random() * R.w * 0.8, R.y + R.clear, { n: 3, colors: ['#9ad8ff', '#ffffff'], speed: 80, size: 3, gravity: 500, life: 0.7 });
      pose = winPose(S);
    } else if (S.phase === 'lost') {
      if (S.age < 0.05 && smoke.length < 10) puff(herX, floorY - 100 * u, 26 * u, 8);
      else if (Math.random() < 0.09) puff(herX + (Math.random() - 0.5) * 20 * u, floorY - 114 * u, 6 * u, 1, '120,115,120'); // still smoking a little
      scale = 1 - clamp01(S.age / 0.5);
      d = 1;
      pose = { face: 'soot', still: true };
    } else pose = playPose(d);
    if (scale > 0.01) {
      drawCurtainFire(ctx, R, floorY, d, t, scale, reduced());
      // The firelight breathing on the stage, and embers floating off.
      const glow = ctx.createRadialGradient(R.x + R.w * 0.2, R.y + R.h * 0.45, 0, R.x + R.w * 0.2, R.y + R.h * 0.45, R.w * (0.35 + 0.4 * d));
      glow.addColorStop(0, `rgba(255,150,50,${(0.16 + 0.05 * Math.sin(t * 8)) * scale})`);
      glow.addColorStop(1, 'rgba(255,110,20,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(R.x, R.y, R.w, R.h);
      if (!reduced() && bits.length < MAX_BITS && Math.random() < S.dt * (6 + 16 * d) * scale) {
        const e = emberSpot(R, floorY, d);
        burst(bits, e.x, e.y, { n: 1, colors: ['#ffd45e', '#ff9a2a', '#ff6a1a'], speed: 26, size: 2.2, gravity: -70, life: 1.3 });
      }
      if (Math.random() < 0.05 * scale) { const e = emberSpot(R, floorY, d); puff(e.x, e.y - 12 * u, 9 * u, 1, '90,80,90'); }
    }
    drawProp(ctx, 'bucket', herX - 62 * u, floorY + 4 * u, u, 32, { stand: true });
    drawProp(ctx, 'bucket', herX + 62 * u, floorY + 6 * u, u, 32, { stand: true, flip: true });
    drawViolinist(ctx, herX, floorY, u, t, pose);
  }

  // ===== SCENE 3: THE SANDBAG RIG =====
  function sandbags(ctx, S) {
    const { R, u, floorY, herX, t } = S;
    const by = R.y + R.clear + 5; // the beam the ropes hang from, just under the sign
    const N = scene.ropes || 5;
    const d = S.d;
    let n = ropesLeft(d, N);
    let drop = 0; // 0 hanging .. 1 on their head
    let up = 0;
    let bonk = false;
    let pose;
    if (S.phase === 'won') {
      n = N;
      up = ease.inOut(clamp01((S.age - 0.2) / 0.8));
      pose = winPose(S);
    } else if (S.phase === 'lost') {
      n = 0;
      drop = ease.in(clamp01(S.age / 0.3));
      bonk = drop >= 1;
      pose = { face: bonk ? 'dizzy' : 'scared', squash: bonk ? Math.max(0, 0.15 - (S.age - 0.3) * 0.4) : 0, still: true, wobble: bonk ? 0.02 : 0 };
    } else pose = playPose(d);
    if (S.phase === 'play' && n < lastRopes) {
      words.push({ text: 'snap!', x: herX + 58 * u, y: by + 40 * u, age: 0, size: 20, color: '#ffe9a8' });
      if (bits.length < MAX_BITS) burst(bits, herX - 58 * u, by + 14 * u, { n: 6, colors: ['#e8c890', '#b08850'], speed: 90, size: 2.5, life: 0.6 });
    }
    if (S.phase === 'play' || S.phase === 'won') lastRopes = n;
    if (bonk && lastRopes !== -1) {
      lastRopes = -1;
      words.push({ text: 'BONK!', x: herX + 56 * u, y: floorY - 96 * u, age: 0, size: 32, color: '#fff3a0' });
    }
    drawViolinist(ctx, herX, floorY, u, t, pose);
    // The bag hangs beside their head, sinking a little as ropes go; at the end it swings over and falls.
    const BAG = 60; // how tall it is (u)
    const hangX = herX - 58 * u, hangY = by + (26 + 18 * d) * u - up * 90 * u;
    const bagX = lerp(hangX, herX - 6 * u, drop);
    const bagY = lerp(hangY, floorY - (112 + BAG - 12) * u, drop) - Math.sin(drop * Math.PI) * 26 * u;
    const sway = S.phase === 'play' ? Math.sin(t * 1.7) * 0.04 + d * Math.sin(t * 3.1) * 0.13 : 0;
    for (let i = 0; i < N; i++) {
      const ax = hangX + (i - (N - 1) / 2) * 12 * u;
      const whole = i < n;
      const swing = Math.sin(t * 2 + i) * 0.25;
      const ex = whole ? bagX : ax + Math.sin(swing) * 16 * u;
      const ey = whole ? bagY + 3 * u : by + Math.cos(swing) * 16 * u;
      for (const [wide, color] of [[3.4, '#7a5426'], [2, '#e6c48a']]) {
        ctx.strokeStyle = color;
        ctx.lineWidth = wide * u;
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(ax, by); ctx.lineTo(ex, ey); ctx.stroke();
      }
    }
    if (S.phase !== 'lost' || S.age < 0.9) { // (then it is gone, so the stars show)
      ctx.save();
      ctx.globalAlpha = S.phase === 'lost' ? clamp01((0.9 - S.age) / 0.3) : 1;
      if (!drawProp(ctx, 'sandbag', bagX, bagY, u, BAG, { hang: true, angle: drop > 0 ? -0.5 * drop : sway })) sandbag(ctx, bagX, bagY + 22 * u, u, sway);
      ctx.restore();
    }
    beam(ctx, R, by, u);
  }
  // A wooden beam with gold bands.
  function beam(ctx, R, y, u) {
    const h = 9 * u;
    const q = ctx.createLinearGradient(0, y - h / 2, 0, y + h / 2);
    q.addColorStop(0, '#e0a868'); q.addColorStop(0.5, '#b8743a'); q.addColorStop(1, '#7a4420');
    ctx.fillStyle = q;
    ctx.fillRect(R.x, y - h / 2, R.w, h);
    const b = ctx.createLinearGradient(0, y - h / 2, 0, y + h / 2);
    b.addColorStop(0, '#fff0b0'); b.addColorStop(0.5, '#eab83e'); b.addColorStop(1, '#9a6a14');
    ctx.fillStyle = b;
    for (let x = R.x + R.w * 0.08; x < R.x + R.w; x += R.w * 0.28) ctx.fillRect(x, y - h / 2 - 1, 7 * u, h + 2);
  }

  // ===== SCENE 4: THE TRAPDOOR =====
  function trapdoor(ctx, S) {
    const { R, u, floorY, herX, t } = S;
    crank(ctx, R.x + R.w - 34 * u, floorY - 30 * u, u, -shownHave * 0.35);
    let open = S.d; // 0 shut .. 1 wide open
    let drop = 0;
    let pose;
    if (S.phase === 'won') {
      open *= 1 - ease.out(clamp01(S.age / 0.5));
      if (S.age > 0.45 && S.age < 0.5 && smoke.length < 8) { puff(herX, floorY, 20 * u, 6, '235,215,190'); words.push({ text: 'CLUNK!', x: herX + 60 * u, y: floorY - 30 * u, age: 0, size: 22 }); }
      pose = winPose(S);
    } else if (S.phase === 'lost') {
      open = 1;
      const a = S.age;
      // Down they go ... and pop back up, head and shoulders out of the hole.
      if (a < 0.45) drop = ease.in(a / 0.45) * 150 * u;
      else drop = lerp(150 * u, 50 * u, ease.outBack(clamp01((a - 0.6) / 0.4)));
      if (a > 0.6 && a < 0.65 && smoke.length < 8) puff(herX, floorY, 24 * u, 6, '235,215,190');
      pose = { face: a > 0.5 ? 'dizzy' : 'scared', still: true };
    } else {
      pose = playPose(S.d);
      pose.wobble = pose.face === 'scared' ? 0.04 : pose.face === 'worried' ? 0.015 : 0;
    }
    // The trap lies on the floor under them: a gold frame, the dark hole, and
    // two wooden doors sliding apart.
    const hw = 50 * u, hh = 9 * u, lean = 7 * u;
    const y0 = floorY - hh * 0.75, y1 = floorY + hh * 1.25;
    const quad = (x0, x1, g0 = 0) => { // a piece of the trap between two shares (-1..1) of its width
      ctx.beginPath();
      ctx.moveTo(herX + x0 * (hw - lean + g0), y0 - g0 * 0.5); ctx.lineTo(herX + x1 * (hw - lean + g0), y0 - g0 * 0.5);
      ctx.lineTo(herX + x1 * (hw + g0), y1 + g0 * 0.6); ctx.lineTo(herX + x0 * (hw + g0), y1 + g0 * 0.6);
      ctx.closePath();
    };
    const paint = (a, b, ...stops) => {
      const q = ctx.createLinearGradient(0, a, 0, b);
      stops.forEach((c, i) => q.addColorStop(i / (stops.length - 1), c));
      ctx.fillStyle = q;
      ctx.fill();
    };
    quad(-1, 1, 5 * u); paint(y0 - 3 * u, y1 + 4 * u, '#fff0b0', '#eab83e', '#a87418');
    quad(-1, 1); paint(y0, y1, '#1c0c1e', '#5a2c50');
    const gone = open * 0.92; // how far the doors have slid (share of a half)
    for (const side of [-1, 1]) {
      quad(side * gone, side); paint(y0, y1, '#d89a5c', '#a8662e');
      ctx.strokeStyle = 'rgba(90,45,15,.65)'; ctx.lineWidth = 1.2 * u; ctx.stroke();
      ctx.strokeStyle = 'rgba(90,45,15,.35)'; ctx.lineWidth = u;
      for (let q = 0.25; q < 1; q += 0.25) if (q > gone + 0.04) { ctx.beginPath(); ctx.moveTo(herX + side * q * (hw - lean), y0); ctx.lineTo(herX + side * q * hw, y1); ctx.stroke(); }
    }
    // Fallen in, they show only above the front edge of the hole.
    ctx.save();
    if (drop > 0) {
      ctx.beginPath();
      ctx.rect(R.x, R.y, R.w, y1 - R.y);
      ctx.clip();
    }
    drawViolinist(ctx, herX, floorY + 2 * u + drop, u, t, { ...pose, noShadow: drop > 0 || open > 0.4 });
    ctx.restore();
  }

  // ---- Small things ----
  function sandbag(ctx, x, y, u, rot) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.fillStyle = '#c8a46a';
    ctx.strokeStyle = '#5a4020';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-6 * u, -20 * u);
    ctx.quadraticCurveTo(-18 * u, -10 * u, -16 * u, 8 * u);
    ctx.quadraticCurveTo(0, 18 * u, 16 * u, 8 * u);
    ctx.quadraticCurveTo(18 * u, -10 * u, 6 * u, -20 * u);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#8a6a3a';
    ctx.fillRect(-7 * u, -22 * u, 14 * u, 4 * u);
    ctx.fillStyle = 'rgba(60,30,10,.75)';
    ctx.font = `${Math.round(8 * u)}px ${GAME_FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('SAND', 0, 4 * u);
    ctx.restore();
  }
  // A gold ship's wheel on a wooden post: it turns as gems are cleared.
  function crank(ctx, x, y, u, a) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(70,30,10,.25)';
    ctx.beginPath(); ctx.ellipse(0, 31 * u, 14 * u, 3 * u, 0, 0, TAU); ctx.fill();
    const post = ctx.createLinearGradient(-5 * u, 0, 5 * u, 0);
    post.addColorStop(0, '#8a4e22'); post.addColorStop(0.45, '#d8985a'); post.addColorStop(1, '#7a4420');
    ctx.fillStyle = post;
    rr(ctx, -5 * u, 0, 10 * u, 28 * u, 2 * u); ctx.fill();
    rr(ctx, -11 * u, 26 * u, 22 * u, 6 * u, 2.5 * u); ctx.fill();
    ctx.rotate(a);
    ctx.lineCap = 'round';
    for (const [w, c] of [[4.6, '#7a4a0a'], [3, '#f2c04a'], [1, '#fff0b0']]) {
      ctx.strokeStyle = c;
      ctx.lineWidth = w * u;
      for (let i = 0; i < 6; i++) { const q = (i * TAU) / 6; ctx.beginPath(); ctx.moveTo(Math.cos(q) * 3 * u, Math.sin(q) * 3 * u); ctx.lineTo(Math.cos(q) * 19 * u, Math.sin(q) * 19 * u); ctx.stroke(); }
      ctx.lineWidth = (w + 1) * u;
      ctx.beginPath(); ctx.arc(0, 0, 13 * u, 0, TAU); ctx.stroke();
    }
    ctx.fillStyle = '#7a4a0a'; ctx.beginPath(); ctx.arc(0, 0, 5 * u, 0, TAU); ctx.fill();
    ctx.fillStyle = '#d8203a'; ctx.beginPath(); ctx.arc(0, 0, 3.6 * u, 0, TAU); ctx.fill();
    ctx.restore();
  }
  function fish(ctx, x, y, u, t) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(t * 8) * 0.3);
    ctx.fillStyle = '#ff8a2a';
    ctx.strokeStyle = '#8a3a00';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.ellipse(0, 0, 8 * u, 4 * u, 0, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(7 * u, 0); ctx.lineTo(13 * u, -4 * u); ctx.lineTo(13 * u, 4 * u); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#1a0a00';
    ctx.beginPath(); ctx.arc(-4 * u, -1 * u, 1 * u, 0, TAU); ctx.fill();
    ctx.restore();
  }
  function rose(ctx, x, y, u, spin) {
    if (drawProp(ctx, 'rose', x, y, u, 26, { angle: spin })) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(spin);
    ctx.strokeStyle = '#2a8a3a';
    ctx.lineWidth = 1.6 * u;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 12 * u); ctx.stroke();
    ctx.fillStyle = '#ff2a5a';
    ctx.strokeStyle = '#8a0024';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(0, 0, 4.5 * u, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(120,0,30,.7)';
    ctx.beginPath(); ctx.arc(0, 0, 2.2 * u, 0, 4); ctx.stroke();
    ctx.restore();
  }
  function bubble(ctx, x, y, u, text, t) {
    const s = 1 + 0.05 * Math.sin(t * 8);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.font = `${Math.max(14, Math.round(15 * u))}px ${GAME_FONT}`;
    const w = ctx.measureText(text).width + 18;
    const h = 26;
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#2a0a5e';
    ctx.lineWidth = 2;
    rr(ctx, 0, -h, w, h, 10);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(8, -2); ctx.lineTo(2, 8); ctx.lineTo(16, -2);
    ctx.fill();
    ctx.fillStyle = '#d6183a';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 9, -h / 2 + 1);
    ctx.restore();
  }

  // For checking the screen by hand from the browser console.
  g.debug = {
    state: () => ({ phase, busy, run: { ...run }, shownHave, shownDanger }),
    danger: (d) => { run = { ...run, danger: clamp01(d) }; },
    move: (action) => doMove(action),
    board: () => game.board,
    end: (won) => (won ? win() : lose()),
  };
  return g;
}

// A wooden bucket with the goal's gem on its front (any color: a splash).
// v58: an ivory plaque with a gold rim (as the level screen's).
function plaque(ctx, x, y, w, h, r) {
  ctx.save();
  ctx.fillStyle = LOOK.goldDark;
  rr(ctx, x, y + 3, w, h, r);
  ctx.fill();
  ctx.fillStyle = LOOK.gold;
  rr(ctx, x, y, w, h, r);
  ctx.fill();
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, LOOK.ivory[0]);
  g.addColorStop(1, LOOK.ivory[1]);
  ctx.fillStyle = g;
  rr(ctx, x + 3, y + 3, w - 6, h - 6, Math.max(2, r - 3));
  ctx.fill();
  ctx.restore();
}
function bucket(ctx, x, y, s, goal) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#a8642a';
  ctx.strokeStyle = '#4a2408';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-s * 0.42, -s * 0.32);
  ctx.lineTo(s * 0.42, -s * 0.32);
  ctx.lineTo(s * 0.32, s * 0.4);
  ctx.lineTo(-s * 0.32, s * 0.4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#c8cce0';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-s * 0.4, -s * 0.12); ctx.lineTo(s * 0.4, -s * 0.12); ctx.moveTo(-s * 0.35, s * 0.22); ctx.lineTo(s * 0.35, s * 0.22); ctx.stroke();
  ctx.fillStyle = '#5ab8ff';
  ctx.beginPath(); ctx.ellipse(0, -s * 0.32, s * 0.42, s * 0.08, 0, 0, TAU); ctx.fill();
  if (goal.color !== undefined) drawPiece(ctx, goal.color, 0, s * 0.04, s * 0.5, theme);
  else { ctx.fillStyle = '#e8f6ff'; ctx.beginPath(); ctx.arc(0, s * 0.04, s * 0.14, 0, TAU); ctx.fill(); }
  ctx.restore();
}

// Text wrapped to a width, centered on x, lines `lh` apart.
function wrap(ctx, text, x, y, w, lh) {
  const words = String(text).split(' ');
  let line = '';
  const lines = [];
  for (const wd of words) {
    const tryLine = line ? line + ' ' + wd : wd;
    if (ctx.measureText(tryLine).width > w && line) { lines.push(line); line = wd; } else line = tryLine;
  }
  if (line) lines.push(line);
  lines.forEach((l, i) => ctx.fillText(l, x, y + (i - (lines.length - 1) / 2) * lh));
}
