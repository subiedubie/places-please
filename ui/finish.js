// THE WIN SCREEN (v98): three painted scenes take turns, and ten bouquets.
// The animals are at work while the coins count up; when the number lands they
// cheer. The colours and the moves are in ui/finish.css, the pictures are made
// by tools/art/pack_win.py, and ui/screens.js (finish) runs the screen.

const PAINT_W = 1080, PAINT_H = 2340; // the paintings' own measure
export const BOUQUETS = 10;

// Each part is [picture, middle across, bottom, height], in the painting's
// measure, back to front. A name in ANIMALS has two pictures: -work and -cheer.
// top and floor: the part of the painting that must stay in view.
// sky: the colour behind the painting. bits: what falls from above.
const ANIMALS = ['mouse', 'bear', 'bunny', 'kitten', 'puppy', 'duckling'];
export const SCENES = [
  { name: 'curtain', top: 690, floor: 1990, rail: true, bits: ['#ffd23e', '#ff5d7c', '#4db5ff', '#5fd36b', '#b06bff'],
    parts: [['bouquet', 540, 1530, 820], ['mouse', 895, 1735, 640]] },
  { name: 'cast', top: 430, floor: 1900, petals: true, bits: ['#ffb3c7', '#ffd66b', '#ff8fab', '#fff0c2'],
    parts: [['bouquet', 540, 1430, 1000], ['bear', 540, 1900, 700], ['bunny', 200, 1900, 680], ['kitten', 870, 1900, 620]] },
  { name: 'garden', top: 440, floor: 1810, petals: true, bits: ['#ffc2d4', '#fff', '#ffa3bd', '#ffe08a'],
    parts: [['bouquet', 540, 1290, 840], ['trophy', 540, 1625, 560], ['puppy', 190, 1800, 600], ['duckling', 885, 1800, 600]] },
];

// Which scene and which bouquet a level gets: they turn with the level number,
// so thirty wins go by before the same pair comes back.
export function sceneFor(level) {
  const n = Math.max(0, Math.floor(Number(level) || 0));
  return { scene: SCENES[n % SCENES.length], bouquet: (n % BOUQUETS) + 1 };
}

const url = (name) => `art/win/${name}.webp`;
const two = (n) => String(n).padStart(2, '0');
function picturesFor(level) {
  const { scene, bouquet } = sceneFor(level);
  const names = [`bg-${scene.name}`];
  for (const [part] of scene.parts) {
    if (part === 'bouquet') names.push(`bouquet-${two(bouquet)}`);
    else if (ANIMALS.includes(part)) names.push(`${part}-work`, `${part}-cheer`);
    else names.push(part);
  }
  if (scene.rail) names.push('frontrow-1', 'frontrow-2');
  return names;
}

// Fetch a level's pictures early, so the screen opens complete.
let ready = { level: null, all: null, keep: [] };
export function prepareWin(level) {
  if (ready.level === level) return ready.all;
  const keep = picturesFor(level).map((name) => { const im = new Image(); im.src = url(name); return im; });
  ready = { level, keep, all: Promise.all(keep.map((im) => im.decode().catch(() => {}))) };
  return ready.all;
}

function picture(name, cls) {
  const im = document.createElement('img');
  im.src = url(name); im.alt = ''; im.draggable = false; im.className = cls;
  return im;
}

// Put the level's scene into `box`. Returns { cheer(), close() }.
//   head, foot: the sign and the button block; the animals stand between them.
export function showWin(box, level, { head, foot }) {
  const { scene, bouquet } = sceneFor(level);
  box.textContent = '';
  box.className = `fin-cast ${scene.name}`;
  const bg = picture(`bg-${scene.name}`, 'fin-bg');
  box.append(bg);
  const placed = scene.parts.map(([part, x, y, h]) => {
    const el = document.createElement('div');
    el.className = `fin-part ${part}`;
    if (ANIMALS.includes(part)) el.append(picture(`${part}-work`, 'work'), picture(`${part}-cheer`, 'cheer'));
    else el.append(picture(part === 'bouquet' ? `bouquet-${two(bouquet)}` : part, 'still'));
    box.append(el);
    return { el, x, y, h };
  });
  let row = null, rail = null;
  if (scene.rail) {
    row = document.createElement('div');
    row.className = 'fin-row';
    row.append(picture('frontrow-1', 'work'), picture('frontrow-2', 'cheer'));
    rail = document.createElement('div');
    rail.className = 'fin-rail';
    box.append(row, rail);
  }

  function layout() {
    const w = box.clientWidth, h = box.clientHeight;
    if (!w || !h) return;
    const signEnd = head.offsetTop + head.offsetHeight;
    const footTop = foot.offsetTop;
    const floorY = footTop - (scene.rail ? 6 : 10); // where the painting's floor line lands
    const cover = Math.max(w / PAINT_W, floorY / scene.floor,
      scene.rail ? 0 : (h - floorY) / (PAINT_H - scene.floor)); // (the rail hides the painting's end)
    const k = Math.min(w / PAINT_W, (floorY - signEnd) / (scene.floor - scene.top));
    bg.style.width = `${PAINT_W * cover}px`;
    bg.style.left = `${w / 2 - (PAINT_W * cover) / 2}px`;
    bg.style.top = `${floorY - scene.floor * cover}px`;
    for (const { el, x, y, h: tall } of placed) {
      el.style.height = `${tall * k}px`;
      el.style.left = `${w / 2 + (x - PAINT_W / 2) * k}px`;
      el.style.top = `${floorY + (y - scene.floor) * k}px`;
    }
    if (row) {
      const rw = Math.min(w, 560, (floorY - signEnd) * 1.1);
      row.style.width = `${rw}px`;
      row.style.top = `${floorY}px`;
      rail.style.top = `${floorY - 8}px`;
    }
  }
  layout();
  addEventListener('resize', layout);
  return {
    layout,
    cheer() {
      if (box.classList.contains('cheering')) return;
      box.classList.add('cheering');
      fall(box, scene);
    },
    close() { removeEventListener('resize', layout); box.textContent = ''; box.className = 'fin-cast'; },
  };
}

// Paper confetti, or petals, for a few seconds.
function fall(box, scene) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const air = document.createElement('div');
  air.className = 'fin-air' + (scene.petals ? ' petals' : '');
  for (let i = 0; i < 34; i++) {
    const b = document.createElement('i');
    const r = Math.random;
    b.style.cssText = `left:${r() * 100}%;background:${scene.bits[i % scene.bits.length]};--s:${(0.7 + r() * 0.7).toFixed(2)};`
      + `--x:${Math.round(r() * 120 - 60)}px;--r:${Math.round(360 + r() * 700)}deg;`
      + `animation-duration:${(3 + r() * 2.4).toFixed(2)}s;animation-delay:${(r() * 1.5).toFixed(2)}s`;
    air.append(b);
  }
  box.append(air);
}
