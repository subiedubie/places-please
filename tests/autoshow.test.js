// THE AUTO-SHOW (v40): after a level, the side games it moved open one
// after another (meta/autoshow.js picks them, ui/games/autoshow.js runs them).
import test from 'node:test';
import assert from 'node:assert/strict';
import { pickShows, autoShowOn, showsFor, waitingShows } from '../meta/autoshow.js';
import { runShows } from '../ui/games/autoshow.js';
import { takeShowStep } from '../ui/games/kit.js';
import { AUTOSHOW } from '../config/autoshow.js';
import { GAMES } from '../ui/games/index.js';

const views = {
  walk: { game: { kind: 'firewalk' } },
  dig: { game: { kind: 'dig' } },
  race: { game: { kind: 'board' } },
  season: { game: { kind: 'pass' } },
  list: { game: null },          // a list-only event (no play screen)
};
const viewOf = (id) => views[id] || null;
const line = (id) => ({ id, title: id, text: '+1' });

test('only events the level moved, with a play screen, and not switched off', () => {
  const out = pickShows([line('race'), line('season'), line('list'), line('gone'), line('walk')], viewOf);
  assert.deepEqual(out.map((s) => s.id), ['walk', 'race']); // season is 'off'; list and gone have no screen
});

test('ordered by config order, not by the order of the lines', () => {
  const out = pickShows([line('race'), line('dig'), line('walk')], viewOf);
  assert.deepEqual(out.map((s) => s.kind), ['firewalk', 'dig', 'board']);
  assert.deepEqual(out.map((s) => s.mode), ['watch', 'play', 'watch']);
});

test('at most cfg.max screens, and each event once', () => {
  const cfg = { ...AUTOSHOW, max: 2 };
  const out = pickShows([line('race'), line('race'), line('dig'), line('walk')], viewOf, () => true, cfg);
  assert.deepEqual(out.map((s) => s.id), ['walk', 'dig']);
});

test('lines without an id (the Stage Door drop) and odd input are skipped', () => {
  assert.deepEqual(pickShows([{ title: 'Stage Door', text: 'drop' }, null], viewOf), []);
  assert.deepEqual(pickShows(undefined, viewOf), []);
  assert.deepEqual(pickShows([line('walk')], () => { throw new Error('x'); }), []);
});

test('a kind with no screen is skipped', () => {
  const out = pickShows([line('walk'), line('dig')], viewOf, (k) => k !== 'dig');
  assert.deepEqual(out.map((s) => s.id), ['walk']);
});

test('every kind the config names has a play screen, and every play screen has a mode', () => {
  for (const kind of Object.keys(AUTOSHOW.kinds)) assert.ok(GAMES[kind], `no screen for ${kind}`);
  for (const kind of Object.keys(GAMES)) assert.ok(AUTOSHOW.kinds[kind], `no auto-show mode for ${kind}`);
  for (const kind of Object.keys(GAMES)) assert.ok(AUTOSHOW.order.includes(kind), `${kind} missing from order`);
});

test('the Settings switch turns it off for one player', () => {
  assert.equal(autoShowOn({ settings: {} }), true);
  assert.equal(autoShowOn({ settings: { autoShow: false } }), false);
  assert.equal(autoShowOn({ settings: { autoShow: true } }, { ...AUTOSHOW, enabled: false }), false);
});

// A stand-in for a screen: takes the line-up info as openGame would, and
// can be closed with a reason.
function fakeOpen(log) {
  return (item) => {
    const show = takeShowStep();
    const screen = { item, show, close: (reason) => show.onClose(reason) };
    log.push(screen);
    return screen;
  };
}
const tick = () => new Promise((r) => setTimeout(r, 5));
const items = [{ id: 'a', kind: 'firewalk', mode: 'watch' }, { id: 'b', kind: 'dig', mode: 'play' }, { id: 'c', kind: 'board', mode: 'watch' }];

test('screens open one after another; Next moves on, the last one ends it', async () => {
  const log = [];
  const done = runShows(items, fakeOpen(log));
  assert.equal(log.length, 1);
  assert.deepEqual([log[0].show.index, log[0].show.count, log[0].show.mode], [0, 3, 'watch']);
  log[0].close('next'); await tick();
  assert.equal(log.length, 2);
  assert.equal(log[1].show.index, 1);
  log[1].close(); await tick(); // a screen that closes itself counts as Next
  assert.equal(log.length, 3);
  log[2].close('home');
  assert.equal(await done, 'home');
});

test('Home ends the line-up at once; Play a level is reported', async () => {
  const log = [];
  const done = runShows(items, fakeOpen(log));
  log[0].close('home');
  assert.equal(await done, 'home');
  await tick();
  assert.equal(log.length, 1);
  const log2 = [];
  const done2 = runShows(items, fakeOpen(log2));
  log2[0].close('play');
  assert.equal(await done2, 'play');
});

test('a screen that does not open is skipped; nothing open = done', async () => {
  const log = [];
  const open = fakeOpen(log);
  const done = runShows(items, (item) => (item.id === 'a' ? null : open(item)));
  assert.equal(takeShowStep(), null); // the skipped one left nothing behind
  assert.equal(log[0].item.id, 'b');
  assert.deepEqual([log[0].show.index, log[0].show.count], [0, 2]);
  log[0].close('next'); await tick();
  log[1].close('next'); await tick();
  assert.equal(await done, 'done');
  assert.equal(await runShows([], () => null), 'done');
});

test('the bullseye opens by itself only every 10th level that moved it (v42)', () => {
  const v = { ...views, bull: { game: { kind: 'archery' } } };
  const counts = {};
  const shown = [];
  for (let n = 1; n <= 25; n++) {
    const out = pickShows([line('bull'), line('walk')], (id) => v[id] || null, () => true, AUTOSHOW, counts);
    if (out.some((s) => s.kind === 'archery')) shown.push(n);
    assert.ok(out.some((s) => s.kind === 'firewalk')); // the others still show every time
  }
  assert.equal(AUTOSHOW.every.archery, 10);
  assert.deepEqual(shown, [10, 20]);
  assert.equal(counts.archery, 5);
  // without a counts object (old callers), every level shows it
  assert.equal(pickShows([line('bull')], (id) => v[id] || null).length, 1);
});

// (v64) The Fire Walk opens after every level, whatever the setting says.
test('the Fire Walk always opens, also while it waits for Start; the rest obey the setting', () => {
  const off = showsFor({ settings: { autoShow: false } });
  const kinds = { a: 'dig', b: 'firewalk', c: 'tour' };
  const view = (id) => ({ game: { kind: kinds[id] } });
  const lines = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  assert.deepEqual(pickShows(lines, view, () => true, off).map((i) => i.id), ['b']);
  assert.deepEqual(pickShows(lines, view, () => true, showsFor({ settings: {} })).map((i) => i.id), ['b', 'a', 'c']);
  const on = [{ id: 'x', state: 'offer', game: { kind: 'dig' } }, { id: 'y', state: 'offer', game: { kind: 'firewalk' } }, { id: 'z', state: 'running', game: { kind: 'firewalk' } }];
  assert.deepEqual(waitingShows(on).map((i) => i.id), ['y']);
});
