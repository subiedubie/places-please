// Measure one level and print the result (used by all.js): one.js LEVEL PLAYS
// Played as on a long winning streak: with the streak's power-ups and the
// Super Magic Ball, which is how the owner plays (204 wins in a row, Nov. 2026).
import { measure } from './run.js';
import { ECONOMY } from '../../config/economy.js';
const [n, plays] = process.argv.slice(2).map(Number);
process.stdout.write(JSON.stringify(measure(n, plays, ECONOMY.streakGift.at(-1).powers, true)));
