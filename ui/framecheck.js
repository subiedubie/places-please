// THE SMOOTHNESS CHECK (Settings, v49). When it is on, a small line at the
// top of the screen reports, after every move, how evenly the phone drew
// the frames while the pieces were moving:
//   "Last move: 52 frames at 60 per second, slowest 34 ms, 3 late"
// A frame is "late" when it took more than 1.5 times the screen's normal
// frame time (the phone skipped at least one picture there: a judder).
// Nothing is sent anywhere; it is only shown on the phone.
// The switch is kept on this phone only (localStorage), not in the save.

const KEY = 'pp-framecheck';
const LATE = 1.5; // a gap this many times the usual frame time counts as late

let on = false;
try { on = localStorage.getItem(KEY) === '1'; } catch { /* private mode: off */ }

let badge = null;
let gaps = [];
let last = 0;
let wasMoving = false;
let isMoving = () => false;

export function frameCheckOn() { return on; }

export function setFrameCheck(v) {
  on = Boolean(v);
  try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* fine */ }
  if (on) start(); else if (badge) badge.hidden = true;
}

// `moving` says whether a move is being played on the board right now.
export function initFrameCheck(moving) {
  isMoving = moving;
  if (on) start();
}

let running = false;
function start() {
  if (running) return;
  running = true;
  if (!badge) {
    badge = document.createElement('div');
    badge.id = 'framecheck';
    badge.style.cssText = 'position:fixed;left:8px;right:8px;top:calc(env(safe-area-inset-top, 0px) + 2px);z-index:9999;'
      + 'font:600 12px/1.3 system-ui,sans-serif;color:#1c2238;background:rgba(255,255,255,.92);'
      + 'border:1px solid #c9d1e3;border-radius:8px;padding:3px 8px;text-align:center;pointer-events:none';
    document.body.appendChild(badge);
  }
  badge.hidden = false;
  badge.textContent = 'Smoothness check is on: make a move.';
  requestAnimationFrame(loop);
}

function loop(ts) {
  if (!on) { running = false; return; }
  requestAnimationFrame(loop);
  const moving = isMoving();
  if (moving && last) gaps.push(ts - last);
  last = ts;
  if (wasMoving && !moving && gaps.length > 3) show();
  if (!moving && !wasMoving) gaps = [];
  wasMoving = moving;
}

function show() {
  const s = [...gaps].sort((a, b) => a - b);
  const usual = s[Math.floor(s.length / 2)]; // the median gap = the screen's frame time
  const rate = Math.round(1000 / usual);
  const slowest = Math.round(s[s.length - 1]);
  const late = gaps.filter((g) => g > usual * LATE).length;
  badge.textContent = `Last move: ${gaps.length} frames at ${rate} per second, slowest ${slowest} ms, ${late} late`;
  gaps = [];
}
