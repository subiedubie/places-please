// THE LEADERBOARD SCREEN for the races (race), the Quick Change sprints
// (sprint) and Callbacks (bracket); rules in meta/events/race.js,
// sprint.js and bracket.js. A painted place fills the screen (a stadium, a
// garden or a mountain top: `place` in config/events.js, pictures made by
// tools/art/pack_longrun.py). Three animals stand on its podium; the board is
// an ivory sheet that you drag up over them:
//   race / sprint  the top three on the podium, a big "you" card (your
//                  place, how many points to pass the player above), then
//                  the whole board with each place's prize
//   bracket        you against this round's opponent, the three rounds
// An event on offer (sprint, bracket) shows what it is and a Start button.
// Since the last look: your score counts up and a climb in places is called.
// When there is something new, a "Tap to count!" ring waits on your own
// card first; the player's tap (or a moment) sets the count off.
import {
  openGame, panel, bigText, burst, sparks, floaters, rr, ease, clamp01, TAU, HOUSE,
} from './kit.js';
import {
  youFace, faceOf, token, ordinal, num, clockText, prizeTag, counter, seenNote, startEvent,
  scroller, footer, powerIcon, emoji,
} from './showkit.js';
import { PAINT, loadPics, pieces, signBox, fitText } from './painted.js';
import { BALLOON_ART as SIGN_ART } from '../../art/balloon.js'; // (the carved sign is on that sheet)
import { LONGRUN } from '../../art/longrun.js';

const ROW_H = 50;
const MAX_W = 520; // the podium and the board are never wider than this
const REFRESH = 2; // seconds between looks at the rivals' scores

// ---- Look (tunable) ----
const LOOK = {
  behind: '#cfe9f7',                           // before the picture is here
  words: PAINT.words, quiet: '#8a5a4a', you: '#1f7a35',
  sheet: ['#fffdf6', '#fdf1da'],               // the board's sheet
  row: 'rgba(240,215,170,.38)',                // every other row
  rowYou: 'rgba(110,220,130,.4)', rowYouEdge: '#2fb24a',
  card: ['#fff6e6', '#fbe3bd'], cardPaid: ['#f1fbe9', '#cfeec6'], // your card; while your place pays
  ahead: ['#f1fbe9', '#cfeec6'], level: HOUSE.ivory, // the two versus cards
  medals: [['#ffe27a', '#e09a10'], ['#f4f6fb', '#a9b3c8'], ['#f3b98a', '#b8672c']],
  veil: 'rgba(255,246,226,.6)',                // behind the prize list
  line: 'rgba(173,127,42,.55)', lineYou: '#2fb24a', // the bracket's lines
  empty: HOUSE.cream,                          // a bracket seat not filled yet
  edge: 'rgba(0,0,0,0)',                       // (words here have no edge)
};
// Each place: how far down its picture the podium stands (share of the
// height), how deep the feet are on the steps (podium pixels, 1000 wide),
// the colors that drift in the air, and size: an animal made smaller.
const PLACES = {
  stadium: { base: 0.47, feet: 12, air: ['#ff5a7a', '#ffd23a', '#3aa8ff', '#5ad46a', '#c86aff'] },
  garden: { base: 0.46, feet: 26, size: [1, 1, 0.8], air: ['#ff9ac0', '#fff', '#ffd76a'] },
  mountain: { base: 0.47, feet: 10, air: ['#ffe9a8', '#ffc9a0', '#fff'] },
};
const PLACE_ON = [2, 1, 3];  // who stands on the left, middle and right step
const TALL = 0.4;            // the animals' height, in podium widths
const WAIT_PX = 405;         // that height on the sheet

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const art = {}; // place -> its pictures
let sign = null;
function loadArt(place) {
  if (!art[place]) art[place] = loadPics({ bg: `longrun-bg-${place}`, sheet: `longrun-${place}` });
  if (!sign) sign = loadPics({ sheet: 'balloon' });
  return art[place];
}

export function openBoard(api) {
  let v = api.view();
  if (!v || !v.game) return null;
  const place = LONGRUN[v.game.place] ? v.game.place : 'stadium';
  const pics = loadArt(place);
  const A = LONGRUN[place], P = PLACES[place];
  const piece = pieces(sign, SIGN_ART);
  const g = openGame({ title: v.title, top: LOOK.behind, bottom: LOOK.behind, onClose: () => api.changed() });
  g.root.classList.add('mg-painted', 'mg-pale'); // the picture fills the screen (ui/games/games.css)
  const still = reduced();
  const fx = [];
  const words = [];
  const sc = scroller();
  const seen = seenNote(api, v);
  const before = seen.get();
  const you = () => (v.rows || []).find((r) => r.you);
  const myScore = counter(before && Number.isFinite(before.score) ? Math.min(before.score, you()?.score ?? 0) : you()?.score ?? 0);
  const shownScores = new Map(); // name -> counter, for the podium
  let showPrizes = false;
  let since = 0;
  let intro = still ? 1 : 0; // the animals hop on, 0..1
  let cardPop = 0;
  const cheers = [0, 0, 0];  // seconds of cheering left, by step
  const L = {};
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
    L.top = Math.max(L.signY + L.signH / 2, seq ? seq.getBoundingClientRect().bottom - root.top : 0) + 4;
    L.foot = g.foot.getBoundingClientRect().top - root.top - 6;
    const room = Math.max(150, (L.foot - L.top) * 0.5); // for the podium and who is on it
    L.pw = Math.min(L.w * 0.94, (room - 40) / 0.78);
    L.podH = (L.pw * A.at.podium[3]) / 1000;
    L.base = L.top + 24 + L.pw * (TALL + 0.05) + L.podH;
  }
  g.onResize = layout;
  layout();

  function noteSeen() {
    const me = you();
    if (me) seen.set({ place: me.place, score: me.score });
  }

  function refresh(first) {
    const old = you();
    v = api.view();
    if (!v || !v.game) { g.close(); return; }
    const me = you();
    if (me) {
      myScore.to = me.score;
      if (!first && old && me.place < old.place) {
        words.push({ text: `Up to ${ordinal(me.place)}!`, x: g.w / 2, y: L.cardY || 300, age: 0, size: 26, color: '#fff', stroke: '#1f7a35', life: 1.6 });
        cardPop = 1;
      }
    }
    const G = v.game;
    if (G.mode === 'race' && G.multMax > 1) g.chip(`x${G.mult}`);
    if (G.mode === 'sprint' && G.power && v.rows) g.chip(num(me?.score ?? 0), (c, x, y, s) => powerIcon(c, G.power, x, y, s));
    buttons();
  }

  let shownButtons = '';
  function buttons() {
    const key = `${v.state}|${Boolean(v.rows)}|${showPrizes}`;
    if (key === shownButtons) return; // (nothing to change)
    shownButtons = key;
    const G = v.game;
    const extra = [];
    if ((v.prizes || []).length > 1) extra.push({ text: showPrizes ? 'Board' : 'Prizes', onClick: () => { showPrizes = !showPrizes; buttons(); } });
    if (v.state === 'offer') {
      g.buttons([...extra, { text: 'Start', cls: 'primary', onClick: () => { startEvent(api); refresh(false); cheers.fill(2); burst(fx, g.w / 2, g.h * 0.3, { n: 40, kind: 'star', speed: 360, size: 6, life: 1.1 }); } }]);
      window.dispatchEvent(new Event('resize'));
      return;
    }
    if (G.mode !== 'race' && !v.rows) { g.buttons(extra); window.dispatchEvent(new Event('resize')); return; }
    footer(g, api, extra);
  }
  refresh(true);
  window.dispatchEvent(new Event('resize')); // (the painted style makes the canvas taller)

  // Since the last look: count your score up and call a climb in places.
  // All of it waits for the player's tap (see g.draw); until then your
  // score shows what it showed last time.
  const me0 = you();
  let started = !(before && me0 && (myScore.v !== me0.score || (before.place && me0.place !== before.place)));
  let asked = false;   // the "Tap to count!" ring has been put up
  let told = false;    // g.showDone has been called
  let callDue = false; // the climb (or fall) in places has yet to be called
  if (!started) callDue = true;
  function go() {
    started = true;
    if (!(before && you())) { callDue = false; return; }
    const me = you();
    setTimeout(() => { callDue = false; }, 900);
    if (before.place && me.place < before.place) {
      setTimeout(() => {
        words.push({ text: `▲ ${before.place - me.place} place${before.place - me.place === 1 ? '' : 's'}!`, x: g.w / 2, y: L.cardY || 300, age: 0, size: 30, color: '#fff', stroke: '#1f7a35', life: 1.8 });
        cardPop = 1;
        burst(fx, g.w / 2, L.cardY || 300, { n: 30, colors: ['#7affa0', '#fff', '#ffe070'], kind: 'star', speed: 280, size: 5, life: 1 });
      }, 700);
    } else if (before.place && me.place > before.place) {
      setTimeout(() => g.toast(`Rivals passed you: ${ordinal(before.place)} → ${ordinal(me.place)}. Win levels to climb back!`, 2600), 600);
    }
  }
  noteSeen();

  g.onDrag = {
    start(x, y) { sc.start(y); },
    move(x, y) { sc.move(y); },
    end() { sc.end(); },
    cancel() { sc.end(); },
  };
  g.onTap = (x, y) => {
    if (showPrizes) { showPrizes = false; buttons(); return; }
    // A tap on an animal: it cheers.
    if (y > L.top && y < L.sheetY) cheers[x < L.cx - L.pw / 6 ? 0 : x > L.cx + L.pw / 6 ? 2 : 1] = 1.8;
    burst(fx, x, y, { n: 8, colors: ['#fff', '#ffe070'], speed: 120, size: 3, gravity: 0, life: 0.4 });
  };

  // ---- drawing ----
  function backdrop(ctx, t) {
    ctx.fillStyle = LOOK.behind;
    ctx.fillRect(0, 0, g.w, g.h);
    if (!pics.ok()) return;
    const { naturalWidth: w, naturalHeight: h } = pics.bg;
    const at = P.base * h;
    const k = Math.max(g.w / w, L.base / at, (g.h - L.base) / (h - at));
    ctx.drawImage(pics.bg, (g.w - w * k) / 2, L.base - at * k, w * k, h * k);
    // confetti, petals or motes in the air
    if (still) return;
    for (let i = 0; i < 16; i++) {
      const fall = (t * (0.035 + (i % 5) * 0.008) + i * 0.137) % 1;
      const x = ((i * 0.618) % 1) * g.w + Math.sin(t * 0.8 + i * 2) * 14;
      ctx.save();
      ctx.translate(x, fall * (L.base + 20));
      ctx.rotate(t * (0.6 + (i % 3) * 0.5) + i);
      ctx.globalAlpha = 0.85 * Math.min(1, fall * 8, (1 - fall) * 5);
      ctx.fillStyle = P.air[i % P.air.length];
      const turn = Math.abs(Math.cos(t * 2 + i));
      if (place === 'stadium') ctx.fillRect(-4, -2.5 * turn, 8, 5 * turn + 0.5);
      else { ctx.beginPath(); ctx.ellipse(0, 0, place === 'garden' ? 5 : 2.5, place === 'garden' ? 3 : 2.5, 0, 0, TAU); ctx.fill(); }
      ctx.restore();
    }
  }

  // One of the three animals, its feet at (x, y).
  function animal(ctx, i, x, y, tall, cheer, t) {
    if (!pics.ok()) return;
    const n = `${i}${cheer ? 'cheer' : 'wait'}`;
    const [ax, ay, aw, ah] = A.at[n];
    const k = (tall / WAIT_PX) * (P.size ? P.size[i] : 1);
    ctx.fillStyle = 'rgba(60,30,20,.22)';
    ctx.beginPath(); ctx.ellipse(x, y - 1, tall * 0.27, tall * 0.035, 0, 0, TAU); ctx.fill();
    const hop = still ? 0 : cheer ? Math.abs(Math.sin(t * 6.5 + i)) * tall * 0.07 : 0;
    const breathe = still || cheer ? 0 : Math.sin(t * 2.4 + i * 1.7) * 0.012;
    const w = aw * k * (1 - breathe), h = ah * k * (1 + breathe);
    ctx.drawImage(pics.sheet, ax, ay, aw, ah, x - A.feet[n] * k, y - hop - h, w, h);
  }

  // The podium with the three animals; the top three's names on it.
  function podium(ctx, dt, t) {
    const k = L.pw / 1000;
    const x0 = L.cx - L.pw / 2, y0 = L.base - L.podH;
    if (pics.ok()) {
      intro = Math.min(1, intro + dt * 1.1);
      const [px, py, pw, ph] = A.at.podium;
      ctx.drawImage(pics.sheet, px, py, pw, ph, x0, y0, L.pw, L.podH);
    }
    const rows = v.rows;
    for (const i of [0, 2, 1]) {
      cheers[i] = Math.max(0, cheers[i] - dt);
      const r = rows && rows[PLACE_ON[i] - 1];
      // the winner cheers now and then; so do you, when you are up there
      const cheer = cheers[i] > 0 || (!still && (i === 1 || (r && r.you)) && (t + i * 1.7) % 5 < 1.9);
      const inK = still ? 1 : ease.outBack(clamp01(intro * 2.2 - PLACE_ON[i] * 0.3));
      const [sx, sy] = A.steps[i];
      if (inK > 0) animal(ctx, i, x0 + sx * k, y0 + (sy + P.feet) * k, L.pw * TALL * inK, cheer, t);
    }
    if (!rows) return L.base + 12;
    // the names
    const w = L.pw / 3 - 7, h = 44;
    for (let i = 0; i < 3; i++) {
      const r = rows[PLACE_ON[i] - 1];
      if (!r) continue;
      let c = shownScores.get(r.name);
      if (!c) { c = counter(0); shownScores.set(r.name, c); }
      c.to = r.score;
      c.step(dt);
      const x = x0 + A.steps[i][0] * k, y = L.base - 18;
      ctx.fillStyle = 'rgba(60,30,10,.3)'; rr(ctx, x - w / 2, y + 3, w, h, 13); ctx.fill();
      ctx.fillStyle = r.you ? LOOK.rowYouEdge : '#efbd55'; rr(ctx, x - w / 2, y, w, h, 13); ctx.fill();
      const f = ctx.createLinearGradient(0, y, 0, y + h);
      const q = r.you ? LOOK.ahead : LOOK.sheet;
      f.addColorStop(0, q[0]); f.addColorStop(1, q[1]);
      ctx.fillStyle = f; rr(ctx, x - w / 2 + 2.5, y + 2.5, w - 5, h - 5, 11); ctx.fill();
      medal(ctx, x, y - 6, 11, PLACE_ON[i]);
      fitText(ctx, r.you ? 'You' : r.name, x, y + 16, 16, w - 12, r.you ? LOOK.you : LOOK.words);
      bigText(ctx, num(c.shown), x, y + 33, 17, r.you ? LOOK.you : LOOK.words, LOOK.edge);
    }
    return L.base + 34;
  }

  function medal(ctx, x, y, r, n) {
    ctx.fillStyle = '#8a5a14'; ctx.beginPath(); ctx.arc(x, y + 1.2, r + 1.4, 0, TAU); ctx.fill();
    const f = ctx.createLinearGradient(0, y - r, 0, y + r);
    f.addColorStop(0, LOOK.medals[n - 1][0]); f.addColorStop(1, LOOK.medals[n - 1][1]);
    ctx.fillStyle = f; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    bigText(ctx, String(n), x, y + 0.8, r * 1.45, PAINT.dark, LOOK.edge);
  }

  function youCard(ctx, dt, y) {
    const rows = v.rows || [];
    const me = you();
    if (!me) return y;
    const W = L.w;
    cardPop = Math.max(0, cardPop - dt * 1.5);
    const s = 1 + 0.05 * Math.sin(cardPop * Math.PI);
    const h = 108;
    L.cardY = y + 20 - sc.y;
    ctx.save();
    ctx.translate(L.cx, y + h / 2);
    ctx.scale(s, s);
    ctx.translate(-L.cx, -(y + h / 2));
    panel(ctx, L.x + 14, y, W - 28, h, 18, me.prize ? LOOK.cardPaid : LOOK.card);
    token(ctx, youFace(v.game.avatar), L.x + 54, y + 40, 28, true, 0.3);
    L.tapAt = { x: L.x + 54, y: y + 40 - sc.y }; // (on screen: the sheet is scrolled)
    bigText(ctx, ordinal(me.place), L.x + 54, y + 88, 24, LOOK.words, LOOK.edge);
    if (started) myScore.step(dt);
    const x = L.x + 98, room = W - 98 - 26;
    const unit = v.game.mode === 'race' ? 'points' : 'fired';
    bigText(ctx, num(myScore.shown), x, y + 28, 34, LOOK.words, LOOK.edge, 'left');
    ctx.save();
    ctx.font = '34px Signika, system-ui, sans-serif';
    const wNum = ctx.measureText(num(myScore.shown)).width;
    ctx.restore();
    bigText(ctx, unit, x + 8 + wNum, y + 32, 17, LOOK.quiet, LOOK.edge, 'left');
    const above = rows[me.place - 2];
    let line;
    if (!above) {
      const below = rows[me.place];
      const by = below ? me.score - below.score : 0;
      line = me.score === 0 ? 'Score one to take the lead!' : by > 0 ? `You lead by ${num(by)}!` : 'Level at the top: a tie goes to you!';
    } else {
      line = `${num(Math.max(1, above.score - me.score))} more to pass ${above.name}`;
    }
    fitText(ctx, line, x, y + 60, 18, room, LOOK.words, LOOK.edge, 'left');
    // what this place pays, or what the next paid place needs
    if (me.prize && me.score > 0) {
      bigText(ctx, 'Pays', x, y + 87, 16, LOOK.quiet, LOOK.edge, 'left');
      prizeTag(ctx, me.prize, x + 40 + (room - 40) / 2, y + 87, 17, false, W < 350 ? 1 : 2, x + room);
    } else {
      const paid = rows.filter((r) => r.prize);
      const lastPaid = paid[paid.length - 1];
      if (lastPaid) fitText(ctx, `${num(Math.max(1, lastPaid.score - me.score))} more for a prize (${ordinal(lastPaid.place)})`, x, y + 87, 16, room, LOOK.quiet, LOOK.edge, 'left');
    }
    ctx.restore();
    return y + h + 14;
  }

  function list(ctx, y) {
    const rows = v.rows || [];
    const W = L.w;
    const right = L.x + W - 24;
    rows.forEach((r, i) => {
      const ry = y + i * ROW_H;
      if (ry - sc.y > g.h || ry - sc.y < -ROW_H) return; // off screen
      if (r.you || i % 2 === 0) {
        ctx.fillStyle = r.you ? LOOK.rowYou : LOOK.row;
        rr(ctx, L.x + 12, ry, W - 24, ROW_H - 4, 14); ctx.fill();
      }
      if (r.you) { ctx.strokeStyle = LOOK.rowYouEdge; ctx.lineWidth = 2; rr(ctx, L.x + 12, ry, W - 24, ROW_H - 4, 14); ctx.stroke(); }
      const mid = ry + (ROW_H - 4) / 2;
      const color = r.you ? LOOK.you : LOOK.words;
      if (r.place <= 3) medal(ctx, L.x + 36, mid, 13, r.place);
      else bigText(ctx, String(r.place), L.x + 36, mid, 18, LOOK.quiet, LOOK.edge);
      token(ctx, r.you ? youFace(v.game.avatar) : faceOf(r.name), L.x + 76, mid, 18, r.you);
      bigText(ctx, num(r.score), right, mid, 20, color, LOOK.edge, 'right');
      const px = right - 92;
      if (r.prize) prizeTag(ctx, r.prize, px, mid, 15, false, 1);
      fitText(ctx, r.you ? 'You' : r.name, L.x + 102, mid, 18, (r.prize ? px - 44 : right - 60) - (L.x + 102), color, LOOK.edge, 'left');
    });
    return y + rows.length * ROW_H + 10;
  }

  function prizeLadder(ctx) {
    const W = L.w;
    const list2 = v.prizes || [];
    const ph = 92 + list2.length * 46;
    const py = Math.max(L.top + 6, (L.top + L.foot - ph) / 2);
    ctx.fillStyle = LOOK.veil;
    ctx.fillRect(0, 0, g.w, g.h);
    panel(ctx, L.x + 14, py, W - 28, ph, 22, LOOK.sheet);
    bigText(ctx, 'Prizes', L.cx, py + 28, 26, LOOK.words, LOOK.edge);
    const me = you();
    list2.forEach((p, i) => {
      const y = py + 72 + i * 46;
      const mine = me && me.place >= p.place && me.place <= (p.to ?? p.place);
      if (mine || i % 2 === 0) { ctx.fillStyle = mine ? LOOK.rowYou : LOOK.row; rr(ctx, L.x + 24, y - 21, W - 48, 42, 13); ctx.fill(); }
      const top3 = p.place <= 3 && !p.to;
      if (top3) medal(ctx, L.x + 46, y, 13, p.place);
      bigText(ctx, p.to ? `${ordinal(p.place)} to ${ordinal(p.to)}` : ordinal(p.place), L.x + (top3 ? 68 : 34), y, 19, mine ? LOOK.you : LOOK.words, LOOK.edge, 'left');
      prizeTag(ctx, p.reward, L.x + W - 40, y, 17, false, 3, L.x + W - 32);
    });
    bigText(ctx, 'Tap to close', L.cx, py + ph - 16, 15, LOOK.quiet, LOOK.edge);
  }

  // An event on offer, or between runs (sprint, bracket).
  function offerCard(ctx, y) {
    const G = v.game;
    const W = L.w, max = W - 48;
    const say = (text, dy, size, color = LOOK.words) => fitText(ctx, text, L.cx, y + dy, size, max, color);
    if (G.mode === 'sprint') {
      powerIcon(ctx, G.power, L.cx - 80, y + 38, 56);
      bigText(ctx, `${G.minutes} minutes`, L.cx - 42, y + 38, 30, LOOK.words, LOOK.edge, 'left');
      say('Fire more of these than four rivals,', 88, 18);
      say('in levels you win.', 112, 18);
    } else {
      for (let i = 0; i < G.entrants; i++) token(ctx, faceOf('entrant' + i), L.cx + (i - (G.entrants - 1) / 2) * Math.min(42, (W - 40) / G.entrants), y + 28, 18, false);
      say(`${G.entrants} hopefuls, ${G.rounds} rounds`, 66, 24);
      say(`${G.roundMinutes} minutes a round. Fire power-ups`, 94, 18);
      say('on first tries to go through.', 116, 18);
    }
    const prize = (v.prizes || [])[0];
    if (prize) {
      say('First prize', 146, 16, LOOK.quiet);
      prizeTag(ctx, prize.reward, L.cx, y + 174, 22, false, 3);
    }
    const more = v.state === 'offer' ? `${G.left} of ${G.perDay} left today` : 'All used today. Back tomorrow!';
    const lastLine = G.mode === 'sprint'
      ? (G.last ? `Last sprint: ${ordinal(G.last)}` : '')
      : (G.last === 'won' ? 'Last time: you won it!' : G.last ? `Last time: out in round ${G.last}` : '');
    say(more, 212, 18);
    if (lastLine) say(lastLine, 236, 16, LOOK.quiet);
    return y + 252;
  }

  // Bracket: you against this round's opponent, each with an animal on the card.
  const sides = () => ({ me: (v.rows || []).find((r) => r.you), them: (v.rows || []).find((r) => !r.you) });
  function versus(ctx, dt, t) {
    const G = v.game;
    const { me, them } = sides();
    const lead = me && them ? me.score - them.score : 0;
    // the three rounds
    const cw = Math.min(92, (L.w - 36) / G.rounds);
    let y = L.top + 26;
    for (let i = 0; i < G.rounds; i++) {
      const x = L.cx + (i - (G.rounds - 1) / 2) * (cw + 6);
      const done = i < G.round, cur = i === G.round;
      panel(ctx, x - cw / 2, y, cw, 30, 15, done ? ['#8fe07a', '#2f9e45'] : cur ? ['#d8435a', '#8e1426'] : LOOK.level);
      bigText(ctx, i === G.rounds - 1 ? 'Final' : `Round ${i + 1}`, x, y + 16, 16, done || cur ? '#fff' : LOOK.quiet, LOOK.edge);
    }
    const h = 92, w = L.w / 2 - 18;
    const tall = Math.min(L.w * 0.36, Math.max(70, (L.foot - L.top) * 0.6 - h - 80));
    y += 38 + tall * 1.14;
    [[0, me, L.x + 12 + w / 2, lead >= 0], [2, them, L.x + L.w - 12 - w / 2, lead < 0]].forEach(([i, r, x, ahead]) => {
      cheers[i] = Math.max(0, cheers[i] - dt);
      const mine = i === 0;
      const some = r && r.score > 0;
      animal(ctx, i, x, y + 5, tall, cheers[i] > 0 || (!still && ahead && some && (t + i) % 4 < 2.4), t);
      panel(ctx, x - w / 2, y, w, h, 20, ahead && some ? LOOK.ahead : LOOK.level);
      token(ctx, mine ? youFace(G.avatar) : faceOf(r ? r.name : '?'), x - w / 2 + 34, y + 32, 21, mine);
      fitText(ctx, mine ? 'You' : r ? r.name : '', x - w / 2 + 62, y + 32, 18, w - 72, mine ? LOOK.you : LOOK.words, LOOK.edge, 'left');
      if (mine && started) myScore.step(dt);
      bigText(ctx, num(mine ? myScore.shown : r ? r.score : 0), x, y + 70, 32, mine ? LOOK.you : LOOK.words, LOOK.edge);
      if (mine) { L.tapAt = { x: x - w / 2 + 34, y: y + 32 }; L.cardY = y; }
    });
    // the VS medallion
    ctx.save();
    ctx.translate(L.cx, y + h / 2);
    if (!still) ctx.rotate(Math.sin(t * 2) * 0.08);
    ctx.fillStyle = '#8a5a14'; ctx.beginPath(); ctx.arc(0, 2, 24, 0, TAU); ctx.fill();
    ctx.fillStyle = '#f0c05a'; ctx.beginPath(); ctx.arc(0, 0, 24, 0, TAU); ctx.fill();
    const f = ctx.createLinearGradient(0, -20, 0, 20);
    f.addColorStop(0, '#d8435a'); f.addColorStop(1, '#8e1426');
    ctx.fillStyle = f; ctx.beginPath(); ctx.arc(0, 0, 20.5, 0, TAU); ctx.fill();
    bigText(ctx, 'VS', 0, 1, 19, PAINT.cream, PAINT.dark);
    ctx.restore();
    return y + h + 14;
  }
  function versusMore(ctx, t, y) {
    const { me, them } = sides();
    const lead = me && them ? me.score - them.score : 0;
    const msg = lead > 0 ? `Ahead by ${lead}! Keep firing.` : lead === 0 ? (me && me.score > 0 ? 'Level! A tie goes to you.' : 'Fire power-ups on first tries!') : `${-lead} behind: fire power-ups on first tries!`;
    fitText(ctx, msg, L.cx, y + 10, 19, L.w - 40, lead >= 0 && me && me.score > 0 ? LOOK.you : LOOK.words);
    const prize = (v.prizes || [])[0];
    if (prize) {
      bigText(ctx, 'Win all three:', L.cx - 8, y + 44, 17, LOOK.quiet, LOOK.edge, 'right');
      prizeTag(ctx, prize.reward, L.cx + 84, y + 44, 18, false, 2, L.x + L.w - 14);
    }
    return tree(ctx, t, y + 70, me, them);
  }

  // The bracket of eight: your path lit up to the trophy.
  function tree(ctx, t, y0, me, them) {
    const G = v.game;
    const W = L.w;
    const h = 236;
    ctx.fillStyle = LOOK.row; rr(ctx, L.x + 16, y0, W - 32, h, 16); ctx.fill();
    const cols = G.rounds + 1; // 8, 4, 2, then the winner
    const colX = (c) => L.x + 44 + (c * (W - 120)) / (cols - 1);
    const slotY = (c, i) => {
      const n = 2 ** (G.rounds - c);
      return y0 + 14 + ((i + 0.5) * (h - 28)) / n;
    };
    for (let c = 0; c < cols; c++) {
      const n = 2 ** (G.rounds - c);
      for (let i = 0; i < n; i++) {
        const x = colX(c);
        const y = slotY(c, i);
        // the line to the next round
        if (c < cols - 1) {
          const ny = slotY(c + 1, Math.floor(i / 2));
          const mine = i === 0 && c < G.round;
          ctx.strokeStyle = mine ? LOOK.lineYou : LOOK.line;
          ctx.lineWidth = mine ? 3 : 1.5;
          ctx.beginPath(); ctx.moveTo(x + 9, y); ctx.lineTo((x + colX(c + 1)) / 2, y); ctx.lineTo((x + colX(c + 1)) / 2, ny); ctx.lineTo(colX(c + 1) - 9, ny); ctx.stroke();
        }
        if (c === cols - 1) { emoji(ctx, '🏆', x, y, 40); continue; }
        // who sits here: you on the top line as far as you have got
        const youHere = i === 0 && c <= G.round;
        const rival = c === G.round && i === 1 && them;
        const r = c === 0 ? 12 : 15;
        if (youHere) token(ctx, youFace(G.avatar), x, y, r, true, c === G.round ? 0.5 + 0.4 * Math.sin(t * 4) : 0);
        else if (rival) token(ctx, faceOf(them.name), x, y, r, false);
        else if (c === 0) token(ctx, faceOf(`entrant${i}`), x, y, r, false);
        else { ctx.fillStyle = LOOK.empty; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); bigText(ctx, '?', x, y + 1, 17, LOOK.quiet, LOOK.edge); }
      }
    }
    return y0 + h + 14;
  }

  // The carved sign: the event's name, and the time left under it.
  function drawSign(ctx) {
    if (!sign.ok()) return;
    const b = signBox(SIGN_ART, L.cx, L.signY, L.signW);
    piece(ctx, 'sign', L.cx, L.signY, L.signW);
    const [a, more] = v.title.split(': '); // "Quick Change: Grenades" goes on two lines
    if (more) {
      fitText(ctx, a, L.cx, b.y + b.h * 0.27, b.h * 0.36, b.w - 10, PAINT.words);
      fitText(ctx, more, L.cx, b.y + b.h * 0.71, b.h * 0.46, b.w - 10, PAINT.words);
    } else fitText(ctx, a, L.cx, b.y + b.h * 0.52, b.h * 0.6, b.w - 10, PAINT.words);
    if (v.endsAt) clockText(ctx, v.endsAt, L.cx, L.signY + L.signH / 2 + 10, 14);
  }

  g.draw = (ctx, dt, t) => {
    since += dt;
    if (since > REFRESH) { since = 0; refresh(false); if (!v || !v.game) return; }
    const vs = v.rows && v.game.mode === 'bracket';
    sc.step(dt);
    backdrop(ctx, t);
    const y0 = vs ? versus(ctx, dt, t) : podium(ctx, dt, t);
    // the sheet: it slides up to just under the sign, then what is on it moves
    const topY = Math.max(L.top + 26, y0 - sc.y);
    L.sheetY = topY;
    ctx.fillStyle = 'rgba(60,30,10,.25)'; rr(ctx, L.x + 3, topY - 3, L.w - 6, g.h, 24); ctx.fill();
    ctx.fillStyle = '#d7a944'; rr(ctx, L.x + 4, topY, L.w - 8, g.h, 24); ctx.fill();
    const f = ctx.createLinearGradient(0, topY, 0, g.h);
    f.addColorStop(0, LOOK.sheet[0]); f.addColorStop(1, LOOK.sheet[1]);
    ctx.fillStyle = f; rr(ctx, L.x + 7, topY + 3, L.w - 14, g.h, 21); ctx.fill();
    ctx.save();
    ctx.beginPath(); ctx.rect(0, topY + 4, g.w, g.h); ctx.clip();
    ctx.translate(0, -sc.y);
    let bottom;
    if (!v.rows) bottom = offerCard(ctx, y0 + 12);
    else if (vs) bottom = versusMore(ctx, t, y0 + 16);
    else bottom = list(ctx, youCard(ctx, dt, y0 + 14));
    ctx.restore();
    // the rows fade out above the buttons
    const fade = ctx.createLinearGradient(0, L.foot - 22, 0, L.foot);
    fade.addColorStop(0, 'rgba(253,241,218,0)'); fade.addColorStop(1, LOOK.sheet[1]);
    ctx.fillStyle = fade;
    ctx.fillRect(L.x + 7, L.foot - 22, L.w - 14, g.h - L.foot + 22);
    drawSign(ctx);
    sparks(ctx, fx, dt);
    floaters(ctx, words, dt);
    sc.max = Math.max(0, bottom - L.foot + 14);
    sc.clamp();
    if (showPrizes) prizeLadder(ctx);
    // before the tap: the ring on your card (the frame loop keeps going)
    if (!started && !asked) {
      asked = true;
      const at = L.tapAt || { x: g.w / 2, y: g.h / 2 };
      g.waitTap(at.x, at.y, 'Tap to count!').then(go);
    }
    // the count is up and the places called: moment over
    if (!told && started && !callDue && myScore.v === myScore.to) { told = true; g.showDone(); }
  };
  return g;
}
