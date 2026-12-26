// Made by tools/art/pack_encore.py. Scene -> piece -> [x, y, w, h] in
// art/encore-<scene>.webp, where it starts in its painted picture (1000 x 1200;
// the rose and the petal 512 x 512), and how many of its pixels were kept.
export const ENCORE = {
  spotlight: {
    'chest-open': [0, 0, 670, 842, 37, 17, 0.72],
    'chest-closed': [673, 0, 630, 552, 70, 422, 0.72],
    'kitten-polish-work': [0, 845, 388, 482, 39, 225, 0.5],
    'kitten-polish-cheer': [391, 845, 424, 477, 11, 235, 0.5],
    'kitten-lamp-work': [818, 845, 393, 458, 203, 272, 0.5],
    'kitten-lamp-cheer': [0, 1330, 409, 454, 139, 282, 0.5],
  },
  roses: {
    'bunny-cheer': [0, 0, 472, 777, 125, 11, 0.66],
    'fox-work': [475, 0, 566, 777, 24, 12, 0.66],
    'bunny-work': [0, 780, 539, 772, 99, 18, 0.66],
    'fox-cheer': [542, 780, 571, 720, 20, 98, 0.66],
    'chest-open': [0, 1555, 577, 697, 13, 26, 0.6],
    'chest-closed': [580, 1555, 572, 493, 22, 365, 0.6],
    'rose': [1155, 1555, 91, 123, 74, 10, 0.25],
    'petal': [1249, 1555, 79, 45, 10, 114, 0.16],
  },
  royal: {
    'chest-open': [0, 0, 523, 725, 85, 18, 0.62],
    'lion-work': [526, 0, 450, 637, 92, 52, 0.56],
    'lion-cheer': [0, 728, 532, 631, 11, 61, 0.56],
    'whitecat-work': [535, 728, 364, 510, 180, 279, 0.56],
    'whitecat-cheer': [902, 728, 479, 508, 133, 282, 0.56],
    'chest-closed': [0, 1362, 526, 494, 84, 390, 0.62],
  },
};
