# The painted Bullseye Fair: art/archery-bg.webp (the stage) and
# art/archery.webp + archery.js (the pieces).
#   python tools/art/pack_archery.py <folder with archery_*.png> <plain sign.png>
# A newer picture in <folder>/archery/archery-*.png is used first.
import os
import sys
import numpy as np
from PIL import Image

src, sign = sys.argv[1:3]
dst = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'art')


def find(name):
    new = os.path.join(src, 'archery', f'archery-{name}.png')
    return new if os.path.exists(new) else os.path.join(src, f'archery_{name}.png')


def crop(im):
    im = im.convert('RGBA')
    return im.crop(im.getchannel('A').point(lambda a: 255 if a > 40 else 0).getbbox())


bg = Image.open(find('bg')).convert('RGB')
if bg.width > 1170:
    bg = bg.resize((1170, round(bg.height * 1170 / bg.width)), Image.LANCZOS)
bg.save(os.path.join(dst, 'archery-bg.webp'), quality=82, method=6)

pics = {'sign': (crop(Image.open(sign)), 900)}
target = crop(Image.open(find('target')))
target = target.resize((max(target.size),) * 2, Image.LANCZOS)  # exactly round
pics['target'] = (target, 260)
# the gold bullseye: the same board with its reds turned to amber
a = np.array(target).astype(float)
r, g = a[..., 0], a[..., 1]
red = np.clip((r - g * 1.9) / 90, 0, 1)[..., None]
gold = np.stack([np.clip(r * 1.15 + 45, 0, 255), np.clip(r * .72 + 18, 0, 255), np.clip(r * .08, 0, 255)], -1)
a[..., :3] = a[..., :3] * (1 - red) + gold * red
pics['gold'] = (Image.fromarray(a.astype('uint8')), 300)
for n, big in (('medallion', 260), ('duck', 240), ('chest', 220), ('bow', 560)):
    pics[n] = (crop(Image.open(find(n))), big)
# the balloons: four side by side
im = Image.open(find('balloons')).convert('RGBA')
cols = np.array(im)[..., 3].max(0) > 40
edges = np.flatnonzero(np.diff(np.concatenate([[0], cols.astype(int), [0]])))
runs = [(s, e) for s, e in zip(edges[::2], edges[1::2]) if e - s > 40]
assert len(runs) == 4, runs
for n, (s, e) in zip(('red', 'yellow', 'green', 'purple'), runs):
    pics[n] = (crop(im.crop((s, 0, e, im.height))), 200)
# the arrow: a shorter, thicker shaft than the painting's
w = crop(Image.open(find('arrow')))
k = w.width / 1000
left, right = w.crop((0, 0, round(360 * k), w.height)), w.crop((round(690 * k), 0, w.width, w.height))
n = Image.new('RGBA', (left.width + right.width, w.height))
n.paste(left, (0, 0))
n.paste(right, (left.width, 0))
pics['arrow'] = (n, 360)

out = {}
for n, (im, big) in pics.items():
    q = big / max(im.size)
    out[n] = im.resize((round(im.width * q), round(im.height * q)), Image.LANCZOS) if q < 1 else im
W, x, y, row, at = 1200, 0, 0, 0, {}
for n in sorted(out, key=lambda n: -out[n].height):
    p = out[n]
    if x + p.width > W:
        x, y, row = 0, y + row + 2, 0
    at[n] = (x, y)
    x += p.width + 2
    row = max(row, p.height)
sheet = Image.new('RGBA', (W, y + row))
for n, p in out.items():
    sheet.paste(p, at[n])
sheet.save(os.path.join(dst, 'archery.webp'), quality=88, method=6)
with open(os.path.join(dst, 'archery.js'), 'w', newline='\n') as f:
    f.write('// Made by tools/art/pack_archery.py: [x, y, w, h] of each picture in archery.webp.\nexport const ARCHERY_ART = {\n')
    for n in out:
        f.write(f'  {n}: [{at[n][0]}, {at[n][1]}, {out[n].width}, {out[n].height}],\n')
    f.write('};\n')
print(bg.size, sheet.size, [(n, os.path.getsize(os.path.join(dst, n)) // 1024) for n in ('archery.webp', 'archery-bg.webp')])
