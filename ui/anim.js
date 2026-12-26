// ANIMATION: plays back the list of events the rules engine returns.
//
// The engine does a whole move at once and hands back a list of what
// happened, in order. The entries that matter most are "frame" events: each
// carries a complete picture of the board after one visible step. This file
// shows those pictures one after another, and uses the events in between to
// make each step move:
//   clear        matched gems pop; a power-up going off shows its streak
//                (Missile), ring (Grenade) or beams (Magic Ball) first
//   spawn-power  the matched gems slide together and the new power-up grows in
//   fly          a Ninja Star spins along an arc to its target
//   transform    gems flip over into power-ups, one after another
//   fall/refill  gems fall, speeding up, and bounce a little on landing
// Obstacles that are hit ("block" events) flash briefly, and a broken
// obstacle or a collected sandbag ("collect" events) shrinks away.
// All the timings are in config/theme.js. The drawing itself is in
// ui/render.js (see the `overlay` notes above drawBoard there).
//
// No celebration effects. Event types this file does not know are skipped,
// and a step that cannot be animated is simply shown as its picture.

import { emit } from './fx.js'; // announces shards, trails and sparkles to ui/stage.js

const key = (x, y) => x + ',' + y;
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isPos = (p) => p && isNum(p.x) && isNum(p.y);

// Wait `ms` thousandths of a second.
export function wait(ms) {
  return new Promise((done) => setTimeout(done, Math.max(0, ms)));
}

// Call step(t) repeatedly with t going from 0 to 1 over `ms`, in time with
// the screen's refresh. Always finishes with step(1). If drawing a frame
// throws, the animation is cut short but still FINISHES: an error inside a
// frame callback would otherwise leave the promise waiting forever, and the
// gems it was moving would never count as at rest again (the board froze).
// (v46) Time is read from the frame's own timestamp (the one the browser
// hands requestAnimationFrame), not from the moment the code happens to run:
// on a phone that moment wanders by several ms from frame to frame, which
// made fast-falling pieces judder. A tween begun inside a frame starts on
// that frame's time, so one motion follows the last with no seam.
let frameTs = null; // the timestamp of the frame being drawn, or null
const clockNow = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
export function tween(ms, step) {
  return new Promise((done) => {
    const safe = (t) => { try { step(t); return true; } catch (err) { console.error(err); return false; } };
    if (!(ms > 0)) { safe(1); done(); return; }
    const hasRaf = typeof requestAnimationFrame === 'function';
    const real = clockNow();
    // (within 10 ms of a frame = begun by that frame's code, or just after it)
    const t0 = frameTs !== null && real - frameTs >= 0 && real - frameTs < 10 ? frameTs : real;
    const next = (fn) => (hasRaf ? requestAnimationFrame(fn) : setTimeout(fn, 16));
    function tick(ts) {
      const at = typeof ts === 'number' && Number.isFinite(ts) && hasRaf ? ts : clockNow();
      frameTs = at;
      const t = Math.min(1, Math.max(0, at - t0) / ms);
      if (!safe(t)) { done(); return; }
      if (t < 1) next(tick); else done();
    }
    next(tick);
  });
}

// How much to shorten the timings, from theme.speedFactors (config/theme.js).
export function speedFactor(speed, theme) {
  const f = (theme && theme.speedFactors) || {};
  const k = speed === 'fast' ? f.fast : f.normal;
  return k > 0 ? k : (speed === 'fast' ? 0.5 : 1);
}

// events     the list from the engine
// drawFrame  function (board, overlay) that paints the board (see render.js)
// theme      for clearMs and fallMs
// speed      'normal' or 'fast'
// before     optional: the board as it was before these events
// early      optional: a function giving the early move the player has made
//            while this is playing (or null); it slides while the rest falls
// live       optional, for things that overlap (ui/live.js): step(n) is called
//            as each step begins, lift(x, y) says how far from its cell a
//            thing is that is about to fall from there
export async function playEvents(events, drawFrame, theme, speed, before, early, live) {
  if (!Array.isArray(events)) return;
  const k = speedFactor(speed, theme);

  // How long each kind of motion lasts, in thousandths of a second.
  const T = {
    k,
    squeeze: 1,
    pop: (theme.clearMs ?? 140) * k,  // matched gems popping
    fall: (theme.fallMs ?? 180) * k,  // one falling step
    fly: (theme.flyMs ?? 260) * k,    // a Ninja Star's flight
    fx: (theme.fxMs ?? 110) * k,      // a streak, ring or beams shooting out
    flip: (theme.flipMs ?? 90) * k,   // one gem flipping into a power-up
  };

  // Cut the list into steps: everything that happened up to each picture.
  let steps = null;
  try {
    steps = splitSteps(events, before || null);
  } catch {
    steps = null;
  }
  if (!steps) {
    // The list has a shape this file cannot read: just show the pictures
    // one after another, so the game never sticks.
    for (const ev of events) {
      if (ev && ev.type === 'frame' && ev.board) {
        drawFrame(ev.board);
        await pause(T.pop);
      }
    }
    return;
  }

  // A long chain reaction is sped up evenly so the whole move still fits
  // in theme.moveBudgetMs (the player should never wait long).
  const budget = theme.moveBudgetMs ?? 1400;
  let total = 0;
  let parts = 0; // how many separate motions there are in all
  for (const step of steps) {
    total += stepCost(step, T);
    parts += 1 + (step.flies.length ? 1 : 0) + (step.effects.length ? 1 : 0);
  }
  // Each motion runs a little over its time (it ends on a screen refresh,
  // about 16 ms apart), so allow for that when fitting the budget.
  const room = budget - parts * 16;
  T.k = k;
  T.squeeze = 1;
  if (budget > 0 && total > room) {
    // (A very long chain, such as Magic Ball + Ninja Star, ends up with each
    // motion lasting only a screen refresh or two.)
    const squeeze = Math.max(0.05, room / total);
    for (const name of ['pop', 'fall', 'fly', 'fx', 'flip']) T[name] *= squeeze;
    // Falls are squeezed less (v42): a fall sped up hard mid-chain is what
    // looked jerky; they never go faster than FALL_MIN_SQUEEZE of normal.
    T.squeeze = Math.max(FALL_MIN_SQUEEZE, squeeze);
  }

  for (let n = 0; n < steps.length; n++) {
    const step = steps[n];
    try {
      if (live) live.step(n);
      if (isFallStep(step)) await playFall(step, drawFrame, T, early, 90 * k, live);
      else if (canOverlap(step, steps[n + 1])) {
        // (v43) The pieces above start falling while the matched gems are
        // still bursting, instead of hanging until the burst is over.
        const next = steps[n + 1];
        // (asked: the fall may start; handed: the fall has drawn its first
        // picture, so the burst stops drawing on its own: no frame is lost)
        const ctl = { asked: false, handed: false, done: false, last: null };
        let go = null;
        const started = new Promise((r) => { go = r; });
        ctl.go = () => { if (!ctl.asked) { ctl.asked = true; go(); } };
        const burst = playBurst(step, drawFrame, T, ctl)
          .catch(() => {})
          .finally(() => { ctl.done = true; ctl.go(); });
        await started;
        n++;
        if (live) live.step(n);
        const both = (b, o) => { ctl.handed = true; drawFrame(b, ctl.done || !ctl.last ? o : mergeOverlay(o, ctl.last)); };
        await Promise.all([playFall(next, both, T, early, 90 * k, live), burst]);
      } else await playBurst(step, drawFrame, T);
    } catch {
      // If the fancy version trips on an unexpected shape, fall back to
      // simply showing the picture.
      try { drawFrame(step.board); } catch { /* nothing more can be done for this picture */ }
      await pause(T.pop * 0.5);
    }
  }
}

const isFallStep = (step) => Boolean(step && (step.falls.length || step.spawns.length || step.slides.length));

// May the fall after this burst start before the burst is over? Only for a
// plain burst of matched gems (no flights, beams or flips), and only if no
// new power-up made here is about to fall away from where it is born.
function canOverlap(step, next) {
  if (!step || !isFallStep(next) || step.act || isFallStep(step)) return false;
  if (!step.clears.length || step.flies.length || step.effects.length || step.flips.length) return false;
  const born = new Set(step.powers.map((p) => key(p.at.x, p.at.y)));
  return !next.falls.some((f) => f && isPos(f.from) && born.has(key(f.from.x, f.from.y)));
}

// The fall's picture with the burst's loose pieces and sparkles on top.
function mergeOverlay(o, extra) {
  const out = { ...(o || {}) };
  for (const name of ['ghosts', 'flashes', 'sprites', 'fx']) {
    if (extra[name] && extra[name].length) out[name] = [...(out[name] || []), ...extra[name]];
  }
  if (extra.hide && extra.hide.size) out.hide = new Set([...(out.hide || []), ...extra.hide]);
  return out;
}

// Wait `ms` in time with the screen's refresh, drawing nothing.
function pause(ms) {
  return tween(ms, () => {});
}

const clamp01 = (v) => Math.max(0, Math.min(1, v));

// An empty step: what has happened since the last picture was shown.
function newStep() {
  return {
    board: null,     // the picture this step ends on
    prev: null,      // the picture before it (to know what a hit cell held)
    clears: [],      // groups of cleared cells: { cause, cells: [{ x, y, was }] }
    effects: [],     // streaks, rings and beams to draw (see drawFx in render.js)
    falls: [],
    spawns: [],
    slides: [],      // things changing places (a mouse, a revolving stage)
    swapped: false,  // two pieces changed places (already shown sliding)
    hits: [],        // obstacles hit, floor swept, things collected
    flies: [],       // Ninja Star flights: { from, to }
    flips: [],       // gems turned into power-ups: { x, y, was, kind }
    powers: [],      // power-ups created by a match: { at, kind }
  };
}

// Cut the engine's event list into steps, one per "frame" event.
// Event types this file does not know are skipped.
export function splitSteps(events, before) {
  const steps = [];
  const armed = []; // power-ups already cleared that have not gone off yet: { x, y, kind }
  let step = newStep();
  let last = before;
  for (const ev of events) {
    if (!ev || typeof ev.type !== 'string') continue;
    if (ev.type === 'clear' && Array.isArray(ev.cells)) {
      const cells = ev.cells.filter((c) => isPos(c) && c.was && typeof c.was.t === 'string');
      if (cells.length === 0) continue;
      step.clears.push({ cause: ev.cause, cells });
      step.effects.push(...effectsFor(ev.cause, cells, armed));
      // A power-up cleared here goes off in a later step: remember where it was.
      for (const c of cells) {
        if (c.was.t === 'power' && c.was.kind !== ev.cause) armed.push({ x: c.x, y: c.y, kind: c.was.kind });
      }
    } else if (ev.type === 'fall' && Array.isArray(ev.falls)) step.falls.push(...ev.falls);
    else if (ev.type === 'refill' && Array.isArray(ev.spawns)) step.spawns.push(...ev.spawns);
    else if (ev.type === 'slide' && Array.isArray(ev.moves)) step.slides.push(...ev.moves);
    else if ((ev.type === 'grow' || ev.type === 'block' || ev.type === 'collect' || ev.type === 'floor' || ev.type === 'paint' || ev.type === 'goo') && isPos(ev)) step.hits.push(ev);
    else if (ev.type === 'fly' && isPos(ev.from) && isPos(ev.to)) step.flies.push(ev);
    else if (ev.type === 'transform' && Array.isArray(ev.cells)) {
      for (const c of ev.cells) {
        if (isPos(c) && c.was && typeof c.was.t === 'string' && typeof c.kind === 'string') step.flips.push(c);
      }
    } else if (ev.type === 'spawn-power' && isPos(ev.at) && typeof ev.kind === 'string') step.powers.push(ev);
    else if (ev.type === 'roll') step.effects.push({ type: 'roller', x: ev.x, y: ev.y, h: ev.h, dir: ev.dir, p: 0, alpha: 1, slow: 7 });
    else if (ev.type === 'beam') {
      for (let i = 0; i < ev.h; i++) step.effects.push({ type: 'streak', x: ev.x, y: ev.y + i, dir: 'h', p: 0, alpha: 1, big: true, slow: 4 });
      const cols = ev.cols || Array.from({ length: ev.w }, (_, i) => ev.x + i);
      for (const x of cols) step.effects.push({ type: 'streak', x, y: ev.y, dir: 'v', p: 0, alpha: 1, big: true, slow: 4 });
      if (ev.look) for (const f of step.effects) if (f.type === 'streak' && f.slow) f.look = ev.look;
    } else if (ev.type === 'storm') step.effects.push({ type: 'bolts', x: ev.x, y: ev.y, to: ev.cells, p: 0, alpha: 1, slow: 5 });
    else if (ev.type === 'act') step.act = true;
    else if (ev.type === 'swap') step.swapped = true;
    else if (ev.type === 'frame' && ev.board) {
      step.board = ev.board;
      step.prev = last;
      steps.push(step);
      last = ev.board;
      step = newStep();
    }
    // ('toggle', 'cascade', 'reshuffle', 'swap', 'end' and any type added
    // later need nothing here: the next picture shows the result.)
  }
  return steps;
}

// Find, and take off the list, a remembered power-up of this kind that
// passes `test`. Returns { x, y, kind } or null.
function takeArmed(armed, kind, test) {
  const i = armed.findIndex((p) => p.kind === kind && test(p));
  return i < 0 ? null : armed.splice(i, 1)[0];
}

// The light effects for one group of cleared cells, by what cleared them:
//   a Missile      a streak along its row or column, from the missile's cell
//   a Grenade      a ring growing over its area
//   a Magic Ball   beams from the ball to every gem it clears
//   a combo        the same, bigger and brighter
//   a plain match  nothing (the gems just pop)
function effectsFor(cause, cells, armed) {
  if (cause === 'match' || cause === 'under' || cause === 'roll' || cause === 'beam' || cause === 'shatter' || cause === 'storm') return [];
  const xs = cells.map((c) => c.x);
  const ys = cells.map((c) => c.y);
  const mid = {
    x: Math.round((Math.min(...xs) + Math.max(...xs)) / 2),
    y: Math.round((Math.min(...ys) + Math.max(...ys)) / 2),
  };
  // The power-up itself, if it is among the cells it cleared.
  const own = (kind) => cells.find((c) => c.was.t === 'power' && c.was.kind === kind) || null;
  const inBox = (p) => p.x >= Math.min(...xs) - 1 && p.x <= Math.max(...xs) + 1
    && p.y >= Math.min(...ys) - 1 && p.y <= Math.max(...ys) + 1;

  if (cause === 'spot-h' || cause === 'spot-v') {
    const h = cause === 'spot-h';
    const at = own(cause)
      || takeArmed(armed, cause, (p) => (h ? p.y === cells[0].y : p.x === cells[0].x))
      || (h ? { x: mid.x, y: cells[0].y } : { x: cells[0].x, y: mid.y });
    return [{ type: 'streak', x: at.x, y: at.y, dir: h ? 'h' : 'v', p: 0, alpha: 1, big: false }];
  }
  if (cause === 'prism') {
    // The ball first clears itself, then the gems of its color (twice when it
    // is Super): the beams start from where the ball was.
    const self = own('prism');
    if (self) armed.ball = { x: self.x, y: self.y };
    if (self && cells.length === 1) return [];
    const at = armed.ball || takeArmed(armed, 'prism', () => true) || mid;
    return [{ type: 'beams', x: at.x, y: at.y, to: cells.map((c) => ({ x: c.x, y: c.y })), p: 0, alpha: 1 }];
  }
  if (cause === 'combo') {
    // Two Missiles make a cross: if every cell is on one row or one column,
    // show two big streaks from where they meet.
    const count = (list) => {
      const n = new Map();
      for (const v of list) n.set(v, (n.get(v) || 0) + 1);
      return [...n.entries()].sort((a, b) => b[1] - a[1])[0];
    };
    const [rowY, rowN] = count(ys);
    const [colX, colN] = count(xs);
    if (rowN >= 3 && colN >= 3 && cells.every((c) => c.y === rowY || c.x === colX)) {
      return [
        { type: 'streak', x: colX, y: rowY, dir: 'h', p: 0, alpha: 1, big: true },
        { type: 'streak', x: colX, y: rowY, dir: 'v', p: 0, alpha: 1, big: true },
      ];
    }
  }
  // A Grenade, a combo, or a cause added later: a ring over the whole area.
  const at = (cause === 'show' && (own('show') || takeArmed(armed, 'show', inBox))) || mid;
  let radius = 0.9;
  for (const c of cells) radius = Math.max(radius, Math.hypot(c.x - at.x, c.y - at.y) + 0.6);
  return [{ type: 'ring', x: at.x, y: at.y, radius, p: 0, alpha: 1, big: cause === 'combo' }];
}

// How long the flips of a Magic Ball combo take in all: one after another,
// but never more than four flips' worth of time however many there are.
function flipPlan(n, T) {
  const gap = n > 1 ? Math.min(T.flip * 0.35, (T.flip * 3) / (n - 1)) : 0;
  return { gap, total: T.flip + gap * (n - 1) };
}

// How long one step takes to play (used to keep a whole move within budget).
function stepCost(step, T) {
  if (step.falls.length || step.spawns.length || step.slides.length) {
    // (falls are timed by distance: their cost comes from the board)
    try { return fallPlan(step, T, null).total; } catch { return T.fall; }
  }
  let ms = 0;
  if (step.flies.length) ms += T.fly;
  if (step.effects.length) ms += T.fx;
  let main = 0;
  if (step.clears.length || step.hits.length) main = T.pop;
  if (step.powers.length) main = T.pop * 1.3;
  if (step.flips.length) main = Math.max(main, flipPlan(step.flips.length, T).total);
  return ms + (main || (ms ? 0 : T.pop * 0.5));
}

// Turn the "block" and "collect" events of one step into things to draw:
//   flashes  a brief white flash on every obstacle that was hit
//   ghosts   a broken obstacle, or a collected sandbag, shrinking away
// `before` is the previous picture of the board (or null if there is none);
// it tells us exactly what the cell held, for example a paint can's color.
function hitExtras(hits, before) {
  const flashes = [];
  const ghosts = [];
  for (const h of hits) {
    if (h.type === 'floor') {
      // Confetti or petals swept off a cell: a faint flash is enough.
      flashes.push({ x: h.x, y: h.y, alpha: 0.5, peak: 0.5 });
      continue;
    }
    if (h.type === 'paint') {
      for (const c of h.cells) {
        flashes.push({ x: c.x, y: c.y, alpha: 0.8, peak: 0.8 });
        emit('splash', h.from || null, c);
      }
      continue;
    }
    if (h.type === 'collect' && h.kind && h.kind !== 'sandbag' && !h.drop) {
      // A dove, popcorn or candy given out by a generator (or any collect
      // kind added later): the generator stays, so just flash its cell.
      flashes.push({ x: h.x, y: h.y, alpha: 1 });
      emit('spark', h.x, h.y);
      emit('collect', h.x, h.y, { t: 'block', kind: h.kind });
      continue;
    }
    if (h.type === 'collect') {
      ghosts.push({ x: h.x, y: h.y, cell: { t: 'drop', kind: h.kind || 'sandbag' }, scale: 1 });
      continue;
    }
    if (h.type === 'goo') {
      for (const c of h.cells) {
        flashes.push({ x: c.x, y: c.y, alpha: 1 });
        emit('splash', { x: h.x, y: h.y }, c, 0xff9a24);
      }
      continue;
    }
    for (const p of h.rolled || []) flashes.push({ x: p.x, y: p.y, alpha: 1 });
    if (h.freed) {
      // Part of a bar or a vine came away.
      for (const p of h.freed) {
        flashes.push({ x: p.x, y: p.y, alpha: 1 });
        ghosts.push({ x: p.x, y: p.y, cell: h.kind === 'vine' ? { t: 'block', kind: 'ivy', hp: 1 } : { t: 'block', kind: h.kind, hp: 1 }, scale: 1 });
      }
      if (!h.destroyed) continue;
    }
    flashes.push({ x: h.x, y: h.y, alpha: 1 });
    if (h.destroyed) {
      let was = null;
      if (before && Array.isArray(before.cells) && isNum(before.cols)) {
        was = before.cells[h.y * before.cols + h.x] || null;
        // A hit reported on one cell of a big block: use the block's real
        // (top-left) cell, so the whole block is what shrinks away.
        if (was && was.t === 'part' && isNum(was.ax) && isNum(was.ay)) {
          const anchor = before.cells[was.ay * before.cols + was.ax] || null;
          if (anchor && anchor.t === 'block' && anchor.kind === h.kind) {
            ghosts.push({ x: was.ax, y: was.ay, cell: { ...anchor, hp: 1, inside: undefined }, scale: 1 });
            continue;
          }
        }
      }
      const cell = was && was.t === 'block' && was.kind === h.kind
        ? { ...was, hp: 1, inside: undefined }  // (a padlock's contents stay behind)
        : { t: 'block', kind: h.kind, hp: 1 };
      ghosts.push({ x: h.x, y: h.y, cell, scale: 1 });
    }
  }
  return { flashes, ghosts };
}

// A step where things are cleared or changed in place. It plays in up to
// three parts, over the new picture of the board:
//   1. a Ninja Star (or the power-up it carries) spins along an arc to its target;
//   2. each power-up that went off shoots out its streak, ring or beams;
//   3. the cleared gems pop (grow a little, flash white, shrink to nothing).
//      Gems matched into a new power-up slide into its cell instead and the
//      power-up grows in; gems changed by a Magic Ball combo flip over one
//      after another.
async function playBurst(step, drawFrame, T, ctl = null) {
  const board = step.board;
  if (ctl) {
    // Once the fall has started, it draws; this burst only hands it its
    // loose pieces and sparkles (see playEvents).
    const real = drawFrame;
    drawFrame = (b, o) => { ctl.last = o || null; if (!ctl.handed) real(b, o); };
  }
  if (step.act) {
    // The curtain comes down, the scene changes, the curtain goes up.
    emit('act');
    await pause(620);
    drawFrame(board);
    return pause(620);
  }
  const { flashes, ghosts } = hitExtras(step.hits, step.prev);
  const hide = new Set();   // cells of the new picture not to draw yet
  const sprites = [];       // every loose piece this step draws itself
  const fx = step.effects;

  // The cleared pieces, drawn as they were until they pop.
  const pops = [];
  for (const group of step.clears) {
    const made = step.powers.find((p) => group.cause === 'match'
      && group.cells.some((c) => c.x === p.at.x && c.y === p.at.y));
    for (const c of group.cells) {
      pops.push({
        cell: c.was, x: c.x, y: c.y, x0: c.x, y0: c.y, scale: 1, flash: 0,
        into: made ? made.at : null, // slides into the new power-up's cell
      });
    }
  }
  sprites.push(...pops);

  // New power-ups made by a match: hidden until the gems have slid in.
  const born = step.powers.map((p) => {
    hide.add(key(p.at.x, p.at.y));
    return { cell: { t: 'power', kind: p.kind }, x: p.at.x, y: p.at.y, scale: 0 };
  });
  sprites.push(...born);

  // Gems a Magic Ball combo turned into power-ups: shown as the old gem
  // until their turn to flip.
  const flips = step.flips.map((c) => {
    hide.add(key(c.x, c.y));
    return { cell: c.was, x: c.x, y: c.y, scale: 1, sx: 1, was: c.was, kind: c.kind };
  });
  sprites.push(...flips);

  const nothing = sprites.length === 0 && ghosts.length === 0 && flashes.length === 0
    && step.flies.length === 0;
  if (nothing) {
    // A picture with no detail about how it came to be: just show it.
    drawFrame(board);
    return step.swapped ? undefined : pause(T.pop * 0.5);
  }
  const draw = () => drawFrame(board, { ghosts, flashes, sprites, hide, fx });
  for (const f of flashes) f.alpha = 0;
  for (const f of fx) f.alpha = 0;
  // A barrel that rolls away is not also left standing where it was.
  for (const f of fx) if (f.type === 'roller') for (const g of ghosts) if (g.x === f.x && g.y === f.y) { g.gone = true; g.scale = 0; }

  // 1. The flights.
  if (step.flies.length) {
    const flyers = step.flies.map((f) => {
      if (f.look) {
        // Something an obstacle threw or shot.
        if (f.lands) hide.add(key(f.to.x, f.to.y));
        const far = Math.hypot(f.to.x - f.from.x, f.to.y - f.from.y);
        return {
          cell: { t: 'drop', kind: { giftbox: 'giftbox-2', cashbox: 'cashbox-1' }[f.look] || f.look }, bare: true, from: f.from, to: f.to, look: f.look,
          lift: ['spike', 'pin'].includes(f.look) ? 0.4 : Math.min(2.2, 0.8 + far * 0.3), x: f.from.x, y: f.from.y, scale: 1, rot: 0,
        };
      }
      // If the target cell now holds a power-up, that is what was carried.
      const cells = board.cells;
      const there = Array.isArray(cells) && isNum(board.cols) ? cells[f.to.y * board.cols + f.to.x] : null;
      const carried = there && there.t === 'power' && typeof there.kind === 'string' ? there.kind : 'under';
      if (carried !== 'under') hide.add(key(f.to.x, f.to.y));
      // The star leaves its own cell: do not also show it sitting there.
      for (const p of pops) {
        if (p.x0 === f.from.x && p.y0 === f.from.y && p.cell.t === 'power') p.gone = true;
      }
      const dist = Math.hypot(f.to.x - f.from.x, f.to.y - f.from.y);
      return {
        cell: { t: 'power', kind: carried }, bare: true, from: f.from, to: f.to,
        lift: Math.min(1.2, 0.3 + dist * 0.3), x: f.from.x, y: f.from.y, scale: 1, rot: 0,
      };
    });
    for (const p of pops) if (p.gone) p.scale = 0;
    sprites.push(...flyers);
    await tween(T.fly * (step.flies.some((f) => f.look) ? 1.7 : 1), (t) => {
      const e = t * t * (3 - 2 * t); // gentle start and finish
      for (const s of flyers) {
        s.x = s.from.x + (s.to.x - s.from.x) * e;
        s.y = s.from.y + (s.to.y - s.from.y) * e - Math.sin(Math.PI * e) * s.lift; // the arc
        s.rot = e * Math.PI * 4;                                                   // two full turns
        if (s.look === 'rocket') {
          // Nose first along the arc.
          s.rot = Math.atan2(s.to.y - s.from.y - Math.cos(Math.PI * e) * Math.PI * s.lift, s.to.x - s.from.x) + Math.PI / 2;
        } else if (s.look === 'giftbox') s.rot = Math.sin(e * Math.PI * 3) * 0.4;
        s.scale = 1.1 + 0.45 * Math.sin(Math.PI * e);
        emit('trail', s.x, s.y);
      }
      draw();
    });
    for (const s of flyers) {
      s.scale = 0; // landed
      hide.delete(key(s.to.x, s.to.y));
    }
  }

  // 2. The streaks, rings and beams shoot out.
  if (fx.length) {
    await tween(T.fx * Math.max(1, ...fx.map((f) => f.slow || 1)), (t) => {
      for (const f of fx) {
        f.p = 1 - (1 - t) * (1 - t); // fast at first, then easing off
        f.alpha = 1;
      }
      draw();
    });
  }

  // 3. The pop (and the slide-in, and the flips).
  const popMs = step.powers.length ? T.pop * 1.3 : T.pop;
  // Everything broken throws off shards; gems the level wants fly to the top.
  let shattered = false;
  const shatter = () => {
    if (shattered) return;
    shattered = true;
    for (const p of pops) if (!p.gone && !p.into) emit('burst', p.x0, p.y0, p.cell);
    for (const g of ghosts) emit('burst', g.x, g.y, g.cell);
    for (const p of pops) if (p.cell.t === 'piece') emit('collect', p.x0, p.y0, p.cell);
    for (const g of ghosts) emit('collect', g.x, g.y, g.cell);
  };
  const sparkled = new Set();
  const plan = flipPlan(flips.length, T);
  // (v39: the pop ends once the gems are gone, POP_END of the way through, so
  // the pieces above start falling at once instead of over an empty hole.
  // Fading things (beams, broken obstacles, flashes) fade over that shorter time.)
  const total = Math.max(popMs * POP_END, flips.length ? plan.total : 0, born.length ? popMs : 0);
  await tween(total, (t) => {
    const ms = t * total;
    const tp = popMs > 0 ? clamp01(ms / popMs) : 1;
    if (tp >= 0.22) shatter();
    if (ctl && tp >= FALL_OVERLAP) ctl.go();
    for (const p of pops) {
      if (p.gone) continue;
      if (p.into) {
        // Slide into the new power-up's cell, shrinking on the way.
        const e = clamp01(tp / 0.7);
        p.x = p.x0 + (p.into.x - p.x0) * e * e;
        p.y = p.y0 + (p.into.y - p.y0) * e * e;
        p.scale = e < 1 ? 1 - 0.4 * e : 0;
        p.flash = 0.6 * e;
      } else {
        // Swell, flash, then burst into shards.
        p.scale = tp < 0.22 ? 1 + 0.18 * (tp / 0.22) : 1.18 * Math.max(0, 1 - (tp - 0.22) / 0.3);
        p.flash = 0.85 * Math.sin(Math.PI * clamp01(tp / 0.5));
      }
    }
    for (const b of born) {
      if (tp > 0.5 && !sparkled.has(b)) { sparkled.add(b); emit('spark', b.x, b.y); }
      // Grow in during the second half, a little too big, then settle.
      const u = clamp01((tp - 0.5) / 0.5);
      b.scale = u < 0.7 ? 1.2 * (u / 0.7) : 1.2 - 0.2 * ((u - 0.7) / 0.3);
    }
    flips.forEach((s, i) => {
      // Turn edge-on as the old gem, then open out as the new power-up.
      const u = T.flip > 0 ? clamp01((ms - i * plan.gap) / T.flip) : 1;
      if (u < 0.5) {
        s.cell = s.was;
        s.sx = 1 - 2 * u;
        s.scale = 1;
      } else {
        s.cell = { t: 'power', kind: s.kind };
        s.sx = 2 * u - 1;
        s.scale = 1 + 0.15 * Math.sin(Math.PI * (u - 0.5) * 2);
      }
    });
    const fade = clamp01(tp / POP_END);
    for (const f of fx) { f.p = 1; f.alpha = 1 - fade; }
    for (const g of ghosts) g.scale = g.gone ? 0 : 1 - fade;
    for (const f of flashes) f.alpha = (f.peak ?? 1) * (1 - fade);
    draw();
  });
  drawFrame(board);
}

// HOW PIECES FALL (v42). Every piece falls under the same gravity, so a
// one-cell drop is short and a long drop is long, and nothing changes speed
// suddenly. Each landing squashes and springs back over the same time
// however far the piece fell (before v42 the landing got whatever was left
// of a fixed-length step: sometimes a 20 ms squash, which read as a jolt).
// Distances are in cells, times in seconds, at Normal speed (Fast plays it
// all quicker, theme.speedFactors).
// v50: gentler. At 90 / 22 a one-cell drop lasted 6 frames and pieces moved
// about a third of a cell per frame: on the iPhone that strobed (the old
// v36 'only 5-9 frames per drop: jumpy' problem). Now a one-cell drop takes
// about 10 frames and, at Normal speed, nothing moves more than a quarter
// of a cell per frame.
const FALL_GRAVITY = 30;      // cells per second, per second
const FALL_START_SPEED = 1.5; // cells per second when a piece lets go (5 in v42: a one-frame lurch; the hang it once hid is gone since v43 starts falls during the burst)
const FALL_TOP_SPEED = 12;    // it stops speeding up here (22 before v50)
const LAND_S = 0.24;          // the squash and spring back after landing
const LAND_SQUASH = 0.12;     // how flat a hard landing squashes (a short drop squashes less)
const LAND_SOFT = 3;          // (6 before v50) a landing at this speed (cells/s) or less hardly squashes
const LAND_HARD = 12;         // (20 before v50) and at this speed or more squashes fully
const LAND_KEEP = 0.5;        // the next step may begin this far into the landing (the spring is nearly at rest there)
const FALL_RIPPLE_S = 0.045;  // the top row lets go this much later than the bottom row
const FALL_COLUMN_S = 0.018;  // and columns let go up to this much apart
const SLIDE_S = 0.3;          // a piece sliding sideways (a Stage Left)
const FALL_MIN_SQUEEZE = 0.55; // a long chain never plays falls faster than this share of their time
// The share of the pop after which the gems are gone (they vanish at 0.52).
const POP_END = 0.58;
// The pieces above start to fall this far into the pop (the gems shatter at
// 0.22): v43, so nothing hangs over the hole while it bursts.
const FALL_OVERLAP = 0.22;

// How far (cells) a piece falls in `t` seconds, and how fast it is going.
function fallAt(t, g = FALL_GRAVITY) {
  const v0 = FALL_START_SPEED;
  const tTop = (FALL_TOP_SPEED - v0) / g; // when it reaches top speed
  if (t <= tTop) return { d: v0 * t + 0.5 * g * t * t, v: v0 + g * t };
  const dTop = v0 * tTop + 0.5 * g * tTop * tTop;
  return { d: dTop + FALL_TOP_SPEED * (t - tTop), v: FALL_TOP_SPEED };
}
// How long a drop of `d` cells takes.
function fallTime(d, g = FALL_GRAVITY) {
  const v0 = FALL_START_SPEED;
  const tTop = (FALL_TOP_SPEED - v0) / g;
  const dTop = v0 * tTop + 0.5 * g * tTop * tTop;
  if (d <= dTop) return (-v0 + Math.sqrt(v0 * v0 + 2 * g * d)) / g;
  return tTop + (d - dTop) / FALL_TOP_SPEED;
}

// Where every moving piece starts and its clock (all in ms):
//   starts  "x,y" -> { dx, dy, delay, flight, land, impact, slide }
//   total   when the step may end
// `live` (or null) says how far a piece still in the air is from its cell.
export function fallPlan(step, T, live) {
  const { board, falls, spawns } = step;
  const starts = new Map();
  // New pieces drop in together from above: each starts as many cells up as
  // there are new pieces in its column.
  const perColumn = new Map();
  const spawnAt = [];
  for (const s of spawns) {
    const p = s && (isPos(s.at) ? s.at : isPos(s.to) ? s.to : isPos(s) ? s : null);
    if (!p) continue;
    spawnAt.push(p);
    perColumn.set(p.x, (perColumn.get(p.x) || 0) + 1);
  }
  for (const p of spawnAt) starts.set(key(p.x, p.y), { dx: 0, dy: -perColumn.get(p.x) });
  // Pieces already on the board: start from their old cell. If a piece moved
  // twice in one step, chain the moves so it starts from its first cell.
  const origin = new Map(); // "to" cell -> first "from" cell
  for (const f of falls) {
    if (!f || !isPos(f.from) || !isPos(f.to)) continue;
    const first = origin.get(key(f.from.x, f.from.y)) || f.from;
    origin.delete(key(f.from.x, f.from.y));
    origin.set(key(f.to.x, f.to.y), first);
  }
  for (const [toKey, from] of origin) {
    const [tx, ty] = toKey.split(',').map(Number);
    const up = live ? live.lift(from.x, from.y) : null; // still in the air from before
    starts.set(toKey, { dx: from.x - tx + (up ? up.dx : 0), dy: from.y - ty + (up ? up.dy : 0) });
  }
  for (const m of step.slides) starts.set(key(m.to.x, m.to.y), { dx: m.wrap ? -m.wrap : m.from.x - m.to.x, dy: m.from.y - m.to.y, slide: true });

  // Time: Fast speed and a long chain's squeeze play the same fall quicker
  // (every time below is the Normal one times `scale`).
  const scale = Math.max(0.05, (T.k || 1) * (T.squeeze || 1));
  const rows = board && board.rows ? board.rows : 9;
  let total = 0;
  for (const [k, s] of starts) {
    const [x, y] = k.split(',').map(Number);
    if (s.slide) {
      s.delay = 0; s.flight = SLIDE_S * 1000 * scale; s.land = 0; s.impact = 0; s.stretch = 0;
    } else {
      const d = Math.max(0, Math.hypot(s.dx, s.dy));
      // lower pieces go first, columns a little apart
      s.delay = 1000 * scale * (FALL_RIPPLE_S * (1 - y / Math.max(1, rows - 1)) + FALL_COLUMN_S * (((x * 7) % 5) / 5));
      s.flight = 1000 * scale * fallTime(d);
      s.impact = d > 0 ? clamp01((fallAt(fallTime(d)).v - LAND_SOFT) / (LAND_HARD - LAND_SOFT)) : 0;
      s.stretch = d > 0 ? clamp01(fallAt(fallTime(d)).v / LAND_HARD) : 0; // how stretched it lands
      s.land = LAND_S * 1000 * scale;
    }
  }
  // The first piece lets go at once (a frame with nothing moving between a
  // pop and its fall read as a stutter, v43).
  let first = Infinity;
  for (const s of starts.values()) if (!s.slide && Math.hypot(s.dx, s.dy) > 0) first = Math.min(first, s.delay);
  for (const s of starts.values()) {
    if (Number.isFinite(first) && !s.slide) s.delay = Math.max(0, s.delay - first);
    total = Math.max(total, s.delay + s.flight + s.land * LAND_KEEP);
  }
  return { starts, total, scale };
}

// Pieces fall from where they were to where the new picture has them,
// speeding up, with a squash as they land. New pieces drop in from above.
async function playFall(step, drawFrame, T, early, swapMs, live) {
  const { board } = step;
  const { flashes, ghosts } = hitExtras(step.hits, step.prev);
  const { starts, total, scale } = fallPlan(step, T, live);
  const ms = Math.max(total, ghosts.length || flashes.length ? T.fall * 0.5 : 0);

  if (starts.size === 0 && ghosts.length === 0 && flashes.length === 0) {
    drawFrame(board);
    return pause(T.fall);
  }

  const offsets = new Map();
  // An early move: its two pieces slide as soon as both are down, while
  // others are still in the air.
  let slide = null; // { a, b, from } (from = when it began, in ms)
  const slideStep = (now) => {
    if (!early) return;
    const act = early();
    if (!slide && act && act.type === 'swap') {
      const down = (p) => {
        const s = starts.get(key(p.x, p.y));
        return !s || now >= s.delay + s.flight;
      };
      if (down(act.a) && down(act.b)) slide = { a: act.a, b: act.b, from: now };
    }
    if (!slide) return;
    const p = clamp01((now - slide.from) / Math.max(1, swapMs));
    const { a, b } = slide;
    offsets.set(key(a.x, a.y), { dx: (b.x - a.x) * p, dy: (b.y - a.y) * p });
    offsets.set(key(b.x, b.y), { dx: (a.x - b.x) * p, dy: (a.y - b.y) * p });
  };
  await tween(ms, (t) => {
    const now = t * ms;
    for (const [k, s] of starts) {
      const age = now - s.delay;
      // (v93) Say so the moment a piece is down, so a match it completes can
      // fire while other pieces are still in the air (ui/live.js).
      if (live && live.landed && !s.told && age >= s.flight) {
        s.told = true;
        const [lx, ly] = k.split(',').map(Number);
        live.landed(lx, ly);
      }
      if (s.slide) {
        const f = clamp01(age / Math.max(1, s.flight));
        const e = 1 - f * f * (3 - 2 * f);
        offsets.set(k, { dx: s.dx * e, dy: s.dy * e, sx: 1, sy: 1 });
        continue;
      }
      const d = Math.hypot(s.dx, s.dy);
      let left = 1; // share of the way still to go
      let sx = 1;
      let sy = 1;
      if (age > 0 && age < s.flight && d > 0) {
        const at = fallAt(age / 1000 / scale);
        left = Math.max(0, 1 - at.d / d);
        // stretched a little by its speed
        const st = clamp01(at.v / LAND_HARD);
        sx = 1 - 0.06 * st; sy = 1 + 0.09 * st;
      } else if (age >= s.flight) {
        left = 0;
        const u = clamp01((age - s.flight) / Math.max(1, s.land));
        const w = Math.sin(u * Math.PI * 2) * Math.exp(-3.2 * u) * (1 - u); // squash, a small overshoot, rest
        const amp = LAND_SQUASH * s.impact;
        // the stretch it fell with eases out over the first part of the
        // landing (no one-frame snap back to round)
        const carry = s.stretch * (1 - clamp01(u / 0.2));
        sx = 1 - 0.06 * carry + amp * 0.85 * w;
        sy = 1 + 0.09 * carry - amp * w;
      }
      offsets.set(k, { dx: s.dx * left, dy: s.dy * left, sx, sy });
    }
    for (const gh of ghosts) gh.scale = 1 - t;
    for (const f of flashes) f.alpha = (f.peak ?? 1) * (1 - t);
    slideStep(now);
    drawFrame(board, { offsets, ghosts, flashes });
  });
  // If the slide began late, let it finish.
  if (early && early() && early().type === 'swap') {
    const t0 = slide ? Math.min(swapMs, ms - slide.from) : 0;
    if (t0 < swapMs) {
      offsets.clear();
      await tween(swapMs - t0, (t) => { slideStep(ms + t * (swapMs - t0)); drawFrame(board, { offsets }); });
    }
    return; // the next step begins with the two already changed over
  }
  drawFrame(board);
}

// Slide two neighbouring cells into each other's places on `board` (the
// board as it was before the move). With bounceBack = true they slide over
// and return, which is how a move that does nothing is shown.
export async function playSwap(board, a, b, drawFrame, ms, bounceBack) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const offsets = new Map();
  await tween(bounceBack ? ms * 2 : ms, (t) => {
    let p = bounceBack ? 1 - Math.abs(1 - t * 2) : t; // 0 -> 1, or 0 -> 1 -> 0
    if (bounceBack) p *= 0.5;                         // only go halfway, then back
    offsets.set(key(a.x, a.y), { dx: dx * p, dy: dy * p });
    offsets.set(key(b.x, b.y), { dx: -dx * p, dy: -dy * p });
    drawFrame(board, { offsets });
  });
}
