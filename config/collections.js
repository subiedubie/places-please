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
  {
    title: 'The Spring Season',
    sets: [
      { name: 'Baby Animals', art: 'babyanimals', icon: '🐣', c: ['#f0b850', '#7a4a10'], cards: ['Fawn', 'Duckling', 'Piglet', 'Fennec Kit', 'Seal Pup', 'Baby Sloth', 'Lamb', 'Baby Elephant', 'Panda Cub'] },
      { name: 'Alice in Wonderland', art: 'wonderland', icon: '🎩', c: ['#e8c040', '#7a1a30'], cards: ['The Rabbit Hole', 'The White Rabbit', 'Drink Me', 'The Caterpillar', 'The Cheshire Cat', 'The Mad Tea Party', 'Painting the Roses', 'The Croquet Game', 'Queen of Hearts'] },
      { name: 'Heirloom Vegetables', art: 'vegetables', icon: '🥕', c: ['#8ab048', '#2a4a10'], cards: ['Rainbow Carrots', 'Purple Cauliflower', 'Artichoke', 'Bitter Melon', 'Watermelon Radish', 'Heirloom Tomato', 'Romanesco', 'Lotus Root', 'The Giant Pumpkin'] },
      { name: 'Lights and Lanterns', art: 'lamps', icon: '💡', c: ['#f0b848', '#1a2a5a'], cards: ['Oil Lamp', 'Paper Lantern', 'Stained Glass Lamp', 'Candlestick', 'Lava Lamp', "Miner's Lamp", 'Street Lamp', 'Ghost Light', 'Crystal Chandelier'] },
      { name: 'Seashells', art: 'shells', icon: '🐚', c: ['#f09a90', '#1a4a6a'], cards: ['Scallop', 'Conch', 'Cowrie', 'Sand Dollar', 'Nautilus', 'Auger', 'Abalone', 'Murex', 'The Pearl Oyster'] },
      { name: "Aesop's Fables", art: 'fables', icon: '🦊', c: ['#e08840', '#4a3a18'], cards: ['Tortoise and Hare', 'Fox and Grapes', 'Lion and Mouse', 'Crow and Pitcher', 'Ant and Grasshopper', 'Town Mouse', 'The Golden Eggs', "Sheep's Clothing", 'Wind and Sun'] },
      { name: 'Boats', art: 'boats', icon: '⛵', c: ['#4aa0b0', '#0a3a50'], cards: ['Canoe', 'Junk', 'Gondola', 'Tugboat', 'Paddle Steamer', 'Dragon Boat', 'Submarine', 'Tall Ship', 'The Ocean Liner'] },
      { name: 'Jobs That Disappeared', art: 'lostjobs', icon: '🕯️', c: ['#c8a060', '#4a3010'], cards: ['The Lamplighter', 'The Ice Cutter', 'The Knocker-Up', 'Switchboard Operator', 'Elevator Operator', 'The Town Crier', 'The Pinsetter', 'Projectionist', 'The Lighthouse Keeper'] },
      { name: 'Breads', art: 'breads', icon: '🥐', c: ['#e0a050', '#6a3a10'], cards: ['Baguette', 'Naan', 'Bagel', 'Cornbread', 'Pita', 'Bao', 'Challah', 'Sourdough', 'The Croissant'] },
    ],
  },
];
