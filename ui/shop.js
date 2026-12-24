// THE BOX OFFICE on screen (v89): the theatre's concession stand. Under the
// awning, your coins; then the free gift and today's deal; then the shelves,
// where everything stands on a lit wooden shelf with its price below.
// Prices and rules: meta/market.js and config/shop.js. Look: ui/shop.css.
import { drawArt, hasArt } from './art.js';
import { SHOP_ART } from '../art/shop.js'; // painted pictures (tools/art/pack_shop.py)
import { openPacks } from './games/packs.js'; // (v52) bought packs open on the pack screen

// The cloth behind each shelf (lit middle, dark edge), in the order of the shelves.
const SHELF_COLORS = [['#6fd0cf', '#167f8a'], ['#8db9f5', '#2c5fb8'], ['#c9a0ec', '#7440a8'], ['#97d79a', '#2f8250'], ['#f6c56a', '#c8791c']];
// Which painted picture stands for which item (config/shop.js, id).
const PAINTED = {
  gift: 'gift', toolbox: 'toolbox', opener: 'case', grand: 'grand',
  boost15: 'clock15', boost30: 'clock30', boost60: 'clock60', pack1: 'pack', pack3: 'pack3',
};

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}
const num = (n) => Number(n || 0).toLocaleString('en-US');

// A sharp canvas with several pictures on it. Each one is
// [name, x, y, size, lean]: its middle and size out of 100, lean in degrees.
function collage(size, parts) {
  const c = document.createElement('canvas');
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  c.width = c.height = Math.round(size * dpr);
  c.style.width = c.style.height = size + 'px';
  const g = c.getContext('2d');
  g.scale((size * dpr) / 100, (size * dpr) / 100);
  for (const [name, x, y, s, lean] of parts) {
    g.save();
    g.translate(x, y);
    g.rotate(((lean || 0) * Math.PI) / 180);
    drawArt(g, name, 0, 0, s, s);
    g.restore();
  }
  return c;
}

// A rendered picture from the atlas, or null if there is none by that name.
export function picture(name, size) {
  return hasArt(name) ? collage(size, [[name, 50, 50, 100]]) : null;
}

// A painted picture from art/shop.webp, or null if it has none by that name.
function painted(name, size) {
  const k = SHOP_ART.names.indexOf(name);
  if (k < 0) return null;
  const e = el('span', 'sh-art');
  e.style.cssText = `width:${size}px;height:${size}px;background-size:${SHOP_ART.cols * size}px ${SHOP_ART.rows * size}px;`
    + `background-position:${-(k % SHOP_ART.cols) * size}px ${-Math.floor(k / SHOP_ART.cols) * size}px`;
  return e;
}

const ART = { spot: 'spot-h' }; // a booster whose picture has another name
const artOf = (kind) => ART[kind] || kind;

// The picture that stands for an item: one thing, or a heap of them.
function itemPicture(reward, size) {
  const kinds = Object.keys(reward.boosters || {}).map(artOf);
  if (kinds.length === 1) return picture(kinds[0], size) || el('span');
  if (kinds.length > 4) {
    return collage(size, [['coinflip', 18, 34, 36, -22], ['trapdoor', 82, 34, 36, 22], ['show', 36, 22, 38, -8],
      ['prism', 64, 22, 38, 8], ['chest-open', 50, 66, 70], ['drill', 18, 76, 36, -10], ['spot-h', 83, 76, 36, 10]]);
  }
  if (kinds.length > 1) {
    const fan = kinds.map((k, i) => {
      const t = (i / (kinds.length - 1)) * 2 - 1;
      return [k, 50 + t * 34, 28 + Math.abs(t) * 9, 42, t * 20];
    });
    return collage(size, [...fan, ['chest-open', 50, 70, 60]]);
  }
  if (reward.packs > 1) return collage(size, [['cardpack', 26, 54, 60, -16], ['cardpack', 74, 54, 60, 16], ['cardpack', 50, 48, 70]]);
  if (reward.packs) return picture('cardpack', size) || el('span');
  if (reward.boost) {
    const p = reward.boost.powers;
    const at = p.length === 1 ? [[50, 76]] : p.length === 2 ? [[26, 76], [74, 76]] : [[20, 72], [80, 72], [50, 80]];
    return collage(size, [['badge-stopwatch', 50, 38, 72], ...p.map((k, i) => [k, ...at[i % at.length], 42])]);
  }
  return picture('gift', size) || el('span');
}

// session, the event screens (for their sheet and reward chips), and what to
// do after something changed (Home is drawn again).
export function createShopUi({ session, eventUi, confirm, onChange }) {
  let note = '';
  let bought = ''; // the item that was just bought: its card jumps

  // The green price button. With too few coins it is a plain price tag that
  // says how many are missing.
  function priceButton(item, coins) {
    const short = item.price - coins;
    const b = el('button', 'sh-buy');
    b.type = 'button';
    const coin = picture('coin', 22);
    if (coin) b.appendChild(coin);
    b.appendChild(el('span', '', num(item.price)));
    b.disabled = short > 0;
    b.setAttribute('aria-label', `Buy ${item.title} for ${num(item.price)} coins` + (short > 0 ? `, ${num(short)} coins short` : ''));
    return b;
  }

  async function buy(item) {
    if (item.price >= 1000 && !(await confirm(`Buy ${item.title} for ${num(item.price)} coins?`, 'Buy', 'Cancel'))) return;
    const got = session.market.buy(item.id);
    bought = got ? item.id : '';
    if (!got) note = 'Not enough coins for that.';
    else if (got.cards && got.cards.length) {
      const fresh = got.cards.filter((c) => c.isNew).length;
      note = `${item.title}: opened. ${got.cards.length} cards, ${fresh} new. They are in your album.`;
    } else note = `${item.title}: bought.`;
    onChange();
    eventUi.refreshSheet();
    // (v52) Packs bought here open on the pack screen, like packs you claim,
    // so you see every card (they used to go straight into the album).
    if (got && got.packs && got.packs.length) openPacks(got.packs, () => { onChange(); eventUi.refreshSheet(); });
  }

  // One place on a shelf: the thing itself standing in the light, the shelf's
  // edge, and under it the name, what is inside and the price.
  //   tag: a gold ticket at the top ("Free today")   burst: "50% off"
  function bay({ id, title, reward, owned, size, tag, burst, contents, was, button, extra }) {
    const box = el('div', 'sh-bay' + (extra ? ' ' + extra : '') + (bought && bought === id ? ' bought' : ''));
    const lit = el('div', 'sh-lit');
    const pic = painted(PAINTED[id === 'deal' ? bay.dealOf : id], size) || (id === 'gift' && picture('gift', size)) || itemPicture(reward, size);
    pic.classList.add('sh-thing');
    lit.appendChild(pic);
    if (tag) lit.appendChild(el('span', 'sh-tag', tag));
    if (burst) lit.appendChild(el('span', 'sh-burst', burst));
    if (owned) lit.appendChild(el('span', 'sh-owned', '×' + num(owned)));
    const side = el('div', 'sh-side');
    const name = el('div', 'sh-name', title);
    if (was) name.append(' ', el('s', '', num(was)));
    side.appendChild(name);
    if (contents) side.appendChild(eventUi.renderReward(reward, 20));
    side.appendChild(button);
    box.append(lit, side);
    return box;
  }

  // A shelf: its name on a brass plate, and the places on it.
  function shelf(name, colors, across, bays) {
    const sect = el('section', 'sh-shelf');
    sect.style.setProperty('--c', colors[0]);
    sect.style.setProperty('--d', colors[1]);
    if (name) sect.appendChild(el('h3', 'sh-plate', name));
    const grid = el('div', 'sh-bays across' + across);
    grid.append(...bays);
    sect.appendChild(grid);
    return sect;
  }

  function open() {
    note = '';
    bought = '';
    eventUi.openSheet({
      cls: 'album-sheet shop-sheet',
      render(body) {
        const v = session.market.view();
        bay.dealOf = v.deal.of;
        const front = el('div', 'sh-front' + (SHOP_ART.front ? ' painting' : ''));
        if (!SHOP_ART.front) {
          front.appendChild(el('span', 'sh-awning'));
          front.append(painted('popcorn', 104), painted('popcorn', 104));
        } else { // popcorn and a heap of coins on the painted counter
          for (const n of ['popcorn', 'coins']) { const p = painted(n, 118); if (p) front.appendChild(p); }
        }
        body.appendChild(front);
        const purse = el('div', 'sh-purse'); // in the title bar (ui/shop.css)
        const pile = picture('coin', 26);
        if (pile) purse.appendChild(pile);
        purse.appendChild(el('span', '', num(v.coins)));
        purse.setAttribute('aria-label', `You have ${num(v.coins)} coins`);
        body.appendChild(purse);
        if (note) body.appendChild(el('p', 'sh-note', note));

        const take = el('button', 'sh-buy free', v.gift.ready ? 'Open' : 'Tomorrow');
        take.type = 'button';
        take.disabled = !v.gift.ready;
        take.onclick = () => {
          const g = session.market.takeGift();
          if (g) note = 'Free gift opened.';
          onChange();
          eventUi.refreshSheet();
          if (g && g.opened && g.opened.length) openPacks(g.opened, () => { onChange(); eventUi.refreshSheet(); });
        };
        const off = Math.round((1 - v.deal.price / v.deal.was) * 100);
        const db = priceButton(v.deal, v.coins);
        if (!v.deal.ready) { db.textContent = 'Sold out'; db.disabled = true; }
        db.onclick = () => buy(v.deal);
        body.appendChild(shelf('', ['#f0808e', '#a5203c'], 2, [
          bay({ id: 'gift', title: 'Gift', reward: { ...v.gift.reward }, size: 108, tag: 'Free today', contents: true, button: take, extra: v.gift.ready ? 'ready' : '' }),
          bay({ id: 'deal', title: v.deal.title, reward: v.deal.reward, size: 108, tag: "Today's deal", was: v.deal.was, button: db,
            burst: v.deal.ready && off > 0 ? `${off}%\noff` : '', contents: Object.keys(v.deal.reward.boosters || {}).length !== 1 }),
        ]));

        v.shelves.forEach((s, i) => {
          const wide = s.items.some((it) => Object.keys(it.reward.boosters || {}).length > 1);
          const across = wide ? 1 : s.items.length === 4 ? 2 : s.items.length;
          const size = wide ? 112 : across === 3 ? 84 : 96;
          body.appendChild(shelf(s.name, SHELF_COLORS[i % SHELF_COLORS.length], across, s.items.map((it) => {
            const button = priceButton(it, v.coins);
            button.onclick = () => buy(it);
            return bay({ ...it, size, button, contents: wide || Boolean(it.reward.boost) });
          })));
        });
        return session.market.title;
      },
    });
  }

  // The button on Home's coins card, with a dot while the free gift is waiting.
  function home() {
    const b = document.getElementById('home-shop');
    if (!b) return;
    b.textContent = '';
    b.appendChild(el('span', 'home-tab-pic')); // (its picture: ui/home.css)
    b.appendChild(el('span', '', 'Shop'));
    if (session.market.view().gift.ready) b.appendChild(el('span', 'shop-dot'));
    b.onclick = open;
    // (v55) The coins pill in Home's top bar: a coin, and a green + that opens the shop.
    const coin = document.getElementById('home-coins-pic');
    if (coin && !coin.firstChild) { const c = picture('coin', 44); if (c) coin.appendChild(c); }
    const plus = document.getElementById('home-coins-plus');
    if (plus) plus.onclick = open;
  }

  return { open, home };
}
