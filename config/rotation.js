// THE ROTATION (v43): how many side games run at once, and how they take
// turns. Replaces the weekday / weekend calendar (config/calendar.js is kept
// and is used again if `enabled` is set to false).
//
// Two kinds:
//   ACTIVE      competitions with their own screen (the fire walk, the dig,
//               the bullseye, races ...). At most `active` at once. Each runs
//               until it is finished or its time is up; then the next one in
//               `pool` takes its place (after `waitHours`, if not 0).
//   COLLECTORS  quiet counters that just fill up as you play levels. Each
//               runs for its period (a month, a week, three days); when the
//               period ends the next one in its list starts at once.
//
// The names on the right ('season', 'understage' ...) are the entries in
// config/events.js. Change a number or a name here, save, and reload.

export const ROTATION = {
  enabled: true,

  // Active competitions on Home at once.
  active: 4,

  // After an active competition is finished (won, lost, or all done), or its
  // time runs out, its place waits this many hours before the next appears.
  // 0 = no wait: a finished one goes as soon as you have seen how it ended.
  waitHours: 0,

  // Bring one competition on out of turn, once for every player: it takes an
  // empty or finished place, or a place of its own beside the others. Change
  // `tag` to do it again (with the same or another event); null = off.
  //   shots  (cannon game only) that many cannonball shots, for this run only
  //   show   its screen opens by itself after the next level, won or lost
  // (If it is already running it keeps its place and rounds, and gets these.)
  next: { tag: 'v104', key: 'followlight', show: true },

  // How long an active competition runs if it is not finished first, in
  // hours. `hours` below can give one its own length.
  activeHours: 72,
  hours: {
    'quickchange-star': 24,     // the 30-minute sprints: a day of them
    'quickchange-grenade': 24,
    callbacks: 24,
    firewalk: 48,
    callsheet: 168,             // three calls a day for seven days
    encore: 168,                // fifty wins to a chest
  },

  // The active competitions, in turn order. The next one is the first in
  // this list after the last one started that is not already running.
  pool: [
    'firewalk', 'understage', 'bullseye', 'critics',
    'costumepairs', 'matinee', 'dash', 'pinata',
    'animaltower', 'control', 'pursuit', 'scottish', 'balloonrise',
    'battle', 'callbacks', 'encore', 'ghostlight',
    'tournament', 'quickchange-star', 'callsheet', 'longtour',
    'company', 'critics-streak', 'quickchange-grenade', 'circuit',
    'parade', 'buildset', 'piglet', 'followlight',
  ],

  // The three collectors. period: 'month' (1st to the last day), 'week'
  // (Monday to Sunday) or 'days' (every `days` days). Where a list has
  // several, they take turns, one per period.
  collectors: [
    { slot: 'collect-month', period: 'month', events: ['season'] },
    { slot: 'collect-week', period: 'week', events: ['weekly'] },
    { slot: 'collect-days', period: 'days', days: 3, events: ['props-rose', 'props-star', 'props-lantern', 'techweek'] },
  ],
};
