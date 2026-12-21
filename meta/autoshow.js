// THE AUTO-SHOW: which side-game screens open by themselves after a level
// (the settings are in config/autoshow.js; the screens run in
// ui/games/autoshow.js). No drawing here, so the tests can run it.
import { AUTOSHOW } from '../config/autoshow.js';

// Is the auto-show on for this save?
export function autoShowOn(save, cfg = AUTOSHOW) {
  if (!cfg || !cfg.enabled) return false;
  return !(save && save.settings && save.settings.autoShow === false);
}

// The settings for this save: all the screens, or (turned off in Settings)
// only the ones in cfg.always.
export function showsFor(save, cfg = AUTOSHOW) {
  if (!cfg || !cfg.enabled || autoShowOn(save, cfg)) return cfg;
  const kinds = {};
  for (const k of cfg.always || []) kinds[k] = cfg.kinds[k];
  return { ...cfg, kinds };
}

// Games in cfg.always that wait for their Start: they open as well.
//   events   the events now on (id, state, game)
export function waitingShows(events, has = () => true, cfg = AUTOSHOW) {
  if (!cfg || !cfg.enabled) return [];
  return events
    .filter((e) => e && e.state === 'offer' && e.game && (cfg.always || []).includes(e.game.kind) && has(e.game.kind))
    .map((e) => ({ id: e.id, kind: e.game.kind, mode: 'play' }));
}

// The screens to show after a level, in order.
//   lines   result.eventLines: [{ id, title, text }] (events the level moved)
//   viewOf  id -> the event's view (meta/events/index.js detail), or null
//   has     kind -> true if a play screen of that kind exists
//   counts  { kind: levels counted } for the kinds in cfg.every (the save
//           keeps it; this function adds one and sets it back to 0 when
//           the screen is shown). Leave it out and `every` is not used.
// Returns [{ id, kind, mode: 'play' | 'watch' }], at most cfg.max long.
export function pickShows(lines, viewOf, has = () => true, cfg = AUTOSHOW, counts = null) {
  const seen = new Set();
  const out = [];
  for (const line of Array.isArray(lines) ? lines : []) {
    if (!line || !line.id || seen.has(line.id)) continue;
    seen.add(line.id);
    let view = null;
    try { view = viewOf(line.id); } catch { view = null; }
    const kind = view && view.game && view.game.kind;
    if (!kind || !has(kind)) continue;
    const mode = cfg.kinds[kind];
    if (mode !== 'play' && mode !== 'watch') continue;
    // Some screens only every N levels that moved them (the bullseye: the
    // arrows pile up between visits, so there are enough to have fun).
    const every = counts && cfg.every ? cfg.every[kind] : 0;
    if (every > 1) {
      counts[kind] = (counts[kind] || 0) + 1;
      if (counts[kind] < every) continue;
      counts[kind] = 0;
    }
    out.push({ id: line.id, kind, mode });
  }
  const rank = (k) => { const i = cfg.order.indexOf(k); return i < 0 ? cfg.order.length : i; };
  // (a stable sort: two of one kind keep the order the level reported them)
  out.sort((a, b) => rank(a.kind) - rank(b.kind));
  return out.slice(0, Math.max(0, cfg.max));
}
