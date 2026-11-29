// Turn the simulator's measurements (tools/sim/out/levels-*.json, written by
// run.js) into config/moves.js, the move limit of every measured level.
//
//   node tools/sim/table.js
//
// For each level: moves = the auto-player's median moves x HUMAN, so a typical
// win leaves about LEFT[tier] of the moves over, rounded up. Never more than
// the level had before (this only makes levels harder) and never under MIN.
// Bonus levels (every 10th) and levels against the clock keep their moves.

import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { generateLevel } from '../../levels/generate.js';

// A person needs this many times the bot's moves (measured on 66 levels of
// a real save, 28 Nov. 2026: 1.15).
const HUMAN = 1.15;
// Share of the moves a typical win should leave over, per tier
// (normal, medium, hard, extreme).
const LEFT = [0.25, 0.17, 0.08, 0.05];
const MIN = 10;

const dir = new URL('./out/', import.meta.url);
const rows = [];
for (const f of readdirSync(dir)) if (/^levels-.*-gift0\.json$/.test(f)) rows.push(...JSON.parse(readFileSync(new URL(f, dir))));
rows.sort((a, b) => a.n - b.n);

const table = {};
const ratio = [[], [], [], []];
for (const r of rows) {
  if (r.bonus || generateLevel(r.n, undefined, { untuned: true }).seconds) continue; // against the clock: moves do not matter
  const want = Math.ceil((HUMAN * r.median) / (1 - LEFT[r.tier]));
  const m = Math.max(MIN, Math.min(r.moves, want));
  table[r.n] = m;
  ratio[r.tier].push(m / r.moves);
}
// For levels past the table: the median cut per tier.
const med = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? +s[Math.floor(s.length / 2)].toFixed(2) : 1; };
const beyond = ratio.map(med);

const lines = [];
const ns = Object.keys(table).map(Number);
for (let i = 0; i < ns.length; i += 10) lines.push('  ' + ns.slice(i, i + 10).map((n) => `${n}: ${table[n]}`).join(', ') + ',');
const text = `// MOVES PER LEVEL, measured (version 39). Written by tools/sim/table.js from
// the auto-player's runs (tools/sim/run.js): each level gets the moves a
// typical player needs plus a margin, so a typical win leaves about a quarter
// of the moves on Normal levels, a sixth on Medium and very few on Hard.
// To change how hard levels are, edit HUMAN or LEFT in tools/sim/table.js and
// run it again; or change one level's number here by hand.
// Levels not listed (bonus levels, levels against the clock, and levels past
// the last one measured) use the formula in config/curve.js, multiplied for
// levels past the table by BEYOND (one value per tier).

export const BEYOND = ${JSON.stringify(beyond)};
export const LAST_MEASURED = ${ns[ns.length - 1] || 0};

export const MOVES = {
${lines.join('\n')}
};
`;
writeFileSync(new URL('../../config/moves.js', import.meta.url), text);
console.log('levels', ns.length, 'beyond', beyond);
