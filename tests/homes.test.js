// The weekly Home painting (config/homes.js, ui/homebg.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { homeForWeek } from '../ui/homebg.js';
import { HOMES } from '../config/homes.js';
import { weekStart } from '../meta/events/calendar.js';

const DAY = 24 * 3600 * 1000;
const monday = weekStart(new Date(2026, 11, 23, 12).getTime()); // Monday 21 Dec. 2026, 00:00
const three = [
  { name: 'a', file: 'a.webp', fill: ['#000'] },
  { name: 'b', file: 'b.webp', fill: ['#000'] },
  { name: 'c', file: 'c.webp', fill: ['#000'] },
];

test('the painting stays the same all week and changes at Monday 00:00', () => {
  const week = homeForWeek(monday, three).name;
  for (let d = 0; d < 7; d++) assert.equal(homeForWeek(monday + d * DAY + 5 * 3600e3, three).name, week);
  assert.equal(homeForWeek(monday + 7 * DAY - 1, three).name, week);
  assert.notEqual(homeForWeek(monday + 7 * DAY, three).name, week);
});

test('three paintings take turns, each once every three weeks', () => {
  const names = [0, 1, 2, 3, 4, 5].map((w) => homeForWeek(monday + w * 7 * DAY + DAY, three).name);
  assert.deepEqual(new Set(names.slice(0, 3)).size, 3);
  assert.deepEqual(names.slice(3), names.slice(0, 3));
});

test('an entry with no picture yet is skipped', () => {
  const some = [three[0], { name: 'x', file: null, fill: [] }, three[2]];
  for (let w = 0; w < 6; w++) assert.notEqual(homeForWeek(monday + w * 7 * DAY, some).name, 'x');
  assert.equal(homeForWeek(monday, []), null);
});

test('the real list always has a painting ready, and the theatre front is one', () => {
  assert.ok(HOMES.some((h) => h.file === 'home-front.webp'));
  for (let w = 0; w < 9; w++) assert.ok(homeForWeek(monday + w * 7 * DAY, HOMES));
});
