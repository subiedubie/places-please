// Animation speed (v29): the Normal and Fast settings use the factors in
// config/theme.js (Normal 0.8, Fast 0.65), not the old 1 and 0.5.
import test from 'node:test';
import assert from 'node:assert/strict';
import { speedFactor } from '../ui/anim.js';
import { theme } from '../config/theme.js';

test('speed factors come from the theme', () => {
  assert.equal(speedFactor('normal', theme), 0.8);
  assert.equal(speedFactor('fast', theme), 0.65);
  assert.ok(speedFactor('fast', theme) < speedFactor('normal', theme));
});

test('without theme factors the old values still hold', () => {
  assert.equal(speedFactor('normal', {}), 1);
  assert.equal(speedFactor('fast', {}), 0.5);
});
