// THE AUTO-SHOW: after a level, the side games that the level moved open by
// themselves, one after another, so the player sees (or plays) the moment:
// the hop over the coals, the hammers to crush blocks with, the wagon
// driving on. The screen code is in ui/games/autoshow.js; the choice of
// screens is meta/autoshow.js.
//
// Change a number or a word here, save, and reload the game.

export const AUTOSHOW = {
  // false = never open the side games by themselves (Settings can also turn
  // it off for one player: save.settings.autoShow = false).
  enabled: true,

  // These open after every level they are in, even when the player has turned
  // the others off in Settings, and also while they wait for their Start.
  always: ['firewalk'],

  // At most this many screens after one level; the rest still show their
  // "+3" on Home. Earlier in ORDER = shown first.
  max: 4,

  // Each screen kind (the `game.kind` of an event, see ui/games/index.js):
  //   'play'  the player does something there (crush, aim, flip): the screen
  //           waits for the player's Next or Home
  //   'watch' the player sees the moment (and may tap to set it off); the
  //           screen moves on by itself HOLD_MS after the moment is over
  //   'off'   never opened by itself (the quiet trackers; Home shows them)
  kinds: {
    firewalk: 'watch',
    dig: 'play',
    plinko: 'play',
    cannon: 'play',
    archery: 'play',
    pairs: 'play',
    tower: 'play',
    flight: 'play',
    light: 'play',
    pinata: 'play',
    tour: 'watch',
    lanes: 'watch',
    pursuit: 'watch',
    balloon: 'watch',
    buildset: 'watch',
    board: 'watch',
    climb: 'watch',
    battle: 'watch',
    tournament: 'watch',
    pot: 'watch',
    circuit: 'off',  // moves only when a week's run is settled
    control: 'watch',
    pass: 'off',     // the Season: keys show on Home
  },

  // Some screens open by themselves only once every this many levels that
  // moved them (the other levels just add to the "+3" on Home). The
  // bullseye waits for 10 winning levels, so the arrows pile up and there
  // are enough to have fun shooting. The circus waits for 3, so there are
  // several animals to drop; the piglet and the lamp too.
  every: {
    archery: 10,
    tower: 3,
    flight: 3,
    light: 3,
  },

  // Who goes first when more moved than `max` allows.
  order: [
    'firewalk', 'dig', 'tour', 'lanes', 'pursuit', 'balloon', 'pinata', 'buildset',
    'plinko', 'cannon', 'archery', 'pairs', 'tower', 'flight', 'light', 'board', 'climb', 'control',
    'battle', 'tournament', 'pot', 'circuit', 'pass',
  ],

  // A 'watch' screen moves on this long after its moment is over
  // (thousandths of a second).
  holdMs: 1300,

  // A 'watch' screen that never says its moment is over moves on after
  // this long anyway.
  fallbackMs: 12000,

  // "Tap to jump!" and the like: if the player does not tap, the moment
  // plays by itself after this long.
  tapWaitMs: 2200,
};
