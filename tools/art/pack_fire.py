# The burning curtain of Save the Violinist: art/rescue-fire.webp and .js.
#   python tools/art/pack_fire.py <E1> <E1b> <E2> <E2b> <E3> <E3b>
# Each input is art/rescue-stage.webp repainted with the curtain on fire
# (1248 x 832); two paintings (a, b) of each of three stages. Only the part
# that differs from the plain stage is kept, with soft edges. Beside each is
# its flames alone (no cloth), which ui/games/rescueart.js wobbles on top.
import os, sys
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as nd

dst = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'art')
base = np.asarray(Image.open(os.path.join(dst, 'rescue-stage.webp')).convert('RGB')).astype(float)
SCALE = 0.75   # stored size; plenty for a phone
parts = []
for path in sys.argv[1:7]:
    a = np.asarray(Image.open(path).convert('RGB')).astype(float)
    assert a.shape == base.shape, (path, a.shape)
    d = nd.gaussian_filter(np.abs(a - base).max(2), 3)
    m = nd.binary_dilation(d > 14, iterations=5)
    lab, n = nd.label(m)
    size = nd.sum(m, lab, range(1, n + 1))
    m = np.isin(lab, [i + 1 for i in range(n) if size[i] > 900])   # drop specks
    al = np.clip(nd.gaussian_filter(m.astype(float), 5) * 1.6 - .3, 0, 1)
    ys, xs = np.where(al > .02)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    # flames: bright and orange, and brighter than the stage was there
    hot = np.clip((a[..., 0] - 170) / 60, 0, 1) * np.clip((a[..., 0] - a[..., 2] - 80) / 60, 0, 1) * np.clip((a.sum(2) - base.sum(2) - 60) / 120, 0, 1)
    hot = np.clip(nd.gaussian_filter(hot, 1.2), 0, 1) * al
    for alpha in (al, hot):
        im = Image.fromarray(np.dstack([a, alpha * 255]).round().astype('uint8'), 'RGBA').crop((x0, y0, x1, y1))
        parts.append((im.resize((round(im.width * SCALE), round(im.height * SCALE)), Image.LANCZOS), [int(x0), int(y0), int(x1 - x0), int(y1 - y0)]))
W = max(parts[i][0].width + parts[i + 1][0].width + 2 for i in range(0, 12, 2))
H = sum(parts[i][0].height + 2 for i in range(0, 12, 2))
sheet, out, y = Image.new('RGBA', (W, H)), [], 0
for i in range(0, 12, 2):
    (im, box), (hot, _) = parts[i], parts[i + 1]
    sheet.paste(im, (0, y)); sheet.paste(hot, (im.width + 2, y))
    out.append({'at': [0, y, im.width, im.height], 'hot': [im.width + 2, y], 'on': box})
    y += im.height + 2
sheet.save(os.path.join(dst, 'rescue-fire.webp'), quality=84, method=6)
with open(os.path.join(dst, 'rescue-fire.js'), 'w', newline='\n') as f:
    f.write('// Made by tools/art/pack_fire.py. Three stages of the curtain burning, two\n// paintings of each. at = [x, y, w, h] in rescue-fire.webp, hot = where its\n// flames alone start, on = the place on the stage picture (1248 x 832).\nexport const FIRE_STAGES = [\n')
    for s in range(3):
        f.write('  [' + ',\n   '.join(str(o).replace("'", '') for o in out[s * 2:s * 2 + 2]) + '],\n')
    f.write('];\n')
print(sheet.size, os.path.getsize(os.path.join(dst, 'rescue-fire.webp')) // 1024, 'KB', [o['on'] for o in out])
