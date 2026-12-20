// MINI-GAME CHECKER: see minigames.html. Starts the one event named by
// ?key= by itself (on the first day in December 2026 it runs) and opens
// its play screen. window.__ready is true once it is open.
import { createEvents } from '../meta/events/index.js';
import { EVENTS } from '../config/events.js';
import { createRewards } from '../meta/rewards.js';
import { GAMES } from '../ui/games/index.js';

const q = new URLSearchParams(location.search);
const key = q.get('key');
const save = { coins: 5000, settings: {}, team: null };
let events = null, now = 0;
for (let d = 14; d < 28 && !events; d++) {
  for (const rot of [false, true]) {
    const t = Date.UTC(2026, 11, d, 12);
    const E = createEvents(() => save, createRewards(() => save), { [key]: EVENTS[key] }, rot ? undefined : { enabled: false });
    if (E.list(t).some((v) => v.game)) { events = E; now = t; break; }
    delete save.events;
  }
}
if (!events) throw new Error('no day found for ' + key);
let ev = events.list(now).find((v) => v.game);
if (q.get('start') && ev.state === 'offer') { events.start(ev.id, now); ev = events.detail(ev.id, now); }
const open = GAMES[ev.game.kind];
open({
  id: ev.id,
  view: () => events.detail(ev.id, now),
  act: (a) => events.act(ev.id, a, now),
  play: () => {},
  changed: () => {},
  session: { save, events },
});
window.__ready = true;
