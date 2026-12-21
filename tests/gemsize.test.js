// (v63) The gems are one size on every level, whatever the board's shape.
import test from 'node:test';
import assert from 'node:assert/strict';
import { steadyCell, boardHeight, layoutFor } from '../ui/render.js';
import { generateLevel } from '../levels/generate.js';

test('one gem size for every board on a phone', () => {
  // [canvas width, level screen height] of common phones
  for (const [w, h] of [[386, 820], [386, 739], [386, 640], [371, 643], [426, 716], [426, 827]]) {
    const cell = steadyCell(w, h);
    assert.equal(cell, Math.floor((w - 24) / 9), `${w} x ${h}: the width decides`);
    for (let n = 1; n <= 700; n++) {
      const { cols, rows } = generateLevel(n);
      assert.equal(layoutFor(w, boardHeight(cell, rows), cols, rows, cell).cell, cell, `level ${n}`);
    }
  }
});
