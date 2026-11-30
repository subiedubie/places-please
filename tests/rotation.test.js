// THE ROTATION (v43, config/rotation.js): 4 active competitions and 3
// collectors (a month, a week, three days); a finished competition's place
// waits `waitHours` before the next one appears.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEvents, collectorPeriod } from '../meta/events/index.js';
import { createRewards } from '../meta/rewards.js';
import { defaultSave } from '../meta/save.js';
import { EVENTS } from '../config/events.js';
import { ROTATION } from '../config/rotation.js';
import { HOUR, DAY, addDays } from '../meta/events/calendar.js';

const at = (y, m, d, h = 0) => new Date(y, m - 1, d, h).getTime();
const MON = at(2026, 11, 16, 9);

function setup(save = defaultSave(), rotation = ROTATION) {
  const rewards = createRewards(() => save);
  return { save, events: createEvents(() => save, rewards, EVENTS, rotation) };
}
const collectorKeys = new Set(ROTATION.collectors.flatMap((c) => c.events));
const actives = (list) => list.filter((e) => !collectorKeys.has(e.id.split('@')[0]));
const keyOf = (e) => e.id.split('@')[0];

test('a fresh save: 4 competitions and 3 collectors, no event twice', () => {
  const { events } = setup();
  const list = events.list(MON);
  assert.equal(list.length, 7);
  assert.equal(actives(list).length, ROTATION.active);
  const keys = list.map(keyOf);
  assert.equal(new Set(keys).size, keys.length);
  assert.ok(keys.includes('season') && keys.includes('weekly'));
  assert.ok(keys.some((k) => ROTATION.collectors[2].events.includes(k)));
  // the first four of the pool
  assert.deepEqual(actives(list).map(keyOf).sort(), ROTATION.pool.slice(0, 4).sort());
});

test('a finished competition stays up for the wait, then the next one comes on', () => {
  const { save, events } = setup();
  events.list(MON);
  const ids = Object.keys(save.events.instances);
  const done = save.events.instances[ids.find((id) => keyOf({ id }) === 'understage')];
  done.done = true; done.state = 'won';
  const t1 = MON + HOUR;
  events.list(t1); // the finish is noticed here
  const wait = ROTATION.waitHours * HOUR;
  let list = events.list(t1 + wait - 60000);
  assert.ok(list.some((e) => e.id === done.id), 'still shown during the wait');
  assert.equal(actives(list).length, 4);
  assert.equal(events.upcoming(t1 + wait - 60000).length, 1);
  list = events.list(t1 + wait + 1000);
  assert.ok(!list.some((e) => e.id === done.id), 'put away after the wait');
  assert.equal(actives(list).length, 4);
  const fresh = actives(list).map(keyOf);
  assert.ok(fresh.includes(ROTATION.pool[4]), `next in turn: ${fresh}`);
});

test('a competition whose time runs out: its place is empty for the wait', () => {
  const { events } = setup();
  events.list(MON);
  const end = MON + ROTATION.activeHours * HOUR;
  const wait = ROTATION.waitHours * HOUR;
  // (firewalk has its own, shorter length)
  const fw = (ROTATION.hours.firewalk ?? ROTATION.activeHours) * HOUR;
  let list = events.list(MON + fw + HOUR);
  assert.equal(actives(list).length, 3, 'the fire walk is over; its place waits');
  list = events.list(MON + fw + wait + HOUR);
  assert.equal(actives(list).length, 4);
  list = events.list(end + 1000);
  assert.ok(actives(list).length < 4);
  list = events.list(end + wait + 2000);
  assert.equal(actives(list).length, 4);
});

test('nothing is ever doubled over a month of play, and never more than 4 + 3', () => {
  const { save, events } = setup();
  let t = MON;
  for (let h = 0; h < 30 * 24; h += 5) {
    t = MON + h * HOUR;
    const list = events.list(t);
    const keys = list.map(keyOf);
    assert.equal(new Set(keys).size, keys.length, `doubled at hour ${h}`);
    assert.ok(actives(list).length <= 4 && list.length <= 7);
    // finish one now and then
    if (h % 20 === 0) {
      const a = Object.values(save.events.instances).find((i) => !collectorKeys.has(i.key) && !i.done);
      if (a) a.done = true;
    }
  }
});

test('the collectors run for a month, a week and three days, taking turns', () => {
  const [month, week, days] = ROTATION.collectors;
  const m = collectorPeriod(month, MON);
  assert.equal(new Date(m.start).getDate(), 1);
  const w = collectorPeriod(week, MON);
  assert.equal(w.end - w.start >= 7 * DAY - 2 * HOUR, true);
  const d1 = collectorPeriod(days, MON);
  assert.equal(Math.round((d1.end - d1.start) / DAY), 3);
  const d2 = collectorPeriod(days, d1.end + HOUR);
  assert.equal(d2.start, d1.end);
  const { events } = setup();
  const k1 = events.list(d1.start + HOUR).map(keyOf).find((k) => days.events.includes(k));
  const k2 = events.list(d2.start + HOUR).map(keyOf).find((k) => days.events.includes(k));
  assert.ok(k1 && k2 && k1 !== k2, `${k1} then ${k2}`);
  void addDays;
});

test('a save from the old calendar keeps up to 4 of its competitions, progress and all', () => {
  const save = defaultSave();
  // the old calendar's events
  const old = setup(save, null);
  old.events.list(MON);
  const before = Object.keys(save.events.instances).length;
  assert.ok(before > 7);
  const dig = Object.values(save.events.instances).find((i) => i.key === 'understage');
  dig.data.tools = 99;
  const now = setup(save);
  const list = now.events.list(MON + HOUR);
  assert.equal(list.length, 7);
  const kept = Object.values(save.events.instances).find((i) => i.key === 'understage');
  assert.equal(kept && kept.data.tools, 99);
});

test('turned off: the old calendar again', () => {
  const { events } = setup(defaultSave(), { ...ROTATION, enabled: false });
  assert.ok(events.list(MON).length > 7);
});
