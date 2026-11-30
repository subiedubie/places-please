// The card album: 9 sets of 9, seeded draws, duplicates to coins, set and
// album prizes paid once into the tray, a new album each month.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAlbum } from '../meta/album.js';
import { createRewards } from '../meta/rewards.js';
import { defaultSave } from '../meta/save.js';
import { ALBUM } from '../config/album.js';

const NOV = new Date(2026, 10, 16, 9).getTime();
const DEC = new Date(2026, 11, 2, 9).getTime();

function setup(seed = 99) {
  const save = defaultSave();
  save.events.seed = seed;
  const rewards = createRewards(() => save);
  const album = createAlbum(() => save, rewards);
  return { save, rewards, album };
}

test('the album is 9 sets of 9 cards with 1 to 5 stars and no repeated names', () => {
  assert.equal(ALBUM.sets.length, 9);
  const names = new Set();
  for (const set of ALBUM.sets) {
    assert.equal(set.cards.length, 9);
    assert.equal(set.stars.length, 9);
    for (const s of set.stars) assert.ok(s >= 1 && s <= 5);
    for (const c of set.cards) names.add(c);
    names.add(set.name);
  }
  assert.equal(names.size, 90);
  const view = setup().album.view(NOV);
  assert.equal(view.total, 81);
  assert.equal(view.owned, 0);
  assert.equal(view.month, '2026-11');
  assert.equal(view.endsAt, new Date(2026, 11, 1).getTime());
});

test('draws are deterministic by seed', () => {
  const a = setup(5);
  const b = setup(5);
  const c = setup(6);
  const draw = (x) => [1, 2, 3, 4, 5].map(() => x.album.openPack(NOV).map((card) => card.name));
  const da = draw(a);
  assert.deepEqual(da, draw(b));
  assert.notDeepEqual(da, draw(c));
  for (const pack of da) assert.ok(pack.length >= ALBUM.packSize[0] && pack.length <= ALBUM.packSize[1]);
});

test('rare cards are rarer; extra copies are kept; (v53) some ordinary packs hold a gold card', () => {
  const { album } = setup();
  const seen = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let goldPacks = 0;
  for (let i = 0; i < 400; i++) {
    const cards = album.openPack(NOV);
    const g = cards.filter((c) => c.gold).length;
    assert.ok(g <= 1, 'at most one gold card in an ordinary pack');
    if (g) { goldPacks++; assert.equal(cards[cards.length - 1].gold, true); }
    for (const card of cards) if (!card.gold) seen[card.stars]++;
  }
  assert.ok(seen[1] > seen[3] && seen[3] > seen[5]);
  assert.ok(goldPacks > 400 * ALBUM.goldInPack * 0.6 && goldPacks < 400 * ALBUM.goldInPack * 1.4, `gold in ${goldPacks} of 400 packs`);
  const v = album.view(NOV);
  assert.ok(v.sets.some((set) => set.cards.some((c) => c.count > 1)));
  const gold = album.openPack(NOV, true);
  assert.ok(gold.length >= ALBUM.goldPackSize[0] && gold.length <= ALBUM.goldPackSize[1]);
  assert.equal(gold.filter((c) => c.gold).length, 1);
});

test('a full set pays once, and the full album pays the grand prize once', () => {
  const { save, rewards, album } = setup();
  // Own all of set 0 but one card, then open packs until it turns up.
  ALBUM.sets[0].cards.forEach((_, c) => {
    if (c !== 0) save.album.owned[`0-${c}`] = 1;
  });
  album.view(NOV); // (starts the November album, which clears the above)
  ALBUM.sets[0].cards.forEach((_, c) => {
    if (c !== 0) save.album.owned[`0-${c}`] = 1;
  });
  let packs = 0;
  while (!album.view(NOV).sets[0].done && packs < 500) {
    album.openPack(NOV);
    packs++;
  }
  assert.ok(album.view(NOV).sets[0].done);
  const setPrizes = () => rewards.tray(NOV).filter((i) => i.title === `${ALBUM.sets[0].name} complete`);
  assert.equal(setPrizes().length, 1);
  assert.deepEqual(setPrizes()[0].reward, ALBUM.setReward);
  for (let i = 0; i < 50; i++) album.openPack(NOV);
  assert.equal(setPrizes().length, 1); // not paid again

  // Fill everything but one card of the last set, then draw to the end.
  ALBUM.sets.forEach((set, s) => set.cards.forEach((_, c) => {
    if (!(s === 8 && c === ALBUM.goldCard)) save.album.owned[`${s}-${c}`] = 1;
  }));
  packs = 0;
  while (album.view(NOV).owned < 81 && packs < 3000) {
    album.openPack(NOV, true);
    packs++;
  }
  assert.equal(album.view(NOV).owned, 81);
  for (let i = 0; i < 20; i++) album.openPack(NOV);
  assert.equal(rewards.tray(NOV).filter((i) => i.title === 'Album complete').length, 1);
  assert.equal(save.album.setsPaid.length, 9);
});

test('asking: once a day, a missing plain card, and it arrives from a castmate', () => {
  const { album } = setup();
  assert.equal(album.ask(0, ALBUM.goldCard, NOV), false); // no gold cards
  assert.equal(album.ask(0, 0, NOV), true);
  assert.equal(album.ask(0, 1, NOV + 60000), false); // once a day
  assert.equal(album.view(NOV).ask.state, 'waiting');
  const later = NOV + 3 * 3600000;
  const v = album.view(later);
  assert.ok(v.ask.state === 'arrived' || v.ask.state === 'none');
  if (v.ask.state === 'arrived') assert.ok(v.sets[0].cards[0].owned);
  assert.equal(album.ask(0, 1, NOV + 25 * 3600000), true);
});

test('a steady month finishes the album (packs, gold packs and daily asks)', () => {
  // About one pack a day from events, plus a gold pack every two or three
  // days from big wins, plus one ask a day.
  let finished = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const { album } = setup(seed);
    for (let day = 0; day < 28; day++) {
      const t = NOV - 15 * 86400000 + day * 86400000;
      const at = new Date(2026, 10, 1 + day, 10).getTime();
      album.openPack(at);
      if (day % 3 !== 2) album.openPack(at);
      if (day % 2 === 0) album.openPack(at, true);
      const v = album.view(at);
      const miss = [];
      v.sets.forEach((set, s) => set.cards.forEach((c, k) => { if (!c.owned && !c.gold) miss.push([s, k]); }));
      miss.sort((x, y) => ALBUM.sets[y[0]].stars[y[1]] - ALBUM.sets[x[0]].stars[x[1]]); // the rarest first
      if (miss.length) album.ask(miss[0][0], miss[0][1], at);
      void t;
    }
    if (album.view(new Date(2026, 10, 29, 23).getTime()).owned === 81) finished++;
  }
  assert.ok(finished >= 30, `finished ${finished} of 40`);
});

test('a new album starts on the 1st', () => {
  const { album } = setup();
  for (let i = 0; i < 10; i++) album.openPack(NOV);
  assert.ok(album.view(NOV).owned > 0);
  const dec = album.view(DEC);
  assert.equal(dec.month, '2026-12');
  assert.equal(dec.owned, 0);
});

// (v52) No dry spells: never two packs in a row without a new card while an
// ordinary card is missing, even with only a few rare cards left to find.
test('never two packs in a row without a new card', () => {
  const { save, album } = setup();
  album.view(NOV);
  // own every ordinary card but three rare ones
  ALBUM.sets.forEach((set, s) => set.cards.forEach((_, c) => {
    if (c !== ALBUM.goldCard) save.album.owned[`${s}-${c}`] = 2;
  }));
  for (const id of ['2-7', '4-7', '6-4']) delete save.album.owned[id];
  let dry = 0;
  let found = 0;
  for (let p = 0; p < 12 && found < 3; p++) {
    const fresh = album.openPack(NOV).filter((c) => c.isNew).length;
    found += fresh;
    dry = fresh ? 0 : dry + 1;
    assert.ok(dry < 2, `pack ${p}: two dry packs in a row`);
  }
  assert.equal(found, 3, 'all three missing cards came within 12 packs');
});

test('finishing a set earns its frame for your icon, kept for good', async () => {
  const { createTeam } = await import('../meta/team.js');
  const save = { events: { seed: 7 }, album: null, team: null };
  const paid = [];
  const rewards = { add: (r, title) => paid.push(title) };
  const team = createTeam(() => save);
  const album = createAlbum(() => save, rewards, ALBUM, team);
  album.view(NOV);
  ALBUM.sets[2].cards.forEach((_, c) => { save.album.owned[`2-${c}`] = 1; });
  album.openPack(NOV); // any pack: the finished set is noticed and paid
  const v = team.view(NOV);
  assert.deepEqual(v.frames, [2]);
  assert.equal(v.frame, 2, 'a new frame is put on straight away');
  team.setFrame(5, NOV); // not earned: ignored
  assert.equal(team.view(NOV).frame, 2);
  team.setFrame(null, NOV);
  assert.equal(team.view(NOV).frame, null);
  // a new month: the album starts again, the frame stays
  album.view(Date.parse('2026-12-02T12:00:00'));
  assert.deepEqual(team.view(NOV).frames, [2]);
});

// (v53) Card points and the sure pack.
test('extra copies earn card points; 500 buys a pack with a card you are missing', () => {
  const { save, album } = setup();
  album.view(NOV);
  // every ordinary card owned, twice: only gold cards are missing
  ALBUM.sets.forEach((set, s) => set.cards.forEach((_, c) => { if (c !== ALBUM.goldCard) save.album.owned[`${s}-${c}`] = 2; }));
  save.album.points = 0;
  assert.equal(album.openSurePack(NOV), null, 'too few points');
  const before = album.view(NOV).points;
  const cards = album.openPack(NOV);
  const extraStars = cards.filter((c) => !c.isNew).reduce((t, c) => t + c.stars, 0);
  assert.equal(album.view(NOV).points, before + extraStars * ALBUM.pointsPerStar);
  save.album.points = ALBUM.sureCost + 10;
  const sure = album.openSurePack(NOV);
  const last = sure[sure.length - 1];
  assert.ok(last.isNew && last.gold, 'the last card is new: a gold card, since nothing else is missing');
  assert.ok(album.view(NOV).points < 10 + 60, 'the points were spent');
  // with an ordinary card missing, the sure card is that one
  delete save.album.owned['3-2'];
  save.album.points = ALBUM.sureCost;
  const sure2 = album.openSurePack(NOV);
  assert.ok(sure2.some((c) => c.isNew && c.setIndex === 3 && c.cardIndex === 2));
});

test('an album from before v53 starts with points for the extra copies it already has', () => {
  const { save, album } = setup();
  album.view(NOV);
  save.album.owned['0-0'] = 3; // 2 extra 1-star copies
  save.album.owned['8-7'] = 2; // 1 extra 5-star copy
  delete save.album.points;
  assert.equal(album.view(NOV).points, 2 * 1 + 5);
});
