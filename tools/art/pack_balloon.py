# The painted Balloon Rise: art/balloon-bg-<rider>.webp (the three skies) and
# art/balloon.webp + balloon.js (riders, balloons, steps, big prizes, sign, chest).
#   python tools/art/pack_balloon.py <folder with the pieces> <plain sign.png> <chest.png>
import os
import sys
from PIL import Image

src, sign, chest = sys.argv[1:4]
dst = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'art')


def crop(im, a0=30):
    return im.crop(im.getchannel('A').point(lambda a: 255 if a > a0 else 0).getbbox())


def fit(im, w=None, h=None):
    q = min(1, w / im.width if w else 1, h / im.height if h else 1)
    return im.resize((round(im.width * q), round(im.height * q)), Image.LANCZOS)


def get(name):
    return Image.open(os.path.join(src, f'balloon-{name}.png')).convert('RGBA')


for c in ('panda', 'elephant', 'mice'):
    to = os.path.join(dst, f'balloon-bg-{c}.webp')
    get(f'bg-{c}').convert('RGB').resize((768, 1664), Image.LANCZOS).save(to, quality=84, method=6)
    print('bg', c, os.path.getsize(to) // 1024, 'KB')

out = {'sign': fit(crop(Image.open(sign).convert('RGBA')), 900), 'chest': fit(crop(Image.open(chest).convert('RGBA')), 260)}
for c in ('panda', 'elephant', 'mice'):  # happy and sad keep one frame, so they swap in place
    out[c] = fit(get(f'rider-{c}'), h=480)
    out[f'{c}Sad'] = fit(get(f'rider-{c}-sad'), h=480)
    out[f'{c}Top'] = fit(crop(get(f'top-{c}'), 8), h=560)
for a, cs in {'round': ('red', 'yellow', 'blue'), 'heart': ('pink', 'orange', 'teal'), 'stripe': ('red', 'green', 'purple')}.items():
    for i, c in enumerate(cs):
        out[f'{a}{i}'] = fit(crop(get(f'{a}-{c}')), h=250)
for a in ('cloud', 'wood', 'island'):
    out[a] = fit(crop(get(f'step-{a}')), w=420)

W, x, y, row, at = 1500, 0, 0, 0, {}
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
sheet.save(os.path.join(dst, 'balloon.webp'), quality=88, method=6)
with open(os.path.join(dst, 'balloon.js'), 'w', newline='\n') as f:
    f.write('// Made by tools/art/pack_balloon.py: [x, y, w, h] of each picture in balloon.webp.\nexport const BALLOON_ART = {\n')
    for n in out:
        f.write(f'  {n}: [{at[n][0]}, {at[n][1]}, {out[n].width}, {out[n].height}],\n')
    f.write('};\n')
print(sheet.size, os.path.getsize(os.path.join(dst, 'balloon.webp')) // 1024, 'KB')
