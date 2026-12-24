// OPENING PLAYBILL PACKS: the screen that appears when you claim card packs.
// Each pack waits sealed in the spotlight until you tap it; it shakes, bursts
// and deals its cards out, turning them over one by one (tap to hurry).
// New cards get a NEW ribbon; gold cards shine. Then the next pack.
//   openPacks([{ gold, cards: [{ set, setIndex, name, stars, gold, isNew, count, setHave }] }])
import { openGame, bigText, burst, sparks, rays, backdrop, rr, ease, clamp01, lerp, TAU, GAME_FONT, HOUSE, plaque } from './kit.js';
import { COLLECTIONS } from '../../config/album.js';
import { drawPainted, drawCommon, loadCards, drawCover } from '../cards.js';
import { drawFace } from '../faces.js';

// (v59) THE PLAYBILL SCREEN'S COLORS: the light house page with a blush of
// theatre rose; rose and gold light behind the pack. Change them here.
const LOOK = {
  pageTop: '#fdf3f1', pageBottom: '#f4dbe0', // the page: warm white to pale rose
  spot: 'rgba(255,255,255,.6)',              // the soft glow on the page
  rays: 'rgba(201,83,109,.13)',              // rays behind a red pack
  raysGold: 'rgba(215,169,68,.3)',           // rays behind a gold pack
  raysCard: 'rgba(215,169,68,.38)',          // rays behind a gold card
  packShadow: 'rgba(150,90,40,.22)',         // the soft shadow under the pack
  cardRim: '#c9a46a',                        // the edge of a plain card (warm tan)
  cardWords: '#5a3a20',                      // a plain card's name
  goldWords: '#4a2000',                      // a gold card's name
  burst: ['#ff7ab0', '#ffc21a', '#c9536d', '#7ad8ff'], // the pack bursting
  burstGold: ['#ffe27a', '#ffc21a', '#d08a00'],
  burstNew: ['#2fb24a', '#9af0a0', '#ffc21a'],         // a new card turning over
  count: HOUSE.roseDark,                     // the x2 badge for extra copies
  setWords: HOUSE.roseDark,                  // the set counts under the cards
};

// One emblem and colour per play (set), in album order. A play with painted
// cards also has art (its picture's name) and names (its nine cards in order).
export const SET_LOOK = COLLECTIONS.flatMap((c) => c.sets.map((s) => ({ icon: s.icon, c: s.c, art: s.art, names: s.cards })));

// One card face, w x h, top-left at (x, y).
export function drawCard(ctx, card, x, y, w, h, t = 0) {
  const look = SET_LOOK[card.setIndex % SET_LOOK.length];
  if (look.art) {
    const k = look.names.indexOf(card.name);
    if (k >= 0 && drawPainted(ctx, look.art, k, card, x, y, w, h)) {
      if (card.gold && t) shine(ctx, x + w * 0.04, y + h * 0.06, w * 0.92, h * 0.88, t);
      return;
    }
  }
  ctx.save();
  // frame
  if (card.gold) {
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, '#fff6b0');
    g.addColorStop(0.3 + 0.2 * Math.sin(t * 2), '#ffc21a');
    g.addColorStop(0.7, '#fff0a0');
    g.addColorStop(1, '#b06a00');
    ctx.fillStyle = g;
  } else ctx.fillStyle = '#fff8ea';
  ctx.strokeStyle = card.gold ? '#7a4000' : LOOK.cardRim;
  ctx.lineWidth = Math.max(1.5, w * 0.025);
  rr(ctx, x, y, w, h, w * 0.1);
  ctx.fill();
  ctx.stroke();
  // picture window
  const px = x + w * 0.08;
  const py = y + h * 0.08;
  const pw = w * 0.84;
  const ph = h * 0.5;
  const bg = ctx.createLinearGradient(0, py, 0, py + ph);
  bg.addColorStop(0, look.c[0]);
  bg.addColorStop(1, look.c[1]);
  ctx.fillStyle = bg;
  rr(ctx, px, py, pw, ph, w * 0.06);
  ctx.fill();
  ctx.save();
  rr(ctx, px, py, pw, ph, w * 0.06);
  ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,.14)';
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.moveTo(px + pw / 2, py + ph * 1.1);
    ctx.arc(px + pw / 2, py + ph * 1.1, ph * 1.4, -Math.PI + i * 0.5 + 0.1, -Math.PI + i * 0.5 + 0.32);
    ctx.fill();
  }
  ctx.restore();
  ctx.font = `${Math.round(ph * 0.56)}px system-ui, "Apple Color Emoji", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(look.icon, px + pw / 2, py + ph * 0.54);
  // stars
  const n = card.stars || 1;
  const sr = w * 0.055;
  for (let i = 0; i < n; i++) {
    const sx = x + w / 2 + (i - (n - 1) / 2) * sr * 2.4;
    const sy = py + ph + h * 0.07;
    ctx.fillStyle = '#ffc21a';
    ctx.strokeStyle = '#7a4000';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let k = 0; k < 10; k++) {
      const r = k % 2 ? sr * 0.45 : sr;
      const a = -Math.PI / 2 + (k * TAU) / 10;
      ctx.lineTo(sx + Math.cos(a) * r, sy + Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  // name, up to two lines
  ctx.fillStyle = card.gold ? LOOK.goldWords : LOOK.cardWords;
  const fs = Math.max(9, Math.round(w * 0.1));
  ctx.font = `${fs}px ${GAME_FONT}`;
  const words = String(card.name).split(' ');
  const lines = [];
  let line = '';
  for (const wd of words) {
    const tryLine = line ? line + ' ' + wd : wd;
    if (ctx.measureText(tryLine).width > w * 0.86 && line) { lines.push(line); line = wd; } else line = tryLine;
  }
  lines.push(line);
  lines.slice(0, 2).forEach((ln, i) => ctx.fillText(ln, x + w / 2, py + ph + h * 0.17 + i * fs * 1.1));
  if (card.gold) {
    shine(ctx, x, y, w, h, t);
  }
  ctx.restore();
}

// A moving shine across a gold card.
function shine(ctx, x, y, w, h, t) {
  ctx.save();
  rr(ctx, x, y, w, h, w * 0.1);
  ctx.clip();
  const sx = x - w + ((t * 0.6) % 1.6) * w * 2;
  const gl = ctx.createLinearGradient(sx, y, sx + w * 0.5, y + h);
  gl.addColorStop(0, 'rgba(255,255,255,0)');
  gl.addColorStop(0.5, 'rgba(255,255,255,.55)');
  gl.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gl;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

export function drawCardBack(ctx, x, y, w, h, gold) {
  if (drawCommon(ctx, gold ? 'goldBack' : 'back', x, y, w, h)) return;
  ctx.save();
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, gold ? '#ffd84a' : '#d0183c');
  g.addColorStop(1, gold ? '#b06a00' : '#6a0420');
  ctx.fillStyle = g;
  ctx.strokeStyle = gold ? '#6a3a00' : '#3a0010';
  ctx.lineWidth = Math.max(1.5, w * 0.025);
  rr(ctx, x, y, w, h, w * 0.1);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = gold ? 'rgba(255,255,220,.8)' : '#ffc83d';
  ctx.lineWidth = Math.max(1, w * 0.02);
  rr(ctx, x + w * 0.08, y + w * 0.08, w * 0.84, h - w * 0.16, w * 0.06);
  ctx.stroke();
  bigText(ctx, 'PP', x + w / 2, y + h / 2, w * 0.32, gold ? '#fff8d0' : '#ffe070', gold ? '#7a4000' : '#5a0020');
  ctx.restore();
}

// The sealed pack: a theatre ticket envelope, red velvet or gold foil.
function drawPack(ctx, cx, cy, s, gold, t, shake) {
  ctx.save();
  ctx.translate(cx + (shake ? (Math.random() - 0.5) * 8 * shake : 0), cy + Math.sin(t * 2.2) * 6);
  ctx.rotate(Math.sin(t * 1.3) * 0.04 + (shake ? (Math.random() - 0.5) * 0.1 * shake : 0));
  const w = s * 0.72;
  const h = s;
  if (drawCommon(ctx, gold ? 'goldPack' : 'pack', -w / 2, -h / 2, w, h)) { ctx.restore(); return; }
  const g = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
  if (gold) { g.addColorStop(0, '#fff6b0'); g.addColorStop(0.5, '#ffc21a'); g.addColorStop(1, '#a05a00'); }
  else { g.addColorStop(0, '#ff4f7a'); g.addColorStop(0.5, '#c0103c'); g.addColorStop(1, '#5a0420'); }
  ctx.fillStyle = LOOK.packShadow;
  rr(ctx, -w / 2 + 6, -h / 2 + 10, w, h, s * 0.08);
  ctx.fill();
  ctx.fillStyle = g;
  ctx.strokeStyle = gold ? '#6a3a00' : '#3a0010';
  ctx.lineWidth = 3;
  rr(ctx, -w / 2, -h / 2, w, h, s * 0.08);
  ctx.fill();
  ctx.stroke();
  // flap and seal
  ctx.fillStyle = 'rgba(0,0,0,.15)';
  ctx.beginPath();
  ctx.moveTo(-w / 2, -h / 2 + 4);
  ctx.lineTo(0, -h * 0.12);
  ctx.lineTo(w / 2, -h / 2 + 4);
  ctx.fill();
  ctx.fillStyle = gold ? '#c0103c' : '#ffc21a';
  ctx.beginPath();
  ctx.arc(0, -h * 0.12, s * 0.09, 0, TAU);
  ctx.fill();
  bigText(ctx, '★', 0, -h * 0.12, s * 0.1, '#fff', gold ? '#6a0020' : '#7a4000');
  bigText(ctx, 'PLAYBILL', 0, h * 0.18, s * 0.1, '#fff', gold ? '#6a3a00' : '#5a0020');
  if (gold) bigText(ctx, 'GOLD', 0, h * 0.32, s * 0.08, '#fff8d0', '#6a3a00');
  // shine
  const sh = ctx.createLinearGradient(-w, -h, w, h);
  const p = (t * 0.4) % 1;
  sh.addColorStop(Math.max(0, p - 0.1), 'rgba(255,255,255,0)');
  sh.addColorStop(p, 'rgba(255,255,255,.35)');
  sh.addColorStop(Math.min(1, p + 0.1), 'rgba(255,255,255,0)');
  ctx.fillStyle = sh;
  rr(ctx, -w / 2, -h / 2, w, h, s * 0.08);
  ctx.fill();
  ctx.restore();
}

export function openPacks(packs, onDone) {
  const list = (packs || []).filter((p) => p && p.cards && p.cards.length);
  if (!list.length) { if (onDone) onDone(); return null; }
  const g = openGame({ title: 'Playbill', top: LOOK.pageTop, bottom: LOOK.pageBottom, onClose: onDone });
  loadCards('common');
  for (const p of list) for (const c of p.cards) { const a = SET_LOOK[c.setIndex % SET_LOOK.length].art; if (a) loadCards(a); }
  const fx = [];
  let i = 0;          // which pack
  let phase = 'wait'; // 'wait' | 'burst' | 'deal' | 'done'
  let age = 0;
  let dealt = 0;      // cards turned over
  let flipAge = 0;
  let doneAge = 0;    // seconds since the last card turned

  // (v70) NO TAPS: the pack floats for OPEN_AFTER seconds, bursts, deals its
  // cards and turns them over; CLOSE_AFTER seconds after the last card has
  // turned, the next pack comes, or the screen closes. A tap only hurries it.
  const OPEN_AFTER = 0.7;
  const CLOSE_AFTER = 1.5; // (v87: was 0.5, too short to look at the cards)
  function show() {
    g.chip(`${i + 1}/${list.length}`);
    g.buttons([]);
    g.note(list[i].gold ? 'A gold pack!' : 'Opening your pack…');
    phase = 'wait';
    age = 0;
  }
  show();

  function next() {
    if (i === list.length - 1) { g.close(); return; }
    i++;
    dealt = 0;
    show();
  }

  function grid(n) {
    const cols = n <= 3 ? n : n <= 6 ? 3 : 4;
    const rows = Math.ceil(n / cols);
    const w = Math.min(110, (g.w - 24 - (cols - 1) * 10) / cols);
    const h = w * 1.4;
    const top = Math.max(16, (g.h - rows * h - (rows - 1) * 12) / 2 - 20);
    return { cols, rows, w, h, top, left: (g.w - cols * w - (cols - 1) * 10) / 2 };
  }

  g.onTap = () => {
    if (phase === 'wait') {
      phase = 'burst';
      age = 0;
    } else if (phase === 'deal') {
      dealt = list[i].cards.length; // hurry
    } else if (phase === 'done') {
      next();
    }
  };

  function finishPack() {
    phase = 'done';
    doneAge = 0; // not `age`: that one also places the cards
    const fresh = list[i].cards.filter((c) => c.isNew).length;
    g.note(fresh ? `${fresh} new ${fresh === 1 ? 'card' : 'cards'} for your album!` : 'Extra copies: give them to castmates who ask.');
  }

  g.draw = (ctx, dt, t) => {
    // the light page; the glow is drawn here (not by backdrop()'s spot, whose
    // fade to transparent black greys the page in Chrome)
    backdrop(ctx, g.w, g.h, LOOK.pageTop, LOOK.pageBottom, 'rgba(255,255,255,0)');
    const glow = ctx.createRadialGradient(g.w / 2, g.h * 0.3, 0, g.w / 2, g.h * 0.3, Math.max(g.w, g.h) * 0.7);
    glow.addColorStop(0, LOOK.spot);
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, g.w, g.h);
    if (phase === 'done') {
      doneAge += dt;
      if (doneAge >= CLOSE_AFTER) {
        const last = i === list.length - 1;
        next();
        if (last) return;
      }
    }
    const pack = list[i];
    age += dt;
    if (phase === 'wait' && age > OPEN_AFTER) { phase = 'burst'; age = 0; }
    if (phase === 'wait' || phase === 'burst') {
      const s = Math.min(g.w * 0.62, g.h * 0.5);
      rays(ctx, g.w / 2, g.h * 0.45, s * 1.2, t, pack.gold ? LOOK.raysGold : LOOK.rays, 16);
      const shake = phase === 'burst' ? clamp01(age / 0.5) : 0;
      if (phase === 'burst' && age > 0.55) {
        burst(fx, g.w / 2, g.h * 0.45, { n: 60, colors: pack.gold ? LOOK.burstGold : LOOK.burst, speed: 520, size: 7, kind: 'star', life: 1.3 });
        phase = 'deal';
        age = 0;
        dealt = 0;
        flipAge = 0;
      } else {
        drawPack(ctx, g.w / 2, g.h * 0.45, s * (1 + shake * 0.15), pack.gold, t, shake);
      }
    }
    if (phase === 'deal' || phase === 'done') {
      const L = grid(pack.cards.length);
      pack.cards.forEach((card, k) => {
        const col = k % L.cols;
        const row = Math.floor(k / L.cols);
        const tx = L.left + col * (L.w + 10);
        const ty = L.top + row * (L.h + 12);
        // fly out from the middle
        const fly = ease.outBack(clamp01((age - k * 0.06) / 0.4));
        const x = lerp(g.w / 2 - L.w / 2, tx, fly);
        const y = lerp(g.h * 0.45 - L.h / 2, ty, fly);
        let turn = k < dealt ? 1 : 0;
        if (k === dealt && phase === 'deal' && age > 0.5) turn = clamp01(flipAge / 0.28);
        const sx = Math.abs(Math.cos(turn * Math.PI));
        ctx.save();
        ctx.translate(x + L.w / 2, y + L.h / 2);
        ctx.scale(Math.max(0.02, sx), 1);
        if (turn < 0.5) drawCardBack(ctx, -L.w / 2, -L.h / 2, L.w, L.h, pack.gold);
        else {
          if (card.gold) rays(ctx, 0, 0, L.w, t, LOOK.raysCard, 12);
          drawCard(ctx, card, -L.w / 2, -L.h / 2, L.w, L.h, t);
        }
        ctx.restore();
        if (turn >= 1 && card.isNew) {
          // NEW ribbon on the corner
          ctx.save();
          ctx.translate(x + L.w - 6, y + 8);
          ctx.rotate(0.5);
          ctx.fillStyle = '#18c060';
          rr(ctx, -24, -9, 48, 18, 5);
          ctx.fill();
          bigText(ctx, 'NEW', 0, 1, 12, '#fff', '#064020');
          ctx.restore();
        } else if (turn >= 1 && card.count > 1) {
          ctx.save();
          ctx.fillStyle = LOOK.count;
          rr(ctx, x + L.w - 22, y - 4, 28, 18, 8);
          ctx.fill();
          bigText(ctx, `×${card.count}`, x + L.w - 8, y + 5, 12, '#fff', HOUSE.redShadow);
          ctx.restore();
        }
      });
      if (phase === 'deal' && age > 0.5) {
        flipAge += dt;
        if (flipAge >= 0.3) {
          const card = pack.cards[dealt];
          if (card) {
            const col = dealt % L.cols;
            const row = Math.floor(dealt / L.cols);
            const cx = L.left + col * (L.w + 10) + L.w / 2;
            const cy = L.top + row * (L.h + 12) + L.h / 2;
            if (card.isNew || card.gold) burst(fx, cx, cy, { n: card.gold ? 40 : 18, colors: card.gold ? LOOK.burstGold : LOOK.burstNew, speed: 260, size: 5, kind: 'star', gravity: 120, life: 0.9 });
          }
          dealt++;
          flipAge = 0;
        }
        if (dealt >= pack.cards.length) finishPack();
      }
      // the set counts under the cards
      if (phase === 'done') {
        const L2 = grid(pack.cards.length);
        const y = L2.top + L2.rows * (L2.h + 12) + 14;
        if (y < g.h - 10) {
          const sets = [...new Set(pack.cards.map((c) => c.setIndex))].slice(0, 4);
          sets.forEach((s, k) => {
            const c = pack.cards.find((x) => x.setIndex === s);
            const bx = g.w / 2 + (k - (sets.length - 1) / 2) * 86;
            // an ivory plaque with a stripe of the play's colour on its left
            const look = SET_LOOK[s % SET_LOOK.length];
            plaque(ctx, bx - 38, y - 2, 76, 30, 10);
            const sg = ctx.createLinearGradient(0, y, 0, y + 24);
            sg.addColorStop(0, look.c[0]);
            sg.addColorStop(1, look.c[1]);
            ctx.fillStyle = sg;
            rr(ctx, bx - 34, y + 2, 7, 22, 3);
            ctx.fill();
            ctx.fillStyle = LOOK.setWords;
            ctx.font = `15px ${GAME_FONT}`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(`${look.icon} ${c.setHave}/9`, bx + 3, y + 14);
          });
        }
      }
    }
    sparks(ctx, fx, dt);
  };
  return g;
}

// (v52) YOUR ICON IN A FRAME. Finishing a play's set in the album earns that
// play's frame: a thick ring in the play's two colours with a gold rim and
// its emblem at the bottom. set = null draws your icon with no frame.
//   drawFramed(ctx, '🐷', 3, cx, cy, radius, locked)
export function drawFramed(ctx, face, set, cx, cy, r, locked = false) {
  ctx.save();
  const has = set !== null && set !== undefined;
  const look = has ? SET_LOOK[set % SET_LOOK.length] : null;
  const inner = has ? r * 0.72 : r * 0.92;
  if (has) {
    // gold rim
    const rim = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    rim.addColorStop(0, '#fff3a8');
    rim.addColorStop(0.45, '#ffc21a');
    rim.addColorStop(1, '#a86400');
    ctx.fillStyle = rim;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    ctx.fill();
    // the play's colours
    const band = ctx.createLinearGradient(cx, cy - r, cx, cy + r);
    band.addColorStop(0, look.c[0]);
    band.addColorStop(1, look.c[1]);
    ctx.fillStyle = band;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.9, 0, TAU);
    ctx.fill();
    // little gold studs round the band
    ctx.fillStyle = '#ffe27a';
    for (let k = 0; k < 12; k++) {
      const a = (k * TAU) / 12;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * r * 0.81, cy + Math.sin(a) * r * 0.81, r * 0.035, 0, TAU);
      ctx.fill();
    }
  }
  // the face's round window
  ctx.fillStyle = '#fff8ea';
  ctx.strokeStyle = has ? '#7a4000' : '#c9b8e0';
  ctx.lineWidth = Math.max(1, r * 0.05);
  ctx.beginPath();
  ctx.arc(cx, cy, inner, 0, TAU);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (locked) ctx.globalAlpha = 0.35;
  ctx.font = `${Math.round(inner * 1.25)}px system-ui, "Apple Color Emoji", sans-serif`;
  if (!drawFace(ctx, face, cx, cy, inner)) ctx.fillText(face, cx, cy + inner * 0.08);
  ctx.globalAlpha = 1;
  if (has) {
    // the play's emblem on a gold medallion at the bottom
    const my = cy + r * 0.8;
    const mr = r * 0.27;
    ctx.fillStyle = '#ffd23a';
    ctx.strokeStyle = '#7a4000';
    ctx.lineWidth = Math.max(1, r * 0.04);
    ctx.beginPath();
    ctx.arc(cx, my, mr, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.font = `${Math.round(mr * 1.2)}px system-ui, "Apple Color Emoji", sans-serif`;
    if (look.art && loadCards(look.art)) { // a painted set: a piece of its gold card
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, my, mr * 0.86, 0, TAU);
      ctx.clip();
      ctx.translate(cx - mr, my - mr);
      drawCover(ctx, look.art, 8, mr * 2, mr * 2);
      ctx.restore();
    } else ctx.fillText(look.icon, cx, my + mr * 0.08);
  }
  if (locked) {
    ctx.fillStyle = 'rgba(40,20,70,.55)';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = `${Math.round(r * 0.7)}px system-ui, "Apple Color Emoji", sans-serif`;
    ctx.fillText('🔒', cx, cy);
  }
  ctx.restore();
}
