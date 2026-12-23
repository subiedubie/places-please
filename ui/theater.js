// THE THEATER BEHIND THE BOARD (config/theaters.js; drawn by ui/level.css).
//   theaterFor(level)          which one level number `level` plays at
//   setTheater(level)          put it behind the level, and fetch the next one
//   placeTheater(top, bottom)  slide it so that the building shows between
//                              the bar and the board (pixels from the top)
// To look at one: add ?theater=<name> to the address.
import { THEATERS } from '../config/theaters.js';

const RATIO = 1664 / 768;    // the pictures' shape
const BUILDING = 0.25;       // the middle of the building, from the top

export function theaterFor(level, cfg = THEATERS) {
  const n = cfg.list.length;
  if (!n) return null;
  return cfg.list[Math.floor(Math.max(0, level - 1) / cfg.every) % n];
}
const urlOf = (name) => new URL(`../art/theaters/${name}.webp`, import.meta.url).href;

export function setTheater(level) {
  if (typeof document === 'undefined') return;
  const want = new URLSearchParams(location.search).get('theater');
  const name = THEATERS.list.includes(want) ? want : theaterFor(level);
  if (!name) return;
  document.documentElement.style.setProperty('--theater', `url("${urlOf(name)}")`);
  const next = theaterFor(level + THEATERS.every);
  if (next && next !== name) new Image().src = urlOf(next); // ready before it is needed
}

export function placeTheater(top, bottom) {
  const w = innerWidth;
  const h = innerHeight;
  const pw = Math.max(Math.min(w, 480), h / RATIO); // covers the game's column
  const ph = pw * RATIO;
  const y = Math.min(0, Math.max(h - ph, (top + bottom) / 2 - ph * BUILDING));
  const s = document.documentElement.style;
  s.setProperty('--theater-size', `${Math.ceil(pw)}px ${Math.ceil(ph)}px`);
  s.setProperty('--theater-y', `${Math.round(y)}px`);
}
