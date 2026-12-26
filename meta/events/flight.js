// PIGLET TAKES FLIGHT (type 'flight'). A piglet on ropes flies across the
// stage: hold to rise, let go to sink. Levels won pay flights. A flight is one
// course: stars on a wavy path to catch, sandbags and birds beside it to
// dodge. The stars of every flight add up; each step pays its prize. Three
// bumps end a flight early, but the stars caught are kept. A flight to the end
// without a bump gives `bonus` stars more.
// Everything is measured in units: the air is 100 units high (0 = top).
// The course comes from the event's seed and the number of the flight, and
// how the piglet moves is here too (move), so that the tests can fly it.
// Saved: inst.data = { flights, step, have, flown, total,
//                      air: null | { got } }   (a flight that is under way)
import { hash, rng, scaleReward } from './util.js';

const START = 34;   // units before the first star
const PAD = 26;     // and after the last one

// The course of flight number `n` at step `step`:
//   { speed, length, stars: [{ x, y }], foes: [{ kind, x, y, sway }] }
// A bird comes toward the piglet; its x is where they would meet.
export function courseOf(inst, cfg, n, step) {
  const C = cfg.course;
  const r = rng(hash(inst.seed, 'flight', n));
  const waves = [0, 1].map((k) => ({ a: (k ? 0.35 : 0.65) * C.wave, l: k ? 74 + r() * 20 : 120 + r() * 50, p: r() * Math.PI * 2 }));
  const path = (x) => 52 + waves.reduce((y, w) => y + w.a * Math.sin((x / w.l) * Math.PI * 2 + w.p), 0);
  const stars = [], foes = [];
  const group = C.inGroup * C.starGap + C.groupGap;
  for (let i = 0; i < C.groups; i++) {
    for (let k = 0; k < C.inGroup; k++) { const x = START + i * group + k * C.starGap; stars.push({ x, y: path(x) }); }
  }
  const length = START + C.groups * group - C.groupGap + PAD;
  // the foes stand beside the path, spread along it, never on it
  const many = Math.min(C.foesMost, C.foes + step * C.foesPerStep) | 0;
  const from = START + 14, span = (length - PAD - from) / many;
  for (let i = 0; i < many; i++) {
    const x = from + (i + 0.25 + r() * 0.5) * span, y = path(x);
    const off = C.clear + r() * 8;
    const up = r() < 0.5 ? y - off > 8 : y + off > 92; // over or under the path, where there is room
    // (a sandbag hangs from above, so it is never under the path: its rope would cross it)
    foes.push({ kind: up && r() < 0.65 ? 'bag' : 'bird', x, y: Math.max(8, Math.min(92, up ? y - off : y + off)), sway: r() * Math.PI * 2 });
  }
  return { speed: C.speed + step * C.speedPerStep, length, stars, foes };
}

// The piglet `p` = { y, vy } for `dt` seconds, rising while `hold`.
export function move(p, hold, dt, fly) {
  p.vy += (hold ? -fly.rise : fly.sink) * dt;
  p.vy = Math.max(-fly.fastest, Math.min(fly.fastest, p.vy));
  p.y += p.vy * dt;
  if (p.y < fly.top) { p.y = fly.top; p.vy = Math.max(0, p.vy); }
  if (p.y > fly.bottom) { p.y = fly.bottom; p.vy = Math.min(0, p.vy); }
}

// Where a foe is while the piglet is `x` along the course.
export function foeAt(foe, x) {
  if (foe.kind === 'bag') return { x: foe.x, y: foe.y };
  return { x: foe.x + (foe.x - x) * 0.4, y: foe.y + Math.sin((foe.x - x) * 0.09 + foe.sway) * 1.5 };
}

const allStars = (cfg) => cfg.course.groups * cfg.course.inGroup;

export default {
  begin(inst, cfg) {
    inst.data = { flights: cfg.startFlights || 0, step: 0, have: 0, flown: 0, total: 0, air: null };
  },

  onLevel(inst, cfg, res) {
    if (!res.won || inst.done) return null;
    const n = cfg.flightsPerWin[res.tier] ?? cfg.flightsPerWin[0];
    inst.data.flights += n;
    return `+${n} ${n === 1 ? 'flight' : 'flights'}`;
  },

  // action = { fly: true }     take off (uses one flight): { ok, course, flights }
  //          { stars: n }      n more stars caught on this flight: { ok }
  //          { land: true, clean }  it is over (clean = to the end, no bump):
  //                            { ok, got, bonus, done: [{ step, reward }], allDone, grand }
  act(inst, cfg, action, ctx) {
    const d = inst.data;
    if (!action) return { ok: false };
    if (action.fly) {
      if (inst.done || d.air) return { ok: false, reason: d.air ? 'air' : 'done' };
      if (d.flights < 1) return { ok: false, reason: 'flights' };
      d.flights--;
      d.flown++;
      d.air = { got: 0 };
      return { ok: true, flights: d.flights, course: courseOf(inst, cfg, d.flown, d.step) };
    }
    if (!d.air) return { ok: false, reason: 'ground' };
    if (Number.isInteger(action.stars) && action.stars > 0) {
      d.air.got = Math.min(allStars(cfg), d.air.got + action.stars);
      return { ok: true };
    }
    if (!action.land) return { ok: false };
    const got = d.air.got, bonus = action.clean === true ? cfg.bonus : 0;
    d.air = null;
    d.have += got + bonus;
    d.total += got + bonus;
    const out = { ok: true, got, bonus, done: [], allDone: false, grand: null };
    while (d.step < cfg.steps.length && d.have >= cfg.steps[d.step].need) {
      const s = cfg.steps[d.step];
      d.have -= s.need;
      ctx.pay(s.reward, `Flight prize ${d.step + 1}`);
      out.done.push({ step: d.step, reward: scaleReward(s.reward, inst.scale) });
      d.step++;
    }
    if (d.step >= cfg.steps.length) {
      ctx.pay(cfg.grand, 'Grand prize');
      out.allDone = true;
      out.grand = scaleReward(cfg.grand, inst.scale);
      inst.state = 'won';
      inst.done = true;
    }
    return out;
  },

  view(inst, cfg) {
    const d = inst.data, over = d.step >= cfg.steps.length;
    const s = cfg.steps[Math.min(d.step, cfg.steps.length - 1)];
    return {
      summary: over ? 'Complete' : `prize ${d.step + 1}/${cfg.steps.length} · ${d.flights} to fly`,
      progress: over ? null : { have: d.have, need: s.need },
      steps: cfg.steps.map((x, i) => ({ need: x.need, reward: scaleReward(x.reward, inst.scale), done: i < d.step, current: i === d.step })),
      prizes: [{ place: 1, reward: scaleReward(cfg.grand, inst.scale) }],
      game: {
        kind: 'flight',
        button: 'Fly!',
        flights: d.flights,
        flightsPerWin: cfg.flightsPerWin,
        step: d.step,
        stepCount: cfg.steps.length,
        have: over ? 0 : d.have,
        need: over ? 0 : s.need,
        over,
        flown: d.flown,
        air: !!d.air,
        bumps: cfg.bumps,
        stars: allStars(cfg),
        bonus: cfg.bonus,
        fly: cfg.fly,
        size: cfg.size,
        reward: over ? null : scaleReward(s.reward, inst.scale),
        grand: scaleReward(cfg.grand, inst.scale),
      },
    };
  },
};
