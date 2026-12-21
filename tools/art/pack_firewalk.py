# The painted Fire Walk: art/firewalk-bg.webp, art/firewalk.webp and .js.
#   python tools/art/pack_firewalk.py <walk> <walkers> <stones> <tub>
# walk = the theatre with the coal runway (768 x 1152); the others are
# cut-outs with alpha: five walkers in a row, a grey and a gold stone, a tub.
import os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

dst = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'art')
walk, walkers, stones, tub = sys.argv[1:5]
bg = Image.open(walk).convert('RGB')
bg.save(os.path.join(dst, 'firewalk-bg.webp'), quality=80, method=6)

def cut(path, least=150):
    im = Image.open(path).convert('RGBA')
    a = np.asarray(im)[..., 3]
    lab, n = nd.label(a > 40)
    found = [s for s in nd.find_objects(lab) if s[1].stop - s[1].start > least]
    found.sort(key=lambda s: s[1].start)
    return [im.crop((s[1].start - 2, s[0].start - 2, s[1].stop + 2, s[0].stop + 2)) for s in found]

def fit(im, k): return im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)

items = {}
for name, im in zip(['piggy', 'cat', 'fox', 'owl', 'bunny'], cut(walkers)): items[name] = fit(im, 0.62)
for name, im in zip(['stone', 'gold'], cut(stones)): items[name] = fit(im, 0.66)
items['tub'] = fit(cut(tub)[0], 0.55)
# the side flames alone (half size), to ripple on top of the picture
a = np.asarray(bg).astype(float); h, w = a.shape[:2]
yy, xx = np.mgrid[0:h, 0:w]; fy, fx = yy / h, xx / w
k = np.clip((fy - .195) / (.775 - .195), 0, 1.2)
mid = .33 + (.018 - .33) * k
near = np.minimum(np.abs(fx - mid), np.abs(1 - fx - mid)) < .035 + .06 * k
hot = np.clip((a[..., 0] - 190) / 50, 0, 1) * np.clip((a[..., 0] - a[..., 2] - 25) / 60, 0, 1) * near * (fy > .19) * (fy < .885)
hot = np.clip(nd.gaussian_filter(hot, 1.5), 0, 1)
items['flames'] = Image.fromarray(np.dstack([a, hot * 255]).astype('uint8'), 'RGBA').resize((w // 2, h // 2), Image.LANCZOS)

W, x, y, row, at = 1100, 0, 0, 0, {}
for name, im in sorted(items.items(), key=lambda p: -p[1].height):
    if x + im.width > W: x, y, row = 0, y + row + 2, 0
    at[name] = [x, y, im.width, im.height]; x += im.width + 2; row = max(row, im.height)
sheet = Image.new('RGBA', (W, y + row))
for name, im in items.items(): sheet.paste(im, tuple(at[name][:2]))
sheet.save(os.path.join(dst, 'firewalk.webp'), quality=86, method=6)
with open(os.path.join(dst, 'firewalk.js'), 'w', newline='\n') as f:
    f.write('// Made by tools/art/pack_firewalk.py: [x, y, w, h] of each picture in firewalk.webp.\nexport const WALK_ART = {\n')
    for name in items: f.write(f'  {name}: {at[name]},\n')
    f.write('};\n')
print(sheet.size, [(n, os.path.getsize(os.path.join(dst, n)) // 1024) for n in ('firewalk.webp', 'firewalk-bg.webp')])
