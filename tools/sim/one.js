// Measure one level and print the result (used by all.js): one.js LEVEL PLAYS
import { measure } from './run.js';
const [n, plays] = process.argv.slice(2).map(Number);
process.stdout.write(JSON.stringify(measure(n, plays, [])));
