// Turn the simulator's measurements (tools/sim/out/levels-*.json, written by
// run.js) into config/moves.js, the move limit of every measured level.
//
//   node tools/sim/table.js [./out/run-.../]     (all.js runs it by itself)
//
// For each level: the moves with which the auto-player, slowed down to a
// person (HUMAN), wins the share WIN[tier] of its plays. Those plays have the
// full streak gift and the Super Magic Ball, but no other boosters. Levels that would need more than MAX moves are
// printed: run.js again after they are put in LIGHTER (fewer blockers) or
// FOUR (four gem colors). This script puts them there itself:
//   first time too long -> LIGHTER, still too long -> FOUR as well.

import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { generateLevel } from '../../levels/generate.js';
import { LIGHTER as L0, FOUR as F0, MORE as M0 } from '../../config/moves.js';

// ---- HOW HARD THE GAME IS ----
// Share of tries a player on a winning streak should win:
// [normal, medium, hard, extreme], and Benefit Night (all its goals met).
const WIN = [0.55, 0.4, 0.3, 0.25];
const WIN_BENEFIT = 0.5;
// A person needs this many times the bot's moves (measured on 66 levels of
// a real save, 28 Nov. 2026: 1.15; checked again on 86 levels, 23 Dec.: the
// bot wins 90% of them within the limit, the owner won 92%).
const HUMAN = 1.15;
const MIN = 10;
const MAX = 45;
const MORE_FROM = 100; // the first levels may be short

const dir = new URL(process.argv[2] || './out/', import.meta.url); // the run's folder
const byLevel = new Map(); // the newest measurement of a level counts
for (const f of readdirSync(dir).sort()) if (/^levels-.*-gift0\.json$/.test(f)) for (const r of JSON.parse(readFileSync(new URL(f, dir)))) if (!byLevel.has(r.n) || r.pass >= byLevel.get(r.n).pass) byLevel.set(r.n, r);
const rows = [...byLevel.values()].sort((a, b) => a.n - b.n);

const lighter = new Set(L0);
const four = new Set(F0);
const more = new Set(M0);
const again = [];
const table = {};
const ratio = [[], [], [], []];
for (const r of rows) {
  const level = generateLevel(r.n, undefined, { untuned: true });
  if (level.seconds || (level.bonus && !level.set)) continue; // against the clock, or the first Benefit Night
  const share = level.bonus ? WIN_BENEFIT : WIN[r.tier];
  const need = Math.ceil(HUMAN * r.used[Math.min(r.used.length - 1, Math.max(0, Math.ceil(share * r.used.length) - 1))]);
  if (need > MAX) {
    if (!lighter.has(r.n)) { lighter.add(r.n); again.push(r.n); }
    else if (!four.has(r.n)) { four.add(r.n); again.push(r.n); }
    else console.log('still long', r.n, level.set || '', need);
  }
  // Over almost before it began: one more goal, gems of one color.
  if (need < MIN && !level.bonus && !more.has(r.n) && r.n >= MORE_FROM && level.targets.length < 3 && level.targets.every((t) => t.color === undefined)) { more.add(r.n); again.push(r.n); }
  // One that is long even so (two acts, one after the other) gets what it needs.
  table[r.n] = Math.max(MIN, Math.min(lighter.has(r.n) && four.has(r.n) && !again.includes(r.n) ? 66 : MAX, need));
  if (!level.bonus) ratio[r.tier].push(table[r.n] / r.moves);
}
// For levels past the table: the median cut per tier.
const med = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? +s[Math.floor(s.length / 2)].toFixed(2) : 1; };
const beyond = ratio.map(med);

const list = (xs) => { const s = [...xs].sort((a, b) => a - b); const out = []; for (let i = 0; i < s.length; i += 15) out.push('  ' + s.slice(i, i + 15).join(', ') + ','); return s.length ? `[\n${out.join('\n')}\n]` : '[]'; };
const lines = [];
const ns = Object.keys(table).map(Number);
for (let i = 0; i < ns.length; i += 10) lines.push('  ' + ns.slice(i, i + 10).map((n) => `${n}: ${table[n]}`).join(', ') + ',');
const text = `// MOVES PER LEVEL, measured. Written by tools/sim/table.js from the
// auto-player's runs (tools/sim/run.js): each level gets the moves with which
// a player on a winning streak (its gift, no other boosters) wins ${WIN.slice(0, 3).map((w) => Math.round(w * 100) + '%').join(' / ')} of the tries on a
// Normal / Medium / Hard level.
// To change how hard levels are, edit WIN in tools/sim/table.js and run it
// again; or change one level's number here by hand.
// Levels not listed use the formula in config/curve.js, multiplied for levels
// past the table by BEYOND (one value per tier).

// Levels filled less, and levels with four gem colors, because they came out
// too long otherwise.
export const LIGHTER = ${list(lighter)};
export const FOUR = ${list(four)};
// Levels with one more goal (gems of one color), because they were too short.
export const MORE = ${list(more)};

export const BEYOND = ${JSON.stringify(beyond)};
export const LAST_MEASURED = ${ns[ns.length - 1] || 0};

export const MOVES = {
${lines.join('\n')}
};
`;
writeFileSync(new URL('../../config/moves.js', import.meta.url), text);
writeFileSync(new URL('again.json', dir), JSON.stringify(again));
console.log('levels', ns.length, 'beyond', beyond, 'to measure again', again.length);
