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

  // `art` is the set's painted picture, art/cards/<art>.webp (made by
  // tools/art/pack_cards.py), its cards in the same order as `cards`; a set
  // without one is drawn with its `icon`. `c` is its two colours.
  // The stars of the nine cards in each set, in order. Early sets are easy
  // to finish; the last ones hold the rare cards.
  sets: [
    {
      name: 'Birds', art: 'birds', icon: '🦚', c: ['#3aa0a8', '#0a4a5a'],
      stars: [1, 1, 1, 1, 1, 2, 2, 2, 3],
      cards: ['Cardinal', 'Blue Jay', 'Hummingbird', 'Snowy Owl', 'Flamingo', 'Toucan', 'Puffin', 'Kingfisher', 'Peacock'],
    },
    {
      name: 'Flowers', art: 'flowers', icon: '🌻', c: ['#f0b030', '#8a4a08'],
      stars: [1, 1, 1, 1, 2, 2, 2, 3, 3],
      cards: ['Sunflower', 'Tulip', 'Lotus', 'Hibiscus', 'Orchid', 'Daffodil', 'Lavender', 'Dahlia', 'Peony'],
    },
    {
      name: 'Botanical Flowers', art: 'botanical', icon: '🌿', c: ['#7ab070', '#1e5a38'],
      stars: [1, 1, 1, 2, 2, 2, 3, 3, 4],
      cards: ['California Poppy', 'Foxglove', 'Bearded Iris', 'Southern Magnolia', 'Bleeding Heart', 'Cornflower', 'Passionflower', 'Chrysanthemum', 'Bird of Paradise'],
    },
    {
      name: 'English Garden Roses', art: 'roses', icon: '🌹', c: ['#e8708a', '#8a1038'],
      stars: [1, 1, 1, 2, 2, 3, 3, 4, 4],
      cards: ['Apricot Rose', 'Blush Rose', 'Crimson Rose', 'Butter Yellow Rose', 'White Rose', 'Coral Rose', 'Lilac Rose', 'Climbing Roses', 'The Rose Bouquet'],
    },
    {
      name: 'Dogs', art: 'dogs', icon: '🐕', c: ['#c88a4a', '#5a2e10'],
      stars: [1, 1, 2, 2, 2, 3, 3, 4, 4],
      cards: ['Weimaraner', 'Goldendoodle', 'Doberman', 'German Shepherd', 'Irish Setter', 'Bernese', 'Golden Retriever', 'Husky', 'Vizsla'],
    },
    {
      name: 'Monuments of the World', art: 'world', icon: '🗼', c: ['#5aa0d0', '#1a3a6a'],
      stars: [1, 1, 2, 2, 3, 3, 3, 4, 5],
      cards: ['Eiffel Tower', 'Pyramids', 'Great Wall', 'Angkor Wat', 'Machu Picchu', 'Colosseum', 'Big Ben', 'Himeji Castle', 'Taj Mahal'],
    },
    {
      name: 'Wild Animals', art: 'wild', icon: '🐯', c: ['#e8903a', '#7a3408'],
      stars: [1, 2, 2, 2, 3, 3, 4, 4, 5],
      cards: ['Red Panda', 'Elephant', 'Lion', 'Giraffe', 'Polar Bear', 'Koala', 'Sea Otter', 'Orca', 'Tiger'],
    },
    {
      name: 'Philosophers', art: 'philosophers', icon: '📜', c: ['#b89a70', '#4a3420'],
      stars: [1, 2, 2, 3, 3, 3, 4, 4, 5],
      cards: ['Confucius', 'Laozi', 'Hypatia', 'Ibn Sina', 'Immanuel Kant', 'Mary Wollstonecraft', 'Friedrich Nietzsche', 'W. E. B. Du Bois', 'Socrates'],
    },
    {
      name: 'Greek & Roman Gods', art: 'greek', icon: '⚡', c: ['#e0b040', '#6a4408'],
      stars: [2, 2, 3, 3, 3, 4, 4, 5, 5],
      cards: ['Athena (Minerva)', 'Poseidon (Neptune)', 'Aphrodite (Venus)', 'Apollo', 'Artemis (Diana)', 'Hermes (Mercury)', 'Hades (Pluto)', 'Demeter (Ceres)', 'Zeus (Jupiter)'],
    },
  ],
};

// Every collection in turn: [{ title, sets }], stars filled in from the first.
// A collection in config/collections.js with `painted: true` shows the nine
// painted sets above under its own title; `swap` puts another set in a
// place (0 is the first). A player keeps the cards they have
// in it: a card belongs to its place (set and number), not to its name.
export const COLLECTIONS = [
  { title: ALBUM.firstTitle, sets: ALBUM.sets },
  ...MORE_COLLECTIONS.map((c) => ({ title: c.title, sets: (c.painted ? ALBUM.sets.map((s, i) => c.swap?.[i] || s) : c.sets).map((s, i) => ({ stars: ALBUM.sets[i].stars, ...s })) })),
];
