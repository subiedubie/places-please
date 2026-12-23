// ANIMAL TOWER (type 'tower'). The circus act: an animal swings in on a
// trapeze; one tap drops it on the tower. Levels won pay animals (more for
// harder levels), and every drop uses one. Nine shows; each is a new tower
// that has to reach its height, in the next of the three settings.
//   How it lands (off = how far from the middle of the animal under it, in
//   animal widths):
//     perfect  sits dead center and steadies the tower. Every `freeEvery`
//              perfect landings in a row win one animal back.
//     good     stays where it lands; the tower hardly notices
//     sloppy   stays too, but the tower wobbles more
//     miss     slides off into the net, and the tower wobbles more
//   Wobble goes from 0 to 1. At 1 the top few animals tumble off (into the
//   net: nobody is hurt) and the tower calms down again.
// The screen does the swinging and says where the animal came down; what
// that means is decided here, at once, so nothing is lost if the app closes.
// Which animals come, and in what order, is from the event's seed.
// Saved: inst.data = { drops, show, tower: [{ a: animal, x: widths from the
//                      middle of the stage }], wobble, streak, used, landed }
import { hash, rng, scaleReward } from './util.js';

// The animal that comes for drop number `n` (never the same one twice running).
export function animalOf(inst, cfg, n) {
  const all = cfg.animals;
  const lap = Math.floor(n / all.length);
  const deal = (k) => {
    const r = rng(hash(inst.seed, 'tower', k));
    const list = all.slice();
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  };
  const list = deal(lap);
  if (lap > 0 && all.length > 2) {
    // (the lap before may itself have been turned; its last animal has not)
    const last = deal(lap - 1)[all.length - 1];
    if (list[0] === last) [list[0], list[1]] = [list[1], list[0]];
  }
  return list[n % all.length];
}

// What a landing `off` widths from the middle is.
export function landing(cfg, off) {
  const a = Math.abs(off);
  if (a <= cfg.land.perfect) return 'perfect';
  if (a <= cfg.land.good) return 'good';
  if (a <= cfg.land.sloppy) return 'sloppy';
  return 'miss';
}

const sceneOf = (cfg, show) => cfg.scenes[show % cfg.scenes.length];

export default {
  begin(inst, cfg) {
    inst.data = { drops: cfg.startDrops || 0, show: 0, tower: [], wobble: 0, streak: 0, used: 0, landed: 0 };
  },

  onLevel(inst, cfg, res) {
    if (!res.won || inst.done) return null;
    const n = cfg.dropsPerWin[res.tier] ?? cfg.dropsPerWin[0];
    inst.data.drops += n;
    return `+${n} ${n === 1 ? 'animal' : 'animals'}`;
  },

  // action = { off }: the animal on the trapeze came down `off` widths to the
  // right (+) or left (-) of the middle of the top of the tower. Returns
  //   { ok, animal, how: 'perfect' | 'good' | 'sloppy' | 'miss', x, height,
  //     wobble, streak, free (animals won back), tumbled (how many fell),
  //     showDone, reward, chest, show, allDone, grand, drops }
  //   refused: { ok: false, reason: 'drops' | 'done' | 'off', drops }
  act(inst, cfg, action, ctx) {
    const d = inst.data;
    if (inst.done) return { ok: false, reason: 'done', drops: d.drops };
    if (!action || !Number.isFinite(action.off)) return { ok: false, reason: 'off', drops: d.drops };
    if (d.drops < 1) return { ok: false, reason: 'drops', drops: 0 };
    const animal = animalOf(inst, cfg, d.used);
    const top = d.tower.length ? d.tower[d.tower.length - 1].x : 0;
    const how = landing(cfg, action.off);
    d.drops--;
    d.used++;
    const out = {
      ok: true, animal, how, x: top, height: 0, wobble: 0, streak: 0, free: 0, tumbled: 0,
      showDone: false, reward: null, chest: false, show: d.show, allDone: false, grand: null,
    };
    if (how !== 'miss') {
      out.x = how === 'perfect' ? top : Math.round((top + action.off) * 1000) / 1000;
      d.tower.push({ a: animal, x: out.x });
      d.landed++;
      ctx.count('animals', 1);
    }
    if (how === 'perfect') {
      d.streak++;
      if (cfg.freeEvery > 0 && d.streak % cfg.freeEvery === 0) { out.free = 1; d.drops++; }
    } else d.streak = 0;
    out.streak = d.streak;
    d.wobble = Math.max(0, Math.min(1, Math.round((d.wobble + cfg.wobble[how]) * 1000) / 1000));

    const show = cfg.shows[d.show];
    if (d.tower.length >= show.height) {
      out.showDone = true;
      out.chest = !!show.chest;
      out.reward = scaleReward(show.reward, inst.scale);
      out.height = d.tower.length;
      ctx.pay(show.reward, show.chest ? `Circus chest ${d.show + 1}` : `Tower ${d.show + 1}`);
      d.show++;
      d.tower = [];
      d.wobble = 0;
      if (d.show >= cfg.shows.length) {
        ctx.pay(cfg.grand, 'Grand prize');
        out.allDone = true;
        out.grand = scaleReward(cfg.grand, inst.scale);
        inst.state = 'won';
        inst.done = true;
      }
    } else if (d.wobble >= 1) {
      out.tumbled = Math.min(cfg.tumble, d.tower.length);
      d.tower.length -= out.tumbled;
      d.wobble = cfg.calm;
    }
    if (!out.showDone) out.height = d.tower.length;
    out.wobble = d.wobble;
    out.drops = d.drops;
    return out;
  },

  view(inst, cfg) {
    const d = inst.data;
    const over = d.show >= cfg.shows.length;
    const s = Math.min(d.show, cfg.shows.length - 1);
    const show = cfg.shows[s];
    return {
      summary: over ? 'Complete' : `tower ${d.show + 1}/${cfg.shows.length} · ${d.drops} to drop`,
      progress: over ? null : { have: d.tower.length, need: show.height },
      steps: cfg.shows.map((x, i) => ({ need: x.height, reward: scaleReward(x.reward, inst.scale), done: i < d.show, current: i === d.show, chest: !!x.chest })),
      prizes: [{ place: 1, reward: scaleReward(cfg.grand, inst.scale) }],
      game: {
        kind: 'tower',
        button: 'Play',
        drops: d.drops,
        dropsPerWin: cfg.dropsPerWin,
        show: d.show,
        shows: cfg.shows.length,
        over,
        scene: sceneOf(cfg, s),
        height: show.height,
        tower: d.tower.map((k) => ({ a: k.a, x: k.x })),
        wobble: d.wobble,
        next: animalOf(inst, cfg, d.used),
        after: animalOf(inst, cfg, d.used + 1),
        streak: d.streak,
        freeEvery: cfg.freeEvery || 0,
        swing: { reach: cfg.swing.reach, seconds: show.seconds },
        chest: !over && !!show.chest,
        reward: over ? null : scaleReward(show.reward, inst.scale),
        grand: scaleReward(cfg.grand, inst.scale),
      },
    };
  },
};
