# The Long Tour's three places (a village, a railway, a coast road), the
# wagon, train and bus that drive through them, and the prize grid's pieces.
#   art/longtour-bg-<place>.webp   the picture behind
#   art/longtour.webp              the vehicles (from behind, from the front),
#                                  the suitcase and the three coin bags
#   art/longtour.js                where everything is
#   python tools/art/pack_longtour.py <folder with the pieces>
import json
import os
import sys
from PIL import Image

src = sys.argv[1]
art = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'art')


def load(name):
    return Image.open(os.path.join(src, f'longtour-{name}.png'))


for place in ('village', 'railway', 'coast'):
    f = os.path.join(art, f'longtour-bg-{place}.webp')
    load(f'bg-{place}').convert('RGB').resize((900, 1950), Image.LANCZOS).save(f, quality=80, method=6)
    print(place, os.path.getsize(f) // 1024, 'KB')

pics = {}
for n in ('wagon', 'train', 'bus'):
    for view in ('go', 'front'):
        pics[f'{n}-{view}'] = (load(f'{n}-{view}'), 480)
for n in ('suitcase', 'bag-bronze', 'bag-silver', 'bag-gold'):
    pics[n] = (load(n), 320)
for n, (im, size) in pics.items():
    im = im.convert('RGBA')
    im = im.crop(im.getchannel('A').point(lambda v: 255 * (v > 24)).getbbox())
    k = size / max(im.size)
    pics[n] = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)

at, x, y, row, wide = {}, 0, 0, 0, 1450
for n in sorted(pics, key=lambda n: -pics[n].height):
    q = pics[n]
    if x + q.width > wide:
        x, y, row = 0, y + row + 3, 0
    at[n] = [x, y, *q.size]
    x, row = x + q.width + 3, max(row, q.height)
sheet = Image.new('RGBA', (wide, y + row))
for n, q in pics.items():
    sheet.paste(q, tuple(at[n][:2]))
f = os.path.join(art, 'longtour.webp')
sheet.save(f, quality=86, method=6)
print(sheet.size, os.path.getsize(f) // 1024, 'KB')

with open(os.path.join(art, 'longtour.js'), 'w', newline='\n') as f:
    f.write('// Made by tools/art/pack_longtour.py: [x, y, w, h] of each picture in\n'
            '// art/longtour.webp (-go = driving away to the right, -front = facing us).\n'
            'export const LONGTOUR = {\n')
    for n, v in at.items():
        f.write(f"  '{n}': {json.dumps(v)},\n")
    f.write('};\n')
