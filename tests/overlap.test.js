// (v43) Pieces above a match start falling while the matched gems are still
// bursting; no hang between the burst and the fall. Plays a real move through
// ui/live.js + ui/anim.js on a fake 60 fps clock (as tools/sim/dropframes.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';

let now = 0;
const raf = [];
globalThis.performance = { now: () => now };
globalThis.requestAnimationFrame = (fn) => raf.push(fn);
const { theme } = await import('../config/theme.js');
const { createLive } = await import('../ui/live.js');
const { newGame } = await import('../engine/game.js');
const { liveMove, liveWave, liveQuiet } = await import('../engine/live.js');
const { generateLevel } = await import('../levels/generate.js');
const { findLegalMoves } = await import('../engine/moves.js');
const { cloneBoard } = await import('../engine/board.js');

async function play(level, pick) {
  const game = newGame(generateLevel(level), level);
  const frames = [];
  let ended = false;
  const live = createLive({
    paint: (b, o) => frames.push({
      pops: o.sprites.length,
      falling: [...o.offsets.values()].filter((v) => Math.abs(v.dy || 0) > 1e-3).length,
    }),
    current: () => game.board,
    options: () => ({ theme, speed: 'normal', swapMs: 56 }),
    onEnd: () => {
      const before = cloneBoard(game.board);
      const c = liveWave(game, live.ready);
      if (c) { live.play(c, before, null); return; }
      if (!live.active() && liveQuiet(game)) ended = true;
    },
  });
  const ms = findLegalMoves(game.board);
  const a = { type: 'swap', ...ms[pick % ms.length] };
  const before = cloneBoard(game.board);
  live.play(liveMove(game, a, live.ready), before, a);
  for (let i = 0; i < 600 && !ended; i++) {
    now += 1000 / 60;
    raf.splice(0).forEach((f) => f(now));
    for (let k = 0; k < 4; k++) await new Promise((r) => setImmediate(r));
  }
  return frames;
}

test('the fall starts while the burst is still showing', async () => {
  let overlapped = 0;
  for (let n = 2; n <= 8; n++) {
    const f = await play(n, 0);
    if (f.some((x) => x.pops > 0 && x.falling > 0)) overlapped++;
    // from the first burst frame, pieces are falling within 4 frames
    const p0 = f.findIndex((x) => x.pops > 0);
    const f0 = f.findIndex((x, i) => i > p0 && x.falling > 0);
    if (p0 >= 0 && f0 > 0) assert.ok(f0 - p0 <= 4, `level ${n}: ${f0 - p0} frames of hang`);
  }
  assert.ok(overlapped >= 4, `${overlapped} of 7 moves overlapped`);
});
