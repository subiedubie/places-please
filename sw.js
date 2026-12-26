// Service worker: keeps a copy of every game file on the device so the game
// opens with no network.
//
// To publish an update:
//   1. run `node tools/update-sw-list.js` (rewrites the list below)
//   2. raise the version number in CACHE (v1 -> v2 -> ...)
const CACHE = 'places-please-v97';
// The theaters behind the levels and the painted card sets are kept as they are first seen, not all at
// the start, and stay through updates. Raise the number if a picture changes.
const THEATERS = 'pp-theaters-2';

// The list between the two markers is written by tools/update-sw-list.js.
// Do not edit it by hand.
// FILES-START
const FILES = [
  './',
  './art/archery-bg.webp',
  './art/archery.js',
  './art/archery.webp',
  './art/atlas.js',
  './art/atlas.webp',
  './art/balloon-bg-elephant.webp',
  './art/balloon-bg-mice.webp',
  './art/balloon-bg-panda.webp',
  './art/balloon.js',
  './art/balloon.webp',
  './art/button-green.webp',
  './art/cards-common.webp',
  './art/chest-red.webp',
  './art/dig-badger.webp',
  './art/dig-mice.webp',
  './art/dig-mole.webp',
  './art/dig.js',
  './art/dig.webp',
  './art/faces.webp',
  './art/finish-lost.webp',
  './art/finish-won.webp',
  './art/firewalk-bg.webp',
  './art/firewalk.js',
  './art/firewalk.webp',
  './art/fonts/lilita-one-OFL.txt',
  './art/fonts/lilita-one.woff2',
  './art/fonts/limelight-OFL.txt',
  './art/fonts/limelight.woff2',
  './art/fonts/signika-OFL.txt',
  './art/fonts/signika.woff2',
  './art/gemsets.js',
  './art/gemsets.webp',
  './art/home-front.webp',
  './art/home-stage-rich.webp',
  './art/home-stage.webp',
  './art/homebadges.js',
  './art/homebadges.webp',
  './art/longrun-bg-garden.webp',
  './art/longrun-bg-mountain.webp',
  './art/longrun-bg-stadium.webp',
  './art/longrun-garden.webp',
  './art/longrun-mountain.webp',
  './art/longrun-stadium.webp',
  './art/longrun.js',
  './art/longtour-bg-coast.webp',
  './art/longtour-bg-railway.webp',
  './art/longtour-bg-village.webp',
  './art/longtour.js',
  './art/longtour.webp',
  './art/pairs-mirror.webp',
  './art/pairs-trunk.webp',
  './art/pairs-wardrobe.webp',
  './art/pairs.js',
  './art/pairs.webp',
  './art/parade-bg-blue.webp',
  './art/parade-bg-gold.webp',
  './art/parade-bg-green.webp',
  './art/parade-bg-red.webp',
  './art/parade-dragon-blue.webp',
  './art/parade-dragon-gold.webp',
  './art/parade-dragon-green.webp',
  './art/parade-dragon-red.webp',
  './art/parade.js',
  './art/parade.webp',
  './art/pinata-bg-dino.webp',
  './art/pinata-bg-donkey.webp',
  './art/pinata-bg-star.webp',
  './art/pinata.js',
  './art/pinata.webp',
  './art/pirate-day.webp',
  './art/pirate-night.webp',
  './art/pirate.js',
  './art/pirate.webp',
  './art/powersets.js',
  './art/powersets.webp',
  './art/proproom-bg-lanterns.webp',
  './art/proproom-bg-roses.webp',
  './art/proproom-bg-stars.webp',
  './art/proproom.js',
  './art/proproom.webp',
  './art/rescue-fire.js',
  './art/rescue-fire.webp',
  './art/rescue-stage.webp',
  './art/shop-front.webp',
  './art/shop.js',
  './art/shop.webp',
  './art/states.js',
  './art/states.webp',
  './art/tabs.webp',
  './art/tournament-bg-castle.webp',
  './art/tournament-bg-stadium.webp',
  './art/tournament-bg-theater.webp',
  './art/tournament-castle.webp',
  './art/tournament-cup.webp',
  './art/tournament-stadium.webp',
  './art/tournament-theater.webp',
  './art/tournament.js',
  './art/tower-fair.webp',
  './art/tower-tent.webp',
  './art/tower-theater.webp',
  './art/tower.js',
  './art/tower.webp',
  './art/violinist-arch.webp',
  './art/violinist-cat.webp',
  './art/violinist-cricket.webp',
  './art/violinist-props.webp',
  './art/violinist-ruby.webp',
  './art/violinist-stage-cat.webp',
  './art/violinist-stage-cricket.webp',
  './art/violinist-stage-ruby.webp',
  './art/violinist.js',
  './config/album.js',
  './config/autoshow.js',
  './config/calendar.js',
  './config/collections.js',
  './config/curve.js',
  './config/economy.js',
  './config/events.js',
  './config/help.js',
  './config/hint.js',
  './config/homes.js',
  './config/lives.js',
  './config/moves.js',
  './config/obstacles.js',
  './config/rescue.js',
  './config/rivals.js',
  './config/rotation.js',
  './config/shop.js',
  './config/team.js',
  './config/theaters.js',
  './config/theme.js',
  './config/trial.js',
  './config/twists.js',
  './engine/board.js',
  './engine/boosters.js',
  './engine/drops.js',
  './engine/finale.js',
  './engine/game.js',
  './engine/hint.js',
  './engine/live.js',
  './engine/matches.js',
  './engine/moves.js',
  './engine/powers.js',
  './engine/resolve.js',
  './engine/rng.js',
  './engine/twists.js',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './index.html',
  './levels/generate.js',
  './levels/mass.js',
  './levels/reach.js',
  './levels/sets.js',
  './levels/twists.js',
  './manifest.webmanifest',
  './meta/album.js',
  './meta/autoshow.js',
  './meta/economy.js',
  './meta/events/archery.js',
  './meta/events/battle.js',
  './meta/events/bracket.js',
  './meta/events/calendar.js',
  './meta/events/castmates.js',
  './meta/events/chest.js',
  './meta/events/circuit.js',
  './meta/events/company.js',
  './meta/events/control.js',
  './meta/events/dash.js',
  './meta/events/dig.js',
  './meta/events/firewalk.js',
  './meta/events/index.js',
  './meta/events/ladder.js',
  './meta/events/missions.js',
  './meta/events/pairs.js',
  './meta/events/parade.js',
  './meta/events/pursuit.js',
  './meta/events/quota.js',
  './meta/events/race.js',
  './meta/events/rivals.js',
  './meta/events/season.js',
  './meta/events/sprint.js',
  './meta/events/streak.js',
  './meta/events/tournament.js',
  './meta/events/tower.js',
  './meta/events/util.js',
  './meta/events/voyage.js',
  './meta/history.js',
  './meta/lives.js',
  './meta/market.js',
  './meta/rescue.js',
  './meta/rewards.js',
  './meta/save.js',
  './meta/session.js',
  './meta/shop.js',
  './meta/team.js',
  './ui/album.css',
  './ui/anim.js',
  './ui/art.js',
  './ui/boosters.js',
  './ui/cards.js',
  './ui/eventicons.js',
  './ui/events.css',
  './ui/events.js',
  './ui/faces.js',
  './ui/fancy.css',
  './ui/finish.css',
  './ui/fly.js',
  './ui/framecheck.js',
  './ui/fx.js',
  './ui/games/archery.js',
  './ui/games/autoshow.js',
  './ui/games/balloon.js',
  './ui/games/battle.js',
  './ui/games/board.js',
  './ui/games/cannon.js',
  './ui/games/circuit.js',
  './ui/games/climb.js',
  './ui/games/control.js',
  './ui/games/dig.js',
  './ui/games/firewalk.js',
  './ui/games/games.css',
  './ui/games/index.js',
  './ui/games/kit.js',
  './ui/games/lanes.js',
  './ui/games/packs.js',
  './ui/games/painted.js',
  './ui/games/pairs.js',
  './ui/games/pass.js',
  './ui/games/pinata.js',
  './ui/games/plinko.js',
  './ui/games/pot.js',
  './ui/games/proproom.js',
  './ui/games/pursuit.js',
  './ui/games/rescue.js',
  './ui/games/rescueart.js',
  './ui/games/showkit.js',
  './ui/games/teamkit.js',
  './ui/games/tour.js',
  './ui/games/tournament.js',
  './ui/games/tower.js',
  './ui/help.css',
  './ui/help.js',
  './ui/home.css',
  './ui/homebg.js',
  './ui/input.js',
  './ui/level.css',
  './ui/live.js',
  './ui/main.js',
  './ui/render.js',
  './ui/screens.js',
  './ui/sheets.css',
  './ui/shop.css',
  './ui/shop.js',
  './ui/stage.js',
  './ui/style.css',
  './ui/theater.js',
  './ui/watch.js',
  './vendor/pixi-LICENSE.txt',
  './vendor/pixi.min.js',
];
// FILES-END

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      // cache: 'reload' = always from the server, never the browser's own
      // short-term copy (GitHub Pages lets it keep one for 10 minutes, so two
      // updates close together could install a mix of old and new files).
      .then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(
        names.filter((name) => name !== CACHE && name !== THEATERS).map((name) => caches.delete(name))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  if (new URL(request.url).origin !== self.location.origin) return;

  if (/\/art\/(theaters|cards)\//.test(new URL(request.url).pathname)) {
    event.respondWith(
      caches.open(THEATERS).then((cache) => cache.match(request).then((cached) => cached || fetch(request).then((answer) => {
        if (answer.ok) event.waitUntil(cache.put(request, answer.clone()));
        return answer;
      })))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).catch((error) => {
        // Offline and not in the cache: a page load still gets the game.
        if (request.mode === 'navigate') {
          return caches.match('./index.html').then((page) => page || Promise.reject(error));
        }
        throw error;
      });
    })
  );
});
