// Measure the trial boards (config/trial.js) and write their move limits.
//   node tools/sim/trial.mjs [plays]         the trial boards, by level
//   node tools/sim/trial.mjs open [plays]    every board type of the open-ended run
import { readFileSync, writeFileSync } from 'node:fs';
import { generateLevel } from '../../levels/generate.js';
import { massLevel, OPEN_COMBOS, comboName } from '../../levels/mass.js';
import { playLevel } from './bot.js';
import { TRIAL } from '../../config/trial.js';
import { ECONOMY } from '../../config/economy.js';
const OPEN = process.argv[2] === 'open';
const plays = Number(process.argv[OPEN ? 3 : 2] || 60);
const gift = ECONOMY.streakGift.at(-1).powers;
const moves = {};
// (It is slow: split it over several windows with PART=0/4 ... PART=3/4, each
// writes tools/sim/out/open-part-N.json, then `node tools/sim/trial.mjs open merge`.)
if (OPEN) {
  let combo = {};
  const [part, of] = (process.env.PART || '0/1').split('/').map(Number);
  const merge = process.argv[3] === 'merge';
  const out = (i) => new URL(`./out/open-part-${i}.json`, import.meta.url);
  if (merge) for (let i = 0; i < 16; i++) { try { Object.assign(combo, JSON.parse(readFileSync(out(i), 'utf8'))); } catch { /* no such part */ } }
  if (merge && Object.keys(combo).length !== OPEN_COMBOS.length) throw new Error(`parts hold ${Object.keys(combo).length} of ${OPEN_COMBOS.length} board types`);
  if (!merge) OPEN_COMBOS.forEach((c, i) => {
    if (i % of !== part) return;
    const n = 5000 + i;
    const L = massLevel(n, 0, 0, 'C', c);
    const used = [];
    for (let k = 1; k <= plays; k++) { const r = playLevel(L, { seed: n * 1000 + k, moves: 150, startPowers: gift, superPrism: true }); used.push(r.won ? r.used : 150); }
    used.sort((a, b) => a - b);
    const at = (p) => used[Math.min(plays - 1, Math.max(0, Math.ceil(p * plays) - 1))];
    combo[comboName(c)] = Math.max(TRIAL.least, Math.ceil(TRIAL.human * at(TRIAL.win)));
    console.log(comboName(c).padEnd(26), 'blockers', String(L.blocks.length).padStart(2), '| test player: half its tries', at(0.5), 'worst', used[plays - 1], '| moves', combo[comboName(c)], '| goals', L.targets.map((t) => `${t.need} ${t.block}`).join(', '));
  });
  if (process.env.PART) { writeFileSync(out(part), JSON.stringify(combo)); process.exit(0); }
  combo = Object.fromEntries(OPEN_COMBOS.map((c) => [comboName(c), combo[comboName(c)]]));
  const file = new URL('../../config/trial.js', import.meta.url);
  const body = Object.entries(combo).map(([k, v]) => `'${k}': ${v}`);
  const lines = []; for (let i = 0; i < body.length; i += 6) lines.push('    ' + body.slice(i, i + 6).join(', ') + ',');
  writeFileSync(file, readFileSync(file, 'utf8').replace(/  combo: \{[^}]*\},/, `  combo: {\n${lines.join('\n')}\n  },`));
  process.exit(0);
}
const all = TRIAL.sets.flatMap((t) => Array.from({ length: t.to - t.from + 1 }, (_, i) => t.from + i));
for (const n of all) {
  if (n % 10 === 0) continue;
  const L = generateLevel(n, undefined, { untuned: true });
  const used = [];
  for (let k = 1; k <= plays; k++) { const r = playLevel(L, { seed: n * 1000 + k, moves: 150, startPowers: gift, superPrism: true }); used.push(r.won ? r.used : 150); }
  used.sort((a, b) => a - b);
  const at = (p) => used[Math.min(plays - 1, Math.max(0, Math.ceil(p * plays) - 1))];
  moves[n] = Math.max(TRIAL.least, Math.ceil(TRIAL.human * at(TRIAL.win)));
  const hits = L.blocks.reduce((s, b) => s + ({ crate: 1, hatbox: 2, trunk: 3, strongbox: 3, cashbox: 3 })[b.kind], 0);
  console.log(n, L.trial.padEnd(26), 'blockers', String(L.blocks.length).padStart(2), `(${Math.round(100 * L.blocks.length / 90)}%)`, 'hits', String(hits).padStart(3), '| test player: half its tries', at(0.5), 'worst', used[plays - 1], '| moves', moves[n], '| goals', L.targets.map((t) => `${t.need} ${t.block}`).join(', '));
}
const file = new URL('../../config/trial.js', import.meta.url);
const text = readFileSync(file, 'utf8').replace(/  moves: \{[^}]*\},/, `  moves: { ${Object.entries(moves).map(([k, v]) => `${k}: ${v}`).join(', ')} },`);
writeFileSync(file, text);
