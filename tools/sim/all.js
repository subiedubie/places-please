// Measure levels FROM to TO on every processor core, then write config/moves.js.
//   node tools/sim/all.js [from] [to] [plays]
// Levels that come out too long are made easier and measured again (table.js).
import { spawn, execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { cpus } from 'node:os';

const [from = 1, to = 1200, plays = 20] = process.argv.slice(2).map(Number);
const here = (f) => fileURLToPath(new URL(f, import.meta.url));
// Every run has a folder of its own, so old measurements never mix in.
// With RESUME=run-<time> that run goes on: only the levels its again.json names
// are measured (after a small change of WIN in table.js, run table.js first).
const resume = process.env.RESUME;
const run = `./out/${resume || `run-${Date.now()}`}/`;
mkdirSync(here(run), { recursive: true });
const cores = Math.max(1, cpus().length - 3);

async function pass(no, levels) {
  const queue = levels.slice();
  const out = [];
  await Promise.all(Array.from({ length: cores }, async () => {
    while (queue.length) {
      const n = queue.shift();
      const text = await new Promise((res, rej) => {
        const p = spawn(process.execPath, [here('./one.js'), String(n), String(plays)]);
        let s = ''; let e = '';
        p.stdout.on('data', (d) => { s += d; }); p.stderr.on('data', (d) => { e += d; });
        p.on('close', (code) => (code ? rej(new Error(`level ${n}: ${e}`)) : res(s)));
      });
      out.push({ ...JSON.parse(text), pass: no });
    }
  }));
  writeFileSync(here(`${run}levels-pass${no}-gift0.json`), JSON.stringify(out.sort((a, b) => a.n - b.n)));
  console.log(execFileSync(process.execPath, [here('./table.js'), run]).toString().trim());
  return JSON.parse(readFileSync(here(`${run}again.json`)));
}

let todo = resume ? JSON.parse(readFileSync(here(`${run}again.json`))) : Array.from({ length: to - from + 1 }, (_, i) => from + i);
const first = resume ? Number(process.env.PASS || 4) : 1; // (PASS: a later number each time a run is resumed)
for (let no = first; no < first + 3 && todo.length; no++) todo = await pass(no, todo);
