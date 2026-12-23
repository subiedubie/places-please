// The theaters behind the levels (config/theaters.js, ui/theater.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { THEATERS } from '../config/theaters.js';
import { theaterFor } from '../ui/theater.js';
import { ROOT, readSwList } from '../tools/update-sw-list.js';

test('a new theater every few levels, round and round', () => {
  const cfg = { every: 10, list: ['a', 'b', 'c'] };
  assert.deepEqual([1, 10, 11, 20, 21, 30, 31].map((n) => theaterFor(n, cfg)), ['a', 'a', 'b', 'b', 'c', 'c', 'a']);
  assert.equal(theaterFor(5, { every: 10, list: [] }), null);
});

test('every theater has its picture, and every picture is used once', () => {
  assert.equal(new Set(THEATERS.list).size, THEATERS.list.length);
  for (const name of THEATERS.list) assert.ok(existsSync(join(ROOT, 'art/theaters', name + '.webp')), name);
  assert.equal(readdirSync(join(ROOT, 'art/theaters')).length, THEATERS.list.length);
});

test('the pictures are fetched when needed, not all at the start', () => {
  assert.ok(!readSwList().some((f) => f.includes('art/theaters')));
});
