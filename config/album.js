// PLAYBILL: the card album. Nine plays (sets), nine cards each. When every
// card is in, the grand prize is paid and the next collection opens at once
// (config/collections.js). One not finished ends with the month.
import { MORE_COLLECTIONS } from './collections.js';

export const ALBUM = {
  firstTitle: 'Opening Night', // the name of the collection below (`sets`)
  title: 'Playbill',
  // A collection opened with fewer days than this left in the month runs to
  // the end of the next month instead.
  minDays: 20,

  // How many cards a pack holds: between these two numbers.
  packSize: [3, 6],
  // A GOLD pack (from the big wins: a grand prize, first place, a finished
  // streak) holds more cards, better ones, and always one gold card.
  goldPackSize: [6, 8],
  // How likely each star rating is when a card is drawn. Bigger = more
  // often. (60 : 25 : 10 : 4 : 1 means a 5-star card is about 1 draw in 100.)
  starWeights: { 1: 60, 2: 25, 3: 10, 4: 4, 5: 1 },
  goldStarWeights: { 1: 20, 2: 30, 3: 28, 4: 16, 5: 6 },
  // In a pack, a card you do not have yet is this many times as likely as
  // one you have (so the album fills, and the last cards do not stall).
  newCardBoost: 4,
  // The same for the gold card in a gold pack: nearly always one you lack.
  newGoldBoost: 40,
  // NO DRY SPELLS (v52): after this many packs in a row with no new card,
  // the next pack always holds one card you are missing (while any ordinary
  // card is missing). 1 = never two packs in a row without a new card.
  dryPacks: 1,
  // GOLD CARDS: the last card of every set has a gold frame. Gold packs always
  // hold one; (v53) an ordinary pack holds one this share of the time
  // (0.15 = about 1 pack in 7). They cannot be asked for or given away.
  goldInPack: 0.15,
  // CARD POINTS (v53): every extra copy you draw adds its stars x this to your
  // card points. At sureCost points you can open a SURE PACK, whose last card
  // is always one you are missing (a gold card once every other card is in).
  pointsPerStar: 1,
  sureCost: 500,
  goldCard: 8,
  // ASKING FOR A CARD: once every this many hours, you may ask your company
  // for one card you are missing. A castmate sends it this many minutes
  // later (between the two), almost always.
  requestHours: 24,
  requestMinutes: [10, 150],
  requestChance: 0.95,
  // Paid once when all nine cards of a set are owned. Finishing a set also
  // gives you that play's FRAME for your icon (kept for good; pick it in
  // Company).
  setReward: { coins: 1000, boosters: { spot: 1, show: 1 } },

  // Paid once when all 81 cards are owned.
  grandPrize: { coins: 20000, boosters: { prism: 3, drill: 3 }, boost: { powers: ['prism', 'show', 'spot-h'], minutes: 120 } },

  // The stars of the nine cards in each set, in order. Early sets are easy
  // to finish; the last ones hold the rare cards.
  sets: [
    {
      name: 'The Lighthouse Keeper\'s Daughter',
      stars: [1, 1, 1, 1, 1, 2, 2, 2, 3],
      cards: ['The Lamp Room', 'Storm Bell', 'Oilskin Coat', 'Spiral Stair', 'Gull on the Rail', 'The Logbook', 'Rowboat at Dawn', 'The Letter in the Bottle', 'First Light'],
    },
    {
      name: 'A Fiddle for the Mayor',
      stars: [1, 1, 1, 1, 2, 2, 2, 3, 3],
      cards: ['Town Square', 'The Borrowed Fiddle', 'Ribbon Cutting', 'Brass Band', 'The Mayor\'s Sash', 'Dancing Shoes', 'Lost Sheet Music', 'The Midnight Reel', 'Key to the City'],
    },
    {
      name: 'Tea at the End of the Line',
      stars: [1, 1, 1, 2, 2, 2, 3, 3, 4],
      cards: ['Station Clock', 'Chipped Teapot', 'The Last Timetable', 'Porter\'s Cap', 'Window Seat', 'The Missed Train', 'Steam on the Platform', 'Two Tickets', 'The Stationmaster\'s Toast'],
    },
    {
      name: 'The Clockmaker\'s Apprentice',
      stars: [1, 1, 1, 2, 2, 3, 3, 4, 4],
      cards: ['Workbench', 'Loupe and Tweezers', 'Mainspring', 'The Cuckoo Door', 'Brass Gears', 'Pendulum', 'The Stopped Hour', 'Moonphase Dial', 'The Masterpiece'],
    },
    {
      name: 'Moon Over the Orchard',
      stars: [1, 1, 2, 2, 2, 3, 3, 4, 4],
      cards: ['Picking Ladder', 'Bushel Basket', 'Cider Press', 'Paper Moon', 'The Scarecrow\'s Waltz', 'Harvest Supper', 'Lantern in the Branches', 'The Proposal', 'First Frost'],
    },
    {
      name: 'The Understudy Goes On',
      stars: [1, 1, 2, 2, 3, 3, 3, 4, 5],
      cards: ['Half-Hour Call', 'Borrowed Costume', 'The Prompt Corner', 'Greasepaint', 'Stage Fright', 'The Missed Cue', 'Flowers at the Stage Door', 'Standing Ovation', 'Name in Lights'],
    },
    {
      name: 'Seven Hats for Señora Luz',
      stars: [1, 2, 2, 2, 3, 3, 4, 4, 5],
      cards: ['The Hat Shop', 'Straw Boater', 'Feathered Cloche', 'Hatpin', 'The Wedding Veil', 'Top Hat Trick', 'The Sunday Parade', 'Wind on the Bridge', 'The Seventh Hat'],
    },
    {
      name: 'The Paper Lantern Opera',
      stars: [1, 2, 2, 3, 3, 3, 4, 4, 5],
      cards: ['Overture', 'Rice-Paper Screen', 'The River Boat', 'Shadow Puppets', 'Aria at Dusk', 'The Fan Dance', 'A Thousand Lanterns', 'The Painted Bridge', 'Finale by Firelight'],
    },
    {
      name: 'Curtain at Midnight',
      stars: [2, 2, 3, 3, 3, 4, 4, 5, 5],
      cards: ['Empty House', 'The Ghost Light', 'Velvet Rope', 'Trap Door', 'The Phantom Usher', 'Masquerade', 'The Chandelier', 'The Last Bow', 'Final Curtain'],
    },
  ],
};

// Every collection in turn: [{ title, sets }], stars filled in from the first.
export const COLLECTIONS = [
  { title: ALBUM.firstTitle, sets: ALBUM.sets },
  ...MORE_COLLECTIONS.map((c) => ({ title: c.title, sets: c.sets.map((s, i) => ({ stars: ALBUM.sets[i].stars, ...s })) })),
];
