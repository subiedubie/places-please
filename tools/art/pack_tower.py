# The painted Animal Tower: art/tower-<scene>.webp (the settings) and
# art/tower.webp + tower.js (the animals and the rest).
#   python tools/art/pack_tower.py <folder with the pieces> <plain sign.png> <chest.png>
# Pieces that are not there yet are left out (the screen draws a stand-in).
import os
import sys
from PIL import Image

src, sign, chest = sys.argv[1:4]
dst = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'art')
SCALE = 0.33  # every animal by the same amount, so they keep their sizes


def crop(im):
    im = im.convert('RGBA')
    return im.crop(im.getchannel('A').point(lambda a: 255 if a > 40 else 0).getbbox())


def fit(im, big):
    q = min(1, big / max(im.size))
    return im.resize((round(im.width * q), round(im.height * q)), Image.LANCZOS)


out = {'sign': fit(crop(Image.open(sign)), 900), 'chest': fit(crop(Image.open(chest)), 420)}
for scene in ('tent', 'fair', 'theater'):
    p = os.path.join(src, f'tower-bg-{scene}.png')
    if not os.path.exists(p):
        print('not yet:', scene)
        continue
    to = os.path.join(dst, f'tower-{scene}.webp')
    Image.open(p).convert('RGB').save(to, quality=84, method=6)
    print(scene, os.path.getsize(to) // 1024, 'KB')
for n in 'elephant hippo bear lion seal panda tiger monkey pedestal trapeze'.split():
    p = os.path.join(src, f'tower-{n}.png')
    if not os.path.exists(p):
        print('not yet:', n)
        continue
    im = crop(Image.open(p))
    out[n] = fit(im, 420) if n in ('pedestal', 'trapeze') else im.resize((round(im.width * SCALE), round(im.height * SCALE)), Image.LANCZOS)

W, x, y, row, at = 1240, 0, 0, 0, {}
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
sheet.save(os.path.join(dst, 'tower.webp'), quality=88, method=6)
with open(os.path.join(dst, 'tower.js'), 'w', newline='\n') as f:
    f.write('// Made by tools/art/pack_tower.py: [x, y, w, h] of each picture in tower.webp.\nexport const TOWER_ART = {\n')
    for n in out:
        f.write(f'  {n}: [{at[n][0]}, {at[n][1]}, {out[n].width}, {out[n].height}],\n')
    f.write('};\n// The settings that are painted (art/tower-<name>.webp).\nexport const TOWER_SCENES = [')
    f.write(', '.join(f"'{s}'" for s in ('tent', 'fair', 'theater') if os.path.exists(os.path.join(src, f'tower-bg-{s}.png'))) + '];\n')
print(sheet.size, os.path.getsize(os.path.join(dst, 'tower.webp')) // 1024, 'KB')
