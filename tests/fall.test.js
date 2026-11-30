// HOW PIECES FALL (v42, ui/anim.js fallPlan): one gravity for every piece,
// so speed never jumps; a landing always takes the same time.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fallPlan } from '../ui/anim.js';

const board = { cols: 9, rows: 9 };
const T = { k: 0.8, squeeze: 1, fall: 384 };
const drop = (n) => ({ board, falls: [{ from: { x: 4, y: 0 }, to: { x: 4, y: n } }], spawns: [], slides: [], hits: [] });

test('a longer drop takes longer, a one-cell drop is short', () => {
  const times = [1, 2, 4, 8].map((n) => fallPlan(drop(n), T, null).starts.get(`4,${n}`).flight);
  for (let i = 1; i < times.length; i++) assert.ok(times[i] > times[i - 1], `${times}`);
  // v50: a one-cell drop gets about 10 frames at Normal (6 before: it strobed on the iPhone)
  assert.ok(times[0] > 150 && times[0] < 220, `one cell: ${times[0]} ms`);
  assert.ok(times[3] < 700, `eight cells: ${times[3]} ms`);
});

test('every landing lasts the same, and a short drop squashes less', () => {
  const a = fallPlan(drop(1), T, null).starts.get('4,1');
  const b = fallPlan(drop(6), T, null).starts.get('4,6');
  assert.equal(a.land, b.land);
  assert.ok(a.impact < b.impact);
  assert.ok(b.impact <= 1);
});

test('Fast and a long chain are quicker, but a chain never past the floor', () => {
  const normal = fallPlan(drop(4), T, null).total;
  const fast = fallPlan(drop(4), { ...T, k: 0.4 }, null).total;
  assert.ok(fast < normal);
  const squeezed = fallPlan(drop(4), { ...T, squeeze: 0.55 }, null).total;
  assert.ok(squeezed < normal && squeezed > normal * 0.5);
});

test('new pieces start above the board, as many cells up as come into the column', () => {
  const step = { board, falls: [], spawns: [{ x: 2, y: 0 }, { x: 2, y: 1 }], slides: [], hits: [] };
  const p = fallPlan(step, T, null);
  assert.equal(p.starts.get('2,0').dy, -2);
  assert.equal(p.starts.get('2,1').dy, -2);
});
