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

# Matched colors, so no gem shouts over the others (the first blue did). In
# OKLCH, a color wheel built on how eyes see: every gem's lightness is
# kept in a narrow band and its strength near the others'. Yellow has to stay
# lighter (dark yellow is brown), red a bit deeper (light red is pink). (lightness, strength, hue) per column.
TONE = [(.85, .17, 93), (.615, .225, 25), (.665, .17, 251), (.71, .205, 143), (.645, .19, 304)]
M1 = np.array([[.4122214708, .5363325363, .0514459929], [.2119034982, .6806995451, .1073969566], [.0883024619, .2817188376, .6299787005]])
M2 = np.array([[.2104542553, .7936177850, -.0040720468], [1.9779984951, -2.4285922050, .4505937099], [.0259040371, .7827717662, -.8086757660]])


def to_rgb(L, C, h):
    return (np.stack([L, C * np.cos(h), C * np.sin(h)], -1) @ np.linalg.inv(M2).T) ** 3 @ np.linalg.inv(M1).T


def balance(g, tone):
    a = np.asarray(g).astype(float) / 255
    c = a[..., :3]
    lin = np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
    lab = np.cbrt(lin @ M1.T) @ M2.T
    L, C, h = lab[..., 0], np.hypot(lab[..., 1], lab[..., 2]), np.arctan2(lab[..., 2], lab[..., 1])
    m = a[..., 3] > .9
    h0 = np.arctan2(np.median(lab[..., 2][m]), np.median(lab[..., 1][m]))
    off = np.angle(np.exp(1j * (h - h0)))
    # only the gem's own color moves; set E's gold rim stays gold
    w = np.clip((np.radians(55) - np.abs(off)) / np.radians(20), 0, 1)
    own = m & (w > .5)
    Lt, Ct, ht = tone
    Lm, Cm = L[own].mean(), C[own].mean()
    # white glints stay white and dark edges stay dark
    L2 = np.where(L < Lm, L * Lt / Lm, 1 - (1 - L) * (1 - Lt) / (1 - Lm))
    L2, C2 = L + (L2 - L) * w, C * (1 + (Ct / Cm - 1) * w)
    h2 = h + np.angle(np.exp(1j * (np.radians(ht) - h0))) * w
    # colors a screen cannot show: lose strength, not lightness or hue
    lo, hi = np.zeros_like(C2), np.ones_like(C2)
    for _ in range(12):
        mid = (lo + hi) / 2
        t = to_rgb(L2, C2 * mid, h2)
        ok = ((t > -.002) & (t < 1.002)).all(-1)
        lo, hi = np.where(ok, mid, lo), np.where(ok, hi, mid)
    t = np.clip(to_rgb(L2, C2 * lo, h2), 0, 1)
    out = np.where(t <= .0031308, t * 12.92, 1.055 * t ** (1 / 2.4) - .055)
    return Image.fromarray((np.dstack([out, a[..., 3]]) * 255).round().astype('uint8'), 'RGBA')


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
        g = balance(g.resize((round(g.width * s), round(g.height * s)), Image.LANCZOS), TONE[col])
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
