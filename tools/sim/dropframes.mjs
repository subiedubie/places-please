// DROP SMOOTHNESS PROBE (v43). Plays real moves (engine + ui/live.js +
// ui/anim.js, the same path as the game) against a fake 60 fps clock and
// reports, frame by frame, what a player would see as jarring:
//   still     frames where nothing on the board moves while the move is not
//             over (a hang between one wave and the next)
//   hang      a piece that has to fall waits this long after its match
//             started popping before it begins to move
//   stopgo    a piece that lands and then falls again (a stop-start)
//   jump      the biggest change in a piece's speed from one frame to the
//             next while it falls (cells per frame)
//   snap      the biggest one-frame change in a piece's squash or stretch
//   node tools/sim/dropframes.mjs [levels=40] [moves=6] [speed=normal] [jitterMs=0]
let now = 0;
const raf = [];
// JITTER (ms, 5th argument): the frame code runs up to this long after the
// frame's own time, a different amount each frame, as on a phone.
const JITTER = Number(process.argv[5] || 0);
let late = 0;
globalThis.performance = { now: () => now + late };
globalThis.requestAnimationFrame = (fn) => raf.push(fn);

const { theme } = await import('../../config/theme.js');
const { createLive } = await import('../../ui/live.js');
const { newGame } = await import('../../engine/game.js');
const { liveMove, liveWave, liveQuiet } = await import('../../engine/live.js');
const { generateLevel } = await import('../../levels/generate.js');
const { findLegalMoves } = await import('../../engine/moves.js');
const { cloneBoard } = await import('../../engine/board.js');

const LEVELS = Number(process.argv[2] || 40);
const MOVES = Number(process.argv[3] || 6);
const SPEED = process.argv[4] || 'normal';
const FRAME = 1000 / 60;

const tick = async () => {
  now += FRAME;
  late = Math.random() * JITTER;
  const fns = raf.splice(0);
  for (const f of fns) f(now);
  for (let i = 0; i < 4; i++) await new Promise((r) => setImmediate(r));
};

const stats = { moves: 0, stillMs: [], hangMs: [], stopgo: 0, jump: 0, snap: 0, moveMs: [] };

async function playOne(game, action) {
  let frames = [];
  let ended = false;
  let busy = true;
  const live = createLive({
    paint: (board, o) => frames.push({ t: now, board, o: { offsets: new Map(o.offsets), ghosts: o.ghosts.length + o.sprites.length + o.fx.length + o.flashes.length + o.hide.size, pops: o.sprites.length, falling: [...o.offsets.values()].filter((v) => Math.abs(v.dy || 0) > 1e-3).length } }),
    current: () => game.board,
    options: () => ({ theme, speed: SPEED, swapMs: 70 * (SPEED === 'fast' ? theme.speedFactors.fast : theme.speedFactors.normal) }),
    onEnd: () => {
      const before = cloneBoard(game.board);
      const chain = liveWave(game, live.ready);
      if (chain) { live.play(chain, before, null); return; }
      if (!live.active() && liveQuiet(game)) ended = true;
    },
  });
  const before = cloneBoard(game.board);
  const events = liveMove(game, action, live.ready);
  if (!events) return;
  const t0 = now;
  live.play(events, before, action);
  for (let i = 0; i < 2000 && !ended; i++) await tick();
  busy = false;
  stats.moves++;
  stats.moveMs.push(now - t0);
  // --- read the frames ---
  // hang: from the first popping frame to the first frame where a piece falls
  const p0 = frames.findIndex((f) => f.o.pops > 0);
  if (p0 >= 0) {
    const f0 = frames.findIndex((f, i) => i > p0 && f.o.falling > 0);
    if (f0 > 0) stats.hangMs.push(frames[f0].t - frames[p0].t);
  }
  // moving = any offset not at rest, or any ghost
  const moving = frames.map((f) => {
    let m = f.o.ghosts > 0;
    for (const v of f.o.offsets.values()) {
      if (Math.abs(v.dx || 0) > 1e-3 || Math.abs(v.dy || 0) > 1e-3 || Math.abs((v.sx ?? 1) - 1) > 1e-3 || Math.abs((v.sy ?? 1) - 1) > 1e-3) { m = true; break; }
    }
    return m;
  });
  // still gaps between the first and last moving frame
  const first = moving.indexOf(true);
  const last = moving.lastIndexOf(true);
  let run = 0;
  for (let i = first; i <= last; i++) {
    if (!moving[i]) run++;
    else { if (run >= 2) stats.stillMs.push(run * FRAME); run = 0; }
  }
  // per cell: dy over time, to find speed jumps, snaps and stop-go
  const track = new Map(); // key -> [{t, dy, sx, sy}]
  frames.forEach((f) => {
    for (const [k, v] of f.o.offsets) {
      if (!track.has(k)) track.set(k, []);
      track.get(k).push({ t: f.t, dy: v.dy || 0, sx: v.sx ?? 1, sy: v.sy ?? 1 });
    }
  });
  for (const rows of track.values()) {
    for (let i = 2; i < rows.length; i++) {
      const a = rows[i - 2], b = rows[i - 1], c = rows[i];
      if (c.t - b.t > FRAME * 1.5 || b.t - a.t > FRAME * 1.5) continue; // not consecutive frames
      const v1 = b.dy - a.dy, v2 = c.dy - b.dy;
      if (b.dy < -1e-3 && c.dy < -1e-3) stats.jump = Math.max(stats.jump, Math.abs(v2 - v1));
      stats.snap = Math.max(stats.snap, Math.abs(c.sy - b.sy), Math.abs(c.sx - b.sx));
    }
  }
  return frames;
}

for (let n = 1; n <= LEVELS; n++) {
  const game = newGame(generateLevel(n), n);
  for (let i = 0; i < MOVES && game.status === 'playing'; i++) {
    const ms = findLegalMoves(game.board);
    if (!ms.length) break;
    await playOne(game, { type: 'swap', ...ms[(i * 7) % ms.length] });
  }
}
const q = (a, p) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
console.log(`moves ${stats.moves}  move length median ${q(stats.moveMs, 0.5).toFixed(0)} ms, p90 ${q(stats.moveMs, 0.9).toFixed(0)} ms`);
console.log(`still gaps inside a move: ${stats.stillMs.length} (median ${q(stats.stillMs, 0.5).toFixed(0)} ms, max ${q(stats.stillMs, 1).toFixed(0)} ms)`);
console.log(`hang (burst starts -> first piece falls): median ${q(stats.hangMs, 0.5).toFixed(0)} ms, max ${q(stats.hangMs, 1).toFixed(0)} ms`);
console.log(`biggest speed change in one frame while falling: ${stats.jump.toFixed(3)} cells/frame`);
console.log(`biggest one-frame squash change: ${stats.snap.toFixed(3)}`);
