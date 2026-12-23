"""Builds art/faces.webp: the eight animals a player can be (needs Pillow).

  python pack_faces.py REPO_FOLDER [ART_FOLDER]

Pig, cat, fox, owl and bunny come from the Fire Walk's picture
(art/firewalk.webp). Bear, frog and panda are avatar-<name>.png in ART_FOLDER;
any that is not there yet is left out of HAVE in ui/faces.js by hand.
One row of square cells, in the order of NAMES.
"""
import re, sys
from pathlib import Path
from PIL import Image

NAMES = ['piggy', 'cat', 'fox', 'owl', 'bunny', 'bear', 'frog', 'panda']
CELL = 240
# How much of each animal's height to show (its head), and how far down to start.
PART = {'piggy': (0.0, 0.62), 'cat': (0.0, 0.62), 'fox': (0.0, 0.62), 'owl': (0.0, 0.66), 'bunny': (0.0, 0.72)}

repo = Path(sys.argv[1])
art = Path(sys.argv[2]) if len(sys.argv) > 2 else None
walk = Image.open(repo / 'art/firewalk.webp').convert('RGBA')
spots = {m[0]: tuple(map(int, m[1].split(','))) for m in
         re.findall(r"(\w+): \[([\d, ]+)\]", (repo / 'art/firewalk.js').read_text(encoding='utf-8'))}
sheet = Image.new('RGBA', (CELL * len(NAMES), CELL))
for i, n in enumerate(NAMES):
    if n in spots:
        x, y, w, h = spots[n]
        im = walk.crop((x, y, x + w, y + h))
    elif art and (art / f'avatar-{n}.png').exists():
        im = Image.open(art / f'avatar-{n}.png').convert('RGBA')
        im = im.crop(im.getchannel('A').point(lambda a: 255 if a > 20 else 0).getbbox())
    else:
        print('not here yet:', n)
        continue
    a, b = PART.get(n, (0.0, 0.62))
    im = im.crop((0, round(im.height * a), im.width, round(im.height * b)))
    k = min(CELL / im.width, CELL / im.height)
    im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    sheet.paste(im, (i * CELL + (CELL - im.width) // 2, CELL - im.height), im)
sheet.save(repo / 'art/faces.webp', quality=88, method=6)
print('faces', (repo / 'art/faces.webp').stat().st_size // 1024, 'KB')
