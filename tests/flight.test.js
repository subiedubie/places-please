// PIGLET TAKES FLIGHT (meta/events/flight.js, config/events.js piglet).
import test from 'node:test';
import assert from 'node:assert/strict';
import flight, { courseOf, move, foeAt } from '../meta/events/flight.js';
import { EVENTS } from '../config/events.js';
import { ROTATION } from '../config/rotation.js';
import { rng, hash } from '../meta/events/util.js';

const cfg = EVENTS.piglet;
const ctx = () => { const paid = []; return { paid, pay: (r, t) => paid.push(t), count() {} }; };
const fresh = (seed = 5, flights = null) => {
  const inst = { seed, scale: 1, data: {}, state: 'running', done: false };
  flight.begin(inst, cfg);
  if (flights !== null) inst.data.flights = flights;
  return inst;
};

// Fly a course: the player looks `look` units ahead and is `late` seconds
// behind, and misjudges the height by up to `off` units.
function flyIt(course, { look = 8, late = 0, off = 0, seed = 1 } = {}) {
  const r = rng(hash('pilot', seed)), dt = 1 / 60;
  const p = { y: 50, vy: 0 }, hands = [];
  const left = course.stars.map((s) => ({ ...s })), foes = course.foes.map((f) => ({ ...f }));
  let x = 0, got = 0, bumps = 0, safe = 0, miss = 0, t = 0;
  while (x < course.length && bumps < cfg.bumps) {
    if (Math.floor(t * 2) !== Math.floor((t - dt) * 2)) miss = (r() * 2 - 1) * off;
    const next = left.find((s) => !s.got && s.x > x + look * 0.2) || { y: 50 };
    hands.push(p.y + p.vy * 0.18 > next.y + miss);
    move(p, hands[Math.max(0, hands.length - 1 - Math.round(late / dt))], dt, cfg.fly);
    x += course.speed * dt; t += dt; safe -= dt;
    for (const s of left) if (!s.got && Math.hypot(s.x - x, s.y - p.y) < cfg.size.star) { s.got = true; got++; }
    for (const f of foes) {
      const at = foeAt(f, x);
      if (safe <= 0 && Math.hypot(at.x - x, at.y - p.y) < cfg.size[f.kind]) { bumps++; safe = 1.6; }
    }
  }
  return { got, bumps, end: x >= course.length };
}

test('config: it takes its turn, and its steps grow', () => {
  assert.ok(ROTATION.pool.includes('piglet'));
  cfg.steps.forEach((s, i) => { if (i) assert.ok(s.need > cfg.steps[i - 1].need); });
});

test('a course: always the same for a seed, in the air, no foe near the stars', () => {
  for (let s = 1; s < 80; s++) {
    for (const step of [0, 5, 9]) {
      const c = courseOf(fresh(s), cfg, s, step);
      assert.deepEqual(c, courseOf(fresh(s), cfg, s, step));
      assert.equal(c.stars.length, 40);
      for (const q of [...c.stars, ...c.foes]) assert.ok(q.y >= 8 && q.y <= 92, `seed ${s}: y ${q.y}`);
      const secs = c.length / c.speed;
      assert.ok(secs > 11 && secs < 24, `${secs} seconds`);
      for (const f of c.foes) for (const q of c.stars) assert.ok(Math.hypot(f.x - q.x, f.y - q.y) > cfg.size[f.kind] + 3, `seed ${s}: a foe on the path`);
    }
  }
});

test('every course can be flown: a good pilot catches nearly all and is hardly ever bumped', () => {
  let got = 0, bumps = 0, n = 0;
  for (let s = 1; s <= 60; s++) for (const step of [0, 9]) { const o = flyIt(courseOf(fresh(s), cfg, s, step)); got += o.got; bumps += o.bumps; n++; }
  console.log(`  good pilot: ${(got / n).toFixed(1)} of 40 stars, ${(bumps / n).toFixed(2)} bumps`);
  assert.ok(got / n > 36 && bumps / n < 0.3);
});

test('flights: a win pays, taking off uses one, none left is refused', () => {
  const inst = fresh(1, 0);
  assert.equal(flight.act(inst, cfg, { fly: true }, ctx()).reason, 'flights');
  assert.equal(flight.onLevel(inst, cfg, { won: true, tier: 0 }), '+1 flight');
  assert.equal(flight.onLevel(inst, cfg, { won: true, tier: 3 }), '+3 flights');
  assert.equal(flight.onLevel(inst, cfg, { won: false, tier: 3 }), null);
  const o = flight.act(inst, cfg, { fly: true }, ctx());
  assert.ok(o.ok && o.course.stars.length);
  assert.equal(inst.data.flights, 3);
  assert.equal(flight.act(inst, cfg, { fly: true }, ctx()).reason, 'air');
});

test('stars: never more than the course has; kept after bumps; the bonus only for a clean flight', () => {
  const inst = fresh(1, 5), c = ctx();
  assert.equal(flight.act(inst, cfg, { stars: 4 }, c).ok, false, 'not in the air');
  flight.act(inst, cfg, { fly: true }, c);
  for (const n of [NaN, -3, 1.5, '9']) assert.equal(flight.act(inst, cfg, { stars: n }, c).ok, false);
  flight.act(inst, cfg, { stars: 12 }, c);
  let o = flight.act(inst, cfg, { land: true }, c);
  assert.deepEqual([o.got, o.bonus, inst.data.have], [12, 0, 12]);
  flight.act(inst, cfg, { fly: true }, c);
  flight.act(inst, cfg, { stars: 999 }, c);
  o = flight.act(inst, cfg, { land: true, clean: true }, c);
  assert.deepEqual([o.got, o.bonus], [40, 5]);
  assert.deepEqual([inst.data.step, inst.data.have], [1, 17]);
  assert.deepEqual(o.done.map((q) => q.step), [0]);
  assert.deepEqual(c.paid, ['Flight prize 1']);
});

test('all ten prizes and the grand prize; then it is done', () => {
  const inst = fresh(2, 999), c = ctx();
  let last, guard = 0;
  while (!inst.done && guard++ < 500) { flight.act(inst, cfg, { fly: true }, c); flight.act(inst, cfg, { stars: 40 }, c); last = flight.act(inst, cfg, { land: true }, c); }
  assert.ok(last.allDone && last.grand);
  assert.equal(c.paid.length, cfg.steps.length + 1);
  assert.equal(flight.view(inst, cfg).summary, 'Complete');
  assert.equal(flight.act(inst, cfg, { fly: true }, c).ok, false);
});

test('sizing: how many flights it takes', () => {
  const run = (how) => { const a = []; for (let s = 1; s <= 30; s++) {
    const inst = fresh(s, 9999); let n = 0;
    while (!inst.done && n < 900) { const o = flight.act(inst, cfg, { fly: true }, ctx()); const f = flyIt(o.course, { ...how, seed: s * 1000 + n }); if (f.got) flight.act(inst, cfg, { stars: f.got }, ctx()); flight.act(inst, cfg, { land: true, clean: f.end && !f.bumps }, ctx()); n++; }
    a.push(n); } a.sort((x, y) => x - y); return a[15]; };
  const good = run({ late: 0.05, off: 6 }), casual = run({ late: 0.15, off: 22 }), poor = run({ late: 0.25, off: 40 });
  console.log(`  flights needed: good ${good}, casual ${casual}, poor ${poor}`);
  // 80 wins pay about 100 flights.
  assert.ok(good <= casual && casual <= poor);
  assert.ok(good > 25 && casual < 75, `${good} ${casual}`);
});
