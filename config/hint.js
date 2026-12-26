// THE IDLE HINT (v94): when the player has not touched the board for a while,
// two gems that make a match lean toward each other.
// Change the numbers here; nothing else needs to be touched.
export const HINT = {
  on: true,       // false: never show a hint
  afterMs: 5000,  // how long the board must be left alone before the first hint
  againMs: 3500,  // the pause before the same hint shows again
  showMs: 1100,   // how long one hint lasts
  lean: 0.16,     // how far the two gems lean toward each other (in cells)
};
