# The painted Pinata Party: art/pinata-bg-<name>.webp (the three party places)
# and art/pinata.webp + pinata.js (pinatas, friends, bat, candies, gift, sign).
#   python tools/art/pack_pinata.py <folder with the pieces> <plain sign.png>
import os
import sys
from PIL import Image

src, sign = sys.argv[1:3]
dst = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'art')


def crop(im, a0=30):
    return im.crop(im.getchannel('A').point(lambda a: 255 if a > a0 else 0).getbbox())


def fit(im, w=None, h=None):
    q = min(1, w / im.width if w else 1, h / im.height if h else 1)
    return im.resize((round(im.width * q), round(im.height * q)), Image.LANCZOS)


def get(name):
    return Image.open(os.path.join(src, f'pinata-{name}.png')).convert('RGBA')


out = {'sign': fit(crop(Image.open(sign).convert('RGBA')), 900)}
for c in ('donkey', 'star', 'dino'):
    to = os.path.join(dst, f'pinata-bg-{c}.webp')
    get(f'bg-{c}').convert('RGB').resize((768, 1664), Image.LANCZOS).save(to, quality=84, method=6)
    print('bg', c, os.path.getsize(to) // 1024, 'KB')
    # whole, cracked and open keep one frame, so they swap in place
    out[c] = fit(get(c), h=640)
    out[f'{c}Cracked'] = fit(get(f'{c}-cracked'), h=640)
    out[f'{c}Open'] = fit(get(f'{c}-open'), h=640)
    out[f'{c}Mini'] = fit(get(c), h=130)
for c in ('blue', 'red', 'green'):
    out[f'llama_{c}'] = fit(crop(get(f'llama-{c}')), h=340)
out['raccoon'] = fit(crop(get('raccoon')), w=460)
out['bat'] = fit(crop(get('bat')), h=460)
gift = fit(crop(get('gift')), h=260)
hue, sat, val = gift.convert('RGB').convert('HSV').split()
for i, turn in enumerate((0, 95, 165)):  # the blue box in three colours; the gold bow stays
    box = hue.point(lambda q: (q + turn) % 256 if 110 < q < 190 else q)
    im = Image.merge('HSV', (box, sat, val)).convert('RGB')
    im.putalpha(gift.getchannel('A'))
    out[f'gift{i}'] = im
for i, c in enumerate(('red', 'blue', 'yellow', 'green', 'purple', 'orange')):
    out[f'candy{i}'] = fit(crop(get(f'candy-{c}')), w=130)

W, x, y, row, at = 2000, 0, 0, 0, {}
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
sheet.save(os.path.join(dst, 'pinata.webp'), quality=86, method=6)
with open(os.path.join(dst, 'pinata.js'), 'w', newline='\n') as f:
    f.write('// Made by tools/art/pack_pinata.py: [x, y, w, h] of each picture in pinata.webp.\nexport const PINATA_ART = {\n')
    for n in out:
        f.write(f'  {n}: [{at[n][0]}, {at[n][1]}, {out[n].width}, {out[n].height}],\n')
    f.write('};\n')
print(sheet.size, os.path.getsize(os.path.join(dst, 'pinata.webp')) // 1024, 'KB')
