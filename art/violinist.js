// Made by tools/art/pack_violinists.py. For each violinist: how tall (standing) the
// picture is, and each mood: at = [x, y, w, h] in art/violinist-<who>.webp,
// floor = the point between the feet, inside that picture.
export const VIOLINISTS = {
  ruby: { tall: 463, moods: {
    calm: { at: [1190, 0, 284, 463], floor: [115.1, 463] },
    worried: { at: [896, 0, 291, 470], floor: [115.1, 470] },
    scared: { at: [0, 641, 242, 462], floor: [115.1, 462] },
    happy: { at: [0, 0, 280, 638], floor: [139.4, 638] },
    soggy: { at: [245, 641, 285, 462], floor: [115.1, 462] },
    soot: { at: [593, 0, 300, 477], floor: [131.0, 477] },
    dizzy: { at: [283, 0, 307, 483], floor: [141.5, 483] },
  } },
  cricket: { tall: 463, moods: {
    calm: { at: [437, 715, 436, 463], floor: [140.7, 463] },
    worried: { at: [855, 0, 436, 464], floor: [140.3, 464] },
    scared: { at: [0, 1182, 405, 462], floor: [187.3, 462] },
    happy: { at: [0, 0, 402, 712], floor: [223.4, 712] },
    soggy: { at: [0, 715, 434, 464], floor: [140.3, 464] },
    soot: { at: [405, 0, 447, 479], floor: [148.3, 479] },
    dizzy: { at: [876, 715, 484, 463], floor: [223.0, 463] },
  } },
  cat: { tall: 463, moods: {
    calm: { at: [1146, 0, 358, 463], floor: [166.5, 463] },
    worried: { at: [372, 646, 358, 460], floor: [167.4, 460] },
    scared: { at: [733, 646, 289, 452], floor: [160.6, 452] },
    happy: { at: [0, 0, 377, 643], floor: [211.9, 643] },
    soggy: { at: [0, 646, 369, 461], floor: [173.2, 461] },
    soot: { at: [752, 0, 391, 467], floor: [209.0, 467] },
    dizzy: { at: [380, 0, 369, 479], floor: [199.3, 479] },
  } },
};
// [x, y, w, h] of each picture in art/violinist-props.webp.
export const PROPS = {
};
