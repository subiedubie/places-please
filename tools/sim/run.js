// THE LEVEL SIMULATOR. Plays every level many times with the auto-player
// (tools/sim/bot.js) and writes how many moves each level needed.
//
//   node tools/sim/run.js [from] [to] [plays] [gift]
//     from, to  the levels to play (default 1 to 200)
//     plays     plays per level, each with a different board (default 12)
//     gift      a streak-gift step to start with: 0 = none (default), 1, 2 ...
//
// Writes tools/sim/out/levels-<from>-<to>.json: for each level its tier,
// its current move limit, and the moves the bot needed (median and the
// 80th percentile = "4 plays in 5 were done by then") plus the share it won
// within the current limit.

import { writeFileSync, mkdirSync } from 'node:fs';
import { generateLevel } from '../../levels/generate.js';
import { ECONOMY } from '../../config/economy.js';
import { playLevel } from './bot.js';

const [from = 1, to = 200, plays = 12, giftStep = 0] = process.argv.slice(2).map(Number);
const gift = giftStep > 0 ? ((ECONOMY.streakGift[giftStep - 1] || {}).powers || []) : [];
const ALLOWANCE = 200; // moves the bot may use while being measured

const pct = (xs, p) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(p * s.length))];
};

export function measure(n, plays, gift, superPrism = false) {
  const level = generateLevel(n, undefined, { untuned: true }); // the formula's moves, before config/moves.js
  const used = [];
  let winsInLimit = 0;
  for (let k = 1; k <= plays; k++) {
    const r = playLevel(level, { seed: n * 1000 + k, moves: ALLOWANCE, startPowers: gift, superPrism });
    const u = r.won ? r.used : ALLOWANCE;
    used.push(u);
    if (r.won && u <= level.moves) winsInLimit++;
  }
  return {
    n, used: [...used].sort((a, b) => a - b), tier: level.tier, bonus: !!level.bonus, moves: level.moves,
    median: pct(used, 0.5), p80: pct(used, 0.8), worst: Math.max(...used),
    winShare: winsInLimit / plays,
  };
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}`) {
  const out = [];
  for (let n = from; n <= to; n++) {
    out.push(measure(n, plays, gift));
    if (n % 20 === 0) console.log('level', n);
  }
  mkdirSync(new URL('./out/', import.meta.url), { recursive: true });
  const file = new URL(`./out/levels-${from}-${to}-gift${giftStep}.json`, import.meta.url);
  writeFileSync(file, JSON.stringify(out, null, 1));
  console.log('wrote', file.pathname);
}
