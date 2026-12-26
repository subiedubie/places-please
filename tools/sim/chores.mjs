// How much of a level is "chores": hits on blockers that are not goals, how
// many separate clumps the blockers make, and its goals.
//   node tools/sim/chores.mjs [level ...]      (no levels: only the summary)
import { generateLevel } from '../../levels/generate.js';
import { OBSTACLES } from '../../config/obstacles.js';
export function stats(n) {
  const l = generateLevel(n, undefined, { untuned: true });
  const hitsOf = (k) => Math.max(1, ((OBSTACLES[k] || {}).hits || []).length);
  const need = {}; for (const t of l.targets) if (t.block) need[t.block] = t.need;
  const have = {}; for (const b of l.blocks || []) have[b.kind] = (have[b.kind] || 0) + 1;
  let chore = 0, goal = 0;
  for (const k of Object.keys(have)) {
    const counted = need[k] === undefined ? (l.set || l.twists ? null : 0) : Math.min(have[k], need[k]);
    if (counted === null) { goal += have[k] * hitsOf(k); continue; } // a set piece's own blockers (they give the goal items)
    goal += counted * hitsOf(k); chore += (have[k] - counted) * hitsOf(k);
  }
  const set = new Set((l.blocks || []).map((b) => b.x + ',' + b.y)); let clumps = 0; const seen = new Set();
  for (const c of set) { if (seen.has(c)) continue; clumps++; const st = [c]; seen.add(c); while (st.length) { const [x, y] = st.pop().split(',').map(Number); for (const d of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = (x + d[0]) + ',' + (y + d[1]); if (set.has(k) && !seen.has(k)) { seen.add(k); st.push(k); } } } }
  return { n, set: l.set || '', goals: l.targets.length, color: l.targets.some((t) => t.color !== undefined), chore, goal, share: chore / Math.max(1, chore + goal), clumps, blocks: set.size, cover: set.size / (l.cols * l.rows - l.holes.length), targets: l.targets };
}
const show = (l) => { const g = Array.from({ length: l.rows }, () => Array(l.cols).fill('. ')); for (const h of l.holes) g[h.y][h.x] = '# '; for (const f of l.floor || []) g[f.y][f.x] = '~ '; for (const b of l.blocks) g[b.y][b.x] = b.kind.slice(0, 2); return g.map((r) => r.join(' ')).join('\n'); };
if (process.argv[1] && process.argv[1].endsWith('chores.mjs')) {
  for (const n of process.argv.slice(2).map(Number)) { const s = stats(n); console.log(`\nlevel ${n} ${s.set}: chores ${(100 * s.share).toFixed(0)}%, clumps ${s.clumps}, cover ${(100 * s.cover).toFixed(0)}%, goals ${JSON.stringify(s.targets)}`); console.log(show(generateLevel(n, undefined, { untuned: true }))); }
  const all = []; for (let n = 100; n <= 1200; n++) all.push(stats(n));
  const q = (key, p) => { const s = all.map((r) => r[key]).sort((a, b) => a - b); return +s[Math.floor(p * s.length)].toFixed(2); };
  console.log(`\nlevels 100-1200: chore share median ${q('share', 0.5)} p90 ${q('share', 0.9)} | clumps median ${q('clumps', 0.5)} p90 ${q('clumps', 0.9)} | cover median ${q('cover', 0.5)} | goals median ${q('goals', 0.5)}`);
  console.log(`over 40% chores: ${all.filter((r) => r.share > 0.4).length} | any chores: ${all.filter((r) => r.share > 0).length} | color goal: ${all.filter((r) => r.color).length} | no blockers at all: ${all.filter((r) => r.blocks === 0).length}`);
  console.log('still with chores (first 15):', all.filter((r) => r.share > 0).slice(0, 15).map((r) => `${r.n}${r.set ? ':' + r.set : ''} ${(100 * r.share).toFixed(0)}%`).join(', '));
}
