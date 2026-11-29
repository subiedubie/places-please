// DIFFICULTY (version 39). The move limits come from the auto-player's
// measurements (config/moves.js); the streak gift is smaller; bonus levels
// keep their moves. And the auto-player itself plays and wins.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateLevel } from '../levels/generate.js';
import { MOVES, LAST_MEASURED, BEYOND } from '../config/moves.js';
import { playLevel } from '../tools/sim/bot.js';

test('measured levels use the measured moves, and never more than the formula', () => {
  const ns = Object.keys(MOVES).map(Number);
  assert.ok(ns.length > 400, 'most levels are measured');
  for (const n of ns.slice(0, 120)) {
    const L = generateLevel(n);
    assert.equal(L.moves, MOVES[n], `level ${n}`);
    assert.ok(L.moves <= generateLevel(n, undefined, { untuned: true }).moves, `level ${n} got easier`);
    assert.ok(L.moves >= 10);
  }
});

test('bonus levels keep their moves', () => {
  for (const n of [10, 20, 50, 100]) {
    assert.equal(MOVES[n], undefined);
    assert.equal(generateLevel(n).moves, generateLevel(n, undefined, { untuned: true }).moves);
  }
});

test('levels past the table are cut by the measured share', () => {
  const n = LAST_MEASURED + 1;
  const raw = generateLevel(n, undefined, { untuned: true });
  const L = generateLevel(n);
  if (raw.bonus || raw.seconds) return;
  assert.equal(L.moves, Math.max(10, Math.round(raw.moves * BEYOND[raw.tier])));
});

test('the auto-player wins an early level within its moves', () => {
  const r = playLevel(generateLevel(1, undefined, { untuned: true }), { seed: 3 });
  assert.equal(r.won, true);
  assert.ok(r.used > 0 && r.used <= 24);
});
