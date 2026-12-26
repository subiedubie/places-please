// THE LEVEL START SCREEN (v101): three painted scenes take turns by level. The
// owl holds up what the level asks for, or it is in the trunk's lid, or on the
// beavers' banner; the power-ups to start with lie in trays, in the trunk, or
// on pedestals; the win streak's gifts are on a strip over Play. The animals
// work, and are delighted when something is picked. The looks are in
// ui/start.css, the pictures are made by tools/art/pack_start.py, and
// ui/screens.js (prelevel) and ui/boosters.js fill in the words and buttons.

const PAINT_W = 1080, PAINT_H = 2340; // the paintings' own measure
const CHEER_MS = 1300;                // how long a pick is celebrated
const GO_MS = 420;                    // how long "Play!" is, before the level

// Each part is [picture, middle across, bottom, height, options], back to
// front. A name in ANIMALS has two pictures: -wait and -go. front: in front of
// the goals; flip: mirrored; wide: at least as wide as the screen.
// goals, picks: [left, top, width, height] of the room for the goals and the
// row of power-ups. label: how far down the words under the power-ups are.
// top and floor: the part of the painting that must stay in view. ground: the
// line of the background picture that goes where the floor is.
const ANIMALS = ['owl', 'raccoon', 'mouse', 'fox', 'beaver', 'penguin'];
const SCENES = [
  { name: 'props', top: 200, floor: 1850, ground: 1700, goals: [195, 668, 690, 380], picks: [30, 1468, 1020, 250], label: 1790,
    parts: [['owl', 540, 770, 640], ['raccoon', 540, 1590, 640], ['board-props', 540, 1090, 452], ['wings', 540, 900, 310, { front: true }],
      ['table', 540, 1980, 540, { front: true, wide: true }]] },
  { name: 'trunk', top: 700, floor: 1950, ground: 1740, goals: [240, 885, 600, 390], picks: [152, 1427, 776, 222], label: 1905,
    parts: [['trunk', 540, 1870, 1084], ['mouse', 105, 1560, 690, { front: true }], ['fox', 985, 1560, 560, { front: true }]] },
  { name: 'minute', top: 520, floor: 1905, ground: 1760, goals: [165, 640, 750, 420], picks: [30, 1528, 1020, 272], label: 1858,
    parts: [['rope', 145, 640, 900], ['rope', 935, 640, 900], ['board-minute', 540, 1130, 546], ['penguin', 540, 1580, 560],
      ['beaver', 150, 1450, 560, { front: true }], ['beaver', 930, 1450, 560, { front: true, flip: true }]] },
];

export function startSceneFor(level) {
  return SCENES[Math.max(0, Math.floor(Number(level) || 0)) % SCENES.length];
}

const EXTRA = { props: ['tray', 'tray-on'], trunk: ['slot-on'], minute: ['pedestal', 'pedestal-on'] };
const url = (name) => `art/start/${name}.webp`;
const isAnimal = (part) => ANIMALS.includes(part);

// Fetch a level's pictures early, so the screen opens complete.
let ready = { name: '', keep: [] };
export function prepareStart(level) {
  const scene = startSceneFor(level);
  if (ready.name === scene.name || typeof Image === 'undefined') return;
  const names = new Set([`bg-${scene.name}`, ...EXTRA[scene.name]]);
  for (const [part] of scene.parts) for (const n of isAnimal(part) ? [`${part}-wait`, `${part}-go`] : [part]) names.add(n);
  ready = { name: scene.name, keep: [...names].map((n) => { const im = new Image(); im.src = url(n); im.decode?.().catch(() => {}); return im; }) };
}

function picture(name, cls) {
  const im = document.createElement('img');
  im.src = url(name); im.alt = ''; im.draggable = false; im.className = cls;
  return im;
}

// Put the level's scene into #prelevel. Returns { cheer(), go(), close() }.
export function showStart(level) {
  const $ = (id) => document.getElementById(id);
  const screen = $('prelevel'), box = $('pre-cast');
  const scene = startSceneFor(level);
  screen.dataset.scene = scene.name;
  screen.classList.remove('cheering', 'going');
  box.textContent = '';
  const bg = picture(`bg-${scene.name}`, 'pre-bg');
  box.append(bg);
  const placed = scene.parts.map(([part, x, y, h, o = {}]) => {
    const el = document.createElement('div');
    el.className = `pre-part ${part}${o.front ? ' front' : ''}${o.flip ? ' flip' : ''}`;
    if (isAnimal(part)) el.append(picture(`${part}-wait`, 'wait'), picture(`${part}-go`, 'go'));
    else el.append(picture(part, 'still'));
    box.append(el);
    return { el, x, y, h, wide: o.wide };
  });

  function layout() {
    const w = screen.clientWidth, h = screen.clientHeight;
    if (!w || !h) return;
    const head = screen.querySelector('.pre-top'), foot = screen.querySelector('.pre-foot');
    const signEnd = head.offsetTop + head.offsetHeight, footTop = foot.offsetTop;
    const k = Math.min(w / PAINT_W, 480 / PAINT_W, (footTop - signEnd) / (scene.floor - scene.top));
    // On a tall screen what is left over goes half above, half below.
    const spare = Math.max(0, footTop - signEnd - (scene.floor - scene.top) * k);
    const floorY = footTop - spare * 0.4;
    const X = (x) => w / 2 + (x - PAINT_W / 2) * k, Y = (y) => floorY + (y - scene.floor) * k;
    const cover = Math.max(w / PAINT_W, floorY / scene.ground, (h - floorY) / (PAINT_H - scene.ground));
    bg.style.width = `${PAINT_W * cover}px`;
    bg.style.left = `${w / 2 - (PAINT_W * cover) / 2}px`;
    bg.style.top = `${floorY - scene.ground * cover}px`;
    for (const { el, x, y, h: tall, wide } of placed) {
      el.style.height = `${tall * k}px`;
      el.style.width = wide ? `${Math.max(w, PAINT_W * k)}px` : '';
      el.style.left = `${X(x)}px`;
      el.style.top = `${Y(y)}px`;
    }
    const put = (el, [x, y, pw, ph]) => Object.assign(el.style, { left: `${X(x)}px`, top: `${Y(y)}px`, width: `${pw * k}px`, height: `${ph * k}px` });
    const goals = $('pre-targets'), n = Math.max(1, goals.children.length);
    put(goals, scene.goals);
    // Goals: the picture over the number, as large as they fit side by side.
    const s = Math.min(82, (scene.goals[2] * k) / n / 1.16, (scene.goals[3] * k) / 1.56);
    goals.style.setProperty('--s', `${s}px`);
    const picks = $('home-boosters');
    put(picks, scene.picks);
    picks.style.setProperty('--h', `${scene.picks[3] * k}px`);
    picks.style.setProperty('--label', `${(scene.label - scene.picks[1]) * k}px`);
  }
  layout();
  addEventListener('resize', layout);
  let timer = 0;
  return {
    layout,
    cheer() {
      screen.classList.add('cheering');
      clearTimeout(timer);
      timer = setTimeout(() => screen.classList.remove('cheering'), CHEER_MS);
    },
    // Play was pressed: everyone cheers, then the level.
    go() {
      clearTimeout(timer);
      screen.classList.add('cheering', 'going');
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
      return new Promise((done) => { setTimeout(done, still ? 0 : GO_MS); });
    },
    close() { clearTimeout(timer); removeEventListener('resize', layout); screen.classList.remove('cheering', 'going'); box.textContent = ''; },
  };
}
