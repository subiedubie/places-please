// FOLLOW THE LIGHT (type 'light'). A badger works the lamp; mirrors on the
// stage floor send its light around corners. Turn them (a tap turns one) until
// the light reaches every performer who waits for it. Levels won pay shows; a
// show is one puzzle and cannot be lost, but few turns earn more stars: three
// for the fewest there can be, two for a few more, else one. The stars add up;
// each step pays its prize and the next shows are a little harder.
// The floor is written as a string, one letter for each cell, row by row:
//   .  empty      /  \  a mirror      b  a trunk      l  a ladder
//   r  p  f       a performer (rabbit, poodle, frog)  x  where the badger stands
// The light goes past a performer, and stops at trunks, ladders and the edge.
// Saved: inst.data = { shows, step, have, played, total,
//                      show: null | { floor, par, turns } }
import { hash, rng, scaleReward } from './util.js';

export const COLS = 5, ROWS = 6;
const CORNER = [20, 21, 25, 26];            // the badger's cells
const FROM = { c: 2, r: 4, d: 0 };          // where the light comes onto the floor, going right
const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1]; // right, down, left, up
const TURN = { '/': [3, 2, 1, 0], '\\': [1, 0, 3, 2] };
const PERFORMERS = 'rpf';
const isMirror = (ch) => ch === '/' || ch === '\\';
const other = (ch) => (ch === '/' ? '\\' : '/');
const inside = (c, r) => c >= 0 && r >= 0 && c < COLS && r < ROWS && !CORNER.includes(r * COLS + c);
export const waiting = (floor) => [...floor].map((ch, i) => (PERFORMERS.includes(ch) ? i : -1)).filter((i) => i >= 0);

// Where the light goes: { cells: [i...] in order, lit: [the performers' cells],
// end: { c, r } the cell it stops in or runs off to, blocked (by a thing) }.
export function trace(floor) {
  let { c, r, d } = FROM;
  const cells = [], lit = [];
  for (let n = 0; n < 200 && inside(c, r); n++) {
    const i = r * COLS + c, ch = floor[i];
    if (ch === 'b' || ch === 'l') return { cells, lit, end: { c, r }, blocked: true };
    cells.push(i);
    if (PERFORMERS.includes(ch) && !lit.includes(i)) lit.push(i);
    if (isMirror(ch)) d = TURN[ch][d];
    c += DX[d]; r += DY[d];
  }
  return { cells, lit, end: { c, r }, blocked: false };
}

export function solved(floor) { return trace(floor).lit.length === waiting(floor).length; }

// The fewest turns that light everybody (Infinity: it cannot be done). Follows
// the light and tries both ways at each mirror it comes to for the first time.
export function fewest(floor) {
  const all = waiting(floor).length, set = new Map(), lit = new Map();
  let best = Infinity;
  const go = (c, r, d, turns, seen) => {
    while (turns < best) {
      if (seen === all) { best = turns; return; }
      if (!inside(c, r)) return;
      const i = r * COLS + c, ch = floor[i];
      if (ch === 'b' || ch === 'l') return;
      if (PERFORMERS.includes(ch) && !lit.get(i)) {
        lit.set(i, true); go(c + DX[d], r + DY[d], d, turns, seen + 1); lit.set(i, false);
        return;
      }
      if (isMirror(ch)) {
        if (!set.has(i)) {
          for (const way of [ch, other(ch)]) {
            const e = TURN[way][d];
            set.set(i, way); go(c + DX[e], r + DY[e], e, turns + (way === ch ? 0 : 1), seen); set.delete(i);
          }
          return;
        }
        d = TURN[set.get(i)][d];
      }
      c += DX[d]; r += DY[d];
    }
  };
  go(FROM.c, FROM.r, FROM.d, 0, 0);
  return best;
}

// One try at a floor: walk the light through `mirrors` mirrors, put performers
// on its way and the rest beside it, then set every mirror at random.
function tryFloor(r, S) {
  const floor = Array(COLS * ROWS).fill('.');
  for (const i of CORNER) floor[i] = 'x';
  const way = new Set(); // cells the light crosses
  const pick = (list) => list.splice(Math.floor(r() * list.length), 1)[0];
  let { c, r: y, d } = FROM;
  // the free cells straight ahead, up to the first mirror already there
  const ahead = () => { const out = []; for (let x = c, z = y; inside(x, z) && floor[z * COLS + x] === '.'; x += DX[d], z += DY[d]) out.push(z * COLS + x); return out; };
  for (let m = 0; m <= S.mirrors; m++) {
    const line = ahead();
    const free = line.filter((i) => !way.has(i));
    if (!free.length) return null;
    const at = pick(free);
    for (const i of line.slice(0, line.indexOf(at) + 1)) way.add(i);
    if (m === S.mirrors) { floor[at] = '*'; break; } // the last performer
    floor[at] = r() < 0.5 ? '/' : '\\';
    d = TURN[floor[at]][d];
    c = (at % COLS) + DX[d]; y = Math.floor(at / COLS) + DY[d];
  }
  const on = [...way].filter((i) => floor[i] === '.');
  for (let k = 1; k < S.performers; k++) { if (!on.length) return null; floor[pick(on)] = '*'; }
  const off = floor.map((ch, i) => (ch === '.' && !way.has(i) ? i : -1)).filter((i) => i >= 0);
  for (let k = 0; k < S.decoys && off.length; k++) floor[pick(off)] = '/';
  for (let k = 0; k < S.blocks && off.length; k++) floor[pick(off)] = r() < 0.5 ? 'b' : 'l';
  const cast = [...PERFORMERS];
  return floor.map((ch) => (ch === '*' ? pick(cast) : isMirror(ch) ? (r() < 0.5 ? '/' : '\\') : ch)).join('');
}

// Show number `n` at step `step`: { floor, par }. Of many tries, the first that
// needs as many turns as the step asks for (or the one that comes nearest).
export function showOf(inst, cfg, n, step) {
  const S = cfg.floors[Math.min(step, cfg.floors.length - 1)];
  const r = rng(hash(inst.seed, 'light', n));
  let best = null;
  for (let k = 0; k < 400; k++) {
    const floor = tryFloor(r, S);
    if (!floor) continue;
    const par = fewest(floor);
    if (par < 1 || !Number.isFinite(par)) continue;
    if (!best || Math.abs(par - S.turns) < Math.abs(best.par - S.turns)) best = { floor, par };
    if (best.par === S.turns) break;
  }
  return best;
}

export const starsFor = (cfg, par, turns) => (turns <= par ? 3 : turns <= par + cfg.spare ? 2 : 1);

export default {
  begin(inst, cfg) {
    inst.data = { shows: cfg.startShows || 0, step: 0, have: 0, played: 0, total: 0, show: null };
  },

  onLevel(inst, cfg, res) {
    if (!res.won || inst.done) return null;
    const n = cfg.showsPerWin[res.tier] ?? cfg.showsPerWin[0];
    inst.data.shows += n;
    return `+${n} ${n === 1 ? 'show' : 'shows'}`;
  },

  // action = { open: true }  the next show (uses one): { ok }
  //          { turn: i }     turn the mirror in cell i: { ok, floor, solved } and
  //                          when it is solved { stars, done: [{ step, reward }], allDone, grand }
  act(inst, cfg, action, ctx) {
    const d = inst.data;
    if (!action) return { ok: false };
    if (action.open) {
      if (inst.done || d.show) return { ok: false, reason: d.show ? 'open' : 'done' };
      if (d.shows < 1) return { ok: false, reason: 'shows' };
      d.shows--;
      d.played++;
      d.show = { ...showOf(inst, cfg, d.played, d.step), turns: 0 };
      return { ok: true };
    }
    const s = d.show, i = action.turn;
    if (!s || !Number.isInteger(i) || !isMirror(s.floor[i])) return { ok: false };
    s.floor = s.floor.slice(0, i) + other(s.floor[i]) + s.floor.slice(i + 1);
    s.turns++;
    const out = { ok: true, floor: s.floor, turns: s.turns, solved: solved(s.floor) };
    if (!out.solved) return out;
    Object.assign(out, { stars: starsFor(cfg, s.par, s.turns), done: [], allDone: false, grand: null });
    d.show = null;
    d.have += out.stars;
    d.total += out.stars;
    while (d.step < cfg.steps.length && d.have >= cfg.steps[d.step].need) {
      const q = cfg.steps[d.step];
      d.have -= q.need;
      ctx.pay(q.reward, `Light prize ${d.step + 1}`);
      out.done.push({ step: d.step, reward: scaleReward(q.reward, inst.scale) });
      d.step++;
    }
    if (d.step >= cfg.steps.length) {
      ctx.pay(cfg.grand, 'Grand prize');
      out.allDone = true;
      out.grand = scaleReward(cfg.grand, inst.scale);
      inst.state = 'won';
      inst.done = true;
    }
    return out;
  },

  view(inst, cfg) {
    const d = inst.data, over = d.step >= cfg.steps.length;
    const s = cfg.steps[Math.min(d.step, cfg.steps.length - 1)];
    const left = d.shows + (d.show ? 1 : 0); // (the one under way counts)
    return {
      summary: over ? 'Complete' : `prize ${d.step + 1}/${cfg.steps.length} · ${left} to light`,
      progress: over ? null : { have: d.have, need: s.need },
      steps: cfg.steps.map((x, i) => ({ need: x.need, reward: scaleReward(x.reward, inst.scale), done: i < d.step, current: i === d.step })),
      prizes: [{ place: 1, reward: scaleReward(cfg.grand, inst.scale) }],
      game: {
        kind: 'light',
        button: 'Light the show!',
        shows: left,
        showsPerWin: cfg.showsPerWin,
        step: d.step,
        stepCount: cfg.steps.length,
        have: over ? 0 : d.have,
        need: over ? 0 : s.need,
        over,
        show: d.show ? { ...d.show } : null,
        spare: cfg.spare,
        played: d.played,
        reward: over ? null : scaleReward(s.reward, inst.scale),
        grand: scaleReward(cfg.grand, inst.scale),
      },
    };
  },
};
