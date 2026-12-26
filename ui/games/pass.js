// THE SEASON: a tall painted track of 30 steps (rules in
// meta/events/season.js). Three tracks take turns by month: a fox bellhop
// carries the luggage up the red-carpet stairs, four gardeners look after a
// garden from spring to winter, or a mouse washes the theater's windows while
// the rabbit minds the door. The free prize is on the left, the gold row's on
// the right (locked until the gold row is opened with coins), and the takings
// are in the chest at the top. Steps gained since the last look are climbed
// after a "Tap to climb!". Drag to look around; tap a prize to see what it is.
// Pictures: tools/art/pack_season.py.
import {
  openGame, panel, bigText, burst, sparks, floaters, rays, ease, clamp01, rewardChips, TAU,
} from './kit.js';
import { num, clockText, counter, seenNote, scroller, footer, bar, rewardParts, powerIcon } from './showkit.js';
import { PAINT, loadPics, pieces, signBox, fitText } from './painted.js';
import { hasArt, drawArt } from '../art.js';
import { BALLOON_ART as SIGN_ART } from '../../art/balloon.js'; // (the carved sign is on that sheet)
import { SEASON } from '../../art/season.js';

// ---- Look (tunable) ----
const LOOK = {
  behind: '#bfe4ff',                       // before the picture is here
  words: PAINT.words, done: '#1f7a35', edge: 'rgba(0,0,0,0)',
  card: ['#fffdf6', '#fdf1da'],
  fill: ['#ffe066', '#f09a10'],            // the bar
  glow: 'rgba(255,236,120,.95)',           // around the step you are on
  prize: '#5a2a10',                        // the amounts
};
// All measures below are the painting's own: 1080 across, heights upward.
const W = 1080, TOP_H = 900, WIDEST = 620; // (WIDEST: of the track, on a wide screen)
// pitch: from step to step. start: the bottom of the first step. free, gold:
// middle and size of the two prizes; box: the room inside for the picture.
// chest: [how far down the top picture it stands, its width].
const FRAMED = { pitch: 240, start: 150, free: [162, 290, 212], gold: [918, 290, 212], box: [226, 150], badge: 40 };
const TRACKS = {
  stairs: { ...FRAMED, chest: [545, 400], hero: 0.52, sky: '#259dfe', verb: 'climb' },
  garden: { ...FRAMED, chest: [560, 380], hero: 0.5, sky: '#2196ff', verb: 'stroll' },
  theater: { pitch: 420, start: 830, free: [292, 449, 356], gold: [785, 445, 356], box: [286, 206], badge: 42, chest: [528, 330], hero: 0.52, sky: '#48b1fa', verb: 'climb' },
};
const ORDER = ['stairs', 'garden', 'theater'];
const GARDEN = [['spring', 'hedgehog'], ['summer', 'frog'], ['fall', 'squirrel'], ['winter', 'polarbear']];
const DOOR = { floor: 832, rabbit: 0.32 }; // how far down the door picture the rabbit stands, and its size
const ROPES = [-184, 184];                // the mouse's ropes, from its middle (painted 1000 wide)

// The month's track (a season ends as the next month begins).
export const trackFor = (endsAt) => ORDER[new Date((endsAt || Date.now()) - 864e5).getMonth() % ORDER.length];

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const art = {};
let sign = null;
function loadArt(track) {
  if (!art[track]) {
    const files = { sheet: `season-${track}`, top: `season-${track}-top` };
    if (track === 'garden') for (const [s] of GARDEN) files[s] = `season-garden-${s}`;
    else files.tile = `season-${track}-tile`;
    if (track === 'theater') files.door = 'season-theater-door';
    art[track] = loadPics(files);
  }
  if (!sign) sign = loadPics({ sheet: 'balloon' });
  return art[track];
}

// A prize's parts, the best first: [{ paint(ctx, x, y, size), text }].
function prizeParts(reward) {
  // (power-ups look as they do on the board; the rest has its own picture)
  const draw = (kind) => (c, x, y, s) => { if (!powerIcon(c, kind, x, y, s) && hasArt(kind)) drawArt(c, kind, x, y, s, s); };
  const parts = [];
  const plain = (r) => rewardParts(r)[0];
  if (reward.gold) parts.push({ ...plain({ gold: reward.gold }), text: `×${reward.gold}` });
  if (reward.boost) parts.push({ paint: draw(reward.boost.powers[0]), text: `${reward.boost.minutes} min` });
  if (reward.packs) parts.push(hasArt('cardpack') ? { paint: draw('cardpack'), text: `×${reward.packs}` } : plain({ packs: reward.packs }));
  if (reward.coins) parts.push(hasArt('coin') ? { paint: draw('coin'), text: num(reward.coins) } : plain({ coins: reward.coins }));
  for (const [kind, n] of Object.entries(reward.boosters || {})) {
    if (!n) continue;
    const own = plain({ boosters: { [kind]: n } });
    parts.push({ paint: hasArt(kind) ? draw(kind) : own.paint, text: `×${n}` });
  }
  if (reward.lives) parts.push({ ...plain({ lives: reward.lives }), text: `${reward.lives} min` });
  return parts;
}

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

export function openPass(api) {
  let v = api.view();
  if (!v || !v.game) return null;
  const track = trackFor(v.endsAt);
  const T = TRACKS[track];
  const AT = SEASON.at[track];
  const pics = loadArt(track);
  const piece = pieces(sign, SIGN_ART);
  const g = openGame({ title: v.title, top: LOOK.behind, bottom: LOOK.behind, onClose: () => api.changed() });
  g.root.classList.add('mg-painted', 'mg-pale'); // the picture fills the screen (ui/games/games.css)
  const still = reduced();
  const fx = [], words = [];
  const L = {};
  const sc = scroller(); // sc.y = how far up we have looked from the first step
  const have = counter(0);
  const popAt = new Map(); // step -> seconds since its prizes were won
  let placed = false;
  let follow = true;       // the view stays with the animal, until you drag
  let cheer = 0;           // seconds of cheering left
  let hello = 0;           // the same for the rabbit at the door

  function refresh() {
    v = api.view();
    if (!v || !v.game) { g.close(); return; }
    footer(g, api, v.game.gold || !v.game.price ? [] : [{ text: 'Gold row', onClick: goldCard }]);
  }
  refresh();
  if (!v || !v.game) return g;

  // ---- since the last look ----
  const sizes = v.steps.map((s) => s.need);
  const count = sizes.length;
  const seen = seenNote(api, v);
  const before = seen.get();
  const now = { run: v.endsAt || 0, step: v.game.step, have: v.game.have, bank: v.game.bank };
  // A new month starts from the first step; the very first look has no past.
  const then = !before ? now : before.run !== now.run ? { step: 0, have: 0, bank: 0 } : before.step > now.step ? now : before;
  seen.set(now);
  let shown = Math.min(then.step, count); // steps finished, on screen
  let pos = shown;                        // where the animal is
  let climbing = false;
  have.v = have.to = then.have;
  const keysGained = sizes.slice(then.step, now.step).reduce((a, b) => a + b, 0) + now.have - then.have + ((now.bank - then.bank) / 100) * 10;

  const total = T.start + count * T.pitch;
  function layout() {
    const root = g.root.getBoundingClientRect();
    const head = g.head.getBoundingClientRect();
    const seq = g.root.querySelector('.mg-seq');
    L.cx = g.w / 2;
    L.k = Math.min(g.w, WIDEST) / W;
    L.x0 = L.cx - (W / 2) * L.k;
    L.signW = Math.min(g.w - 2 * 58, 330);
    L.signH = (L.signW * SIGN_ART.sign[3]) / SIGN_ART.sign[2];
    L.signY = head.top - root.top + Math.max(6, (head.height - L.signH) / 2) + L.signH / 2;
    L.card = Math.max(L.signY + L.signH / 2 + 22, seq ? seq.getBoundingClientRect().bottom - root.top : 0) + 4;
    L.cardH = 60;
    L.see = L.card + L.cardH; // the track is in full view from here
    L.base = g.foot.getBoundingClientRect().top - root.top;
    sc.min = 0;
    sc.max = Math.max(0, (total + TOP_H) * L.k + L.see + 6 - L.base);
    sc.clamp();
  }
  g.onResize = layout;
  layout();

  const X = (x) => L.x0 + x * L.k;
  const Y = (u) => L.base + sc.y - u * L.k;
  const rowMid = (i) => T.start + (i + 0.5) * T.pitch;
  const lookAt = (p) => Math.max(sc.min, Math.min(sc.max, rowMid(p) * L.k - (L.base - L.see) * 0.45, feet(p) * L.k - 10)); // (the animal stays clear of the buttons)
  // Where the animal's feet are: on its step; the mouse hangs in front of the
  // windows it has just finished.
  const feet = (p) => (track === 'theater' ? T.start + (p - 1) * T.pitch + 34 : T.start + p * T.pitch + 6 - 100 * clamp01(p - count + 1)); // (at the top it leaves the chest in sight)
  const gardenFrom = () => -(g.h - L.base) / L.k - 4;
  const seasonAt = (u) => Math.max(0, Math.min(3, Math.floor((u - gardenFrom()) / ((total - gardenFrom()) / 4))));
  const heroMid = () => ({ x: L.cx, y: Y(feet(pos)) - 400 * T.hero * L.k });

  // ---- the gain: up the steps ----
  function arrive(i) {
    popAt.set(i, 0);
    cheer = 1.6;
    for (const [x] of v.game.gold ? [T.free, T.gold] : [T.free]) {
      burst(fx, X(x), Y(rowMid(i)), { n: 18, colors: ['#ffe070', '#fff', '#ff9ac0'], speed: 210, size: 4.5, kind: 'star', life: 0.8 });
    }
    words.push({ text: i === count - 1 ? 'The top!' : `Step ${i + 1}!`, x: L.cx, y: Math.max(L.see + 26, Y(rowMid(i) + T.pitch)), age: 0, size: 30, color: '#fff', stroke: PAINT.dark, life: 1.1 });
  }
  const pause = (ms) => new Promise((r) => setTimeout(r, ms));
  async function intro() {
    await pause(250);
    if (g.closed) return;
    if (keysGained <= 0) { g.showDone(); return; }
    const at = heroMid();
    await g.waitTap(at.x, at.y, now.step > shown ? `Tap to ${T.verb}!` : 'Tap for your keys!');
    if (g.closed) return;
    follow = true;
    cheer = 1.4;
    words.push({ text: `+${num(keysGained)} keys`, x: L.cx, y: at.y - 60, age: 0, size: 32, color: '#fff', stroke: PAINT.dark, life: 1.5 });
    if (now.step > shown) { climbing = true; have.to = sizes[shown]; } else have.to = now.have;
    for (let i = 0; i < 90 && climbing && !g.closed; i++) await pause(100);
    if (g.closed) return;
    if (climbing) { climbing = false; shown = pos = now.step; have.v = have.to = now.have; } // (the screen was asleep)
    await pause(900);
    if (!g.closed) g.showDone();
  }
  function climb(dt) {
    if (!climbing) return;
    pos += dt * Math.max(1.15, (now.step - then.step) / 4);
    while (pos >= shown + 1 && shown < now.step) {
      arrive(shown);
      shown++;
      have.v = 0;
      have.to = shown < now.step ? sizes[shown] : now.have;
    }
    if (shown >= now.step) { pos = shown; climbing = false; }
  }

  // ---- the cards: a step's prizes, and the gold row ----
  function openCard(title, fill) {
    g.stay();
    for (const old of g.root.querySelectorAll('.mg-prize-back')) old.remove();
    const back = el('div', 'mg-prize-back');
    const card = el('div', 'mg-prize season-card');
    card.setAttribute('role', 'dialog');
    card.append(el('div', 'mg-prize-title', title));
    const close = () => back.remove();
    fill(card, close);
    back.onclick = (e) => { if (e.target === back) close(); };
    back.append(card);
    g.root.append(back);
  }
  function button(cls, text, onclick) {
    const b = el('button', `btn ${cls}`, text);
    b.type = 'button';
    b.onclick = onclick;
    return b;
  }
  function goldCard() {
    openCard('The gold row', (card, close) => {
      const ul = el('ul', 'season-perks');
      for (const p of v.game.perks) ul.append(el('li', '', p));
      const sub = el('p', 'mg-prize-sub', shown > 0 ? 'The gold prizes of the steps you have finished come right away.' : 'Good until the season ends.');
      const buy = button('primary tall mg-prize-ok', `${num(v.game.price)} coins`, () => {
        const r = api.act({ buyGold: true });
        if (!r || !r.ok) { sub.textContent = `You need ${num(v.game.price)} coins for this.`; return; }
        close();
        refresh();
        cheer = 2.4;
        follow = true;
        for (let i = 0; i < shown; i++) popAt.set(i, 0);
        const y = Y(rowMid(Math.min(shown, count - 1)));
        burst(fx, X(T.gold[0]), y, { n: 40, colors: ['#ffe070', '#fff', '#ffc21a'], speed: 320, size: 6, kind: 'star', life: 1.1 });
        words.push({ text: 'Gold row open!', x: L.cx, y: y - 40, age: 0, size: 32, color: '#fff', stroke: PAINT.dark, life: 1.6 });
      });
      card.append(ul, sub, buy, button('season-later', 'Not now', close));
    });
  }
  function stepCard(i) {
    openCard(`Step ${i + 1}`, (card, close) => {
      const s = v.steps[i];
      const line = (cls, name, reward) => {
        const row = el('div', `season-line ${cls}`);
        row.append(el('b', '', name), rewardChips(reward, 28));
        card.append(row);
      };
      line('free', i < shown ? 'Free ✓' : 'Free', s.reward);
      if (s.gold) line('gold', !v.game.gold ? 'Gold (locked)' : i < shown ? 'Gold ✓' : 'Gold', s.gold);
      const more = i === shown ? Math.max(0, sizes[i] - v.game.have) : 0;
      card.append(el('p', 'mg-prize-sub', i < shown ? 'Done. Its prizes went to your rewards tray.' : i === shown ? `${num(more)} more ${more === 1 ? 'key' : 'keys'} to win it.` : `It takes ${num(sizes[i])} keys, after step ${i}.`));
      card.append(button('primary tall mg-prize-ok', 'OK', close));
    });
  }

  g.onDrag = {
    start(x, y) { sc.start(-y); },
    move(x, y) { sc.move(-y); if (sc.moved > 6) follow = false; },
    end() { sc.end(); }, cancel() { sc.end(); },
  };
  const near = (x, y, cx, cy, w, h) => Math.abs(x - cx) < w / 2 && Math.abs(y - cy) < h / 2;
  g.onTap = (x, y) => {
    burst(fx, x, y, { n: 8, colors: ['#fff', '#ffe070'], speed: 120, size: 3, gravity: 0, life: 0.4 });
    if (y < L.see) { if (y > L.card) g.toast('Win levels for keys. Harder levels give more.', 2400); return; }
    const i = Math.floor(((L.base + sc.y - y) / L.k - T.start) / T.pitch);
    if (i >= 0 && i < count) {
      for (const [px, pw, ph] of [T.free, T.gold]) if (near(x, y, X(px), Y(rowMid(i)), pw * L.k, ph * L.k)) { stepCard(i); return; }
    }
    const at = heroMid();
    if (near(x, y, at.x, at.y, 420 * L.k, 460 * L.k)) { cheer = 1.8; return; }
    if (track === 'theater' && near(x, y, L.cx, Y(170), 320 * L.k, 380 * L.k)) { hello = 1.8; return; }
    if (near(x, y, L.cx, Y(total + TOP_H - T.chest[0] + 150), T.chest[1] * L.k, 380 * L.k)) {
      g.toast(`The takings: after step ${count}, every 10 keys add 100 coins, up to ${num(v.game.bankMax)}. Paid when the season ends.`, 3600);
    }
  };
  intro();

  // ---- drawing ----
  // A background picture from u0 up to u1, mirrored beside itself on a wide screen.
  function back(ctx, img, u0, u1) {
    const top = Y(u1), bottom = Y(u0);
    if (bottom < 0 || top > g.h) return;
    const w = W * L.k, h = bottom - top + 0.7;
    ctx.drawImage(img, L.x0, top, w, h);
    if (L.x0 > 0) {
      for (const x of [L.x0, L.x0 + w]) {
        ctx.save(); ctx.translate(x, 0); ctx.scale(-1, 1);
        ctx.drawImage(img, x === L.x0 ? 0 : -w, top, w, h);
        ctx.restore();
      }
    }
  }
  function backdrop(ctx) {
    ctx.fillStyle = T.sky;
    ctx.fillRect(0, 0, g.w, g.h);
    if (track === 'garden') {
      const from = gardenFrom(), h = (total - from) / 4;
      GARDEN.forEach(([s], i) => back(ctx, pics[s], from + i * h, from + (i + 1) * h));
    } else if (track === 'stairs') {
      for (let u = total - 1200; u > gardenFrom() - 1200; u -= 1200) back(ctx, pics.tile, u, u + 1200);
    } else {
      for (let i = 0; i < count; i++) back(ctx, pics.tile, T.start + i * T.pitch, T.start + (i + 1) * T.pitch);
      back(ctx, pics.door, T.start - 900, T.start);
      const y = Y(T.start - 900); // the street goes on under the buttons
      if (y < g.h) ctx.drawImage(pics.door, 0, pics.door.naturalHeight - 3, pics.door.naturalWidth, 2, 0, y, g.w, g.h - y);
    }
    back(ctx, pics.top, total, total + TOP_H);
  }

  // A picture from the sheet standing on (x, y); s = size of the painted one.
  function stand(ctx, n, x, y, s, kept = SEASON.animal) {
    const [ax, ay, aw, ah, mid] = AT[n];
    const k = (s * L.k) / kept;
    ctx.drawImage(pics.sheet, ax, ay, aw, ah, x - mid * k, y - ah * k, aw * k, ah * k);
  }
  // A frame wider than it is painted: the corners keep their shape.
  function frame(ctx, n, x, y, w, h) {
    const [ax, ay, aw, ah] = AT[n];
    const c = aw * 0.24, d = 58 * L.k;
    const sx = [0, c, aw - c, aw], sy = [0, c, ah - c, ah], dx = [0, d, w - d, w], dy = [0, d, h - d, h];
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) {
        ctx.drawImage(pics.sheet, ax + sx[i], ay + sy[j], sx[i + 1] - sx[i], sy[j + 1] - sy[j], x + dx[i], y + dy[j], dx[i + 1] - dx[i] + 0.4, dy[j + 1] - dy[j] + 0.4);
      }
    }
  }
  function check(ctx, x, y, r) {
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, r + 2, 0, TAU); ctx.fill();
    ctx.fillStyle = '#2f9e45'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    bigText(ctx, '✓', x, y + 0.5, r * 1.5, '#fff', LOOK.edge);
  }

  // One prize in its frame: a picture over its amount, two side by side.
  function prize(ctx, reward, side, i, dt, t) {
    const [px, pw, ph] = T[side];
    const x = X(px), y = Y(rowMid(i)), w = pw * L.k, h = ph * L.k;
    const done = i < shown, cur = i === shown && !climbing;
    if (track !== 'theater') frame(ctx, side === 'gold' ? 'frame-gold' : 'frame-silver', x - w / 2, y - h / 2, w, h);
    if (cur) {
      ctx.save();
      ctx.globalAlpha = still ? 1 : 0.65 + 0.35 * Math.sin(t * 4);
      ctx.strokeStyle = LOOK.glow; ctx.lineWidth = 4;
      ctx.shadowColor = '#fff3a0'; ctx.shadowBlur = 10;
      ctx.beginPath(); ctx.roundRect(x - w / 2 - 2, y - h / 2 - 2, w + 4, h + 4, 62 * L.k); ctx.stroke();
      ctx.restore();
    }
    const parts = prizeParts(reward);
    const more = parts.length > 2 ? parts.length - 2 : 0;
    const list = parts.slice(0, 2);
    const bw = T.box[0] * L.k, bh = T.box[1] * L.k;
    const locked = side === 'gold' && !v.game.gold;
    const pa = popAt.get(i);
    const pop = pa !== undefined && pa < 0.5 && !still && !locked ? 1 + 0.25 * Math.sin((pa / 0.5) * Math.PI) : 1;
    if (pa !== undefined && pa < 2 && !locked) rays(ctx, x, y, w * 0.5 * ease.out(clamp01(pa / 0.3)), t, 'rgba(255,225,110,.55)', 10);
    ctx.save();
    if (done && !locked && !(pa < 1.6)) ctx.globalAlpha = 0.5;
    ctx.translate(x, y);
    ctx.scale(pop, pop);
    const cell = bw / list.length;
    const s = Math.min(bh * 0.7, cell * 0.92), ty = Math.max(12, bh * 0.31);
    list.forEach((p, j) => {
      const cx = (j - (list.length - 1) / 2) * cell;
      p.paint(ctx, cx, -bh / 2 + s / 2, s);
      fitText(ctx, p.text, cx, bh / 2 - ty * 0.36, ty, cell - 2, LOOK.prize, 'rgba(255,253,240,.95)');
    });
    ctx.restore();
    const ex = x + w / 2 - 34 * L.k, ey = y - h / 2 + 34 * L.k;
    if (more && !done) { // there is more in it
      const r = Math.max(9, 30 * L.k);
      ctx.fillStyle = PAINT.token[1]; ctx.beginPath(); ctx.arc(x - w / 2 + 34 * L.k, ey, r, 0, TAU); ctx.fill();
      ctx.strokeStyle = PAINT.rim; ctx.lineWidth = 1.5; ctx.stroke();
      bigText(ctx, `+${more}`, x - w / 2 + 34 * L.k, ey + 0.5, r * 1.15, '#fff', LOOK.edge);
    }
    if (locked) {
      const [ax, ay, aw, ah] = AT.lock;
      const lh = 88 * L.k, lw = (lh * aw) / ah;
      ctx.drawImage(pics.sheet, ax, ay, aw, ah, ex - lw / 2 + 6 * L.k, ey - lh / 2 + 4 * L.k, lw, lh);
    } else if (done) check(ctx, ex, ey, Math.max(9, 30 * L.k));
  }

  function badge(ctx, i) {
    const x = L.cx, y = Y(rowMid(i)), r = T.badge * L.k;
    if (i < shown) { check(ctx, x, y, r); return; }
    ctx.fillStyle = PAINT.rim; ctx.beginPath(); ctx.arc(x, y, r + 2, 0, TAU); ctx.fill();
    const f = ctx.createLinearGradient(0, y - r, 0, y + r);
    f.addColorStop(0, PAINT.token[0]); f.addColorStop(1, PAINT.token[1]);
    ctx.fillStyle = f; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    bigText(ctx, String(i + 1), x, y + 0.5, r * 1.25, '#fff', LOOK.edge);
  }

  function steps(ctx, dt, t) {
    for (const [i, a] of popAt) popAt.set(i, a + dt);
    for (let i = 0; i < count; i++) {
      const y = Y(rowMid(i)), h = T.pitch * L.k;
      if (y + h < 0 || y - h > g.h) continue;
      badge(ctx, i);
      prize(ctx, v.steps[i].reward, 'free', i, dt, t);
      if (v.steps[i].gold) prize(ctx, v.steps[i].gold, 'gold', i, dt, t);
    }
  }

  function chest(ctx, t) {
    const x = L.cx, y = Y(total + TOP_H - T.chest[0]);
    if (y < 0 || y - 300 > g.h) return;
    const all = shown >= count, w = T.chest[1] * L.k;
    if (all) rays(ctx, x, y - w * 0.4, w * 0.95, still ? 0 : t, 'rgba(255,240,150,.4)', 12);
    stand(ctx, all ? 'chest-open' : 'chest-closed', x, y, T.chest[1] / 922, SEASON.chest);
    const s = 17, text = all ? `${num(v.game.bank)} / ${num(v.game.bankMax)}` : `Up to ${num(v.game.bankMax)}`;
    const pw = 136, py = y + 20;
    panel(ctx, x - pw / 2, py - 14, pw, 28, 14, LOOK.card);
    drawArt(ctx, 'coin', x - pw / 2 + 18, py, 20, 20);
    fitText(ctx, text, x + 13, py + 0.5, s, pw - 44, LOOK.words);
  }

  function shadow(ctx, x, y, w) {
    ctx.fillStyle = 'rgba(40,15,5,.28)';
    ctx.beginPath(); ctx.ellipse(x, y - 2, w * L.k, w * 0.16 * L.k, 0, 0, TAU); ctx.fill();
  }
  const breathe = (t, n = 0) => (still ? 1 : 1 + Math.sin(t * 2.4 + n) * 0.012);
  function hero(ctx, dt, t) {
    cheer = Math.max(0, cheer - dt);
    hello = Math.max(0, hello - dt);
    const x = L.cx, y = Y(feet(pos));
    const glad = cheer > 0 && !climbing;
    const hop = still ? 0 : climbing ? Math.abs(Math.sin(t * 11)) * 26 * L.k : glad ? Math.abs(Math.sin(t * 6.5)) * 24 * L.k : 0;
    if (track === 'theater') {
      const p = glad || climbing ? 'cheer' : 'work';
      const sway = still ? 0 : Math.sin(t * 1.3) * 5 * L.k;
      const [, , , ah] = AT[`mouse-window-${p}`];
      const topY = y - (ah * T.hero * L.k) / SEASON.animal + 1;
      ctx.strokeStyle = '#d2bfa6'; ctx.lineWidth = Math.max(1.2, 7 * T.hero * L.k);
      for (const dx of ROPES) {
        ctx.beginPath(); ctx.moveTo(x + dx * T.hero * L.k + sway, topY + 2); ctx.lineTo(x + dx * T.hero * L.k + sway * 0.4, Math.min(topY, Y(total + 60))); ctx.stroke();
      }
      stand(ctx, `mouse-window-${p}`, x + sway, y, T.hero);
      return;
    }
    let who = 'fox', at = -1;
    if (track === 'garden') {
      at = seasonAt(feet(pos) + 100);
      who = GARDEN[at][1];
      GARDEN.forEach(([, name], s) => { // the others mind their own season
        if (s === at) return;
        const from = gardenFrom(), h = (total - from) / 4;
        const row = Math.round((from + (s + 0.5) * h - T.start) / T.pitch);
        const oy = Y(T.start + row * T.pitch + 6);
        if (oy < 0 || oy - 300 > g.h) return;
        shadow(ctx, x, oy, 120);
        ctx.save(); ctx.translate(x, oy); ctx.scale(1, breathe(t, s)); stand(ctx, `${name}-work`, 0, 0, T.hero); ctx.restore();
      });
    }
    shadow(ctx, x, y, 130);
    const pose = glad ? 'cheer' : climbing && who === 'fox' && Math.sin(t * 11) > 0 ? 'step' : climbing && who !== 'fox' ? 'cheer' : 'work';
    ctx.save();
    ctx.translate(x, y - hop);
    ctx.scale(1, breathe(t));
    stand(ctx, `${who}-${pose}`, 0, 0, T.hero);
    ctx.restore();
  }
  function doorman(ctx, t) {
    if (track !== 'theater') return;
    const y = Y(T.start - DOOR.floor);
    if (y - 200 > g.h) return;
    const up = hello > 0 || (cheer > 0 && !climbing);
    shadow(ctx, L.cx, y, 80);
    ctx.save();
    ctx.translate(L.cx, y - (up && !still ? Math.abs(Math.sin(t * 6.5)) * 18 * L.k : 0));
    ctx.scale(1, breathe(t, 1));
    stand(ctx, `rabbit-${up ? 'cheer' : 'work'}`, 0, 0, DOOR.rabbit);
    ctx.restore();
  }

  // The step you are on, on an ivory card under the sign.
  function goal(ctx, t) {
    const w = Math.min(g.w - 20, 380), x = L.cx - w / 2, y = L.card, h = L.cardH;
    panel(ctx, x, y, w, h, 18, LOOK.card);
    const [ax, ay, aw, ah] = AT.key;
    ctx.save();
    ctx.translate(x + 30, y + h / 2);
    ctx.rotate(0.5 + (still ? 0 : Math.sin(t * 2) * 0.08));
    ctx.drawImage(pics.sheet, ax, ay, aw, ah, (-44 * aw) / ah / 2, -22, (44 * aw) / ah, 44);
    ctx.restore();
    const bx = x + 56, bw = w - 56 - 16;
    const all = shown >= count;
    const name = all ? 'The takings' : `Step ${shown + 1} of ${count}`;
    const part = all ? v.game.bank / Math.max(1, v.game.bankMax) : have.v / sizes[shown];
    const text = all ? `${num(v.game.bank)} / ${num(v.game.bankMax)}` : `${num(Math.min(Math.round(have.v), sizes[shown]))} / ${num(sizes[shown])} keys`;
    fitText(ctx, name, bx, y + 18, 20, bw * 0.55, LOOK.words, LOOK.edge, 'left');
    fitText(ctx, text, bx + bw, y + 18, 19, bw * 0.45, LOOK.words, LOOK.edge, 'right');
    bar(ctx, bx, y + 33, bw, 16, part, LOOK.fill);
  }
  function drawSign(ctx) {
    if (!sign.ok()) return;
    const b = signBox(SIGN_ART, L.cx, L.signY, L.signW);
    piece(ctx, 'sign', L.cx, L.signY, L.signW);
    fitText(ctx, v.title, L.cx, b.y + b.h * 0.52, b.h * 0.6, b.w - 10, PAINT.words);
    if (v.endsAt) clockText(ctx, v.endsAt, L.cx, L.signY + L.signH / 2 + 10, 14);
  }

  g.draw = (ctx, dt, t) => {
    ctx.fillStyle = LOOK.behind;
    ctx.fillRect(0, 0, g.w, g.h);
    climb(dt);
    have.step(dt);
    sc.step(dt);
    const want = lookAt(Math.min(pos, count));
    if (!placed) { placed = true; sc.to(want); } else if (follow && !sc.held) sc.to(sc.y + (want - sc.y) * Math.min(1, dt * 5));
    if (pics.ok()) {
      backdrop(ctx);
      steps(ctx, dt, t);
      chest(ctx, t);
      doorman(ctx, t);
      hero(ctx, dt, t);
      goal(ctx, t);
    }
    drawSign(ctx);
    sparks(ctx, fx, dt);
    floaters(ctx, words, dt);
  };
  return g;
}
