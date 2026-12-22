// THE WEEKLY HOME PAINTING: picks this week's painting from config/homes.js
// and puts it behind Home (ui/home.css reads --home-art and --home-fill).
//
//   homeForWeek(now, homes)  which entry shows in the week holding `now`
//   setHomeBackdrop(now)     put that painting behind Home
//
// For checking a painting without waiting a week, add ?home=<name> to the
// address (for example ?home=stage).

import { HOMES } from '../config/homes.js';
import { weekNumber } from '../meta/events/calendar.js';

// The entries that have a picture, in the listed order.
function ready(homes) {
  return homes.filter((h) => h && typeof h.file === 'string' && h.file);
}

// This week's entry: the weeks take turns through the ready entries.
export function homeForWeek(now, homes = HOMES) {
  const list = ready(homes);
  if (!list.length) return null;
  const n = list.length;
  const i = ((weekNumber(now) % n) + n) % n;
  return list[i];
}

// The entry asked for in the address (?home=name), if it is ready.
function fromAddress(homes) {
  if (typeof location === 'undefined') return null;
  const want = new URLSearchParams(location.search).get('home');
  if (!want) return null;
  return ready(homes).find((h) => h.name === want) || null;
}

let shown = null;
export function setHomeBackdrop(now = Date.now(), homes = HOMES) {
  if (typeof document === 'undefined') return null;
  const home = fromAddress(homes) || homeForWeek(now, homes);
  if (!home || home === shown) return home;
  shown = home;
  const root = document.documentElement.style;
  const url = new URL('../art/' + home.file, import.meta.url).href;
  root.setProperty('--home-art', `url("${url}")`);
  root.setProperty('--home-fill', `linear-gradient(${home.fill.join(', ')})`);
  document.documentElement.dataset.home = home.name;
  return home;
}
