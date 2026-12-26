# The level start screen (ui/start.js): three scenes, their boards and animals.
#   art/start/bg-<scene>.webp, <animal>-wait.webp, <animal>-go.webp, board-*,
#   trunk, table, tray(-on), pedestal(-on), slot-on, rope, wings
# Every picture keeps its whole painted frame, so the places in ui/start.js
# are in the painting's own 1080 x 2340 measure.
#   python tools/art/pack_start.py <folder with the pieces>
import os
import sys
from PIL import Image

src = sys.argv[1]
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'art', 'start')
os.makedirs(out, exist_ok=True)


def save(name, to, k, q=84):
    im = Image.open(os.path.join(src, f'start-{name}.png'))
    im = im.convert('RGB' if name.startswith('bg-') else 'RGBA')
    f = os.path.join(out, to + '.webp')
    size = (round(im.width * k), round(im.height * k))
    im.resize(size, Image.LANCZOS).save(f, quality=q, method=6)
    print(to, size, os.path.getsize(f) // 1024, 'KB')


for s in ('props', 'trunk', 'minute'):
    save(f'bg-{s}', f'bg-{s}', 900 / 1080, 80)
for a in ('owl', 'raccoon', 'mouse', 'fox', 'beaver', 'penguin'):
    for pose in ('wait', 'go'):
        save(f'{a}-{pose}', f'{a}-{pose}', 0.54)
for n, to, k in (('board-props', 'board-props', 0.85), ('board-minute', 'board-minute', 0.85), ('board-trunk', 'trunk', 0.92),
                 ('table', 'table', 0.8), ('owl-wings', 'wings', 0.8), ('rope', 'rope', 0.5), ('slot-on', 'slot-on', 0.6),
                 ('tray', 'tray', 0.45), ('tray-on', 'tray-on', 0.45), ('pedestal', 'pedestal', 0.45), ('pedestal-on', 'pedestal-on', 0.45)):
    save(n, to, k)
