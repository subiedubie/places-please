// THE AUTO-SHOW: after a level, the side games it moved open by themselves,
// one after another (which ones: meta/autoshow.js; settings:
// config/autoshow.js). Each screen gets a strip with dots and "Next"; Home
// (the Back button) ends the line-up at once.
//
//   runShows(items, open, cfg) -> Promise<'done' | 'home' | 'play'>
//     items  [{ id, kind, mode }] from pickShows
//     open   (item, stop) -> the screen, or null if it did not open.
//            stop('play') ends the line-up (a screen's "Play a level").
// Resolves when the line-up is over.
import { showStep } from './kit.js';
import { AUTOSHOW } from '../../config/autoshow.js';

export function runShows(items, open, cfg = AUTOSHOW) {
  return new Promise((resolve) => {
    let i = 0;
    let shown = 0;
    let over = false;
    const stop = (reason) => {
      if (over) return;
      over = true;
      resolve(reason);
    };
    const next = () => {
      if (over) return;
      while (i < items.length) {
        const item = items[i];
        const index = shown;
        i++;
        showStep({
          index,
          count: shown + (items.length - i) + 1,
          mode: item.mode,
          holdMs: cfg.holdMs,
          fallbackMs: cfg.fallbackMs,
          tapWaitMs: cfg.tapWaitMs,
          // (a moment's wait, so a screen that closes itself and then
          // starts a level can end the line-up first)
          onClose: (reason) => setTimeout(() => {
            if (reason === 'home' || reason === 'play') stop(reason);
            else next();
          }, 0),
        });
        let screen = null;
        try { screen = open(item, stop); } catch (e) { console.error(e); }
        showStep(null); // nothing is left waiting for the next openGame
        if (screen) { shown++; return; }
      }
      stop('done');
    };
    next();
  });
}
