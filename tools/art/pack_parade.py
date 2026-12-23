# The painted Dragon Parade: art/parade-bg-<colour>.webp (the settings),
# art/parade-dragon-<colour>.webp (each on the setting's canvas, see-through)
# and art/parade.webp + parade.js (the claws, flame, ball, launcher, drum...).
#   python tools/art/pack_parade.py <folder with the pieces> <plain sign.png> <chest.png>
import os
import sys
from PIL import Image

src, sign, chest = sys.argv[1:4]
dst = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'art')
CANVAS = (768, 1664)


def crop(im, a0=40):
    return im.crop(im.getchannel('A').point(lambda a: 255 if a > a0 else 0).getbbox())


def fit(im, big):
    q = min(1, big / max(im.size))
    return im.resize((round(im.width * q), round(im.height * q)), Image.LANCZOS)


def get(name):
    return Image.open(os.path.join(src, f'parade-{name}.png')).convert('RGBA')


for c in ('red', 'green', 'blue', 'gold'):
    for kind in ('bg', 'dragon'):
        im = get(f'{kind}-{c}')
        assert im.size == CANVAS, (kind, c, im.size)
        to = os.path.join(dst, f'parade-{kind}-{c}.webp')
        (im.convert('RGB') if kind == 'bg' else im).save(to, quality=84, method=6)
        print(kind, c, os.path.getsize(to) // 1024, 'KB')

claws = get('claws-green')
box = claws.getchannel('A').point(lambda a: 255 if a > 20 else 0).getbbox()
out = {
    'sign': fit(crop(Image.open(sign).convert('RGBA')), 900), 'chest': fit(crop(Image.open(chest).convert('RGBA')), 420),
    'claws': claws.crop(box),
    'flame': fit(crop(get('flame'), 20), 420), 'ball': fit(crop(get('ball'), 128), 96),
    'launcher': fit(crop(get('launcher')), 200), 'drum': fit(crop(get('drum')), 200),
}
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
sheet.save(os.path.join(dst, 'parade.webp'), quality=88, method=6)
with open(os.path.join(dst, 'parade.js'), 'w', newline='\n') as f:
    f.write('// Made by tools/art/pack_parade.py: [x, y, w, h] of each picture in parade.webp.\nexport const PARADE_ART = {\n')
    for n in out:
        f.write(f'  {n}: [{at[n][0]}, {at[n][1]}, {out[n].width}, {out[n].height}],\n')
    f.write('};\n// Where the claws go on the dragon\'s canvas, in shares of its width and height.\n')
    f.write('export const CLAWS_AT = [' + ', '.join(f'{v:.4f}' for v in (box[0] / 768, box[1] / 1664, (box[2] - box[0]) / 768, (box[3] - box[1]) / 1664)) + '];\n')
print(sheet.size, os.path.getsize(os.path.join(dst, 'parade.webp')) // 1024, 'KB')
