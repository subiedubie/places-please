# The gem sets you can switch between while playing (art/gemsets.webp and
# art/gemsets.js).   python tools/art/pack_gemsets.py <folder with g2_A..g2_E pictures>
# Each source picture is one row of five gems on white, in the order of
# config/theme.js `pieces`. Needs Pillow, numpy and scipy.
import glob, os, sys
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as nd

CELL, FIT = 148, 126   # pixels per board cell; the box each gem fills
SETS = 'ABCDE'
src = sys.argv[1]
dst = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'art')


def cut_row(path):
    im = Image.open(path).convert('RGB')
    im = im.resize((im.width * 2, im.height * 2), Image.LANCZOS)
    a = np.asarray(im).astype(float)
    near = (255 - a).max(2) < 20
    lab, _ = nd.label(near)
    edge = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
    fg = nd.binary_opening(~np.isin(lab, edge[edge > 0]), iterations=3)
    lab, n = nd.label(fg)
    size = nd.sum(fg, lab, range(1, n + 1))
    box = nd.find_objects(lab)
    keep = sorted((i for i in range(n) if size[i] > .1 * size.max()), key=lambda i: box[i][1].start)
    assert len(keep) == 5, (path, len(keep))
    out = []
    for i in keep:
        m = nd.binary_erosion(nd.binary_fill_holes(lab == i + 1), iterations=3)
        g = im.convert('RGBA')
        g.putalpha(Image.fromarray((m * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(1.2)))
        out.append(g.crop(g.getchannel('A').getbbox()))
    return out


sheet = Image.new('RGBA', (5 * CELL, len(SETS) * CELL))
for row, k in enumerate(SETS):
    for col, g in enumerate(cut_row(sorted(glob.glob(os.path.join(src, f'g2_{k}_*.png')))[-1])):
        s = min(FIT / g.width, FIT / g.height)
        g = g.resize((round(g.width * s), round(g.height * s)), Image.LANCZOS)
        cell = Image.new('RGBA', (CELL, CELL))
        at = ((CELL - g.width) // 2, (CELL - g.height) // 2 - 2)
        sh = Image.new('RGBA', (CELL, CELL))
        sh.paste((60, 30, 40, 80), (at[0], at[1] + 5), g.getchannel('A').point(lambda v: v * 80 // 255))
        cell.alpha_composite(sh.filter(ImageFilter.GaussianBlur(3)))
        cell.alpha_composite(g, at)
        sheet.paste(cell, (col * CELL, row * CELL))
sheet.save(os.path.join(dst, 'gemsets.webp'), quality=92, method=6)
with open(os.path.join(dst, 'gemsets.js'), 'w', newline='\n') as f:
    f.write('// Made by tools/art/pack_gemsets.py. One row per set in gemsets.webp, one\n// column per gem (config/theme.js `pieces` order), each `cell` pixels square.\n')
    f.write(f"export const GEM_SETS = {{ names: {list(SETS)}, cell: {CELL} }};\n")
print(os.path.getsize(os.path.join(dst, 'gemsets.webp')) // 1024, 'KB')
