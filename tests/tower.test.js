// ANIMAL TOWER (meta/events/tower.js, config/events.js animaltower).
import test from 'node:test';
import assert from 'node:assert/strict';
import tower, { animalOf, landing } from '../meta/events/tower.js';
import { EVENTS } from '../config/events.js';
import { ROTATION } from '../config/rotation.js';
import { rng, hash } from '../meta/events/util.js';

const cfg = EVENTS.animaltower;
const ctx = () => { const paid = []; return { paid, pay: (r, t) => paid.push(t), count() {} }; };
const fresh = (seed = 5, drops = null) => {
  const inst = { seed, scale: 1, data: {}, state: 'running', done: false };
  tower.begin(inst, cfg);
  if (drops !== null) inst.data.drops = drops;
  return inst;
};

test('config: it takes its turn; towers grow; chests on 3, 6 and 9; every number makes sense', () => {
  assert.ok(ROTATION.pool.includes('animaltower'));
  assert.deepEqual(cfg.shows.map((s, i) => (s.chest ? i + 1 : 0)).filter(Boolean), [3, 6, 9]);
  cfg.shows.forEach((s, i) => { if (i) { assert.ok(s.height >= cfg.shows[i - 1].height); assert.ok(s.seconds <= cfg.shows[i - 1].seconds); } });
  assert.ok(cfg.land.perfect < cfg.land.good && cfg.land.good < cfg.land.sloppy);
  assert.ok(cfg.swing.reach > cfg.land.sloppy, 'a miss must be possible');
  assert.ok(cfg.calm < 1);
});

test('animals: the same seed sends the same ones, never the same one twice running, all of them come', () => {
  for (let s = 1; s < 60; s++) {
    const inst = fresh(s);
    const list = Array.from({ length: 80 }, (_, n) => animalOf(inst, cfg, n));
    assert.deepEqual(list, Array.from({ length: 80 }, (_, n) => animalOf(fresh(s), cfg, n)));
    for (let n = 1; n < 80; n++) assert.notEqual(list[n], list[n - 1], `seed ${s} drop ${n}`);
    assert.equal(new Set(list.slice(0, cfg.animals.length)).size, cfg.animals.length);
  }
});

test('the four landings, the same to the left and to the right', () => {
  for (const d of [1, -1]) {
    assert.equal(landing(cfg, 0.05 * d), 'perfect');
    assert.equal(landing(cfg, 0.2 * d), 'good');
    assert.equal(landing(cfg, 0.45 * d), 'sloppy');
    assert.equal(landing(cfg, 0.9 * d), 'miss');
  }
});

test('a win pays animals by difficulty; a loss pays nothing', () => {
  const inst = fresh(1, 0);
  assert.equal(tower.onLevel(inst, cfg, { won: true, tier: 0 }), '+2 animals');
  assert.equal(tower.onLevel(inst, cfg, { won: true, tier: 3 }), '+6 animals');
  assert.equal(tower.onLevel(inst, cfg, { won: false, tier: 3 }), null);
  assert.equal(inst.data.drops, 8);
});

test('perfect snaps to the middle; good stays where it lands; a miss adds nothing', () => {
  const inst = fresh(3, 20);
  const c = ctx();
  tower.act(inst, cfg, { off: 0.25 }, c);
  assert.equal(inst.data.tower[0].x, 0.25);
  let r = tower.act(inst, cfg, { off: 0.1 }, c);
  assert.equal(r.how, 'perfect');
  assert.equal(inst.data.tower[1].x, 0.25);
  r = tower.act(inst, cfg, { off: -0.8 }, c);
  assert.equal(r.how, 'miss');
  assert.equal(inst.data.tower.length, 2);
  assert.equal(inst.data.drops, 17);
  assert.equal(tower.view(inst, cfg).game.next, animalOf(inst, cfg, 3));
});

test('three perfect landings in a row win an animal back', () => {
  const inst = fresh(4, 10);
  const free = [0, 0, 0].map(() => tower.act(inst, cfg, { off: 0 }, ctx()).free);
  assert.deepEqual(free, [0, 0, 1]);
  assert.equal(inst.data.drops, 8);
});

test('too much wobble: the top three tumble, the tower calms down, never below nothing', () => {
  const inst = fresh(6, 50);
  let r;
  for (let i = 0; i < 5; i++) {
    r = tower.act(inst, cfg, { off: i % 2 ? -0.45 : 0.45 }, ctx());
    if (r.tumbled) break;
  }
  assert.equal(r.tumbled, 3);
  assert.equal(inst.data.tower.length, 1);
  assert.equal(r.wobble, cfg.calm);
  const low = fresh(6, 50);
  for (let i = 0; i < 9; i++) r = tower.act(low, cfg, { off: 1 }, ctx());
  assert.equal(low.data.tower.length, 0);
});

test('nothing to drop, a bad number, or all done: refused and nothing spent', () => {
  const inst = fresh(1, 0);
  assert.equal(tower.act(inst, cfg, { off: 0 }, ctx()).reason, 'drops');
  inst.data.drops = 2;
  for (const off of [NaN, undefined, 'x', Infinity]) assert.equal(tower.act(inst, cfg, { off }, ctx()).reason, 'off');
  assert.equal(tower.act(inst, cfg, null, ctx()).ok, false);
  assert.equal(inst.data.drops, 2);
});

test('nine shows pay nine prizes and the grand prize, in the three settings by turns', () => {
  const inst = fresh(9, 999);
  const c = ctx();
  const scenes = [];
  let guard = 0;
  while (!inst.done && guard++ < 500) {
    const v = tower.view(inst, cfg).game;
    if (scenes.length === v.show) scenes.push(v.scene);
    tower.act(inst, cfg, { off: 0 }, c);
  }
  assert.equal(inst.state, 'won');
  assert.equal(c.paid.length, cfg.shows.length + 1);
  assert.deepEqual(scenes.slice(0, 4), ['tent', 'fair', 'theater', 'tent']);
  const v = tower.view(inst, cfg);
  assert.equal(v.summary, 'Complete');
  assert.equal(tower.act(inst, cfg, { off: 0 }, c).ok, false);
});

// ---- SIZING: how many animals it takes a player to finish ----------------
// A tap comes some thousandths of a second early or late (spread sd). The
// trapeze is fastest in the middle, so that is where the error counts most.
function player(sd, seed) {
  const r = rng(hash('tap', seed, sd));
  const gauss = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
  const inst = fresh(seed, 100000);
  let n = 0;
  while (!inst.done && n++ < 5000) {
    const { reach, seconds } = tower.view(inst, cfg).game.swing;
    const top = inst.data.tower.length ? inst.data.tower[inst.data.tower.length - 1].x : 0;
    const aim = Math.asin(Math.max(-1, Math.min(1, top / reach)));
    const x = reach * Math.sin(aim + (2 * Math.PI * gauss() * sd) / seconds);
    tower.act(inst, cfg, { off: x - top }, ctx());
  }
  return 100000 - inst.data.drops;
}
test('sizing: a careful player finishes in a good three days, a hasty one gets well into it', () => {
  const mid = (sd) => { const a = Array.from({ length: 60 }, (_, s) => player(sd, s + 1)).sort((x, y) => x - y); return a[30]; };
  const [sharp, careful, casual, hasty] = [0.03, 0.055, 0.085, 0.12].map(mid);
  console.log(`  animals needed: sharp ${sharp}, careful ${careful}, casual ${casual}, hasty ${hasty}`);
  // 120 wins pay about 300 animals.
  assert.ok(sharp < careful && careful < casual && casual < hasty);
  assert.ok(careful < 180, `careful ${careful}`);
  assert.ok(casual < 300, `casual ${casual}`);
});
