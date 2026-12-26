# The Prop Room's three rooms (roses, lanterns, stars), the shelves, the
# presents and chests (closed and open), and one animal for each room.
#   art/proproom-bg-<room>.webp   the wall and the floor
#   art/proproom.webp             everything else
#   art/proproom.js               where everything is
#   python tools/art/pack_proproom.py <folder with the pieces>
import json
import os
import sys
from PIL import Image

src = sys.argv[1]
art = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'art')
BOXES = ('gift-blue', 'gift-pink', 'gift-green', 'gift-red', 'chest-silver', 'chest-gold')
ANIMALS = ('mouse', 'redpanda', 'raccoon')
BOX_K, ANIMAL_K = 0.27, 0.5  # pixels kept


def load(name):
    return Image.open(os.path.join(src, f'proproom-{name}.png'))


def save(im, name, q):
    f = os.path.join(art, name + '.webp')
    im.save(f, quality=q, method=6)
    print(name, im.size, os.path.getsize(f) // 1024, 'KB')


for room in ('roses', 'lanterns', 'stars'):
    save(load(f'bg-{room}').convert('RGB').resize((900, 1950), Image.LANCZOS), f'proproom-bg-{room}', 80)

pics, mid = {}, {}
for n in ('shelf', 'shelf-top'):
    im = load(n).convert('RGBA')
    pics[n] = im.resize((900, round(im.height * 0.9)), Image.LANCZOS)
for names, poses, k in ((BOXES, ('closed', 'open'), BOX_K), (ANIMALS, ('wait', 'cheer'), ANIMAL_K)):
    for a in names:
        for pose in poses:
            im = load(f'{a}-{pose}').convert('RGBA')
            b = im.getchannel('A').point(lambda v: 255 * (v > 12)).getbbox()
            c = im.crop(b)
            n = f'{a}-{pose}'
            pics[n] = c.resize((round(c.width * k), round(c.height * k)), Image.LANCZOS)
            mid[n] = round((im.width / 2 - b[0]) * k, 1)
at, x, y, row, wide = {}, 0, 0, 0, 1800
for n in sorted(pics, key=lambda n: -pics[n].height):
    q = pics[n]
    if x + q.width > wide:
        x, y, row = 0, y + row + 3, 0
    at[n] = [x, y, *q.size]
    x, row = x + q.width + 3, max(row, q.height)
im = Image.new('RGBA', (wide, y + row))
for n, q in pics.items():
    im.paste(q, tuple(at[n][:2]))
save(im, 'proproom', 86)

with open(os.path.join(art, 'proproom.js'), 'w', newline='\n') as f:
    f.write('// Made by tools/art/pack_proproom.py. at = [x, y, w, h] in art/proproom.webp;\n'
            '// mid = how far in the middle of the base is (both poses share it);\n'
            '// box, animal = pixels kept of the painted 1000 wide pictures.\n'
            f'export const PROPROOM = {{ box: {BOX_K}, animal: {ANIMAL_K},\n  at: {{\n')
    for n, v in at.items():
        f.write(f"    '{n}': {json.dumps(v)},\n")
    f.write(f'  }},\n  mid: {json.dumps(mid)},\n}};\n')
