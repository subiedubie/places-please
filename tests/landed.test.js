// (v93) A match fires as soon as its own gems are down, while other pieces of
// the same fall are still in the air. Plays real moves through ui/live.js +
// ui/anim.js on a fake 60 fps clock (as tests/overlap.test.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';

let now = 0;
const raf = [];
globalThis.performance = { now: () => now };
globalThis.requestAnimationFrame = (fn) => raf.push(fn);
const { theme } = await import('../config/theme.js');
const { createLive } = await import('../ui/live.js');
const { newGame, serialize } = await import('../engine/game.js');
const { liveMove, liveWave, liveQuiet } = await import('../engine/live.js');
const { generateLevel } = await import('../levels/generate.js');
const { findLegalMoves } = await import('../engine/moves.js');
const { findGroups } = await import('../engine/matches.js');
const { cloneBoard } = await import('../engine/board.js');

// Play one move to the end. early: waves may start on landing (the new way).
async function play(level, pick, early) {
  const game = newGame(generateLevel(level), level);
  let ended = false;
  let frames = 0;
  let waves = 0;
  let earlyWaves = 0; // waves begun while an older clip was still playing
  const next = (fromLanding) => {
    const before = cloneBoard(game.board);
    const c = liveWave(game, live.ready);
    if (c) {
      waves++;
      if (fromLanding && live.active()) earlyWaves++;
      live.play(c, before, null);
      return;
    }
    if (!live.active() && liveQuiet(game)) ended = true;
  };
  const live = createLive({
    paint: () => { frames++; },
    current: () => game.board,
    options: () => ({ theme, speed: 'normal', swapMs: 56 }),
    onEnd: () => next(false),
    onLand: early ? () => next(true) : undefined,
  });
  const ms = findLegalMoves(game.board);
  const a = { type: 'swap', ...ms[pick % ms.length] };
  const before = cloneBoard(game.board);
  live.play(liveMove(game, a, live.ready), before, a);
  let ticks = 0;
  for (; ticks < 3000 && !ended; ticks++) {
    now += 1000 / 60;
    raf.splice(0).forEach((f) => f(now));
    for (let k = 0; k < 4; k++) await new Promise((r) => setImmediate(r));
  }
  return { ended, ticks, waves, earlyWaves, left: findGroups(game.board).length, state: serialize(game) };
}

test('matches fire on landing: sooner, and the board ends the same kind of quiet', async () => {
  let early = 0;
  let chains = 0;
  let saved = 0;
  for (let n = 3; n <= 40; n++) {
    for (const pick of [0, 3]) {
      const a = await play(n, pick, true);
      assert.ok(a.ended, `level ${n} move ${pick}: did not come to rest`);
      assert.equal(a.left, 0, `level ${n}: a match was left on the board`);
      if (a.waves === 0) continue;
      chains++;
      early += a.earlyWaves;
      const b = await play(n, pick, false);
      assert.ok(b.ended);
      saved += b.ticks - a.ticks;
    }
  }
  assert.ok(chains >= 5, `only ${chains} chain reactions in the sample`);
  assert.ok(early >= 3, `only ${early} matches fired while pieces were still falling`);
  assert.ok(saved >= 0, `chains took ${-saved} frames longer in all`);
  console.log(`chains ${chains}, fired while falling ${early}, frames saved in all ${saved}`);
});
