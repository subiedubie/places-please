// HOME BACKGROUNDS: the painting behind Home changes every week, at Monday
// 00:00 local time (the same turn as the weekly events, meta/events/calendar.js).
// Three paintings were picked on 22 Dec. 2026, to rotate one per week.
//
// To add, drop or reorder a painting, edit this list; nothing else changes.
//   name   a short id (also usable in the address for checking: ?home=front)
//   file   the picture in art/: a clean plate with no buttons, bars or badges
//          painted on it. Leave it null until the picture exists; an entry
//          without a file is skipped, so the rotation never shows a blank.
//   fill   the colors beside the picture on a screen wider than the painting,
//          top to bottom (the painting is as tall as the screen and centred).
export const HOMES = [
  {
    name: 'front',      // the theatre front at golden hour
    file: 'home-front.webp',
    fill: ['#cdb6db', '#e7c2c0 45%', '#e2c0a8 70%', '#c9a789'],
  },
  {
    name: 'stage',      // the stage seen from the seats (warm, lighter)
    file: null,         // art/home-stage.webp once the clean plate arrives
    fill: ['#3a1a22', '#5a2430 45%', '#6a3a2a 70%', '#3a2418'],
  },
  {
    name: 'stage-rich', // the stage seen from the seats (richer, darker)
    file: null,         // art/home-stage-rich.webp once the clean plate arrives
    fill: ['#2a1218', '#4a1a24 45%', '#5a2a1e 70%', '#2a1a12'],
  },
];
