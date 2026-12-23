// MAIN: ties the screens, the board drawing, the touch input and the saved
// game together. The order of play is  Home -> Level -> Home (which shows
// what the level earned), with Settings reachable from Home.
//
// All the rules and the saving live in the Session object (meta/session.js).
// This file only asks it things and shows the answers.

import { createSession } from '../meta/session.js';
import { finaleSteps } from '../engine/finale.js';
import { cloneBoard, get } from '../engine/board.js';
import { theme } from '../config/theme.js';
import { curtainGroups, curtainMeterBox, drawCurtainMeter, fitCanvas, layoutFor, steadyCell, boardHeight, drawBoard, drawTargetIcon } from './render.js';
import { attachInput } from './input.js';
import { playEvents, playSwap, wait, speedFactor as factorFor } from './anim.js';
import { createLive } from './live.js'; // several things moving at once
import { createScreens } from './screens.js';
import { createEvents } from './events.js';
import { createBoosterUi } from './boosters.js';
import { createStage } from './stage.js'; // the PixiJS drawing of the board
import { loadArt, drawArt, useGems, currentGems, GEM_CHOICES, usePower, currentPower, POWER_CHOICES } from './art.js';
import { drawPiece } from './render.js';
import { createShopUi } from './shop.js';
import { fx } from './fx.js';
import { flyTo } from './fly.js';
import { initHelp, showLevelIntro } from './help.js'; // rule cards, "?" and How to play
import { startWatch, markersOf, updateWatch } from './watch.js';
import { initFrameCheck, frameCheckOn, setFrameCheck } from './framecheck.js'; // Settings: Smoothness check (v49) // side games counted on the board
import { maybeOfferRescue } from './games/rescue.js'; // Save the Violinist, offered now and then
import { setTheater, placeTheater } from './theater.js'; // the theater behind the board
import { setHomeBackdrop } from './homebg.js'; // this week's painting behind Home

// Copy the colors from config/theme.js into the page, so that file is the
// one place to change them.
const css = document.documentElement.style;
css.setProperty('--bg', theme.ui.background);
css.setProperty('--panel', theme.ui.panel);
css.setProperty('--cell', theme.ui.cell);
css.setProperty('--tray', theme.ui.tray);
css.setProperty('--line', theme.ui.line);
css.setProperty('--text', theme.ui.text);
css.setProperty('--dim', theme.ui.dim);
css.setProperty('--accent', theme.ui.accent);
css.setProperty('--accent-text', theme.ui.accentText);
css.setProperty('--danger', theme.ui.danger);
const themeColorTag = document.querySelector('meta[name="theme-color"]');
if (themeColorTag) themeColorTag.content = theme.ui.background;
document.title = theme.name;

// Display names for the power-ups, used in the results lines.
const powerNames = Object.fromEntries(Object.entries(theme.powers || theme.powerups || {}).map(([k, v]) => [k, v.name]));
const session = createSession(window.localStorage, { names: powerNames });

// THE ERROR LOG: the last errors seen are kept in the save (save.errors), so
// an exported save shows what went wrong on the phone. Written with the next
// save; at most ERROR_KEEP lines.
const ERROR_KEEP = 30;
function keepError(parts) {
  try {
    const text = parts.map((p) => (p && p.stack) || String(p)).join(' ').slice(0, 600);
    const s = session.save;
    if (!Array.isArray(s.errors)) s.errors = [];
    s.errors.push({ at: Date.now(), level: s.level, onLevel, text });
    if (s.errors.length > ERROR_KEEP) s.errors.splice(0, s.errors.length - ERROR_KEEP);
  } catch { /* never let the log itself break anything */ }
}
const consoleError = console.error.bind(console);
console.error = (...parts) => { consoleError(...parts); keepError(parts); };
addEventListener('error', (e) => keepError([e.error || e.message]));
addEventListener('unhandledrejection', (e) => keepError([e.reason]));
const ui = createScreens(theme);
// The side games, rewards tray and album (ui/events.js). After a reward is
// claimed or an event started, Home is drawn again if it is showing.
const eventUi = createEvents(session, () => { if (!ui.$('screen-home').hidden) goHome(); });
const $ = ui.$;
const canvas = $('board');

let stage = null;    // PixiJS, or null if this phone cannot (then ctx is used)
let ctx = null;      // the drawing surface of the canvas
let layout = null;   // where the board sits inside the canvas
let shown = null;    // the board as currently drawn (our own copy)
let busy = false;    // true while a move is being played back
let pressed = null;  // the cell under the player's finger, if any
let onLevel = false; // true while the Level screen is showing

// The booster bar, the out-of-moves sheet and the pre-level boosters on Home
// (ui/boosters.js). A booster is played back through handleAction like a move.
const boosters = createBoosterUi({
  session, theme, canvas,
  getLayout: () => layout,
  isBusy: () => busy || !onLevel,
  play: (action) => handleAction(action),
  confirm: (text, yes, no) => ui.confirm(text, yes, no),
  onHomeChange: () => goHome(),
});

// The Box Office: opened from the coins card on Home.
const shopUi = createShopUi({
  session, eventUi,
  confirm: (text, yes, no) => ui.confirm(text, yes, no),
  onChange: () => { if (!ui.$('screen-home').hidden) goHome(); },
});

const speed = () => (session.save.settings && session.save.settings.speed) || 'normal';
const speedFactor = () => factorFor(speed(), theme);

// ---- Drawing ----

// Paint a board. The animations call this many times a second.
function drawFrame(board, overlay) {
  if ((!ctx && !stage) || !layout || !board) return;
  shown = board;
  // superPrism: Magic Balls are drawn in their Super form on a Super level.
  const extra = { ...(overlay || {}), superPrism: !!(session.game && session.game.superPrism) };
  if (pressed) extra.pressed = pressed;
  extra.tally = shownTally; // what the curtain meters count
  if (stage) stage.draw(board, layout, extra);
  else {
    drawBoard(ctx, board, layout, theme, extra);
    for (const g of curtainGroups(board)) {
      const at = curtainMeterBox(g);
      const c = layout.cell;
      ctx.save();
      ctx.translate(layout.originX + (at.x - at.w / 2) * c, layout.originY + (at.y - at.h / 2) * c);
      drawCurtainMeter(ctx, g.color, Math.min(g.need, shownTally[g.color] || 0), g.need, at.w * c, at.h * c, theme);
      ctx.restore();
    }
  }
}

// Measure the canvas again (first showing, phone rotated, window resized).
function refit() {
  if (!onLevel || !session.game) return;
  const b = session.game.board;
  // The gems keep one size on every level; the bars above and below the
  // board get tighter, a step at a time, until this board fits.
  const screen = $('screen-level');
  const box = $('board-box');
  const cell = steadyCell(box.clientWidth, screen.clientHeight);
  for (let step = 0; step <= 3; step++) {
    for (let i = 1; i <= 3; i++) screen.classList.toggle('tight-' + i, i <= step);
    if (box.clientHeight >= boardHeight(cell, b.rows)) break;
  }
  const fit = stage ? stage.fit() : fitCanvas(canvas);
  ctx = fit.ctx || null;
  layout = layoutFor(fit.w, fit.h, b.cols, b.rows, cell);
  // The board sits low, so that the theater shows between it and the bar.
  const free = layout.originY * 2 - boardHeight(0, 0);
  if (free > 0) layout.originY = Math.round(layout.originY + free * 0.36);
  const boxTop = box.getBoundingClientRect().top;
  screen.style.setProperty('--hud-h', (boxTop - screen.getBoundingClientRect().top) + 'px'); // (the band of help hangs under the bar)
  placeTheater(boxTop, boxTop + layout.originY);
  screen.classList.toggle('full', layout.originY < 58); // no room for buttons over the theater
  if (live.active()) live.redraw();
  else drawFrame(shown || cloneBoard(b));
}
window.addEventListener('resize', refit);

// ---- Moving between screens ----

// round: leave out normally. Right after a level it is
//   { result, levelN, coinsBefore, before }   (see endLevel below)
// and Home then shows what the level earned: the banner, the coins counting
// up, and a "+3" on each side-game badge that gained something.
// THE APP VERSION (Settings): the version is the name of the offline copy
// the service worker keeps (places-please-vNN, set in sw.js).
async function showVersion() {
  const el = $('settings-version');
  if (!el) return;
  try {
    const names = ('caches' in window) ? (await caches.keys()).filter((n) => n.startsWith('places-please-')) : [];
    const v = names.map((n) => n.replace('places-please-', '')).sort().pop();
    el.textContent = v ? 'This phone has ' + v + '.' : 'No offline copy yet.';
  } catch { el.textContent = ''; }
}
// "Update now": ask for the newest sw.js; if a new version arrives, switch to
// it at once (the button is only reachable from Settings, never mid-level).
async function updateNow() {
  const el = $('settings-version');
  if (!('serviceWorker' in navigator)) { if (el) el.textContent = 'Updates are not available here.'; return; }
  if (el) el.textContent = 'Checking…';
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) { location.reload(); return; }
    await reg.update();
    const incoming = reg.installing || reg.waiting;
    if (!incoming) { await showVersion(); if (el) el.textContent += ' It is the newest.'; return; }
    if (el) el.textContent = 'Downloading the new version…';
    const done = () => location.reload();
    navigator.serviceWorker.addEventListener('controllerchange', done, { once: true });
    setTimeout(done, 20000); // in any case, reload after 20 s
  } catch { if (el) el.textContent = 'Could not reach the server. Try again with a connection.'; }
}

// A new version is waiting (see the service worker at the end of this file).
let newVersionReady = false;
function reloadIfIdle() {
  if (!newVersionReady || onLevel || busy) return;
  if (ui.$('screen-home').hidden) return;
  if (document.querySelector('.overlay:not([hidden]), .help-card:not([hidden])')) return;
  location.reload();
}

function goHome(round) {
  onLevel = false;
  // Finished competitions make room for the next ones (not while a side
  // game's screen is open: it may still be showing how one ended).
  if (!document.querySelector('.mg')) session.events.clearFinished(Date.now());
  if (stage) stage.show(false);
  const save = session.save;
  const game = session.game;
  // The tier of the next level, if anything can tell us.
  let tier = null;
  if (game && game.status === 'playing') tier = game.level.tier;
  else if (save.current && save.current.level) tier = save.current.level.tier;
  else if (typeof session.peekLevel === 'function') tier = session.peekLevel().tier;
  // The streak gift is shown only before a level starts: a level already in
  // progress has had its gift.
  const resuming = Boolean(save.current);
  const gift = !resuming && typeof session.nextGift === 'function' ? session.nextGift() : null;
  // The last try at this level was lost: the button says Retry. (The side
  // games remember the lost level in the save, so this survives a restart.)
  const retry = !resuming && Boolean(save.events) && save.events.failedLevel === save.level;
  ui.home(save, tier, resuming, gift, retry);
  shopUi.home();
  boosters.refreshHome(resuming); // pre-level boosters, and the bonus-level name
  setHomeBackdrop(Date.now());
  ui.show('home'); // before the badges: they are sized to the height of Home
  eventUi.home(round ? { result: round.result, before: round.before } : null);
  if (round) {
    ui.tickCoins(round.coinsBefore, save.coins);
  }
}

// A level has ended (won, lost or quit): settle it and go straight back to
// Home, which shows what it earned. `settle` is session.finish or session.quit.
async function endLevel(settle) {
  if (!session.game) return;
  const game = session.game;               // (the session lets go of it when it is settled)
  const levelN = game.level.n;
  const coinsBefore = session.save.coins;  // to count the coins card up from
  const before = eventUi.snapshot();       // what each badge showed before
  const result = settle();
  if (!result) { goHome(); return; }
  onLevel = false; // (nothing can be moved from here on)
  if (result.status === 'won') await finale(game);
  await ui.finish(result, levelN);
  // THE AUTO-SHOW: the side games this level moved open one after another
  // (the hop over the coals, hammers to crush blocks with ...), then Home.
  if (stage) stage.show(false);
  let after = 'done';
  try { after = await eventUi.autoShow(result); } catch (err) { console.error(err); }
  goHome({ result, levelN, coinsBefore, before });
  if (after === 'play') $('home-play').click(); // "Play a level" on one of them
  else eventUi.popNew(); // a finished collection, or a new competition to start
  if (result.status === 'won') maybeOfferRescue({ getSave: () => session.save, persist: () => session.saveNow(), onChange: () => { if (!ui.$('screen-home').hidden) goHome(); } });
}

// After a win the moves left over become power-ups and all go off. A tap skips it.
async function finale(game) {
  let skip = false;
  const stop = () => { skip = true; };
  busy = true;
  addEventListener('pointerdown', stop);
  try {
    let was = cloneBoard(game.board);
    for (const events of finaleSteps(game)) {
      if (skip) break;
      await playEvents(events, drawFrame, theme, 'fast', was);
      was = events.filter((e) => e.type === 'frame').pop()?.board || was;
    }
  } catch (err) {
    console.error(err); // (it is only for show)
  } finally {
    removeEventListener('pointerdown', stop);
    busy = false;
  }
}

function goLevel() {
  const game = session.startLevel(); // carries on a level in progress if there is one
  shown = cloneBoard(game.board);
  rememberTargets();
  busy = false;
  ending = false;
  wanted = null;
  live.clear();
  pressed = null;
  onLevel = true;
  ui.hideRoundBanner(); // the last level's banner on Home, if it is still up
  // Side games that count things on this board: markers and a live counter.
  const watch = (session.events.watch && session.events.watch(Date.now())) || [];
  startWatch(watch);
  if (stage && stage.setMarkers) stage.setMarkers(markersOf(watch));
  setTheater(game.level.n);
  ui.hud(game);
  boosters.disarm();
  boosters.refreshBar(); // the booster bar under the board
  eventUi.level(); // the boost banner; before refit() because it takes height
  ui.show('level');
  if (stage) stage.show(true);
  refit(); // must come after show(): a hidden canvas has no size
}

// The old stand-alone Results screen. Nothing sends the player here any
// more (a level ends on Home, see endLevel); it is kept so it can be
// switched back on by calling it from endLevel.
function goResults(result, levelN) {
  onLevel = false;
  ui.results(result, levelN);
  eventUi.results(result);
  ui.show('results');
}

function goSettings(message) {
  onLevel = false;
  if (stage) stage.show(false);
  ui.settings(session, message);
  showVersion();
  eventUi.settings();
  ui.show('settings');
}

// ---- Playing a move ----

// OVERLAPPING MOVES (ui/live.js, engine/live.js): the player may move wherever
// the gems are at rest, whatever is going on elsewhere. A move that needs gems
// still in motion waits a moment for them.
const WAIT_MS = 900;     // how long such a move waits before it is forgotten
let wanted = null;       // { action, until }
let ending = false;      // true while the end of a move is played out

const live = createLive({
  paint: (board, overlay) => drawFrame(board, overlay),
  current: () => session.game.board,
  options: () => ({ theme, speed: speed(), swapMs: 70 * speedFactor() }),
  onEnd: () => { rememberTargets(); ui.hud({ ...session.game, targets: shownTargets }); pump(); },
});

// Make a move now if it can be made. False: it has to wait.
function tryMove(action) {
  const why = session.live.refusal(action, live.ready);
  if (why === 'wait') return false;
  if (why === 'over') return true;
  if (why === 'no') {
    // Not a legal move. It costs nothing; show a small "no".
    if (live.active()) return true;
    const b = cloneBoard(session.game.board);
    const canSlide = (p) => { const c = p && get(b, p.x, p.y); return Boolean(c) && (c.t === 'piece' || c.t === 'power'); };
    if (action.type === 'swap' && canSlide(action.a) && canSlide(action.b)) {
      playSwap(b, action.a, action.b, (bd, o) => { if (!live.active()) drawFrame(bd, o); }, 70 * speedFactor(), true)
        .then(() => { if (!live.active() && onLevel) drawFrame(cloneBoard(session.game.board)); });
    } else shake();
    return true;
  }
  const before = cloneBoard(session.game.board);
  const events = session.live.move(action, live.ready);
  if (!events) return true;
  busy = true;
  pressed = null;
  ui.hud({ ...session.game, targets: shownTargets }); // moves drop at once
  live.play(events, before, action.type === 'swap' ? action : null);
  return true;
}

// Something has come to rest: the waiting move, then the matches that can now
// clear, and when all is still, the end of the move.
async function pump() {
  if (!onLevel || !session.game) return;
  if (wanted && !ending) {
    if (performance.now() > wanted.until || tryMove(wanted.action)) wanted = null;
  }
  const before = cloneBoard(session.game.board);
  const chain = ending ? null : session.live.wave(live.ready);
  if (chain) { live.play(chain, before, null); return; }
  if (ending || live.active() || !busy || !session.live.quiet()) return;
  ending = true;
  let was = before;
  try {
    for (const step of session.live.finish()) {
      await playEvents(step.events, drawFrame, theme, speed(), was);
      was = cloneBoard(session.game.board);
      rememberTargets();
      ui.hud({ ...session.game, targets: shownTargets });
    }
    drawFrame(cloneBoard(session.game.board));
    rememberTargets();
    ui.hud(session.game);
    await afterMove();
  } catch (err) {
    console.error(err);
    if (session.game) drawFrame(cloneBoard(session.game.board));
  } finally {
    ending = false;
    busy = live.active();
  }
  if (wanted && onLevel) pump();
}

// A LEVEL AGAINST THE CLOCK (level.seconds): the time runs while the board can be seen.
const TICK = 250;
setInterval(async () => {
  const game = session.game;
  if (!onLevel || document.hidden || !game || game.secondsLeft === undefined || game.status !== 'playing') return;
  if (document.querySelector('.overlay:not([hidden]), .help-card:not([hidden])')) return; // a card is in the way
  if (game.targets.every((t) => t.have >= t.need)) return; // already done; the last gems are landing
  game.secondsLeft = Math.max(0, game.secondsLeft - TICK / 1000);
  ui.hud({ ...game, targets: shownTargets.length ? shownTargets : game.targets });
  if (game.secondsLeft > 0) return;
  game.movesLeft = 0; // time is up: the move being played may still win it
  wanted = null;
  if (busy || ending) return; // (its end settles the level)
  game.status = 'lost';
  await afterMove();
}, TICK);

// A move is over. Out of moves: offer more before the level is closed as a
// loss; if the player buys them the level simply carries on.
async function afterMove() {
  if (session.isOver() && session.game.status === 'lost' && session.game.secondsLeft === undefined && await boosters.outOfMoves()) {
    ui.hud(session.game);
  } else if (session.isOver()) {
    await wait(350); // a moment to see the final board
    await endLevel(() => session.finish()); // settle it, show the finish screen, go Home
  }
}

// THE STUCK GUARD (v51). On 29 Nov. 2026 two levels in a row took no swipes
// on the phone (boosters still worked) and nothing was logged. If swipes keep
// being turned away for the same "not now" reason for STUCK_MS, something
// that should have finished has not: clear it so play goes on, and write
// what it was into the error log (Settings > Export carries it).
const STUCK_TRIES = 3;     // this many swipes in a row turned away ...
const STUCK_MS = 5000;     // ... over at least this long
let stuck = { why: null, n: 0, since: 0, last: 0 };
function noteRefused(why) {
  const now = performance.now();
  if (now - stuck.last < 300) return; // the same gesture, seen twice
  if (stuck.why !== why) stuck = { why, n: 0, since: now, last: now };
  stuck.n++;
  stuck.last = now;
  if (stuck.n < STUCK_TRIES || now - stuck.since < STUCK_MS) return;
  const g = session.game;
  keepError([`unstuck: swipes refused (${why}) ${stuck.n} times over ${Math.round((now - stuck.since) / 1000)} s;`
    + ` busy=${busy} ending=${ending} animating=${live.active()} armed=${boosters.armed()} layout=${Boolean(layout)}`
    + ` status=${g && g.status} movesLeft=${g && g.movesLeft} targets=${g && JSON.stringify(g.targets)}`]);
  session.saveNow && session.saveNow();
  stuck = { why: null, n: 0, since: 0, last: 0 };
  ending = false;
  wanted = null;
  live.clear();
  boosters.disarm();
  busy = false;
  if (!layout) refit();
  if (g) drawFrame(cloneBoard(g.board));
  pump();
}
function noteMoved() { stuck = { why: null, n: 0, since: 0, last: 0 }; }

async function handleAction(action) {
  if (!onLevel) return;
  if (action.type === 'swap' || action.type === 'tap') {
    const why = ending ? 'ending' : session.live.refusal(action, live.ready);
    if (why === 'ending' || why === 'wait' || (why === 'over' && session.game && session.game.status === 'playing')) noteRefused(why);
    else noteMoved();
    if (ending || !tryMove(action)) wanted = { action, until: performance.now() + WAIT_MS };
    return;
  }
  // A booster is played in one piece. 'wake' does nothing on the board: it
  // re-opens the out-of-moves sheet (startLevel).
  if (busy) return;
  busy = true;
  wanted = null;
  try {
    const before = shown;
    const events = action.type === 'booster' ? session.useBooster(action.kind, action.at) : [{ type: 'wake' }];
    if (!events || events.length === 0 || events[0].type === 'invalid') {
      shake();
      drawFrame(before);
    } else {
      await playEvents(events, drawFrame, theme, speed(), before);
      drawFrame(cloneBoard(session.game.board));
    }
    rememberTargets();
    ui.hud(session.game);
    await afterMove();
  } catch (err) {
    console.error(err);
    if (session.game) drawFrame(cloneBoard(session.game.board));
  } finally {
    busy = false;
  }
}

// The target counts as last shown, so they change only when the pieces have
// finished clearing on screen (the moves number changes straight away).
let shownTargets = [];
var shownTally = []; // gems cleared so far, per color (var: drawFrame above may run first)
function rememberTargets() {
  shownTally = [...session.game.tally.cleared];
  shownTargets = session.game.targets.map((t) => ({ ...t }));
}

// Between the acts of a level a curtain closes and opens again.
fx.act = () => {
  const el = document.createElement('div');
  el.className = 'act-curtain';
  el.innerHTML = '<i></i><i></i><b>Act two</b>';
  canvas.parentElement.appendChild(el);
  setTimeout(() => el.remove(), 1500);
};

// Something the level still wants was just collected at cell (x, y): it flies
// up to its count at the top of the screen.
fx.collect = (x, y, cell) => {
  if (!onLevel || !layout) return;
  if (cell.t === 'piece') shownTally[cell.color] = (shownTally[cell.color] || 0) + 1;
  const i = shownTargets.findIndex((t) => t.have < t.need
    && (cell.t === 'piece' ? t.color === cell.color || (cell.fuse !== undefined && t.block === 'propbomb') || (cell.mimic && t.block === 'chameleon') : t.block === cell.kind));
  const chip = i >= 0 ? $('hud-targets').children[i] : null;
  if (!chip) return;
  const r = canvas.getBoundingClientRect();
  const from = {
    x: r.left + layout.originX + (x + 0.5) * layout.cell,
    y: r.top + layout.originY + (y + 0.5) * layout.cell,
  };
  const target = shownTargets[i];
  flyTo((g, size) => drawTargetIcon(g, target, size, theme), layout.cell * 0.8, from, chip,
    620 * speedFactor(), Math.random() * 120 * speedFactor());
};

function shake() {
  canvas.classList.remove('shake');
  void canvas.offsetWidth; // lets the same shake play twice in a row
  canvas.classList.add('shake');
}

attachInput(
  canvas,
  () => layout,
  () => shown,
  handleAction,
  // (while a booster is armed, taps belong to it: see ui/boosters.js)
  () => {
    const no = !onLevel || !layout || !shown || Boolean(boosters.armed());
    if (no && onLevel) noteRefused(!layout ? 'no layout' : !shown ? 'no board' : 'booster armed');
    return no;
  },
  (cell) => { // highlight the cell under the finger
    pressed = cell;
    if (live.active()) live.redraw();
    else if (!ending && shown) drawFrame(shown);
  },
);

// ---- Buttons ----

function startLevel() {
  goLevel();
  rememberTargets();
  // A level closed while the out-of-moves sheet was showing: show it again.
  if (session.isOver()) handleAction({ type: 'wake' });
  // A card for each obstacle the player has not met before (ui/help.js).
  else showLevelIntro(session.game.level, session);
}
initHelp({ session }); // the "?" and "How to play" buttons

// Play: first the level's own screen, where the starting boosters are chosen.
// (A level already begun has had its boosters, so it goes straight on.)
$('home-play').onclick = () => {
  if (session.save.current) { startLevel(); return; }
  // No lives left: the lives sheet (wait, ask the company, or refill).
  if (session.lives && !session.lives.canPlay(Date.now())) { eventUi.openLives(); return; }
  const next = session.peekLevel();
  ui.prelevel(next, session.save, next.bonus ? null : session.market.tierReward(next.tier), eventUi.renderReward);
};
$('pre-play').onclick = () => { $('prelevel').hidden = true; startLevel(); };
$('pre-x').onclick = () => { $('prelevel').hidden = true; };
$('prelevel').onclick = (e) => { if (e.target.id === 'prelevel') $('prelevel').hidden = true; };
$('home-settings').onclick = () => goSettings('');
$('results-next').onclick = () => {
  if (!session.save.current && session.lives && !session.lives.canPlay(Date.now())) { goHome(); eventUi.openLives(); return; }
  startLevel();
};
$('results-home').onclick = () => goHome();
$('settings-back').onclick = () => { ui.hideRoundBanner(); goHome(); };

$('level-quit').onclick = async () => {
  if (busy) return;
  const yes = await ui.confirm('Quit this level? It will count as a loss.', 'Quit level', 'Keep playing');
  if (!yes || busy) return;
  endLevel(() => session.quit()); // counts as a loss; straight back to Home
};

$('settings-update').onclick = () => updateNow();
// Smoothness check (v49): reports, after each move, how evenly frames were drawn.
initFrameCheck(() => Boolean(onLevel && (busy || live.active())));
function showFrameCheckButton() { const b = $('settings-framecheck'); if (b) b.textContent = frameCheckOn() ? 'Turn off' : 'Turn on'; }
$('settings-framecheck').onclick = () => { setFrameCheck(!frameCheckOn()); showFrameCheckButton(); };
showFrameCheckButton();
$('speed-normal').onclick = () => { session.setSetting('speed', 'normal'); ui.settings(session, ''); };
$('speed-fast').onclick = () => { session.setSetting('speed', 'fast'); ui.settings(session, ''); };
// THE GEM SETS (v61, on trial): the button on the level screen shows the next
// set each time it is tapped; Settings lists them all. Kept in the save.
function showGemButtons() {
  const now = currentGems();
  const b = $('level-gems');
  const c = b.querySelector('canvas');
  const g = c.getContext('2d');
  g.clearRect(0, 0, c.width, c.height);
  drawPiece(g, 1, c.width / 2, c.height / 2, c.width, theme);
  b.querySelector('span').textContent = now === 'now' ? 'Old' : now;
  b.setAttribute('aria-label', `Gems: ${now === 'now' ? 'old' : 'set ' + now}. Tap for the next set.`);
  $('settings-gems').replaceChildren(...GEM_CHOICES.map((name) => {
    const x = document.createElement('button');
    x.className = 'btn seg' + (name === now ? ' on' : '');
    x.textContent = name === 'now' ? 'Old' : name;
    x.onclick = () => pickGems(name);
    return x;
  }));
}
async function pickGems(name) {
  session.setSetting('gems', name);
  await useGems(name);
  showGemButtons();
  if (!onLevel || !session.game) return;
  ui.hud({ ...session.game, targets: shownTargets.length ? shownTargets : session.game.targets });
  if (stage && layout) stage.repaint();
  else refit();
}
$('level-gems').onclick = () => pickGems(GEM_CHOICES[(GEM_CHOICES.indexOf(currentGems()) + 1) % GEM_CHOICES.length]);
// THE THROWING STAR (on trial): the star button on the level screen opens a
// small picker with every look of it; Settings lists them too.
const POWER_BUTTONS = [ // piece, name in the save, title
  ['under', 'star', 'Star'],
];
// Settled on 22 Dec. 2026: each uses the first look in its row (bomb A,
// Missile 17, Magic Ball 22, drill 27, arrows 24 and 25, coin 28).
const POWERS_SETTLED = ['show', 'spot', 'prism', 'drill', 'stageleft', 'trapdoor', 'coinflip'];
function powerPicture(kind, look) { // look: a letter, or 'now' for the old one
  const c = document.createElement('canvas');
  c.width = c.height = 132;
  drawArt(c.getContext('2d'), kind === 'spot' ? 'spot-h' : kind, 66, 66, 132, 132, look);
  return c;
}
function powerRow(kind, id, title) {
  return POWER_CHOICES[kind].map((name) => {
    const x = document.createElement('button');
    const said = name === 'now' ? 'Old' : name;
    x.className = 'btn seg power-choice' + (name === currentPower(kind) ? ' on' : '');
    x.setAttribute('aria-label', `${title} ${said}`);
    x.append(powerPicture(kind, name), said);
    x.onclick = () => pickPower(kind, id, name);
    return x;
  });
}
function showPowerButtons() {
  const c = $('level-powers').querySelector('canvas');
  const g = c.getContext('2d');
  g.clearRect(0, 0, c.width, c.height);
  drawArt(g, 'under', c.width / 2, c.height / 2, c.width, c.height);
  const rows = () => POWER_BUTTONS.map(([kind, id, title]) => {
    const row = document.createElement('div');
    row.className = 'power-row';
    row.style.setProperty('--n', Math.min(6, POWER_CHOICES[kind].length));
    row.append(...powerRow(kind, id, title));
    return row;
  });
  $('power-pick').replaceChildren(...rows());
  $('settings-powers').replaceChildren(...rows());
}
async function pickPower(kind, id, name) {
  session.setSetting(id, name);
  await usePower(kind, name);
  showPowerButtons();
  if (!onLevel || !session.game) return;
  boosters.refreshBar();
  if (stage && layout) stage.repaint();
  else refit();
}
function openPowerPick(open) {
  $('power-pick').hidden = !open;
  $('level-powers').setAttribute('aria-expanded', String(open));
}
$('level-powers').onclick = () => openPowerPick($('power-pick').hidden);
document.addEventListener('pointerdown', (e) => { // a tap anywhere else closes it
  if (!e.target.closest('#power-pick, #level-powers')) openPowerPick(false);
}, true);
$('autoshow-on').onclick = () => { session.setSetting('autoShow', true); ui.settings(session, ''); };
$('autoshow-off').onclick = () => { session.setSetting('autoShow', false); ui.settings(session, ''); };

// Hand the player a file to keep.
function downloadText(filename, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

// Today's date as YYYY-MM-DD, for file names.
function today() {
  const d = new Date();
  const two = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

$('settings-export').onclick = () => {
  try {
    downloadText(`places-please-save-${today()}.json`, session.exportText(), 'application/json');
    // Record that an export happened (this stops the reminder on Home).
    if (typeof session.markExported === 'function') session.markExported();
    ui.settings(session, 'Save exported. Keep the file somewhere safe.');
  } catch (err) {
    ui.settings(session, 'Export did not work: ' + err.message);
  }
};

$('settings-import').onclick = () => {
  $('settings-file').value = ''; // so picking the same file twice still works
  $('settings-file').click();
};

$('settings-file').onchange = async (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  const yes = await ui.confirm(
    `Replace your current progress with "${file.name}"? This cannot be undone.`,
    'Replace', 'Cancel');
  if (!yes) return;
  try {
    session.importText(await file.text());
    ui.settings(session, `Imported. You are on level ${session.save.level}.`);
  } catch (err) {
    ui.settings(session, 'That file is not a Places, Please save. Nothing was changed.');
  }
};

$('settings-recovered-btn').onclick = () => {
  if (!session.recovered) return;
  downloadText(`places-please-recovered-${today()}.txt`, session.recovered, 'text/plain');
};

// ---- Start ----

// Wait a moment for the pictures and the PixiJS stage; if either is slow or
// missing the game opens anyway with the simpler drawing.
const within = (p, ms, other) => Promise.race([p, wait(ms).then(() => other)]);
const stageReady = createStage(canvas, theme);
await within(Promise.all([loadArt(), useGems(session.save.settings && session.save.settings.gems),
  ...POWERS_SETTLED.map((kind) => usePower(kind)),
  ...POWER_BUTTONS.map(([kind, id]) => usePower(kind, session.save.settings && session.save.settings[id]))]), 6000, false);
showGemButtons();
showPowerButtons();
stage = await stageReady;
goHome();
eventUi.popNew();

// Lets the game open without a network connection once it has been loaded.
// Offline support. Skipped on this PC (localhost) so that edits show up at once
// while developing; on the phone it is always on.
const onDevPc = ['localhost', '127.0.0.1'].includes(location.hostname) && !location.search.includes('sw=1');
// On this PC only: a handle for testing in the browser (end a level on demand:
// __pp.win() / __pp.lose() while a level is showing).
if (onDevPc) {
  window.__pp = {
    session,
    win: () => { session.game.status = 'won'; return endLevel(() => session.finish()); },
    lose: () => endLevel(() => session.quit()),
    jam: () => { ending = true; }, // test the stuck guard: swipes are then refused until it clears
  };
}
if ('serviceWorker' in navigator && !onDevPc) {
  // updateViaCache 'none': always ask the server for sw.js itself, never an
  // HTTP-cached copy, so a new version is noticed at once.
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then((reg) => {
    // An iPhone keeps a home-screen app paused instead of restarting it, so
    // "close and reopen" may never look for a new version. Look each time
    // the app comes back on screen.
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
  }).catch(() => {});
  // A new version has taken over: reload into it, but only on Home with no
  // card open, never in the middle of a level.
  let hadVersion = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadVersion) { hadVersion = true; return; } // the very first install: nothing old is showing
    newVersionReady = true;
    reloadIfIdle();
  });
  setInterval(reloadIfIdle, 2000);
}
