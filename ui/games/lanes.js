// THE LANES SCREEN for Opening Night Dash (dash) and the Ghost Light Run
// (streak with lanes); rules in meta/events/dash.js and streak.js.
// Every racer has a lane climbing up the stage toward the chest on the
// finish line; one rung per win. When the screen opens, everyone climbs
// from where they were the last time you looked to where they are now.
// The dash pays the first three home; a staged streak pays each stage
// (and starts the stage again if a rival gets there first).
// When there is a climb to show, everyone keeps the place they had, then
// climbs by themselves; the place badge on every token counts up or down as
// racers pass each other, so the new standings show without a tap.
import {
  openGame, panel, bigText, ribbon, chest, burst, sparks, floaters, rays, backdrop, rr,
  ease, clamp01, lerp, TAU, HOUSE,
} from './kit.js';
import {
  youFace, faceOf, token, ordinal, num, clockText, drawReward, seenNote, startEvent, footer, bar,
} from './showkit.js';

const MAX_W = 520;
const CLIMB_SECONDS = 1.4; // how long the "since you last looked" climb takes
const REFRESH = 2;
const START_BEAT_MS = 600; // the old standings stay up this long before the climb
const BADGE_POP_S = 0.45;  // a place badge swells this long when it changes

// The colors of this screen (v59: a light stage of pale wood, never dark).
const LOOK = {
  pageTop: '#fcf5ea', pageBottom: '#f5e4d0',          // the page behind the lanes
  lane: ['rgba(214,170,110,.30)', 'rgba(214,170,110,.12)'], // a lane of pale stage floor
  laneYou: ['rgba(62,190,110,.32)', 'rgba(62,190,110,.10)'], // your lane, a mint tint
  laneEdge: 'rgba(173,127,42,.35)',                   // the thin gold edge round a lane
  rungTop: 'rgba(150,100,45,.28)',                     // the rungs on the floor
  trailYou: 'rgba(47,178,74,.75)', trail: 'rgba(230,160,30,.65)', trailEnd: 'rgba(230,160,30,0)',
  check: ['#fff', '#9e3c55'],                          // the finish line squares
  rays: 'rgba(240,180,60,.30)', raysOpen: 'rgba(240,180,60,.45)', raysCur: 'rgba(240,180,60,.35)',
  pipDone: ['#3ee07a', '#0a8a3a'], pipCur: ['#ff6a9a', '#b0103c'], pipLater: HOUSE.ivory,
  prize: [['#ffcf3a', '#c07a00'], ['#e4e8f4', '#8a92ae'], ['#e8a060', '#9a4a18']], // gold, silver, bronze
  badge: ['#ffd21a', '#d8dcea', '#e0904a', '#c9b8a0'], // place badges: 1st, 2nd, 3rd, the rest
  name: HOUSE.ink, nameYou: '#1f8a44', count: HOUSE.roseDark, // words under the lanes
  msg: HOUSE.roseDark, msgLead: '#1f8a44', since: HOUSE.brown, // the line at the bottom; the clock
  tapSparks: ['#ffd45e', '#ff9ab0'],
};
const NO_EDGE = 'rgba(0,0,0,0)'; // bigText with no outline (dark words on the light page)

// The light page with a soft white glow. backdrop()'s own glow fades to clear
// BLACK, which greys the page in the browser, so it is turned off here and a
// glow that fades to clear WHITE is painted instead.
function page(ctx, w, h) {
  backdrop(ctx, w, h, LOOK.pageTop, LOOK.pageBottom, 'rgba(255,255,255,0)');
  const s = ctx.createRadialGradient(w / 2, h * 0.3, 0, w / 2, h * 0.3, Math.max(w, h) * 0.7);
  s.addColorStop(0, 'rgba(255,255,255,.5)');
  s.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = s;
  ctx.fillRect(0, 0, w, h);
}

export function openLanes(api) {
  let v = api.view();
  if (!v || !v.game) return null;
  const g = openGame({ title: v.title, top: LOOK.pageTop, bottom: LOOK.pageBottom, onClose: () => api.changed() });
  const fx = [];
  const words = [];
  const seen = seenNote(api, v);
  const before = seen.get() || {};
  let climb = 0; // 0..1 of the opening climb
  let since = 0;
  let chestOpen = -1;
  const L = {};
  const finishedShown = new Set();
  const disp = new Map(); // racer -> the rung shown now (climbs toward the real one)
  const badge = new Map(); // racer -> { rank, pop } (the place shown on the token)

  // The racers: [{ name, have, need, you, finished, place }]
  function racers() {
    const G = v.game;
    if (G.mode === 'dash') {
      const rows = v.rows || [{ name: 'You', score: 0, you: true }];
      const need = G.target;
      const done = rows.filter((r) => !r.you && r.score >= need).sort((a, b) => a.finishAt - b.finishAt);
      return rows.map((r) => ({
        name: r.name, have: Math.min(need, r.score), need, you: r.you,
        place: r.you ? G.place : r.score >= need ? done.indexOf(r) + 1 : null,
      }));
    }
    return (v.lanes || []).map((l) => ({ name: l.name, have: Math.min(l.need, l.have), need: l.need, you: l.you, place: null }));
  }
  // Keep the order fixed: you in the middle lane.
  function ordered(list) {
    const others = list.filter((r) => !r.you).sort((a, b) => (a.name < b.name ? -1 : 1));
    const me = list.find((r) => r.you);
    const mid = Math.floor(others.length / 2);
    return [...others.slice(0, mid), me, ...others.slice(mid)].filter(Boolean);
  }

  function refresh() {
    v = api.view();
    if (!v || !v.game) { g.close(); return; }
    const G = v.game;
    if (v.state === 'offer') {
      g.buttons([{ text: 'Start the dash', cls: 'primary', onClick: () => {
        startEvent(api);
        refresh();
        burst(fx, g.w / 2, g.h * 0.5, { n: 40, kind: 'star', speed: 380, size: 6, life: 1.1 });
        words.push({ text: 'GO!', x: g.w / 2, y: g.h * 0.45, age: 0, size: 64, life: 1.2 });
      } }]);
      window.dispatchEvent(new Event('resize'));
    } else if (v.state === 'running') footer(g, api);
    else { g.buttons([]); window.dispatchEvent(new Event('resize')); }
    const me = racers().find((r) => r.you);
    g.note(G.mode === 'dash'
      ? (v.state === 'offer' ? `Five racers. First to win ${G.target} levels takes the house.` : me && me.place ? `You finished ${ordinal(me.place)}!` : `Win levels to climb. ${G.target - (me ? me.have : 0)} to go.`)
      : `Stage ${G.stage + 1} of ${G.stages.length}: win ${G.stages[G.stage]} in a row. A loss, or a rival home first, starts it again.`);
  }
  refresh();
  // Is there anything new since the last look? (a racer higher up, a
  // stage started again, or a stage cleared)
  const restarted = v.game.mode === 'streak' && before.tries !== undefined && v.game.tries > before.tries;
  const cleared = v.game.mode === 'streak' && before.stage !== undefined && v.game.stage > before.stage;
  const climbed = racers().some((r) => { const was = (before.pos || {})[r.you ? '@you' : r.name]; return Number.isFinite(was) && was < r.have; });
  // The climb (and its toasts and chest) starts by itself after a beat.
  let started = !(restarted || cleared || climbed);
  let told = false;      // g.showDone has been called
  let chestDue = false;  // the cleared stage's chest has yet to open
  function go() {
    started = true;
    if (restarted) setTimeout(() => g.toast('A rival got home first: the stage started again with new rivals.', 2800), 500);
    if (cleared) {
      chestDue = true;
      setTimeout(() => { chestDue = false; chestOpen = 0; g.toast(`Stage ${before.stage + 1} cleared! Its prize is in your tray.`, 2600); }, CLIMB_SECONDS * 1000);
    }
  }
  function remember() {
    const pos = {};
    for (const r of racers()) pos[r.you ? '@you' : r.name] = r.have;
    seen.set({ pos, stage: v.game.stage ?? 0, tries: v.game.tries ?? 0 });
  }
  remember();
  if (!started) setTimeout(go, START_BEAT_MS);

  g.onTap = (x, y) => burst(fx, x, y, { n: 8, colors: LOOK.tapSparks, speed: 120, size: 3, gravity: 0, life: 0.4 });

  function rung(ctx, x, y, w) {
    ctx.fillStyle = LOOK.rungTop;
    rr(ctx, x - w / 2, y - 2, w, 4, 2); ctx.fill();
  }

  g.draw = (ctx, dt, t) => {
    since += dt;
    if (since > REFRESH) { since = 0; const was = racers(); refresh(); if (!v) return; celebrate(was); }
    const G = v.game;
    const W = Math.min(g.w, MAX_W);
    const X = Math.round((g.w - W) / 2);
    page(ctx, g.w, g.h);
    if (started) climb = Math.min(1, climb + dt / CLIMB_SECONDS);
    let settled = true; // every racer shown where they really are
    const list = ordered(racers());
    const n = Math.max(1, list.length);
    const need = list[0] ? list[0].need : 1;

    // ---- top: stage pips (streak) or the prizes (dash) ----
    const topH = 74;
    if (G.mode === 'streak') {
      G.stages.forEach((s, i) => {
        const x = X + W / 2 + (i - (G.stages.length - 1) / 2) * 96;
        const cur = i === G.stage && v.state === 'running';
        const done = i < G.stage || v.state === 'won';
        if (cur) rays(ctx, x, 24, 36, t, LOOK.raysCur, 10);
        panel(ctx, x - 40, 10, 80, 30, 14, done ? LOOK.pipDone : cur ? LOOK.pipCur : LOOK.pipLater);
        // white words on the colored pips; rose words on an ivory (later) pip
        if (done || cur) bigText(ctx, done ? '✓' : `${s} in a row`, x, 26, 15);
        else bigText(ctx, `${s} in a row`, x, 26, 15, HOUSE.roseDark, NO_EDGE);
        const step = (v.steps || [])[i];
        if (step) drawReward(ctx, step.reward, x, 56, 15, 'center', 2);
      });
    } else {
      (v.prizes || []).slice(0, 3).forEach((p, i) => {
        const x = X + W / 2 + (i - 1) * 110;
        panel(ctx, x - 50, 8, 100, 54, 14, LOOK.prize[Math.min(i, 2)]);
        bigText(ctx, ordinal(p.place), x, 22, 16);
        drawReward(ctx, p.reward, x, 46, 15, 'center', 2);
      });
    }

    // ---- the lanes ----
    const laneTop = topH + 60;
    const laneBottom = g.h - 92;
    const laneH = Math.max(120, laneBottom - laneTop);
    const lw = Math.min(70, (W - 24) / n);
    const left = X + (W - lw * n) / 2;
    // the finish line and its chest
    ctx.save();
    for (let i = 0; i < Math.ceil((lw * n) / 10); i++) {
      for (let j = 0; j < 2; j++) {
        ctx.fillStyle = LOOK.check[(i + j) % 2 ? 0 : 1];
        ctx.fillRect(left + i * 10, laneTop - 10 + j * 5, 10, 5);
      }
    }
    ctx.restore();
    const cx = X + W / 2;
    const cy = laneTop - 36;
    if (chestOpen >= 0) {
      chestOpen += dt;
      rays(ctx, cx, cy, 70 * ease.out(clamp01(chestOpen / 0.4)), t, LOOK.raysOpen, 12);
      chest(ctx, cx, cy, 52 * (1 + 0.25 * Math.sin(clamp01(chestOpen / 0.5) * Math.PI)), clamp01(chestOpen / 0.3));
      if (chestOpen > 0.25 && !L.popped) { L.popped = true; burst(fx, cx, cy, { n: 40, colors: ['#ffe070', '#fff', '#7affa0'], speed: 320, size: 6, kind: 'star', life: 1.2 }); }
      if (chestOpen > 2.2) { chestOpen = -1; L.popped = false; }
    } else {
      rays(ctx, cx, cy, 52, t, LOOK.rays, 12);
      chest(ctx, cx, cy + Math.sin(t * 2) * 2, 50, 0);
    }

    // the place each racer has right now, from the rung shown (a racer home
    // keeps the place they finished in)
    const shownOf = (r) => { const k = r.you ? '@you' : r.name; return disp.has(k) ? disp.get(k) : r.have; };
    const live = new Map();
    {
      const home = list.filter((r) => r.place);
      const rest = list.filter((r) => !r.place).sort((a, b) => shownOf(b) - shownOf(a) || (a.you ? -1 : b.you ? 1 : 0));
      const taken = new Set(home.map((r) => r.place));
      let p = 1;
      for (const r of rest) { while (taken.has(p)) p++; live.set(r, p); p++; }
      for (const r of home) live.set(r, r.place);
    }

    list.forEach((r, i) => {
      const x = left + lw * (i + 0.5);
      // the lane: a strip of stage floor
      const lg = ctx.createLinearGradient(0, laneTop, 0, laneTop + laneH);
      const lc = r.you ? LOOK.laneYou : LOOK.lane;
      lg.addColorStop(0, lc[0]);
      lg.addColorStop(1, lc[1]);
      ctx.fillStyle = lg;
      rr(ctx, x - lw / 2 + 4, laneTop, lw - 8, laneH, 12); ctx.fill();
      ctx.strokeStyle = LOOK.laneEdge; ctx.lineWidth = 1.5; ctx.stroke();
      for (let k = 1; k < need; k++) rung(ctx, x, laneTop + laneH - (laneH * k) / need, lw - 18);
      // where this racer was, and where they are now
      const key = r.you ? '@you' : r.name;
      if (!disp.has(key)) {
        const was = (before.pos || {})[key];
        disp.set(key, Number.isFinite(was) && was <= r.have ? was : r.have);
      }
      let shown = disp.get(key);
      if (climb > 0.25) {
        if (shown < r.have) shown = Math.min(r.have, shown + Math.max(dt * 1.5, (r.have - shown) * dt * 2.5));
        else if (shown > r.have) shown = Math.max(r.have, shown - dt * need); // a stage started again
        disp.set(key, shown);
      }
      const ty = laneTop + laneH - (laneH * shown) / need - 4;
      // the trail
      if (shown > 0) {
        const tg = ctx.createLinearGradient(0, ty, 0, laneTop + laneH);
        tg.addColorStop(0, r.you ? LOOK.trailYou : LOOK.trail);
        tg.addColorStop(1, LOOK.trailEnd);
        ctx.fillStyle = tg;
        rr(ctx, x - 4, ty, 8, laneTop + laneH - ty, 4); ctx.fill();
      }
      const hop = shown < r.have - 0.01 ? Math.abs(Math.sin(t * 14)) * 5 : Math.sin(t * 2 + i) * 1.5;
      const tr = Math.min(22, lw * 0.36);
      token(ctx, r.you ? youFace(G.avatar) : faceOf(r.name), x, ty - tr - hop, tr, r.you, r.you ? 0.5 + 0.3 * Math.sin(t * 4) : 0);
      if (Math.abs(shown - r.have) > 0.01) settled = false;
      // the place badge: counts up or down as racers pass each other
      const rank = live.get(r);
      let b = badge.get(key);
      if (!b) { b = { rank, pop: 0 }; badge.set(key, b); }
      if (rank !== b.rank) {
        if (rank < b.rank) words.push({ text: '▲', x: x + tr * 0.8, y: ty - tr * 2.6 - hop, age: 0, size: 18, life: 0.9 });
        b.rank = rank; b.pop = BADGE_POP_S;
      }
      if (b.pop > 0) b.pop = Math.max(0, b.pop - dt);
      if (rank && v.state !== 'offer') {
        const k = b.pop > 0 ? Math.sin((1 - b.pop / BADGE_POP_S) * Math.PI) : 0;
        const br = 10 * (1 + 0.45 * k);
        const bx = x + tr * 0.8;
        const by = ty - tr * 1.8 - hop;
        ctx.fillStyle = LOOK.badge[Math.min(rank, 4) - 1];
        ctx.beginPath(); ctx.arc(bx, by, br, 0, TAU); ctx.fill();
        if (r.place) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke(); }
        bigText(ctx, String(rank), bx, by + 1, 12 * (1 + 0.45 * k));
      }
      // name and count under the lane
      const nm = r.you ? 'You' : r.name;
      bigText(ctx, nm.length > 8 ? nm.slice(0, 7) + '…' : nm, x, laneTop + laneH + 14, 13, r.you ? LOOK.nameYou : LOOK.name, NO_EDGE);
      bigText(ctx, `${num(Math.round(shown))}/${need}`, x, laneTop + laneH + 32, 15, LOOK.count, NO_EDGE);
    });

    // ---- your line at the bottom ----
    const me = list.find((r) => r.you);
    if (me) {
      const ahead = list.filter((r) => !r.you && r.have > me.have).length;
      const msg = v.state === 'offer' ? 'Press Start when you are ready to play'
        : me.place ? `Home in ${ordinal(me.place)} place!`
          : v.state !== 'running' ? 'This race is over'
            : ahead === 0 ? `${list.some((r) => !r.you && r.have === me.have) ? 'Level at the front!' : 'You lead!'} ${me.need - me.have} more to the chest`
              : `${ahead} ahead of you · ${me.need - me.have} wins to the chest`;
      bigText(ctx, msg, X + W / 2, g.h - 30, 17, ahead === 0 ? LOOK.msgLead : LOOK.msg, NO_EDGE);
    }
    if (G.mode === 'dash' && G.startedAt && v.state === 'running') {
      // How long since the start (the rivals keep their own pace).
      const mins = Math.floor((Date.now() - G.startedAt) / 60000);
      bigText(ctx, `${mins < 60 ? mins + 'm' : Math.floor(mins / 60) + 'h ' + (mins % 60) + 'm'}`, X + W - 14, laneTop - 40, 13, LOOK.since, NO_EDGE, 'right');
      bigText(ctx, 'since the start', X + W - 14, laneTop - 24, 11, LOOK.since, NO_EDGE, 'right');
    }
    if (v.endsAt && G.mode === 'streak') clockText(ctx, v.endsAt, X + W - 12, laneTop - 30, 13, 'right');

    // the climb is over (and any chest has opened and closed): moment over
    if (!told && started && climb >= 1 && settled && !chestDue && chestOpen < 0) { told = true; g.showDone(); }

    sparks(ctx, fx, dt);
    floaters(ctx, words, dt);
  };

  // Someone just crossed the line while the screen was open.
  function celebrate(was) {
    const now = racers();
    for (const r of now) {
      const old = was.find((w) => w.name === r.name);
      if (old && old.have < r.need && r.have >= r.need && !finishedShown.has(r.name)) {
        finishedShown.add(r.name);
        g.toast(r.you ? 'You crossed the line!' : `${r.name} is home${r.place ? ` (${ordinal(r.place)})` : ''}`);
      }
    }
    remember();
  }
  return g;
}
