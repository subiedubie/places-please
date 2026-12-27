# Follow the Light (ui/games/light.js).
#   art/light-bg.webp    the stage
#   art/light.webp       the badger, the performers, a mirror's glass, a floor tile, what is in the way
#   art/light.js         where everything is
#   python tools/art/pack_light.py <folder with the pieces>
import json
import os
import sys
from PIL import Image, ImageDraw

src = sys.argv[1]
art = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'art')
KEEP = {'badger-1': 0.62, 'badger-2': 0.62, 'rabbit-wait': 0.46, 'rabbit-shine': 0.46, 'poodle-wait': 0.4, 'poodle-shine': 0.4,
        'frog-wait': 0.4, 'frog-shine': 0.4, 'mirror': 0.5, 'trunk': 0.42, 'ladder': 0.42, 'tile': 0.6}
WIDE = 1500


def open_(n):
    return Image.open(os.path.join(src, f'light-{n}.png'))


def save(im, name, q):
    f = os.path.join(art, name + '.webp')
    im.save(f, quality=q, method=6)
    print(name, im.size, os.path.getsize(f) // 1024, 'KB')


# The mirror without its stand: only the oval is turned on the floor.
def glass(im):
    a = im.getchannel('A').point(lambda v: 255 * (v > 128))
    rows = [(y, a.crop((0, y, im.width, y + 1)).getbbox()) for y in range(im.height)]
    rows = [(y, b[0], b[2]) for y, b in rows if b]
    top = rows[0][0]
    wide = max(r[2] - r[1] for r in rows[:len(rows) // 2])
    mid = next(r for r in rows if r[2] - r[1] == wide)
    tall = 2 * (mid[0] - top)
    # where the outline stops narrowing is the neck
    neck = next(r[0] for r in rows if r[0] > mid[0] and r[2] - r[1] < wide * 0.3)
    print('oval', top, neck, 'middle', mid, 'tall', tall)
    return im.crop((0, 0, im.width, neck))


save(open_('bg').convert('RGB').resize((1080, 2340), Image.LANCZOS), 'light-bg', 80)
cut, at = {}, {}
for n, k in KEEP.items():
    im = open_(n).convert('RGBA')
    if n == 'mirror':
        im = glass(im)
    if n == 'tile':  # (its corners are white)
        big = Image.new('L', (im.width * 4, im.height * 4))
        ImageDraw.Draw(big).rounded_rectangle((8, 8, im.width * 4 - 9, im.height * 4 - 9), 64, fill=255)
        im.putalpha(big.resize(im.size, Image.LANCZOS))
    b = im.getchannel('A').point(lambda v: 255 * (v > 12)).getbbox()
    c = im.crop(b)
    cut[n] = (c.resize((round(c.width * k), round(c.height * k)), Image.LANCZOS), im.size, b[:2], k)
x = y = row = 0
for n in sorted(cut, key=lambda n: -cut[n][0].height):
    q, size, off, k = cut[n]
    if x + q.width > WIDE:
        x, y, row = 0, y + row + 3, 0
    at[n] = [x, y, *q.size, *off, k, *size]
    x, row = x + q.width + 3, max(row, q.height)
sheet = Image.new('RGBA', (WIDE, y + row))
for n, c in cut.items():
    sheet.paste(c[0], tuple(at[n][:2]))
save(sheet, 'light', 86)
with open(os.path.join(art, 'light.js'), 'w', newline='\n') as f:
    f.write('// Made by tools/art/pack_light.py. Piece -> [x, y, w, h] in art/light.webp, where it\n'
            '// starts in its painted picture, how many of its pixels were kept, that picture\'s size.\n'
            'export const LIGHT = {\n')
    for n, v in at.items():
        f.write(f"  '{n}': {json.dumps(v)},\n")
    f.write('};\n')
