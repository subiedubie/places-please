# Piglet Takes Flight (ui/games/piglet.js).
#   art/piglet-bg.webp, art/piglet-hills.webp   both join left to right
#   art/piglet.webp      the piglet's poses, the mole, and what flies by
#   art/piglet.js        where everything is
#   python tools/art/pack_piglet.py <folder with the pieces>
import json
import os
import sys
from PIL import Image

src = sys.argv[1]
art = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'art')
KEEP = {'fly': 0.5, 'up': 0.5, 'down': 0.5, 'bump': 0.5, 'cheer': 0.62, 'mole-1': 0.46, 'mole-2': 0.46,
        'sandbag': 0.46, 'bird': 0.46, 'star': 0.45, 'cloud': 0.5, 'sun': 0.5}
WIDE = 1500


def open_(n):
    return Image.open(os.path.join(src, f'piglet-{n}.png'))


def save(im, name, q):
    f = os.path.join(art, name + '.webp')
    im.save(f, quality=q, method=6)
    print(name, im.size, os.path.getsize(f) // 1024, 'KB')


save(open_('bg').convert('RGB').resize((1080, 1170), Image.LANCZOS), 'piglet-bg', 82)
save(open_('hills').convert('RGBA').resize((1620, 375), Image.LANCZOS), 'piglet-hills', 84)
cut, at = {}, {}
for n, k in KEEP.items():
    im = open_(n).convert('RGBA')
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
save(sheet, 'piglet', 86)
with open(os.path.join(art, 'piglet.js'), 'w', newline='\n') as f:
    f.write('// Made by tools/art/pack_piglet.py. Piece -> [x, y, w, h] in art/piglet.webp, where it\n'
            '// starts in its painted picture, how many of its pixels were kept, that picture\'s size.\n'
            'export const PIGLET = {\n')
    for n, v in at.items():
        f.write(f"  '{n}': {json.dumps(v)},\n")
    f.write('};\n')
