// Measure the trial boards (config/trial.js) and write their move limits.
//   node tools/sim/trial.mjs [plays]
import { readFileSync, writeFileSync } from 'node:fs';
import { generateLevel } from '../../levels/generate.js';
import { sealedCells } from '../../levels/mass.js';
import { playLevel } from './bot.js';
import { TRIAL } from '../../config/trial.js';
import { ECONOMY } from '../../config/economy.js';
const plays = Number(process.argv[2] || 60);
const gift = ECONOMY.streakGift.at(-1).powers;
const moves = {};
for (let n = TRIAL.from; n <= TRIAL.to; n++) {
  if (n % 10 === 0) continue;
  const L = generateLevel(n, undefined, { untuned: true });
  const used = [];
  for (let k = 1; k <= plays; k++) { const r = playLevel(L, { seed: n * 1000 + k, moves: 150, startPowers: gift, superPrism: true }); used.push(r.won ? r.used : 150); }
  used.sort((a, b) => a - b);
  const at = (p) => used[Math.min(plays - 1, Math.max(0, Math.ceil(p * plays) - 1))];
  moves[n] = Math.max(TRIAL.least, Math.ceil(TRIAL.human * at(TRIAL.win)));
  const hits = L.blocks.reduce((s, b) => s + ({ crate: 1, hatbox: 2, trunk: 3 })[b.kind], 0);
  console.log(n, L.trial.padEnd(20), 'blockers', String(L.blocks.length).padStart(2), `(${Math.round(100 * L.blocks.length / 90)}%)`, 'hits', String(hits).padStart(3), 'sealed', sealedCells(L), '| test player: half its tries', at(0.5), 'worst', used[plays - 1], '| moves', moves[n], '| goals', L.targets.map((t) => `${t.need} ${t.block}`).join(', '));
}
const file = new URL('../../config/trial.js', import.meta.url);
const text = readFileSync(file, 'utf8').replace(/  moves: \{[^}]*\},/, `  moves: { ${Object.entries(moves).map(([k, v]) => `${k}: ${v}`).join(', ')} },`);
writeFileSync(file, text);
