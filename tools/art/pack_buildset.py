# Build the Set (ui/games/buildset.js).
#   art/buildset-bg.webp   the stage
#   art/buildset.webp      the ship at its nine stages, the beavers' poses
#   art/buildset.js        where everything is
#   python tools/art/pack_buildset.py <folder with the pieces>
import json
import os
import sys
from PIL import Image

src = sys.argv[1]
art = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'art')
SHIP, BEAVER, WIDE = 0.84, 0.52, 2300


def save(im, name, q):
    f = os.path.join(art, name + '.webp')
    im.save(f, quality=q, method=6)
    print(name, im.size, os.path.getsize(f) // 1024, 'KB')


def open_(n):
    return Image.open(os.path.join(src, f'buildset-{n}.png')).convert('RGBA')


bg = Image.open(os.path.join(src, 'buildset-bg.png')).convert('RGB')
save(bg.resize((900, 1950), Image.LANCZOS), 'buildset-bg', 80)


ships = [open_(f'ship-{i}') for i in range(9)]
pics = {f'ship-{i}': (s, SHIP) for i, s in enumerate(ships)}
for n in ('hammer-1', 'hammer-2', 'saw-1', 'saw-2', 'plank-1', 'plank-2', 'cheer'):
    pics[n] = (open_(f'beaver-{n}'), BEAVER)
at, cut = {}, {}
for n, (im, k) in pics.items():
    b = im.getchannel('A').point(lambda v: 255 * (v > 12)).getbbox()
    c = im.crop(b)
    cut[n] = (c.resize((round(c.width * k), round(c.height * k)), Image.LANCZOS), b[:2], k)
x = y = row = 0
for n in sorted(cut, key=lambda n: -cut[n][0].height):
    q, off, k = cut[n]
    if x + q.width > WIDE:
        x, y, row = 0, y + row + 3, 0
    at[n] = [x, y, *q.size, *off, k]
    x, row = x + q.width + 3, max(row, q.height)
sheet = Image.new('RGBA', (WIDE, y + row))
for n, (q, _, _) in cut.items():
    sheet.paste(q, tuple(at[n][:2]))
save(sheet, 'buildset', 85)
with open(os.path.join(art, 'buildset.js'), 'w', newline='\n') as f:
    f.write('// Made by tools/art/pack_buildset.py. Piece -> [x, y, w, h] in art/buildset.webp,\n'
            '// where it starts in its painted picture (a ship 1000 x 1100, a beaver 1000 x\n'
            '// 1200), and how many of its pixels were kept.\n'
            'export const BUILDSET = {\n')
    for n, v in at.items():
        f.write(f"  '{n}': {json.dumps(v)},\n")
    f.write('};\n')
