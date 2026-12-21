// THE NEXT PLAYBILL COLLECTIONS. The first one is ALBUM.sets in
// config/album.js. When every card of a collection is in, its grand prize is
// paid and the next one here opens at once; after the last, the first comes
// round again. Each is nine plays of nine cards; the last card of a play is
// its gold card. `icon` and `c` (two colours) are the look of its cards.
// How many stars each card has is the same as in the first collection.

export const MORE_COLLECTIONS = [
  {
    title: 'The Summer Tour',
    sets: [
      { name: 'The Baker\'s Balcony', icon: '🥐', c: ['#e8a24a', '#8a4a10'], cards: ['Flour Dust', 'Rolling Pin', 'The Early Oven', 'Butter Knife', 'Checkered Apron', 'The Burnt Batch', 'Sugar Window', 'A Note in the Bread', 'The Golden Loaf'] },
      { name: 'Postcards from the Pier', icon: '🎡', c: ['#40b8c8', '#0a4a6a'], cards: ['Striped Deckchair', 'Salt Taffy', 'Ring Toss', 'The Tin Bucket', 'Plaster Mermaid', 'Penny Arcade', 'The Lost Balloon', 'Ferris Wheel at Dusk', 'Wish You Were Here'] },
      { name: 'The Beekeeper Waltz', icon: '🐝', c: ['#f0b820', '#8a5200'], cards: ['Smoke Can', 'Clover Field', 'The Netted Hat', 'Honey Spoon', 'Wax Candle', 'The Swarm', 'Dance of the Drones', 'The Empty Hive', 'Queen of the Meadow'] },
      { name: 'Two Umbrellas', icon: '☔', c: ['#5a88d8', '#1a2a6a'], cards: ['Puddle Jump', 'The Bus Shelter', 'Yellow Boots', 'The Wrong Umbrella', 'Wet Newspaper', 'Café Window', 'Thunder at Noon', 'The Shared Handle', 'Rainbow over Main Street'] },
      { name: 'The Tailor of Thimble Lane', icon: '🧵', c: ['#c85a9a', '#5a1048'], cards: ['Pincushion', 'Measuring Tape', 'Chalk Line', 'The Button Jar', 'Silver Thimble', 'The Half-Made Coat', 'Midnight Stitches', 'The Royal Order', 'A Perfect Fit'] },
      { name: 'Captain of the Bathtub', icon: '🛁', c: ['#50c0e8', '#0a5a8a'], cards: ['Rubber Duck', 'Paper Hat', 'The Sponge Raft', 'Soap Island', 'Towel Sail', 'The Great Plug', 'Bubble Storm', 'Treasure Under the Suds', 'Land Ahoy'] },
      { name: 'The Cactus Serenade', icon: '🌵', c: ['#58b060', '#0e4a28'], cards: ['Dusty Road', 'Tin Guitar', 'The Water Jug', 'Coyote Chorus', 'Red Bandana', 'The Dry Well', 'Moonlit Mesa', 'The Desert Bloom', 'Song at Sunrise'] },
      { name: 'Grandmother\'s Dragon', icon: '🐉', c: ['#40a878', '#0a3a4a'], cards: ['The Teacup Hoard', 'Knitted Scales', 'Smoke Rings', 'The Locked Pantry', 'A Spark at Supper', 'Wings in the Attic', 'The Village Meeting', 'Flight over the Chimneys', 'Dragon by the Fire'] },
      { name: 'The Last Firefly', icon: '✨', c: ['#7a5ad0', '#1a0a4a'], cards: ['Glass Jar', 'Tall Grass', 'The Porch Swing', 'Cricket Quartet', 'The Dark Wood', 'A Borrowed Light', 'The Hollow Tree', 'Ten Thousand Sparks', 'Morning Star'] },
    ],
  },
  {
    title: 'The Winter Season',
    sets: [
      { name: 'The Snow Globe Maker', icon: '❄️', c: ['#70b8e8', '#1a4a8a'], cards: ['Glass Dome', 'Pinch of Snow', 'The Tiny Village', 'Glue Pot', 'Brass Base', 'The First Shake', 'A Crack in the Sky', 'The Face Inside', 'The World in Hand'] },
      { name: 'Soup for Strangers', icon: '🍲', c: ['#e07838', '#7a2408'], cards: ['Copper Pot', 'Bay Leaf', 'The Long Table', 'Mismatched Bowls', 'Knock at the Door', 'The Secret Pinch', 'Second Helpings', 'The Quiet Guest', 'Room for One More'] },
      { name: 'The Ice Skater\'s Secret', icon: '⛸️', c: ['#68c8d0', '#10485a'], cards: ['Frozen Pond', 'Laced Boots', 'Wool Mittens', 'The Figure Eight', 'Cocoa Stand', 'Thin Ice', 'The Night Practice', 'The Triple Turn', 'Silver Blades'] },
      { name: 'Mister Fox Sends Regrets', icon: '🦊', c: ['#e8703a', '#6a1e08'], cards: ['The Invitation', 'Velvet Waistcoat', 'The Empty Chair', 'Ink and Quill', 'Footprints in Snow', 'The Clever Excuse', 'The Henhouse Ball', 'Unmasked', 'An Honest Bow'] },
      { name: 'The Piano on the Hill', icon: '🎹', c: ['#606880', '#181c30'], cards: ['Muddy Wheels', 'Six Strong Movers', 'The Loose Key', 'Candlestick', 'Sheet Music in the Wind', 'The Tuning Fork', 'The Steep Bend', 'Storm Sonata', 'Concert at the Top'] },
      { name: 'Marbles', icon: '🔮', c: ['#a860d8', '#3a1068'], cards: ['Chalk Circle', 'The Cat\'s Eye', 'Leather Pouch', 'Scraped Knees', 'The Big Shooter', 'Best of Three', 'The Schoolyard Wager', 'The One That Rolled Away', 'The Winning Shot'] },
      { name: 'The Owl Who Kept Time', icon: '🦉', c: ['#a88050', '#40280e'], cards: ['Bell Tower', 'Feather and Gear', 'Midnight Round', 'The Sleeping Town', 'The Rusted Chime', 'A Minute Missing', 'The Mouse Below', 'Thirteen O\'Clock', 'The Dawn Bell'] },
      { name: 'A Kite for Winter', icon: '🪁', c: ['#e05070', '#6a1030'], cards: ['Bamboo Sticks', 'Ball of String', 'Red Tissue Paper', 'The Bare Tree', 'North Wind', 'The Broken Tail', 'Over the Rooftops', 'The Long Letting Go', 'Above the Clouds'] },
      { name: 'Encore for the Doorman', icon: '🗝️', c: ['#d0a030', '#503800'], cards: ['Polished Buttons', 'The Umbrella Stand', 'Thirty Years of Coats', 'The Side Entrance', 'Names on the List', 'The Empty Dressing Room', 'One Night Off', 'Pushed Onstage', 'The House Rises'] },
    ],
  },
];
