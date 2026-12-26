// What the player's own record says about each kind of board.
//   node tools/sim/played.mjs <exported save.json> [from level] [to level]
// Joins each played level (moves given, extra-move packs bought, boosters used,
// moves left) to that level's design as it is generated now. A level whose
// move count has changed since it was played is left out.
import fs from 'node:fs';
import { generateLevel } from '../../levels/generate.js';
import { OBSTACLES } from '../../config/obstacles.js';
import { CURVE } from '../../config/curve.js';
const [file, from = 1, to = 99999] = process.argv.slice(2);
const save = JSON.parse(fs.readFileSync(file, 'utf8'));
const PACK = 5;
const power = new Set(CURVE.obstacles.powerOnlyKinds || []);
const rows = [];
let changed = 0;
for (const e of save.history) {
  if (e.n < +from || e.n > +to) continue;
  const L = generateLevel(e.n);
  if (L.moves !== e.moves) { changed++; continue; }
  const hitsOf = (k) => Math.max(1, ((OBSTACLES[k] || {}).hits || []).length);
  const need = {}; for (const t of L.targets) if (t.block) need[t.block] = t.need;
  const blocks = L.blocks || [];
  const have = {}; for (const b of blocks) have[b.kind] = (have[b.kind] || 0) + 1;
  let goalHits = 0, choreHits = 0;
  for (const k of Object.keys(have)) { const g = need[k] === undefined ? 0 : Math.min(have[k], need[k]); goalHits += g * hitsOf(k); choreHits += (have[k] - g) * hitsOf(k); }
  const colorNeed = L.targets.filter((t) => t.color !== undefined).reduce((s, t) => s + t.need, 0);
  const otherNeed = L.targets.filter((t) => t.color === undefined && !(t.block && have[t.block])).reduce((s, t) => s + t.need, 0);
  const cells = L.cols * L.rows - L.holes.length;
  const used = e.moves + e.bought * PACK - e.movesLeft;
  const nb = Object.values(e.boosters || {}).reduce((s, v) => s + v, 0);
  rows.push({
    n: e.n, kind: L.trial ? 'trial ' + L.trial.split(':')[0].replace(/\/.*/, '') : L.set ? 'set:' + L.set : L.bonus ? 'benefit' : (L.twists && L.twists.length ? 'twist' : 'plain'),
    set: L.set || (L.trial ? 'trial' : ''), tier: e.tier, moves: e.moves, bought: e.bought, boosters: nb, left: e.movesLeft, used, ratio: used / e.moves, won: e.won,
    goals: L.targets.length, color: colorNeed, colorPerMove: colorNeed / e.moves, cover: blocks.length / cells, goalHits, choreHits,
    work: (goalHits + choreHits + colorNeed / 3 + otherNeed) / e.moves, choreShare: choreHits / Math.max(1, goalHits + choreHits),
    powerOnly: blocks.filter((b) => power.has(b.kind)).length, kinds: Object.keys(have).length, colors: L.colors, ms: e.ms, at: e.at,
    outcome: e.bought > 0 ? 'coins' : nb > 0 ? 'tools' : e.movesLeft / e.moves >= 0.5 ? 'walkover' : 'fair',
  });
}
console.log('levels', rows.length, '(left out, moves changed since:', changed + ')');
const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0) + '%';
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };
function table(title, keyOf, min = 8) {
  const g = {}; for (const r of rows) (g[keyOf(r)] = g[keyOf(r)] || []).push(r);
  console.log('\n' + title);
  console.log('  group'.padEnd(26), 'levels  coins  tools  walkover  fair | median: moves  work/move  cover');
  for (const [k, v] of Object.entries(g).sort((a, b) => b[1].filter((r) => r.outcome === 'coins').length / b[1].length - a[1].filter((r) => r.outcome === 'coins').length / a[1].length)) {
    if (v.length < min) continue;
    const c = (o) => pct(v.filter((r) => r.outcome === o).length, v.length).padStart(6);
    console.log(('  ' + k).padEnd(26), String(v.length).padStart(5), c('coins'), c('tools'), c('walkover').padStart(8), c('fair'), '|', String(med(v.map((r) => r.moves))).padStart(12), med(v.map((r) => r.work)).toFixed(2).padStart(9), pct(med(v.map((r) => r.cover)) * 100, 100).padStart(7));
  }
}
const band = (x, cuts) => { for (const c of cuts) if (x <= c) return '<= ' + c; return '> ' + cuts.at(-1); };
table('BY KIND OF BOARD', (r) => r.kind, 6);
table('BY MOVES GIVEN', (r) => band(r.moves, [10, 12, 15, 19, 24]));
table('BY WORK PER MOVE (hits on blockers + color goal/3, per move)', (r) => band(+r.work.toFixed(2), [1, 1.5, 2, 2.5, 3, 4]));
table('BY COLOR GOAL PER MOVE', (r) => (r.color ? band(+r.colorPerMove.toFixed(2), [1, 1.5, 2]) : 'no color goal'));
table('BY SHARE OF BLOCKERS THAT ARE NOT GOALS', (r) => band(+r.choreShare.toFixed(2), [0, 0.3, 0.6, 0.9]));
table('BY PIECES THAT NEED A POWER-UP', (r) => band(r.powerOnly, [0, 4, 10]));
table('BY NUMBER OF GOALS', (r) => String(r.goals));
table('BY TIER', (r) => String(r.tier));
if (process.argv.includes('--csv')) fs.writeFileSync(process.argv[process.argv.indexOf('--csv') + 1], Object.keys(rows[0]).join(',') + '\n' + rows.map((r) => Object.values(r).map((v) => (typeof v === 'number' ? +v.toFixed(3) : v)).join(',')).join('\n'));
