# The Season's three tracks: the red-carpet stairs, the garden of four seasons,
# and the theater's windows.
#   art/season-<picture>.webp   the backgrounds, 900 wide
#   art/season-<track>.webp     the animals, chest, frames, lock and key of a track
#   art/season.js               where everything is
#   python tools/art/pack_season.py <folder with the pieces>
import json
import os
import sys
from PIL import Image

src = sys.argv[1]
art = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'art')
BACK = ('stairs-tile', 'stairs-top', 'garden-spring', 'garden-summer', 'garden-fall', 'garden-winter', 'garden-top',
        'theater-tile', 'theater-top', 'theater-door')
KEEP = {'chest': 0.4, 'frame': 0.5, 'lock': 0.4, 'key': 0.5}  # pixels kept of the painted ones
ANIMAL = 0.46
SHARED = ('chest-closed', 'chest-open', 'lock', 'key')
FRAMES = ('frame-silver', 'frame-gold')
SHEETS = {
    'stairs': SHARED + FRAMES + ('fox-work', 'fox-step', 'fox-cheer'),
    'garden': SHARED + FRAMES + tuple(f'{a}-{p}' for a in ('hedgehog', 'frog', 'squirrel', 'polarbear') for p in ('work', 'cheer')),
    'theater': SHARED + ('mouse-window-work', 'mouse-window-cheer', 'rabbit-work', 'rabbit-cheer'),
}
# Where the middle is, if not at 500: between the ropes. The cheering mouse
# was painted a little larger, so it is made the same size here.
MIDDLE = {'mouse-window-work': 530, 'mouse-window-cheer': 473}
SMALLER = {'mouse-window-cheer': 369 / 403}


def load(name):
    return Image.open(os.path.join(src, f'season-{name}.png'))


def save(im, name, q):
    f = os.path.join(art, name + '.webp')
    im.save(f, quality=q, method=6)
    print(name, im.size, os.path.getsize(f) // 1024, 'KB')


for n in BACK:
    im = load(n).convert('RGB')
    save(im.resize((900, round(im.height * 900 / 1080)), Image.LANCZOS), f'season-{n}', 78)

out = {}
for sheet, names in SHEETS.items():
    pics = {}
    for n in names:
        k = KEEP.get(n.split('-')[0], ANIMAL) * SMALLER.get(n, 1)
        im = load(n).convert('RGBA')
        b = im.getchannel('A').point(lambda v: 255 * (v > 12)).getbbox()
        c = im.crop(b)
        mid = MIDDLE.get(n, im.width / 2)
        pics[n] = (c.resize((round(c.width * k), round(c.height * k)), Image.LANCZOS), round((mid - b[0]) * k, 1))
    at, x, y, row, wide = {}, 0, 0, 0, 1500
    for n in sorted(pics, key=lambda n: -pics[n][0].height):
        q, mid = pics[n]
        if x + q.width > wide:
            x, y, row = 0, y + row + 3, 0
        at[n] = [x, y, *q.size, mid]
        x, row = x + q.width + 3, max(row, q.height)
    im = Image.new('RGBA', (wide, y + row))
    for n, (q, _) in pics.items():
        im.paste(q, tuple(at[n][:2]))
    save(im, f'season-{sheet}', 86)
    out[sheet] = at

with open(os.path.join(art, 'season.js'), 'w', newline='\n') as f:
    f.write('// Made by tools/art/pack_season.py. at.<track> = [x, y, w, h, middle] in\n'
            '// art/season-<track>.webp; animal, chest = pixels kept of the painted ones.\n'
            f"export const SEASON = {{ animal: {ANIMAL}, chest: {KEEP['chest']},\n  at: {{\n")
    for s, at in out.items():
        f.write(f'    {s}: {{\n')
        for n, v in at.items():
            f.write(f"      '{n}': {json.dumps(v)},\n")
        f.write('    },\n')
    f.write('  },\n};\n')
