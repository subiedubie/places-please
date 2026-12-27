// The side games as a whole: keeps the right events running for the date,
// feeds each one the result of every finished level, ends them on time and
// builds what the screens show (the shapes are in docs/EVENTS.md).
// Each mechanic is one file in this folder; each event is one entry in
// config/events.js; what runs when is in config/calendar.js.
//
// Kept in the save as:
//   save.events = {
//     seed,                  // fixed once; every rival schedule comes from it
//     instances: { id: {     // the events running now
//       id, key, slotId, startsAt, endsAt, seed, pace, scale,
//       state,               // 'offer' | 'running' | 'won' | 'lost' | 'over'
//       done,                // true = finished early (may be replaced)
//       data } },            // the mechanic's own numbers
//     replaced: { slotId: n },  // replacements used by each slot this block
//     gifts: { friday, weekend },  // when the Friday / weekend gift was given
//     failedLevel,           // the level last lost (for "first attempt")
//   }
import { EVENTS, BONUSES } from '../../config/events.js';
import { DEFAULT_PACE, PACES } from '../../config/rivals.js';
import { schedule, pickEvent, prizeScale, blockAt, dayStart, weekday, weekStart, weekNumber, monthAt, addDays, HOUR, DAY } from './calendar.js';
import { ROTATION } from '../../config/rotation.js';
import { hash, scaleReward } from './util.js';
import race from './race.js';
import ladder from './ladder.js';
import season from './season.js';
import company from './company.js';
import chest from './chest.js';
import missions from './missions.js';
import streak from './streak.js';
import dash from './dash.js';
import sprint from './sprint.js';
import quota from './quota.js';
import bracket from './bracket.js';
import dig from './dig.js';
import firewalk from './firewalk.js';
import archery from './archery.js';
import pairs from './pairs.js';
import tower from './tower.js';
import flight from './flight.js';
import light from './light.js';
import voyage from './voyage.js';
import parade from './parade.js';
import control from './control.js';
import pursuit from './pursuit.js';
import tournament from './tournament.js';
import circuit from './circuit.js';
import battle from './battle.js';

const MECHANICS = { race, ladder, season, company, chest, missions, streak, dash, sprint, quota, bracket, dig, firewalk, archery, pairs, tower, flight, light, voyage, parade, control, pursuit, tournament, circuit, battle };

// More mechanics can be added from outside (each mini-game file registers
// its own), so this file does not have to list every one.
export function addMechanic(type, m) { MECHANICS[type] = m; }

// The collectors' periods (config/rotation.js): which run of a collector
// is on at `now`: { start, end, turn } (turn picks from its list).
const DAYS_ANCHOR = () => new Date(2026, 0, 1).getTime(); // (local midnight, 1 Jan. 2026)
export function collectorPeriod(c, now) {
  if (c.period === 'month') {
    const m = monthAt(now);
    const d = new Date(now);
    return { start: m.start, end: m.end, turn: d.getFullYear() * 12 + d.getMonth() };
  }
  if (c.period === 'week') return { start: weekStart(now), end: addDays(weekStart(now), 7), turn: weekNumber(now) };
  const n = Math.max(1, c.days || 3);
  const anchor = DAYS_ANCHOR();
  const days = Math.floor(Math.round((dayStart(now) - anchor) / DAY) / n);
  const start = addDays(anchor, days * n);
  return { start, end: addDays(start, n), turn: days };
}

// getSave: a function returning the current save object.
// rewards: the tray (meta/rewards.js).
// rotation: config/rotation.js (null or enabled: false = the old calendar).
export function createEvents(getSave, rewards, events = EVENTS, rotation = ROTATION) {
  const rotating = Boolean(rotation && rotation.enabled);
  function box(now) {
    const save = getSave();
    if (!save.events || typeof save.events !== 'object') save.events = {};
    const ev = save.events;
    if (!ev.seed) ev.seed = hash('places-please', now) || 1;
    if (!ev.instances || typeof ev.instances !== 'object') ev.instances = {};
    if (!ev.replaced || typeof ev.replaced !== 'object') ev.replaced = {};
    if (!ev.gifts || typeof ev.gifts !== 'object') ev.gifts = {};
    // Running totals other events can watch (Mission Control): cards
    // collected, gems dug up, levels won, coins earned, event prizes won.
    if (!ev.counters || typeof ev.counters !== 'object') ev.counters = {};
    return ev;
  }

  // What a mechanic is handed: the time, and a way to pay into the tray.
  // pay(reward, title, scaled): coins are scaled for replacement events
  // unless `scaled` is false (used when the reward was scaled already).
  function ctxFor(inst, cfg, now) {
    return {
      now,
      pay(reward, title, scaled = true) {
        if (!reward) return;
        rewards.add(scaled ? scaleReward(reward, inst.scale) : reward, title, cfg.title, now);
        count('prizes', 1);
      },
      count,
      // Take coins from the player (the gold row). true if there were enough.
      spend(coins) {
        const s = getSave();
        if ((s.coins || 0) < coins) return false;
        s.coins -= coins;
        return true;
      },
      counters: () => box(now).counters,
      // The events running now (their config names), for Mission Control.
      runningKeys: rotating ? () => new Set(Object.values(getSave().events?.instances || {}).map((i) => i.key)) : null,
      // The level last lost (a retry of it is not a first attempt).
      failedLevel: () => getSave().events?.failedLevel || 0,
      team: () => getSave().team || null,
    };
  }

  // Add to one of the running totals (see box()).
  function count(name, n = 1) {
    const c = getSave().events?.counters;
    if (c && n) c[name] = (c[name] || 0) + n;
  }

  // Start the event for a slot. n = 0 for the block's own event (it starts
  // at the block's start, so its rivals have been playing since then);
  // n > 0 for a replacement (starts now, rivals from zero, prizes scaled).
  function begin(ev, slot, n, now) {
    const key = pickEvent(slot, n);
    const cfg = key && events[key];
    if (!cfg || !MECHANICS[cfg.type]) return;
    const save = getSave();
    const id = `${key}@${slot.start}${n ? `#${n}` : ''}`;
    const inst = {
      id,
      key,
      slotId: slot.slotId,
      startsAt: n === 0 ? slot.start : now,
      endsAt: slot.end,
      seed: hash(ev.seed, id),
      pace: PACES[save.settings?.rivals] ? save.settings.rivals : DEFAULT_PACE,
      scale: n === 0 ? 1 : prizeScale(slot, now),
      state: 'running',
      done: false,
      data: {},
    };
    MECHANICS[cfg.type].begin(inst, cfg, ctxFor(inst, cfg, now));
    ev.instances[id] = inst;
  }

  // Start event `key` (rotation): its own place `slotId`, from `start` to
  // `end`. Returns the new instance, or null.
  function beginKey(ev, key, slotId, start, end, now) {
    const cfg = key && events[key];
    if (!cfg || !MECHANICS[cfg.type]) return null;
    const save = getSave();
    const id = `${key}@${start}`;
    if (ev.instances[id]) return null;
    const inst = {
      id,
      key,
      slotId,
      startsAt: start,
      endsAt: end,
      seed: hash(ev.seed, id),
      pace: PACES[save.settings?.rivals] ? save.settings.rivals : DEFAULT_PACE,
      scale: 1,
      state: 'running',
      done: false,
      data: {},
    };
    MECHANICS[cfg.type].begin(inst, cfg, ctxFor(inst, cfg, now));
    ev.instances[id] = inst;
    return inst;
  }

  // Is this instance over (won, lost, finished early)?
  const finished = (inst) => inst.done || (inst.state !== 'running' && inst.state !== 'offer');

  // THE ROTATION (config/rotation.js): three collectors, each for its
  // period, and `active` competitions taking turns, with a wait after each.
  //   ev.rot = { cursor, slots: [{ id, endsAt, doneAt, freeAt }] }
  function rotate(ev, now) {
    const R = rotation;
    const wait = Math.max(0, R.waitHours || 0) * HOUR;
    const collectorIds = new Set();
    // ---- collectors ----
    for (const c of R.collectors || []) {
      if (!c.events || !c.events.length) continue;
      const p = collectorPeriod(c, now);
      const slotId = `${c.slot}@${p.start}`;
      collectorIds.add(slotId);
      if (Object.values(ev.instances).some((i) => i.slotId === slotId)) continue;
      const key = c.events[((p.turn % c.events.length) + c.events.length) % c.events.length];
      // (a save from before the rotation: keep its run of this collector)
      const old = Object.values(ev.instances).find((i) => i.key === key && !ev.rot && i.endsAt === p.end);
      if (old) { old.slotId = slotId; continue; }
      beginKey(ev, key, slotId, p.start, p.end, now);
    }
    // ---- active competitions ----
    const first = !ev.rot;
    if (first) ev.rot = { cursor: -1, slots: [] };
    const rot = ev.rot;
    const n = Math.max(0, R.active | 0);
    while (rot.slots.length < n) rot.slots.push({ id: null, endsAt: null, doneAt: null, freeAt: 0 });
    // (an extra place, from R.next, goes when its competition is over)
    rot.slots = rot.slots.filter((sl, i) => i < n || (sl.extra && sl.id));
    const pool = (R.pool || []).filter((k) => events[k] && MECHANICS[events[k].type]);
    if (first) {
      // A save from before the rotation: keep the competitions it was
      // playing, in pool order, up to `active`; the rest are put away.
      const olds = Object.values(ev.instances).filter((i) => !collectorIds.has(i.slotId));
      olds.sort((a, b) => {
        const ra = pool.indexOf(a.key) < 0 ? 999 : pool.indexOf(a.key);
        const rb = pool.indexOf(b.key) < 0 ? 999 : pool.indexOf(b.key);
        return (finished(a) - finished(b)) || (ra - rb);
      });
      olds.forEach((inst, i) => {
        if (i < n && pool.includes(inst.key)) {
          rot.slots[i] = { id: inst.id, endsAt: inst.endsAt, doneAt: null, freeAt: 0 };
          inst.slotId = `active-${i}`;
          if (inst.endsAt === null || inst.endsAt > now + (R.hours?.[inst.key] ?? R.activeHours) * HOUR) {
            inst.endsAt = now + (R.hours?.[inst.key] ?? R.activeHours) * HOUR;
            rot.slots[i].endsAt = inst.endsAt;
          }
          rot.cursor = Math.max(rot.cursor, pool.indexOf(inst.key));
        } else delete ev.instances[inst.id];
      });
    }
    // Any other instance not in a place (left over) is put away.
    const placed = new Set(rot.slots.map((sl) => sl.id).filter(Boolean));
    for (const inst of Object.values(ev.instances)) {
      if (!collectorIds.has(inst.slotId) && !placed.has(inst.id)) delete ev.instances[inst.id];
    }
    const running = () => new Set(Object.values(ev.instances).map((i) => i.key));
    // One competition asked for out of turn (config/rotation.js, next).
    const want = R.next;
    if (want && rot.nextTag !== want.tag && pool.includes(want.key)) {
      rot.nextTag = want.tag;
      const live = Object.values(ev.instances).find((i) => i.key === want.key);
      if (!first && (!live || finished(live))) {
        const over = (sl) => sl.id && ev.instances[sl.id] && finished(ev.instances[sl.id]);
        let sl = live ? rot.slots.find((x) => x.id === live.id) : rot.slots.find((x) => !x.id) || rot.slots.find(over);
        if (!sl) { sl = { id: null, endsAt: null, doneAt: null, freeAt: 0, extra: true }; rot.slots.push(sl); }
        if (sl.id) delete ev.instances[sl.id];
        const end = now + (R.hours?.[want.key] ?? R.activeHours) * HOUR;
        const made = beginKey(ev, want.key, `active-${rot.slots.indexOf(sl)}`, now, end, now);
        sl.id = made ? made.id : null; sl.endsAt = made ? end : null; sl.doneAt = null;
      }
      const on = first ? null : Object.values(ev.instances).find((i) => i.key === want.key);
      if (on && want.shots && Number.isInteger(on.data.shots)) on.data.shots = Math.max(on.data.shots, want.shots);
      if (on && want.show) rot.show = on.id;
    }
    rot.slots.forEach((sl, i) => {
      const inst = sl.id ? ev.instances[sl.id] : null;
      if (sl.id && !inst) {
        // its time ran out (settled above): the wait counts from then
        sl.freeAt = (sl.endsAt && sl.endsAt <= now ? sl.endsAt : now) + wait;
        sl.id = null; sl.doneAt = null; sl.endsAt = null;
      } else if (inst) {
        if (finished(inst) && !sl.doneAt) sl.doneAt = now;
        // (with no wait it stays until clearFinished: its ending is shown first)
        if (sl.doneAt && wait > 0 && now >= sl.doneAt + wait) {
          // finished, and the wait is over: put it away, the next comes on
          delete ev.instances[inst.id];
          sl.freeAt = sl.doneAt + wait;
          sl.id = null; sl.doneAt = null; sl.endsAt = null;
        }
      }
      if (!sl.id && !sl.extra && now >= (sl.freeAt || 0) && pool.length) {
        const on = running();
        for (let j = 1; j <= pool.length; j++) {
          const k = (rot.cursor + j + pool.length) % pool.length;
          if (on.has(pool[k])) continue;
          const end = now + (R.hours?.[pool[k]] ?? R.activeHours) * HOUR;
          const made = beginKey(ev, pool[k], `active-${i}`, now, end, now);
          if (made) {
            rot.cursor = k;
            sl.id = made.id; sl.endsAt = end; sl.doneAt = null;
            break;
          }
        }
      }
    });
  }

  // The player has seen how the finished competitions ended: put them away
  // and bring on the next ones now (only when there is no wait). Returns
  // true if anything changed.
  function clearFinished(now) {
    if (!rotating || rotation.waitHours > 0) return false;
    const ev = sync(now);
    let any = false;
    for (const sl of ev.rot.slots) {
      const inst = sl.id && ev.instances[sl.id];
      if (!inst || !finished(inst)) continue;
      delete ev.instances[inst.id];
      sl.id = null; sl.doneAt = null; sl.endsAt = null; sl.freeAt = now;
      any = true;
    }
    if (any) sync(now);
    return any;
  }

  // When the next competition comes on, for each empty or finished place:
  // [{ at }] (the screens may show "Next one in 2h").
  function upcoming(now) {
    const ev = box(now);
    if (!rotating || !ev.rot) return [];
    const wait = Math.max(0, rotation.waitHours || 0) * HOUR;
    return ev.rot.slots
      .filter((sl) => !sl.extra)
      .map((sl) => (!sl.id ? sl.freeAt : sl.doneAt ? sl.doneAt + wait : null))
      .filter((t) => t !== null && t > now)
      .map((at) => ({ at }));
  }

  // Bring everything up to date for time `now`: let events react to the
  // clock, end the ones whose time is up, start what the calendar asks for.
  function sync(now) {
    const ev = box(now);
    for (const inst of Object.values(ev.instances)) {
      const cfg = events[inst.key];
      const m = cfg && MECHANICS[cfg.type];
      if (!m) {
        delete ev.instances[inst.id]; // an event no longer in the config
        continue;
      }
      const ctx = ctxFor(inst, cfg, now);
      if (inst.endsAt !== null && now >= inst.endsAt) {
        // Settle at the end time, not at "now": the app may have been closed.
        const endCtx = { ...ctx, now: inst.endsAt };
        endCtx.pay = ctx.pay;
        if (m.tick) m.tick(inst, cfg, endCtx);
        if (m.end) m.end(inst, cfg, ctx);
        delete ev.instances[inst.id];
      } else if (m.tick) {
        m.tick(inst, cfg, ctx);
      }
    }
    if (rotating) {
      rotate(ev, now);
      return ev;
    }
    const slots = schedule(now);
    const live = new Set(slots.map((s) => s.slotId));
    for (const id of Object.keys(ev.replaced)) if (!live.has(id)) delete ev.replaced[id];
    for (const slot of slots) {
      const current = Object.values(ev.instances).find((i) => i.slotId === slot.slotId);
      if (!current) {
        // Nothing yet this period (or the cap was reached and it ended).
        if (!(slot.slotId in ev.replaced)) {
          ev.replaced[slot.slotId] = 0;
          begin(ev, slot, 0, now);
        }
        continue;
      }
      // Finished early: bring on the next one, if the cap allows.
      if (current.done && slot.replace) {
        const n = (ev.replaced[slot.slotId] || 0) + 1;
        if (pickEvent(slot, n)) {
          delete ev.instances[current.id];
          ev.replaced[slot.slotId] = n;
          begin(ev, slot, n, now);
        }
      }
    }
    return ev;
  }

  // Friday bonus and weekend pass: put in the tray on the first look of
  // the day (Friday) or of the weekend (Saturday / Sunday).
  function gifts(ev, now) {
    const day = weekday(now);
    if (day === 4 && ev.gifts.friday !== dayStart(now)) {
      ev.gifts.friday = dayStart(now);
      rewards.add(BONUSES.friday.reward, BONUSES.friday.title, BONUSES.friday.title, now);
    }
    if (day >= 5 && ev.gifts.weekend !== blockAt(now).start) {
      ev.gifts.weekend = blockAt(now).start;
      rewards.add(BONUSES.weekend.reward, BONUSES.weekend.title, BONUSES.weekend.title, now);
    }
  }

  // One event as the screens show it. Every field is always present.
  function viewOf(inst, now) {
    const cfg = events[inst.key];
    return {
      id: inst.id,
      type: cfg.type,
      title: cfg.title,
      blurb: cfg.blurb,
      endsAt: inst.endsAt,
      state: inst.state,
      summary: '',
      progress: null,
      rows: null,
      steps: null,
      lanes: null,
      chests: null,
      total: null,
      prizes: null,
      missions: null, // missions only: [{ day, text, have, need, done }]
      needs: null, // quota only: [{ kind, have, need }]
      ...MECHANICS[cfg.type].view(inst, cfg, ctxFor(inst, cfg, now)),
    };
  }

  return {
    // Every event to show on Home, soonest-ending first.
    list(now) {
      const ev = sync(now);
      gifts(ev, now);
      return Object.values(ev.instances)
        .map((inst) => viewOf(inst, now))
        .sort((a, b) => (a.endsAt ?? Infinity) - (b.endsAt ?? Infinity));
    },

    // One event with its full rows; null if it is no longer running.
    detail(id, now) {
      const inst = sync(now).instances[id];
      return inst ? viewOf(inst, now) : null;
    },

    // Press Start on an event in state 'offer' (dash, sprint, bracket).
    start(id, now) {
      const inst = sync(now).instances[id];
      const cfg = inst && events[inst.key];
      const m = cfg && MECHANICS[cfg.type];
      if (m && m.start) m.start(inst, cfg, ctxFor(inst, cfg, now));
    },

    // Feed a finished level to every running event.
    //   result = { won, level, tier, tally, firstAttempt, movesLeft, now }
    // Returns { eventLines: [{ title, text }], newRewards: [RewardItem] }.
    onLevel(result) {
      const now = result.now;
      rewards.takeFresh(); // only rewards from this level are reported
      clearFinished(now); // anything finished before this level makes room
      const ev = sync(now);
      const res = { ...result, tally: result.tally || { cleared: [], made: {}, fired: {} } };
      const eventLines = [];
      for (const inst of Object.values(ev.instances)) {
        const cfg = events[inst.key];
        const text = MECHANICS[cfg.type].onLevel(inst, cfg, res, ctxFor(inst, cfg, now));
        // (id lets Home find this event's badge to show the "+3" on it)
        if (text) eventLines.push({ id: inst.id, title: cfg.title, text });
      }
      // Remember a lost level, so the next try at it is not a first attempt.
      ev.failedLevel = result.won ? 0 : result.level;
      if (result.won) count('wins', 1);
      sync(now); // start replacements for anything just completed
      return { eventLines, newRewards: rewards.takeFresh() };
    },

    // A move made inside an event's own play screen (digging a block,
    // dropping a ball ...). Returns what the mechanic says happened, or null.
    act(id, action, now) {
      const inst = sync(now).instances[id];
      const cfg = inst && events[inst.key];
      const m = cfg && MECHANICS[cfg.type];
      if (!m || !m.act) return null;
      const out = m.act(inst, cfg, action, ctxFor(inst, cfg, now));
      sync(now); // a finished event makes room for the next one
      return out;
    },

    // Add to a running total from outside the events (cards, coins).
    count(name, n, now) {
      box(now);
      count(name, n);
    },

    // What the running side games count during a level, for the markers on
    // the board and the live counter: [{ id, title, color } | { id, title, powers }]
    watch(now) {
      const ev = sync(now);
      const out = [];
      for (const inst of Object.values(ev.instances)) {
        const cfg = events[inst.key];
        if (!cfg || inst.done || inst.state !== 'running') continue;
        if (cfg.type === 'ladder' && cfg.collect) {
          if (cfg.collect.color !== undefined) out.push({ id: inst.id, title: cfg.title, color: cfg.collect.color });
          else if (cfg.collect.made) out.push({ id: inst.id, title: cfg.title, powers: cfg.collect.made === 'spot' ? ['spot-h', 'spot-v'] : [cfg.collect.made], made: true });
        } else if (cfg.type === 'sprint' && cfg.power) {
          out.push({ id: inst.id, title: cfg.title, powers: cfg.power === 'spot' ? ['spot-h', 'spot-v'] : [cfg.power] });
        }
      }
      return out;
    },

    // When the next competitions come on: [{ at }] (rotation only).
    upcoming,

    clearFinished,

    // The competition whose screen must open after this level (config/
    // rotation.js, next.show), as its view; once only, then null.
    takeShow(now) {
      const rot = sync(now).rot;
      if (!rot || !rot.show) return null;
      const inst = getSave().events.instances[rot.show];
      delete rot.show;
      return inst && !finished(inst) ? viewOf(inst, now) : null;
    },

    // Is the Season's gold row open now? (lives up to 8)
    passGold(now) {
      const ev = getSave().events;
      return Object.values(ev?.instances || {}).some((i) => events[i.key]?.type === 'season' && i.data && i.data.gold && (i.endsAt === null || now < i.endsAt));
    },

    // Was this the first attempt at level number `n`?
    firstAttempt(n) {
      return getSave().events?.failedLevel !== n;
    },
  };
}
