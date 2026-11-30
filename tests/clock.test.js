// (v46) Animations run on the frame's own timestamp, so a phone's uneven
// callback timing (the code runs 0-6 ms into each frame) does not make a
// falling piece judder: its speed rises evenly, frame after frame.
import { test } from 'node:test';
import assert from 'node:assert/strict';

let now = 0;
let late = 0;
const raf = [];
globalThis.performance = { now: () => now + late };
globalThis.requestAnimationFrame = (fn) => raf.push(fn);
const { playEvents } = await import('../ui/anim.js');

test('a 4-cell fall speeds up evenly even with 6 ms of callback jitter', async () => {
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const board = { cols: 9, rows: 9, cells: [] };
  const events = [{ type: 'fall', falls: [{ from: { x: 4, y: 0 }, to: { x: 4, y: 4 } }] }, { type: 'frame', board }];
  const ys = [];
  const draw = (b, o) => { const f = o && o.offsets && o.offsets.get('4,4'); if (f) ys.push(f.dy); };
  const p = playEvents(events, draw, { fallMs: 480, speedFactors: { normal: 0.8, fast: 0.5 } }, 'normal', board);
  for (let i = 0; i < 60 && raf.length; i++) {
    now += 1000 / 60;
    late = rnd() * 6;
    raf.splice(0).forEach((f) => f(now));
    await new Promise((r) => setTimeout(r, 0));
  }
  await p;
  let prev = null;
  let worst = 0;
  for (let i = 1; i < ys.length; i++) {
    const v = ys[i] - ys[i - 1];
    if (prev !== null && ys[i] < -1e-3) {
      assert.ok(v >= prev - 1e-6, `slowed down mid-fall at frame ${i}`);
      worst = Math.max(worst, v - prev);
    }
    prev = v;
  }
  assert.ok(worst < 0.07, `speed jumped ${worst.toFixed(3)} cells in one frame`);
});
