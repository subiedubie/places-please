// HOW MUCH OF A LEVEL IS JUST WAITING? Plays levels with the auto-player and
// counts, for each turn, whether ANY move on the board would do something for
// the goals (hit a target, lift its floor, collect one).
//   node tools/sim/waiting.js FROM TO [plays] [json file to write]
// Prints per level kind: idle = share of turns with no useful move at all,
// run = the longest wait in a play (average), empty = squares standing empty.
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads';
import { cpus } from 'node:os';
import { writeFileSync } from 'node:fs';
import { generateLevel } from '../../levels/generate.js';
import { ECONOMY } from '../../config/economy.js';
import { newGame, act, serialize, deserialize, stillNeeded } from '../../engine/game.js';
import { obstacleDef, isEmpty } from '../../engine/board.js';
import { makeRng } from '../../engine/rng.js';
import { candidates, judge } from './bot.js';

// Does this list of events do anything for the goals?
function helps(game, needed, events) {
  const open = (id) => game.targets.some((t) => t.block === id && t.have < t.need);
  return events.some((e) => {
    if (e.type === 'block') return e.by !== 'count' && (needed({ t: 'block', kind: e.kind }) || open(e.kind));
    if (e.type === 'collect' || e.type === 'floor') return open(e.kind) || open('treasure');
    if (e.type === 'paint') return open('paint_floor') || open('lamp');
    if (e.type === 'clear') return e.cells.some((c) => c.was && c.was.t === 'piece' && (needed(c.was) || (open('lift'))));
    if (e.type === 'fall') return e.falls.some((f) => { const c = game.board.cells[f.from.y * game.board.cols + f.from.x]; return c && c.t === 'drop' && open(c.kind); });
    return false;
  });
}

export function waiting(level, seed, powers) {
  const game = newGame({ ...level, moves: 120 }, seed, undefined, { startPowers: powers, superPrism: true });
  const rng = makeRng(seed * 7919 + 13);
  let turns = 0, idle = 0, run = 0, longest = 0, empty = 0;
  while (game.status === 'playing' && turns < 120) {
    const needed = stillNeeded(game);
    let any = false, best = null, top = -Infinity;
    for (const a of candidates(game.board)) {
      if (!any) {
        const copy = deserialize(serialize(game));
        Object.defineProperty(copy, '_rng', { value: makeRng(rng.int(1e9)), writable: true, enumerable: false });
        // Only what the move itself does, not lucky chain reactions.
        const ev = act(copy, a);
        const end = ev.findIndex((e) => e.type === 'cascade');
        any = helps(game, needed, end < 0 ? ev : ev.slice(0, end));
      }
      const s = judge(game, a, rng);
      if (s > top) { top = s; best = a; }
    }
    if (!best) break;
    turns++;
    empty += game.board.cells.filter(isEmpty).length;
    if (any) run = 0; else { idle++; run++; longest = Math.max(longest, run); }
    act(game, best);
  }
  return { won: game.status === 'won', turns, idle, longest, empty: empty / Math.max(1, turns) };
}

if (!isMainThread) {
  const { list, plays } = workerData;
  parentPort.postMessage(list.map((n) => {
    const L = generateLevel(n);
    const rs = Array.from({ length: plays }, (_, k) => waiting(L, n * 1000 + 700 + k, ECONOMY.streakGift.at(-1).powers));
    const sum = (f) => rs.reduce((s, r) => s + f(r), 0);
    return { n, name: L.set || (L.bonus ? 'bonus' : 'plain'), targets: L.targets.map((t) => t.block || 'color'), turns: sum((r) => r.turns) / plays, idle: sum((r) => r.idle) / sum((r) => r.turns), run: sum((r) => r.longest) / plays, empty: sum((r) => r.empty) / plays };
  }));
} else if (process.argv[1] && process.argv[1].endsWith('waiting.js')) {
  const [from = 700, to = 900, plays = 4] = process.argv.slice(2).map(Number);
  const N = Math.max(1, cpus().length - 3);
  const lists = Array.from({ length: N }, () => []);
  for (let n = from; n <= to; n++) if (!generateLevel(n).seconds) lists[n % N].push(n);
  const rows = (await Promise.all(lists.filter((l) => l.length).map((list) => new Promise((ok, no) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { list, plays } });
    w.on('message', ok); w.on('error', no);
  })))).flat().sort((a, b) => a.n - b.n);
  if (process.argv[5]) writeFileSync(process.argv[5], JSON.stringify(rows));
  const show = (name, xs) => { const m = (f) => xs.reduce((s, r) => s + f(r), 0) / xs.length; console.log(name.padEnd(14), String(xs.length).padStart(4), 'turns', m((r) => r.turns).toFixed(1), 'idle', (100 * m((r) => r.idle)).toFixed(0) + '%', 'run', m((r) => r.run).toFixed(1), 'empty', m((r) => r.empty).toFixed(1)); };
  const by = (key) => { const g = {}; for (const r of rows) for (const k of key(r)) (g[k] ??= []).push(r); return Object.entries(g).sort((a, b) => b[1].reduce((s, r) => s + r.idle, 0) / b[1].length - a[1].reduce((s, r) => s + r.idle, 0) / a[1].length); };
  show('ALL', rows);
  for (const [k, v] of by((r) => [r.name])) show(k, v);
  console.log('-- by target');
  for (const [k, v] of by((r) => r.targets)) show(k, v);
}
