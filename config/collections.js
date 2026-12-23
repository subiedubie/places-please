// THE NEXT PLAYBILL COLLECTIONS. The first one is ALBUM.sets in
// config/album.js. When every card of a collection is in, its grand prize is
// paid and the next one here opens at once; after the last, the first comes
// round again. Each is nine sets of nine cards; the last card of a set is
// its gold card. `art` is its picture (art/cards/<art>.webp).
// How many stars each card has is the same as in the first collection.

export const MORE_COLLECTIONS = [
  {
    title: 'The Summer Tour',
    painted: true, // the nine painted sets of config/album.js
    swap: {        // ... but with these in place of the ones there
      2: { name: 'The Beekeeper Waltz', art: 'bees', icon: '🐝', c: ['#f0b428', '#7a4a08'], cards: ['Pollen Picker', 'Clover Lunch', 'Lavender Flight', 'Front Door', 'Honey Makers', 'Honeycomb Bedtime', 'The Waggle Dance', 'Baby Bees', 'The Queen Bee'] },
    },
  },
  {
    title: 'The Winter Season',
    painted: true, // place 2 stays Botanical Flowers, from config/album.js
    swap: {
      0: { name: 'Cats', art: 'cats', icon: '🐈', c: ['#e8a050', '#6a3010'], cards: ['Orange Tabby', 'Cream Longhair', 'Maine Coon', 'Black Cat', 'Calico', 'Ragdoll', 'Scottish Fold', 'Tuxedo', 'Bengal'] },
      1: { name: 'National Parks', art: 'parks', icon: '🏞️', c: ['#d08048', '#5a2810'], cards: ['Yosemite', 'Grand Canyon', 'Zion', 'Arches', 'Everglades', 'Acadia', 'Joshua Tree Park', 'Glacier', 'Yellowstone'] },
      3: { name: 'Trees', art: 'trees', icon: '🌳', c: ['#68a858', '#1a4a20'], cards: ['Coast Redwood', 'Cherry Tree', 'Weeping Willow', 'Joshua Tree', 'Baobab', 'Coconut Palm', 'Banyan', 'Sugar Maple', 'Dragon Blood Tree'] },
      4: { name: 'Planets', art: 'planets', icon: '🪐', c: ['#5a78c8', '#101840'], cards: ['Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'The Sun'] },
      5: { name: 'Insects', art: 'insects', icon: '🦋', c: ['#e09030', '#5a3008'], cards: ['Monarch', 'Ladybug', 'Honeybee', 'Dragonfly', 'Luna Moth', 'Stag Beetle', 'Praying Mantis', 'Grasshopper', 'Jewel Beetle'] },
      6: { name: 'Robots', art: 'robots', icon: '🤖', c: ['#58a0b0', '#103a48'], cards: ['Teapot Robot', 'Garden Robot', 'Librarian Robot', 'Baker Robot', 'Dance Robot', 'Puppy Robot', 'Diver Robot', 'Star Robot', 'The Golden Maestro'] },
      7: { name: 'Leaves', art: 'leaves', icon: '🍁', c: ['#d06038', '#5a1a08'], cards: ['Maple Leaf', 'Oak Leaf', 'Monstera', 'Fern', 'Aspen Leaf', 'Sweetgum Leaf', 'Lotus Leaf', 'Holly', 'Ginkgo Leaf'] },
      8: { name: 'Hindu Gods', art: 'hindu', icon: '🪷', c: ['#d8a040', '#5a2a08'], cards: ['Lakshmi', 'Saraswati', 'Krishna', 'Shiva', 'Vishnu', 'Hanuman', 'Durga', 'Rama and Sita', 'Ganesha'] },
    },
  },
];
