// FOLLOW THE LIGHT (meta/events/light.js, config/events.js followlight).
import test from 'node:test';
import assert from 'node:assert/strict';
import light, { showOf, trace, solved, fewest, waiting, starsFor } from '../meta/events/light.js';
import { EVENTS } from '../config/events.js';
import { ROTATION } from '../config/rotation.js';
import { rng } from '../meta/events/util.js';

const cfg = EVENTS.followlight;
const ctx = () => { const paid = []; return { paid, pay: (r, t) => paid.push(t), count() {} }; };
const fresh = (seed = 5, shows = null) => {
  const inst = { seed, scale: 1, data: {}, state: 'running', done: false };
  light.begin(inst, cfg);
  if (shows !== null) inst.data.shows = shows;
  return inst;
};
const flip = (f, i) => f.slice(0, i) + (f[i] === '/' ? '\\' : '/') + f.slice(i + 1);
const mirrors = (f) => [...f].map((ch, i) => (ch === '/' || ch === '\\' ? i : -1)).filter((i) => i >= 0);
// The fewest turns the slow way: every set of mirrors.
function slow(f) {
  const m = mirrors(f);
  let best = Infinity;
  for (let k = 0; k < 1 << m.length; k++) {
    let g = f, n = 0;
    m.forEach((i, j) => { if (k & (1 << j)) { g = flip(g, i); n++; } });
    if (n < best && solved(g)) best = n;
  }
  return best;
}
// The turns of a shortest way.
function way(f) {
  const par = fewest(f);
  if (par === 0) return [];
  for (const i of mirrors(f)) if (fewest(flip(f, i)) === par - 1) return [i, ...way(flip(f, i))];
  throw new Error('no way');
}

test('config: it takes its turn; a floor for each step; its steps grow', () => {
  assert.ok(ROTATION.pool.includes('followlight'));
  assert.equal(cfg.floors.length, cfg.steps.length);
  cfg.steps.forEach((s, i) => { if (i) assert.ok(s.need > cfg.steps[i - 1].need); });
});

test('the light: straight on, around corners, past performers, stopped by a trunk', () => {
  const f = (...rows) => rows.join('');
  let t = trace(f('.....', '.....', '.....', '.....', 'xx.p.', 'xx...'));
  assert.deepEqual([t.cells, t.lit, t.end], [[22, 23, 24], [23], { c: 5, r: 4 }]);
  t = trace(f('.....', '..r./', '.....', '.....', 'xx../', 'xx...'));
  assert.deepEqual(t.cells, [22, 23, 24, 19, 14, 9], 'up, then off to the right');
  t = trace(f('.....', '..r.\\', '.....', '.....', 'xx../', 'xx...'));
  assert.deepEqual(t.lit, [7]);
  t = trace(f('.....', '.....', '.....', '.....', 'xx.bp', 'xx...'));
  assert.deepEqual([t.cells, t.lit, t.blocked], [[22], [], true]);
});

test('floors: the same for a seed, everybody can be lit, never lit at the start, the count of turns is right', () => {
  for (let s = 1; s <= 6; s++) for (let step = 0; step < 10; step++) {
    const q = showOf(fresh(s), cfg, s * 7 + step, step), S = cfg.floors[step];
    assert.deepEqual(q, showOf(fresh(s), cfg, s * 7 + step, step));
    assert.equal(q.floor.length, 30);
    assert.ok([20, 21, 25, 26].every((i) => q.floor[i] === 'x'));
    assert.equal(waiting(q.floor).length, S.performers);
    assert.ok(!solved(q.floor));
    assert.equal(q.par, slow(q.floor), q.floor);
    assert.ok(Math.abs(q.par - S.turns) <= 1, 'about as hard as asked');
  }
});

test('shows: a win pays, opening one uses it, a show under way is kept', () => {
  const inst = fresh(1, 0);
  assert.equal(light.act(inst, cfg, { open: true }, ctx()).reason, 'shows');
  assert.equal(light.onLevel(inst, cfg, { won: true, tier: 0 }), '+1 show');
  assert.equal(light.onLevel(inst, cfg, { won: true, tier: 3 }), '+3 shows');
  assert.equal(light.onLevel(inst, cfg, { won: false, tier: 3 }), null);
  assert.ok(light.act(inst, cfg, { open: true }, ctx()).ok);
  assert.equal(inst.data.shows, 3);
  assert.equal(light.view(inst, cfg).game.shows, 4, 'the open one still counts');
  const kept = JSON.stringify(inst.data.show);
  assert.equal(light.act(inst, cfg, { open: true }, ctx()).reason, 'open');
  assert.equal(JSON.stringify(inst.data.show), kept);
});

test('turns: only mirrors turn; the fewest turns earn three stars, a few more two, else one', () => {
  for (const [extra, stars] of [[0, 3], [2, 2], [4, 1]]) {
    const inst = fresh(3, 5), c = ctx();
    light.act(inst, cfg, { open: true }, c);
    const s = inst.data.show, bad = [...s.floor].findIndex((ch) => ch === '.' || ch === 'x');
    for (const i of [bad, -1, 99, 1.5, '3', NaN]) assert.equal(light.act(inst, cfg, { turn: i }, c).ok, false);
    assert.equal(s.turns, 0);
    const path = way(s.floor), spare = mirrors(s.floor).find((i) => !solved(flip(s.floor, i)));
    let o;
    for (const i of [...Array(extra).fill(spare), ...path]) o = light.act(inst, cfg, { turn: i }, c);
    assert.ok(o.solved);
    assert.equal(o.stars, stars);
    assert.equal(inst.data.show, null);
    assert.equal(light.act(inst, cfg, { turn: path[0] }, c).ok, false, 'over');
  }
  assert.equal(starsFor(cfg, 2, 2 + cfg.spare + 1), 1);
});

test('all ten prizes and the grand prize; then it is done', () => {
  const inst = fresh(2, 999), c = ctx();
  let last, n = 0;
  while (!inst.done && n++ < 200) { light.act(inst, cfg, { open: true }, c); for (const i of way(inst.data.show.floor)) last = light.act(inst, cfg, { turn: i }, c); }
  assert.ok(last.allDone && last.grand);
  assert.equal(c.paid.length, cfg.steps.length + 1);
  assert.equal(light.view(inst, cfg).summary, 'Complete');
  assert.equal(light.act(inst, cfg, { open: true }, c).ok, false);
  console.log(`  shows needed when every one is perfect: ${n}`);
  assert.ok(n >= 25 && n <= 40);
});

test('sizing: a player who pokes at mirrors the light touches gets there too', () => {
  const inst = fresh(4, 9999), r = rng(9);
  let n = 0, turns = 0;
  while (!inst.done && n < 300) {
    light.act(inst, cfg, { open: true }, ctx()); n++;
    for (let k = 0; inst.data.show && k < 200; k++) {
      const f = inst.data.show.floor;
      const near = trace(f).cells.filter((i) => mirrors(f).includes(i));
      light.act(inst, cfg, { turn: r() < 0.6 || !near.length ? way(f)[0] : near[Math.floor(r() * near.length)] }, ctx()); turns++;
    }
  }
  console.log(`  casual: ${n} shows, ${(turns / n).toFixed(1)} turns each`);
  assert.ok(n > 32 && n < 75, `${n}`);
});
