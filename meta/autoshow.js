// THE AUTO-SHOW: which side-game screens open by themselves after a level
// (the settings are in config/autoshow.js; the screens run in
// ui/games/autoshow.js). No drawing here, so the tests can run it.
import { AUTOSHOW } from '../config/autoshow.js';

// Is the auto-show on for this save?
export function autoShowOn(save, cfg = AUTOSHOW) {
  if (!cfg || !cfg.enabled) return false;
  return !(save && save.settings && save.settings.autoShow === false);
}

// The screens to show after a level, in order.
//   lines   result.eventLines: [{ id, title, text }] (events the level moved)
//   viewOf  id -> the event's view (meta/events/index.js detail), or null
//   has     kind -> true if a play screen of that kind exists
// Returns [{ id, kind, mode: 'play' | 'watch' }], at most cfg.max long.
export function pickShows(lines, viewOf, has = () => true, cfg = AUTOSHOW) {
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
    out.push({ id: line.id, kind, mode });
  }
  const rank = (k) => { const i = cfg.order.indexOf(k); return i < 0 ? cfg.order.length : i; };
  // (a stable sort: two of one kind keep the order the level reported them)
  out.sort((a, b) => rank(a.kind) - rank(b.kind));
  return out.slice(0, Math.max(0, cfg.max));
}
